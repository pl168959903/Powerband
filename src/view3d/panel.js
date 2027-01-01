/* The instruments of a car, drawn from its own data (model/cockpit.json in its folder): which dials, bars, figures and screens there are, where they sit and what they look like. Nothing here knows any vehicle.
   meta.panels = [{ at: [ahead, up, right] in metres, the middle of the face; tilt: degrees leant back; yaw: degrees turned to the left; size: [wide, high]; light: how bright (left out: .5); draw: [...] }]. The first one is what the driver reads.
   Everything on a face is in millimetres from its middle, right and up; angles are degrees clockwise from straight up; drawn in the given order:
     { dial: value, at, r, max, from, to }  a round instrument with a real needle. step: from one figure to the next, fine: how many strokes in between, num: size of the figures, div: figures are divided by this, off: every how manieth figure is left out, in: how far out they stand (share of r), marks: [words] in place of figures, unit, unitAt, ink, face, hand: colour of the needle, long, tail: how far it reaches (shares of r), cap: radius of its hub, red: colour of the red zone, hot: where it starts (left out: the car's own limit)
     { bar: value, path: [[x, y], …], max }  a row of segments along a curve. n: how many, wide: thickness or [first, last], ink, dim: colour when off, hot, red; marks: [words] beside the curve, out: how far beside it, num: their size
     { text: value or '=words', at, size }   ink, align: left right center, seg: 1 for figures made of seven strokes, wide: how many places
     { area: [[x, y], …] } { round: [x, y, wide, high, radius] } { ring: [x, y, r] }   filled with ink, or drawn as a line of the thickness line; ring also from, to
   value: speed, rpm, boost (bar), gear, fuel, temp, oil, odo.  fuel, temp and oil stand still: nothing computes them.  min: where a scale starts (left out: 0) */
import * as T from '../../three.js';
import { crisp } from './render/detail/crisp.js';
import { C } from './render/tools/nodes.js';

const RAD = Math.PI / 180,
  F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif';
const STILL = { fuel: 0.7, temp: 0.5, oil: 0.5 };
/* 0–1 of the scale */
const share = (q, k, o) =>
  k in STILL
    ? STILL[k]
    : Math.max(0, Math.min(1.02, ((k === 'rpm' ? o.rpm : k === 'boost' ? o.boost || 0 : Math.abs(o.v) * 3.6) - (q.min || 0)) / (q.max - (q.min || 0))));
const words = (k, o) =>
  k[0] === '='
    ? k.slice(1)
    : k === 'speed'
      ? String(Math.round(Math.abs(o.v) * 3.6))
      : k === 'gear'
        ? o.cvt
          ? 'D'
          : String(o.gear || 'N')
        : k === 'rpm'
          ? String(Math.round(o.rpm / 50) * 50)
          : k === 'boost'
            ? (o.boost || 0).toFixed(1)
            : k === 'odo'
              ? '12846'
              : '';
const hot = (q, o) => (q.hot === undefined ? o.red || q.max : q.hot);
function frame(p) {
  const s = Math.sin(p.tilt * RAD),
    k = Math.cos(p.tilt * RAD),
    y = (p.yaw || 0) * RAD,
    up = new T.Vector3(s, k, 0),
    n = new T.Vector3(-k, s, 0),
    r = new T.Vector3(0, 0, 1);
  if (y) {
    n.applyAxisAngle(up, -y);
    r.applyAxisAngle(up, -y);
  }
  return new T.Matrix4().makeBasis(r, up, n).setPosition(...p.at);
}
/* points of a smooth curve through the given ones, evenly spaced: [x, y, direction] */
function trace(P, n) {
  const c = new T.CatmullRomCurve3(
    P.map(q => new T.Vector3(q[0], q[1], 0)),
    false,
    'centripetal'
  );
  return [...Array(n)].map((_, i) => {
    const u = (i + 0.5) / n,
      a = c.getPointAt(u),
      t = c.getTangentAt(u);
    return [a.x, a.y, Math.atan2(t.y, t.x)];
  });
}
/* a few points of every instrument, on the vehicle: for finding out whether something stands before them, and how far down they lie */
export function spots(p) {
  const m = frame(p),
    at = (x, y, name) => ({ name, p: new T.Vector3(x / 1e3, y / 1e3, 0).applyMatrix4(m) });
  return p.draw.flatMap(q =>
    q.dial
      ? [
          at(...q.at, q.dial),
          ...[...Array(13)].map((_, i) => {
            const a = (q.from + ((q.to - q.from) * i) / 12) * RAD;
            return at(q.at[0] + Math.sin(a) * q.r * 0.9, q.at[1] + Math.cos(a) * q.r * 0.9, q.dial);
          })
        ]
      : q.bar
        ? trace(q.path, 12).map(a => at(a[0], a[1], q.bar))
        : q.text && q.text[0] !== '='
          ? [at(...q.at, q.text)]
          : []
  );
}
/* seven strokes: a top, b c right, d bottom, e f left, g middle */
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', N: 'egc', D: 'bcdeg' };
function seven(g, s, x, y, h, align, places, ink, dim) {
  const w = h * 0.52,
    step = w * 1.3,
    t = h * 0.115,
    n = Math.max(places || 0, s.length),
    all = n * step - (step - w);
  let u = align === 'right' ? x - all : align === 'left' ? x : x - all / 2;
  g.save();
  g.transform(1, 0, -0.09, 1, y * 0.09, 0);
  const bar = (a, b, c, d) => {
      const l = Math.hypot(c - a, d - b),
        i = (c - a) / l,
        j = (d - b) / l,
        k = t / 2;
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(a + (i - j) * k, b + (j + i) * k);
      g.lineTo(c - (i + j) * k, d - (j - i) * k);
      g.lineTo(c, d);
      g.lineTo(c - (i - j) * k, d - (j + i) * k);
      g.lineTo(a + (i + j) * k, b + (j - i) * k);
      g.fill();
    },
    e = t * 0.16;
  for (let k = 0; k < n; k++, u += step) {
    const on = SEG[s[k - n + s.length]] || '',
      T0 = y - h / 2,
      M = y,
      B = y + h / 2,
      R = u + w;
    for (const [c, a, b, p, q] of [
      ['a', u, T0, R, T0],
      ['b', R, T0, R, M],
      ['c', R, M, R, B],
      ['d', u, B, R, B],
      ['e', u, M, u, B],
      ['f', u, T0, u, M],
      ['g', u, M, R, M]
    ]) {
      const lit = on.includes(c);
      if (!lit && !dim) continue;
      g.fillStyle = lit ? ink : dim;
      const i = Math.sign(p - a) * e,
        j = Math.sign(q - b) * e;
      bar(a + i, b + j, p - i, q - j);
    }
  }
  g.restore();
}
/* what stands still on a face: areas, scales, words */
function print(g, q, o) {
  const ink = q.ink || '#eef1f3';
  g.fillStyle = g.strokeStyle = ink;
  if (q.area || q.round || q.ring) {
    g.beginPath();
    if (q.area) q.area.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, -y));
    else if (q.ring) g.arc(q.ring[0], -q.ring[1], q.ring[2], ((q.from ?? 0) - 90) * RAD, ((q.to ?? 360) - 90) * RAD);
    else {
      const [x, y, w, h, r = 0] = q.round,
        a = x - w / 2,
        b = -y - h / 2;
      g.moveTo(a + r, b);
      g.arcTo(a + w, b, a + w, b + h, r);
      g.arcTo(a + w, b + h, a, b + h, r);
      g.arcTo(a, b + h, a, b, r);
      g.arcTo(a, b, a + w, b, r);
    }
    if (!q.ring) g.closePath();
    if (q.line) {
      g.lineWidth = q.line;
      g.stroke();
    } else g.fill();
    return;
  }
  if (q.text) {
    text(g, q, words(q.text, o));
    return;
  }
  if (q.bar && q.marks) {
    const L = q.marks,
      n = 200,
      P = trace(q.path, n);
    g.font = `600 ${q.num || 7}px ${F}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    L.forEach((w, i) => {
      const u = i / (L.length - 1),
        [x, y, d] = P[Math.min(n - 1, Math.round(u * n))];
      g.fillStyle = q.bar === 'rpm' && u * q.max >= hot(q, o) ? q.red || '#ff3a24' : q.ink || '#ffb02e';
      g.fillText(w, x - Math.sin(d) * (q.out || 10), -(y + Math.cos(d) * (q.out || 10)));
    });
    return;
  }
  if (!q.dial) return;
  const { r } = q,
    at = u => (q.from + (q.to - q.from) * u) * RAD,
    min = q.min || 0,
    max = q.max || 1,
    step = q.step || (max - min) / 4,
    N = Math.round((max - min) / step),
    fine = q.fine || 1;
  g.save();
  g.translate(q.at[0], -q.at[1]);
  if (q.face) {
    g.fillStyle = q.face;
    g.beginPath();
    g.arc(0, 0, r, 0, 7);
    g.fill();
  }
  if (q.dial === 'rpm' || q.hot) {
    g.strokeStyle = q.red || '#d3200f';
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.arc(0, 0, r * 0.955, at((hot(q, o) - min) / (max - min)) - Math.PI / 2, at(1) - Math.PI / 2);
    g.stroke();
  }
  g.fillStyle = ink;
  for (let i = 0; i <= N * fine; i++) {
    const big = i % fine === 0;
    g.save();
    g.rotate(at(i / (N * fine)));
    g.fillRect(-r * (big ? 0.013 : 0.007), -r * 0.98, r * (big ? 0.026 : 0.014), r * (big ? 0.12 : 0.07));
    g.restore();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${q.num || r * 0.19}px ${F}`;
  const L = q.marks || [...Array(N + 1)].map((_, i) => (i % (q.off || 1) ? '' : String(Math.round(((min + i * step) / (q.div || 1)) * 10) / 10)));
  L.forEach((s, i) => {
    const a = at(i / (L.length - 1)),
      k = r * (q.in || 0.73);
    g.fillText(s, Math.sin(a) * k, -Math.cos(a) * k);
  });
  if (q.unit) {
    g.font = `600 ${(q.num || r * 0.19) * 0.62}px ${F}`;
    g.fillText(q.unit, ...(q.unitAt ? [q.unitAt[0], -q.unitAt[1]] : [0, -r * 0.34]));
  }
  g.restore();
}
function text(g, q, s) {
  g.fillStyle = q.ink || '#eef1f3';
  if (q.seg) return seven(g, s, q.at[0], -q.at[1], q.size, q.align || 'center', q.wide, g.fillStyle, q.dim);
  g.textAlign = q.align || 'center';
  g.textBaseline = 'middle';
  g.font = `${q.bold || 600} ${q.size}px ${F}`;
  g.fillText(s, q.at[0], -q.at[1]);
}

/* builds the faces on the body and returns what moves them: (state, seconds).  M: from veh/materials.js, makes a material */
export function panels(body, list, M) {
  const own = g => {
    g.setAttribute('ao', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(0.92), 1));
    return g;
  };
  const all = list.map(p => {
    const [w, h] = p.size,
      G = new T.Group();
    G.matrixAutoUpdate = false;
    G.matrix.copy(frame(p));
    G.name = 'panel';
    body.add(G);
    /* two sheets: what stands still, and in front of it what changes */
    const sheet = (z, px) => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * px);
      c.height = Math.round(h * px);
      const t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      crisp(t, 8);
      const m = new T.Mesh(
        own(new T.PlaneGeometry(w / 1e3, h / 1e3)),
        M({
          color: 0x9a9a9a,
          map: t,
          roughness: 0.6,
          emissive: C('#ffffff'),
          emissiveMap: t,
          emissiveIntensity: p.light ?? 0.5,
          transparent: true,
          depthWrite: false
        })
      );
      m.position.z = z;
      m.renderOrder = 1;
      G.add(m);
      const g = c.getContext('2d');
      return {
        m,
        t,
        clean() {
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, c.width, c.height);
          g.setTransform(px, 0, 0, px, c.width / 2, c.height / 2);
          t.needsUpdate = true;
          return g;
        }
      };
    };
    const moves = p.draw.filter(q => q.bar || (q.text && q.text[0] !== '=' && q.text !== 'odo')),
      px = Math.min(5, 1536 / w),
      back = sheet(0.0002, px),
      front = moves.length && sheet(0.0006, Math.min(px, 1024 / w));
    const hands = p.draw
      .filter(q => q.dial)
      .map(q => {
        const r = q.r / 1e3,
          a = q.long || 0.84,
          b = -(q.tail ?? 0.16),
          k = q.thick || 0.045,
          col = C(q.hand || '#ff4a1c'),
          m = new T.Mesh(
            own(
              new T.ShapeGeometry(
                new T.Shape(
                  [
                    [-k, b],
                    [k, b],
                    [k * 0.35, a],
                    [-k * 0.35, a]
                  ].map(v => new T.Vector2(v[0] * r, v[1] * r))
                )
              )
            ),
            M({ color: col, roughness: 0.5, emissive: col, emissiveIntensity: 0.7 })
          );
        m.position.set(q.at[0] / 1e3, q.at[1] / 1e3, 0.0035);
        G.add(m);
        const c = new T.Mesh(own(new T.CylinderGeometry(q.cap / 1e3 || r * 0.11, q.cap / 1e3 || r * 0.12, 0.005, 24)), M({ color: 0x0b0b0c, roughness: 0.5 }));
        c.rotation.x = Math.PI / 2;
        c.position.set(q.at[0] / 1e3, q.at[1] / 1e3, 0.0032);
        G.add(c);
        return { q, m, u: 0 };
      });
    const bars = p.draw.map(q => q.bar && trace(q.path, q.n || 30));
    return { p, back, front, moves, hands, bars, key: '', now: '', wait: 0 };
  });
  return (o, dt) => {
    for (const s of all) {
      const key = [o.red, o.max].join();
      if (key !== s.key) {
        s.key = key;
        const g = s.back.clean();
        for (const q of s.p.draw) if (q.bar || !s.moves.includes(q)) print(g, q, o);
      }
      for (const h of s.hands) {
        h.u += (share(h.q, h.q.dial, o) - h.u) * (1 - Math.exp(-Math.min(0.1, dt) * 16));
        h.m.rotation.z = -(h.q.from + (h.q.to - h.q.from) * h.u) * RAD;
      }
      if (!s.front || (s.wait += dt) < 0.045) continue;
      const now = s.moves.map(q => (q.bar ? Math.round(share(q, q.bar, o) * (q.n || 30)) : words(q.text, o))).join();
      if (now === s.now) continue;
      s.now = now;
      s.wait = 0;
      const g = s.front.clean();
      s.p.draw.forEach((q, i) => {
        if (q.bar) {
          const L = s.bars[i],
            n = L.length,
            on = Math.round(share(q, q.bar, o) * n),
            [a, b] = Array.isArray(q.wide) ? q.wide : [q.wide || 4, q.wide || 4],
            red = q.bar === 'rpm' ? (hot(q, o) / q.max) * n : q.hot ? q.hot * n : 1e9,
            gap = L[1] ? Math.hypot(L[1][0] - L[0][0], L[1][1] - L[0][1]) : 2;
          L.forEach(([x, y, d], k) => {
            const t = a + ((b - a) * k) / n,
              c = k < on ? (k >= red ? q.red || '#ff3a24' : q.ink || '#ffb02e') : q.dim;
            if (!c) return;
            g.save();
            g.translate(x, -y);
            g.rotate(-d);
            g.fillStyle = c;
            g.fillRect(-gap * 0.36, -t / 2, gap * 0.72, t);
            g.restore();
          });
        } else if (s.moves.includes(q)) text(g, q, words(q.text, o));
      });
    }
  };
}
/* how far below the eye the lowest of what the driver reads lies, as an angle (below: negative) */
export const lowest = (p, eye) => Math.min(...spots(p).map(({ p: q }) => Math.atan2(q.y - eye[1], Math.hypot(q.x - eye[0], q.z - eye[2]))));
