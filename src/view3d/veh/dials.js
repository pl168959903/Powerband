/* Instruments that are painted on a canvas while the engine runs: one screen (dials), or round ones (clocks) */
import * as T from '../../../three.js';
import { crisp } from '../render/detail/crisp.js';
import { C } from '../render/tools/nodes.js';
import { M } from './materials.js';

/* live instruments of a motorcycle, on the model's own display. Cars have theirs in panel.js */
export function dials(body, m, p, eye) {
  if (!p) return null;
  const c = document.createElement('canvas'),
    W = 320,
    H = 200;
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  const a = p.g.boundingBox || (p.g.computeBoundingBox(), p.g.boundingBox),
    hz = p.n === 'half' ? a.max.z : (a.max.z - a.min.z) / 2,
    at = new T.Vector3((a.min.x + a.max.x) / 2, (a.min.y + a.max.y) / 2, p.n === 'half' ? 0 : (a.min.z + a.max.z) / 2),
    up = new T.Vector3(a.max.x - a.min.x, a.max.y - a.min.y, 0);
  let w = hz * 2,
    h = up.length();
  if (w < 0.03 || h < 0.02) return null;
  h = Math.min(Math.max(h, w * 0.5), w * 0.7);
  up.normalize();
  const n = new T.Vector3(-up.y, up.x, 0),
    mt = new T.MeshBasicNodeMaterial({ map: t, toneMapped: false });
  mt.color.setScalar(0.85);
  const q = new T.Mesh(new T.PlaneGeometry(w, h), mt);
  q.matrixAutoUpdate = false;
  q.matrix.makeBasis(new T.Vector3(0, 0, 1), up, n).setPosition(at.addScaledVector(n, 0.004));
  /* nothing of the vehicle may cover it: seen from the driver's eye it keeps its place and size, but comes nearer until it stands in front of the hood */
  if (eye) {
    const e = new T.Vector3(...eye),
      ray = new T.Raycaster(),
      d = new T.Vector3(),
      near = [];
    for (const k of body.children) {
      if (!k.material || !k.material.color || /glass|screen|skin|helmet|cloth|flesh|lining/.test(k.name)) continue;
      const I = k.geometry.index.array,
        V = k.geometry.attributes.position.array,
        z = k.scale.z;
      for (let i = 0; i < I.length; i++) {
        const o = I[i - (i % 3)] * 3,
          a = I[i] * 3;
        if (Math.abs(V[o] - at.x) < 0.3 && Math.abs(V[o + 1] - at.y) < 0.3 && Math.abs(V[o + 2] * z - at.z) < 0.3) near.push(V[a], V[a + 1], V[a + 2] * z);
      }
    }
    const on = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicNodeMaterial({ side: T.DoubleSide }));
    let f = 1;
    on.geometry.setAttribute('position', new T.Float32BufferAttribute(near, 3));
    const nx = 5,
      ny = 4;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        d.set((i / (nx - 1) - 0.5) * w * 0.98, (j / (ny - 1) - 0.5) * h * 0.98, 0)
          .applyMatrix4(q.matrix)
          .sub(e);
        const l = d.length();
        ray.set(e, d.divideScalar(l));
        ray.near = l * 0.72;
        ray.far = l;
        const k = ray.intersectObject(on, false)[0];
        if (k) f = Math.min(f, (k.distance - 0.004) / l);
      }
    if (f < 1) {
      at.sub(e).multiplyScalar(f).add(e);
      w *= f;
      h *= f;
      q.geometry = new T.PlaneGeometry(w, h);
      q.matrix.setPosition(at);
    }
  }
  if (eye) {
    const u = up
      .clone()
      .normalize()
      .multiplyScalar(-h / 2)
      .add(at);
    m.low = Math.atan2(u.y - eye[1], Math.hypot(u.x - eye[0], u.z - eye[2]));
  } // how far down its lower edge lies
  body.add(q);
  /* a real round clock in the middle of the display: figures left and right of it */
  const mid = (m.clk || []).some(q => Math.abs(q[2]) < 0.02 && Math.abs(q[0] - at.x) < 0.08 && w > q[3] * 3);
  if (mid)
    return o => {
      const F = '"Barlow Semi Condensed",sans-serif';
      g.fillStyle = '#05070a';
      g.fillRect(0, 0, W, H);
      g.textBaseline = 'alphabetic';
      g.textAlign = 'center';
      g.fillStyle = '#f4f8ff';
      g.font = `700 50px ${F}`;
      g.fillText(Math.round(o.v * 3.6), W * 0.125, H * 0.56);
      g.fillStyle = '#ffb02e';
      g.fillText(o.gear || 'N', W * 0.875, H * 0.56);
      g.fillStyle = '#8fa3b8';
      g.font = `600 19px ${F}`;
      g.fillText('km/h', W * 0.125, H * 0.7);
      t.needsUpdate = true;
    };
  return o => {
    const r = Math.min(1, o.rpm / (o.max || 8000)),
      red = (o.red || 7000) / (o.max || 8000),
      S = H / 128;
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, H);
    const N = 40;
    for (let i = 0; i < N; i++) {
      const x = 12 + (i * (W - 24)) / N,
        on = i / N < r,
        hot = i / N >= red,
        hh = 20 * S + i * 0.5 * S;
      g.fillStyle = on ? (hot ? '#ff3a24' : '#e8f1ff') : hot ? '#4a1410' : '#1d242d';
      g.fillRect(x, 44 * S - hh + 6, (W - 24) / N - 2.5, hh);
    }
    g.fillStyle = '#f4f8ff';
    g.textBaseline = 'alphabetic';
    g.font = `700 ${58 * S}px "Barlow Semi Condensed",sans-serif`;
    g.textAlign = 'right';
    g.fillText(Math.round(o.v * 3.6), W * 0.6, 112 * S);
    g.font = `600 ${17 * S}px "Barlow Semi Condensed",sans-serif`;
    g.textAlign = 'left';
    g.fillStyle = '#8fa3b8';
    g.fillText('km/h', W * 0.625, 112 * S);
    g.fillText(Math.round(o.rpm / 10) * 10, 14, 112 * S);
    g.fillStyle = '#ffb02e';
    g.textAlign = 'right';
    g.font = `700 ${50 * S}px "Barlow Semi Condensed",sans-serif`;
    g.fillText(o.cvt ? 'D' : o.gear || 'N', W - 14, 110 * S);
    t.needsUpdate = true;
  };
}
/* round instruments with real needles.  list = [x, y, z, radius, tilt, 'v' speed | 'n' engine speed, top of the scale, sweep from, to, lift, inner radius, width, small window: 1 gear 2 distance 3 speed, look: f face, i ink, m panel round the hub, h needle].  kind 'l' is a flat display instead */
export function clocks(body, list) {
  const S = 256,
    F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif',
    all = list.map(([x, y, z, r, tilt, kind, top, a0, a1, lift, ri, wide, win, st = {}]) => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d'),
        t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      crisp(t, 4);
      const s = Math.sin((tilt * Math.PI) / 180),
        k = Math.cos((tilt * Math.PI) / 180),
        n = new T.Vector3(-k, s, 0),
        G = new T.Group();
      G.matrixAutoUpdate = false;
      G.matrix.makeBasis(new T.Vector3(0, 0, wide), new T.Vector3(s, k, 0), n).setPosition(x + n.x * lift, y + n.y * lift, z);
      G.name = 'clock';
      const ao = q => {
          q.setAttribute('ao', new T.BufferAttribute(new Float32Array(q.attributes.position.count).fill(0.92), 1));
          return q;
        },
        flat = kind === 'l',
        face = new T.Mesh(
          ao(flat ? new T.PlaneGeometry(2 * r, 2 * r) : new T.RingGeometry(Math.max(1e-4, ri * r), r, 48)),
          M({ map: t, roughness: 0.5, emissive: C('#ffffff'), emissiveMap: t, emissiveIntensity: 0.32 })
        );
      const f = ri || -0.16,
        h = new T.Shape(
          [
            [-0.045, f],
            [0.045, f],
            [0.014, 0.84],
            [-0.014, 0.84]
          ].map(q => new T.Vector2(q[0] * r, q[1] * r))
        ),
        hand = new T.Mesh(ao(new T.ShapeGeometry(h)), M({ color: C('#e8391c'), roughness: 0.5, emissive: C('#ff3a1c'), emissiveIntensity: 0.55 }));
      hand.position.z = 0.0014;
      hand.visible = !flat;
      G.add(face, hand);
      if (!ri && !flat) {
        const b = new T.Mesh(ao(new T.CylinderGeometry(r * 0.11, r * 0.12, 0.0024, 20)), M({ color: 0x0b0b0c, roughness: 0.5 }));
        b.rotation.x = Math.PI / 2;
        b.position.z = 0.0012;
        G.add(b);
      }
      body.add(G);
      if (st.h) {
        hand.material.color = C(st.h);
        hand.material.emissive = C(st.h);
        hand.material.emissiveIntensity = 0.25;
      }
      return { g, t, hand, kind, top, a0, a1, ri, wide, win, st, key: '', u: 0 };
    });
  const paint = (q, max, red, txt) => {
    const { g } = q,
      R = S / 2,
      at = u => ((q.a0 + (q.a1 - q.a0) * u) * Math.PI) / 180,
      n = q.kind === 'n',
      N = n ? max / 1000 : max / 20,
      m = n ? 2 : 4,
      ink = q.st.i || '#eef1f3';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = q.st.f || '#07080a';
    g.fillRect(0, 0, S, S);
    g.translate(R, R);
    if (q.kind === 'l') {
      const [a, b] = txt.split(' ');
      g.scale(1 / q.wide, 1);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = ink;
      g.font = `700 104px ${F}`;
      g.fillText(a, 0, -R * 0.34);
      g.font = `700 62px ${F}`;
      g.fillText(b, 0, R * 0.36);
      g.font = `600 24px ${F}`;
      g.fillText('km/h', 0, R * 0.74);
      return;
    }
    if (q.st.m) {
      const w = R * 0.47;
      g.fillStyle = q.st.m;
      g.beginPath();
      g.arc(0, -R * 0.02, w, Math.PI, 0);
      g.lineTo(w, R * 0.72);
      g.quadraticCurveTo(0, R * 0.98, -w, R * 0.72);
      g.fill();
    }
    if (n) {
      g.strokeStyle = '#d3200f';
      g.lineWidth = 9;
      g.beginPath();
      g.arc(0, 0, R * 0.92, at(red / max) - Math.PI / 2, at(1) - Math.PI / 2);
      g.stroke();
    }
    for (let i = 0; i <= N * m; i++) {
      const big = i % m === 0,
        a = at(i / (N * m));
      g.save();
      g.rotate(a);
      g.fillStyle = ink;
      g.fillRect(big ? -2 : -1, -R * 0.965, big ? 4 : 2, R * (big ? 0.13 : 0.07));
      g.restore();
    }
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const every = n ? 1 : N > 11 ? 2 : 1,
      rr = q.ri || q.st.m ? 0.74 : 0.7;
    g.font = `600 ${q.ri || q.st.m ? 25 : n && N > 11 ? 27 : 30}px ${F}`;
    for (let i = 0; i <= N; i += every) {
      const a = at(i / N);
      g.save();
      g.translate(Math.sin(a) * R * rr, -Math.cos(a) * R * rr);
      g.scale(1 / q.wide, 1);
      g.fillText(n ? i : i * 20, 0, 0);
      g.restore();
    }
    if (q.ri) return;
    g.save();
    g.scale(1 / q.wide, 1);
    g.fillStyle = q.st.m ? '#f6e6c4' : '#aeb6bc';
    g.font = `600 19px ${F}`;
    g.fillText(n ? '×1000 r/min' : 'km/h', 0, -R * 0.34);
    if (q.win && q.st.m) {
      g.fillStyle = '#241a18';
      g.fillRect(-52, R * 0.2, 104, 58);
      g.fillStyle = '#f2e3c2';
      g.font = `700 46px ${F}`;
      g.fillText(txt, 0, R * 0.2 + 31);
    } else if (q.win) {
      const w = q.win === 1 ? 40 : 86,
        y = R * 0.46;
      g.fillStyle = q.win === 2 ? '#131517' : '#a9b7a4';
      g.fillRect(-w / 2, y - 17, w, 34);
      g.fillStyle = q.win === 2 ? '#e6e9ea' : '#12160f';
      g.font = `700 ${q.win === 2 ? 25 : 32}px ${F}`;
      g.fillText(txt, 0, y + 1);
    }
    g.restore();
  };
  return (o, dt) => {
    for (const q of all) {
      const max = q.kind === 'n' ? Math.ceil((o.max || 8000) / 1000) * 1000 : q.top,
        v = Math.abs(o.v) * 3.6,
        to = Math.max(0, Math.min(1.03, (q.kind === 'n' ? o.rpm : v) / max)),
        txt = q.kind === 'l' ? `${o.gear || 'N'} ${Math.round(v)}` : q.win === 1 ? String(o.gear || 'N') : q.win === 3 ? String(Math.round(v)) : '012846',
        key = [max, o.red, q.win || q.kind === 'l' ? txt : ''].join();
      if (key !== q.key) {
        q.key = key;
        paint(q, max, o.red || max, txt);
        q.t.needsUpdate = true;
      }
      q.u += (to - q.u) * (1 - Math.exp(-Math.min(0.1, dt) * 16));
      q.hand.rotation.z = (-(q.a0 + (q.a1 - q.a0) * q.u) * Math.PI) / 180;
    }
  };
}
