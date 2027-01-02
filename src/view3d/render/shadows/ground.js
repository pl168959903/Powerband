/* The shade that movers throw on the ground: the shape of each, taken once when it comes in, and two pictures made from it.
   sky: how much of the light from all around still reaches the ground. Worked out once. Black where a tyre stands, soft and faint where the body hangs high above.
   rows: how much of the light of the lamps does, each lamp with a shadow of its own, as soft as the lamp is large. Drawn on a small picture, anew when the lamps have moved along (cast).
   Both lie on the ground as it is seen from the mover, and go and turn with it.
   How the ground takes them: under(). Where the sun shines there is a true shadow map besides (movers.js) */
import * as T from '../../../../three.js';
import {
  If,
  Loop,
  clamp,
  dot,
  float,
  length,
  log2,
  max,
  min,
  mix,
  renderGroup,
  screenCoordinate,
  smoothstep,
  step,
  texture,
  uniformArray,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { Lamps } from '../inputs/lamps.js';
import { MOST, eachOnThis } from '../inputs/movers.js';
import { origin } from '../inputs/origin.js';
import { nearest, toLamp } from '../lights/rows.js';
import { rooms } from '../tools/math.js';
import { drawn, empty, shared, sheet, sq } from '../tools/nodes.js';

/* WIDE, HIGH: points of the picture of the lamps, one for each slot, all below each other.
   foot: how much of the light from all around still reaches the ground, a layer for each slot.  lamplight: how much of the light of the lamps does.  places: for each slot where on the ground its two pictures lie: x, z, one by the length, one by the width.  many: there is room for so many.  casts: 1 while there are lamps */
const WIDE = 128,
  HIGH = 96,
  foot = texture(new T.DataArrayTexture(new Uint8Array(4), 1, 1, 1)),
  lamplight = drawn(),
  places = Array.from({ length: MOST * 2 }, () => new T.Vector4()),
  placeAt = uniformArray(places, 'vec4').setGroup(renderGroup),
  many = shared(1),
  casts = shared(0);

/* x: how much light from all around arrives at P on the ground, y: how much from the lamps */
export const under = P => {
  const o = vec2(1).toVar();
  eachOnThis((m, i) => {
    const p = m.to(P).toVar(),
      on = k => {
        const at = placeAt.element(i.toInt().mul(2).add(k));
        return p.xz.sub(at.xy).mul(at.zw);
      },
      q = on(1).clamp(vec2(0.5 / WIDE, 0.5 / HIGH), vec2(1 - 0.5 / WIDE, 1 - 0.5 / HIGH)),
      a = foot.sample(on(0)).depth(i.toInt()).r,
      b = lamplight.sample(vec2(q.x, q.y.add(i).div(many))).r;
    o.mulAssign(mix(vec2(1), vec2(a, mix(1, b, casts)), step(p.y, 0.3).mul(step(-3, p.y))));
  });
  return o;
};

/* The vehicle is cut into slices, from one of these heights to the next (metres). NX by NZ squares, EDGE metres of ground around it.  DARK: what the light from all around leaves under a floor: a little always gets there from the ground beside it */
const CUTS = [0, 0.05, 0.14, 0.27, 0.42, 0.6, 0.82, 1.1, 1.9],
  NX = 256,
  NZ = 128,
  EDGE = 1.3,
  DARK = 0.955;
const mid = i => (CUTS[i] + Math.min(CUTS[i + 1], 1.4)) / 2;
/* blurs a: three times the mean of the neighbours, along both sides, is close to a bell curve. s: its width, in squares */
function blur(a, NX, NZ, sx, sz) {
  let b = new Float32Array(a.length),
    c = a.slice();
  const go = (from, to, n, step, rows, next, s) => {
    const r = Math.round((Math.sqrt(4 * s * s + 1) - 1) / 2);
    if (!r) return false;
    const k = 1 / (2 * r + 1);
    for (let j = 0; j < rows; j++) {
      let o = j * next,
        sum = 0;
      for (let i = 0; i < r; i++) sum += from[o + i * step];
      for (let i = 0; i < n; i++) {
        if (i + r < n) sum += from[o + (i + r) * step];
        if (i - r - 1 >= 0) sum -= from[o + (i - r - 1) * step];
        to[o + i * step] = sum * k;
      }
    }
    return true;
  };
  for (let i = 0; i < 3; i++) {
    if (go(c, b, NX, 1, NZ, NX, sx)) [c, b] = [b, c];
    if (go(c, b, NZ, NX, NX, 1, sz)) [c, b] = [b, c];
  }
  return c;
}
/* how high the underside and the top lie in every square: every triangle is strewn with points as close as the squares */
function heights(mover, x0, z0, dx, dz) {
  const lo = new Float32Array(NX * NZ).fill(9),
    hi = new Float32Array(NX * NZ).fill(-9),
    p = new T.Vector3(),
    M = new T.Matrix4();
  let P = new Float32Array(0);
  mover.root.updateMatrixWorld(true);
  mover.root.traverse(m => {
    if (!m.isMesh || !m.visible || m.name === 'lining' || !m.geometry.index) return;
    const A = m.geometry.attributes.position,
      n = A.count,
      I = m.geometry.index.array,
      all = Math.min(I.length, m.geometry.drawRange.count);
    if (P.length < n * 3) P = new Float32Array(n * 3);
    M.multiplyMatrices(mover.into, m.matrixWorld);
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(A, i).applyMatrix4(M);
      P[i * 3] = (p.x - x0) / dx;
      P[i * 3 + 1] = p.y;
      P[i * 3 + 2] = (p.z - z0) / dz;
    }
    for (let i = 0; i < all; i += 3) {
      const a = I[i] * 3,
        b = I[i + 1] * 3,
        c = I[i + 2] * 3,
        ax = P[a],
        ay = P[a + 1],
        az = P[a + 2],
        bx = P[b] - ax,
        by = P[b + 1] - ay,
        bz = P[b + 2] - az,
        cx = P[c] - ax,
        cy = P[c + 1] - ay,
        cz = P[c + 2] - az,
        N = Math.min(400, Math.ceil(Math.max(Math.abs(bx), Math.abs(bz), Math.abs(cx), Math.abs(cz), Math.abs(bx - cx), Math.abs(bz - cz)) * 1.2)) || 1;
      for (let j = 0; j <= N; j++)
        for (let k = 0; k <= N - j; k++) {
          const x = (ax + (bx * j + cx * k) / N) | 0,
            z = (az + (bz * j + cz * k) / N) | 0;
          if (x < 0 || z < 0 || x >= NX || z >= NZ) continue;
          const o = z * NX + x,
            y = ay + (by * j + cy * k) / N;
          if (y < lo[o]) lo[o] = y;
          if (y > hi[o]) hi[o] = y;
        }
    }
  });
  return { lo, hi };
}
const picture = (d, n) => {
  const t = new T.DataTexture(d, NX, NZ, T.RGBAFormat);
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};
/* the pictures of one mover. In each slice it is solid from its underside to its top. How much one slice hides of the sky above a point of the ground: as much as a flat piece of its shape at its height does; and what several hide together is about what the one hides that hides the most, because they stand on top of each other */
export function print(mover) {
  const { min: a, max: b } = mover.box,
    x0 = a.x - EDGE,
    z0 = a.z - EDGE,
    w = b.x - a.x + 2 * EDGE,
    h = b.z - a.z + 2 * EDGE,
    dx = w / NX,
    dz = h / NZ,
    { lo, hi } = heights(mover, x0, z0, dx, dz),
    sky = new Float32Array(NX * NZ),
    high = new Float32Array((NX * NZ) / 4),
    S = [0, 1].map(() => new Uint8Array(NX * NZ * 4));
  for (let i = 0; i < 8; i++) {
    const y0 = CUTS[i],
      y1 = CUTS[i + 1],
      s = new Float32Array(NX * NZ),
      y = mid(i);
    let any = false;
    for (let o = 0; o < s.length; o++) {
      const v = Math.min(1, Math.max(0, Math.min(hi[o], y1) - Math.max(lo[o], y0)) / (0.4 * Math.min(y1 - y0, 0.3)));
      if (v > 0) {
        s[o] = v;
        S[i >> 2][o * 4 + (i & 3)] = 255 * v;
        any = true;
      }
    }
    if (!any) continue;
    /* what hangs higher throws a softer shade: half as many squares do for that */
    const k = i < 2 ? 1 : 2,
      X = NX / k,
      Z = NZ / k,
      a = k < 2 ? s : new Float32Array(X * Z),
      to = k < 2 ? sky : high;
    if (k > 1)
      for (let z = 0; z < Z; z++)
        for (let x = 0; x < X; x++) {
          const o = 2 * z * NX + 2 * x;
          a[z * X + x] = (s[o] + s[o + 1] + s[o + NX] + s[o + NX + 1]) / 4;
        }
    const near = blur(a, X, Z, (0.55 * y) / dx / k, (0.55 * y) / dz / k),
      wide = blur(a, X, Z, (1.6 * y) / dx / k, (1.6 * y) / dz / k);
    for (let o = 0; o < a.length; o++) {
      const v = near[o] * 0.6 + wide[o] * 0.4;
      if (v > to[o]) to[o] = v;
    }
  }
  const d = new Uint8Array(NX * NZ * 4);
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const o = z * NX + x,
        e = Math.min((x + 0.5) * dx, (NX - x - 0.5) * dx, (z + 0.5) * dz, (NZ - z - 0.5) * dz) / 0.5;
      const u = Math.min(NX / 2 - 1.001, Math.max(0, x / 2 - 0.25)),
        v = Math.min(NZ / 2 - 1.001, Math.max(0, z / 2 - 0.25)),
        i = u | 0,
        j = v | 0,
        h = q => high[q] + (high[q + 1] - high[q]) * (u - i),
        q = (j * NX) / 2 + i,
        a = h(q),
        b = h(q + NX / 2);
      d[o * 4] = 255 * (1 - DARK * Math.max(sky[o], a + (b - a) * (v - j)) * Math.min(1, e));
    }
  const sheets = S.map(picture);
  return {
    sky: d,
    slices: sheets,
    at: new T.Vector4(x0, z0, 1 / w, 1 / h),
    size: [w, h]
  };
}

/* REACH: metres of ground beside a mover that the shadows of the lamps can reach. POINTS: a lamp is long, so it is taken as several points; those of the lamps before and after the nearest one count little.  DEEP: 1 would be exact; more, because a screen shows less contrast than the eye sees */
const REACH = 2.7,
  DEEP = 2.4,
  POINTS = [1, 3, 1];
/* One of them at a time.  slices: its shape, footAt, lampsAt: where that and its picture lie on the ground, size: how long and wide the shape is.  back: from the mover to the picture, into: back again.  slot: which one it is */
const slices = [empty(), empty()],
  footAt = shared(new T.Vector4()),
  lampsAt = shared(new T.Vector4()),
  size = shared(new T.Vector2()),
  back = shared(new T.Matrix4()),
  into = shared(new T.Matrix4()),
  slot = shared(0);
export function shades(R) {
  const target = n => new T.RenderTarget(WIDE, HIGH * n, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
  /* held: for each slot who has it, and what its picture was drawn for */
  const held = Array.from({ length: MOST }, () => ({ mover: null, by: '' }));
  let out = target(1);
  const lamps = sheet(() => {
    const at = screenCoordinate.xy
        .sub(vec2(0, slot.mul(HIGH)))
        .div(vec2(WIDE, HIGH))
        .toVar(),
      P = vec3(at.x.div(lampsAt.z).add(lampsAt.x), 0, at.y.div(lampsAt.w).add(lampsAt.y)).toVar(),
      here = back.mul(vec4(P, 1)).xyz.toVar(),
      { x: high, w: long } = Lamps.rows,
      k = nearest(here),
      got = float(0).toVar(),
      all = float(1e-6).toVar(),
      scale = max(footAt.z, 1e-3).mul(NX).toVar();
    for (const r of [-1, 1])
      for (const i of [-1, 0, 1]) {
        const n = POINTS[i + 1];
        Loop(n, ({ i: j }) => {
          const D = toLamp(here, k.add(i), r);
          D.x.addAssign(float(j).add(0.5).div(n).sub(0.5).mul(long));
          D.assign(into.mul(vec4(D, 0)).xyz);
          const d2 = dot(D, D).toVar(),
            e = sq(D.y).div(d2).div(d2).div(n).toVar(),
            hid = float(0).toVar(),
            away = length(D.xz).div(high).toVar(),
            end = P.xz.add(D.xz.mul(1.6).div(high)).toVar();
          all.addAssign(e);
          /* most of the ground lies in nobody's way */
          const by = max(min(P.xz, end).sub(footAt.xy.add(size)), footAt.xy.add(EDGE - 0.15).sub(max(P.xz, end))).toVar();
          If(max(by.x, by.y).lessThan(0), () => {
            for (let s = 0; s < 8; s++) {
              const y = mid(s);
              const q = P.xz.add(D.xz.mul(y).div(high)).sub(footAt.xy).mul(footAt.zw),
                over = float(y).div(max(high.sub(y), 0.2)),
                soft = max(over.mul(max(long.div(2 * n), 0.06)), away.mul((Math.min(CUTS[s + 1], 1.4) - CUTS[s]) * 0.5));
              hid.assign(max(hid, slices[s >> 2].sample(q).level(clamp(log2(soft.mul(2).mul(scale)), 0, 6))['xyzw'[s & 3]]));
            }
          });
          got.addAssign(e.mul(hid.oneMinus()));
        });
      }
    const edge = min(min(at.x, at.x.oneMinus()).div(lampsAt.z), min(at.y, at.y.oneMinus()).div(lampsAt.w)),
      v = mix(1, got.div(all).pow(DEEP), smoothstep(0, 0.8, edge));
    return vec4(v, v, v, 1);
  });
  const bytes = NX * NZ * 4;
  /* room for n of them: nothing is in the pictures any more */
  function room(n) {
    many.value = n;
    foot.value.dispose();
    const t = (foot.value = new T.DataArrayTexture(new Uint8Array(bytes * n), NX, NZ, n));
    Object.assign(t, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true });
    out.dispose();
    out = target(n);
    for (const h of held) Object.assign(h, { mover: null, by: '' });
  }
  room(1);
  /* the one in slot i is new there */
  function fit(m, i) {
    const f = (m.print ||= print(m)),
      [w, h] = f.size,
      wider = 2 * (REACH - EDGE),
      t = foot.value;
    t.image.data.set(f.sky, i * bytes);
    t.addLayerUpdate(i);
    t.needsUpdate = true;
    places[i * 2].copy(f.at);
    places[i * 2 + 1].set(f.at.x - wider / 2, f.at.y - wider / 2, 1 / (w + wider), 1 / (h + wider));
  }
  function draw(m, i) {
    const {
      at,
      size: [w, h],
      slices: own
    } = m.print;
    own.forEach((t, k) => {
      slices[k].value = t;
    });
    footAt.value.copy(at);
    lampsAt.value.copy(places[i * 2 + 1]);
    size.value.set(w - EDGE + 0.15, h - EDGE + 0.15);
    back.value.copy(m.place);
    into.value.copy(m.into);
    slot.value = i;
    out.viewport.set(0, i * HIGH, WIDE, HIGH);
    lamps.render(R);
  }
  return {
    /* Before a picture.  taken: who has the slots (movers.js).  lit: there are lamps, and their shadows are wanted.  key: something that changes when the lamps are others; without one all is drawn anew in any case */
    cast(taken, lit, key) {
      const n = rooms(taken.findLastIndex(Boolean) + 1);
      if (n !== many.value) room(n);
      casts.value = lit ? 1 : 0;
      const due = taken.filter((m, i) => {
        const h = held[i];
        if (h.mover !== m) {
          Object.assign(h, { mover: m, by: '' });
          if (m) fit(m, i);
        }
        if (!lit || !m?.there) return false;
        const by = key && [key, ...origin(), ...m.place.elements].join();
        if (by && by === h.by) return false;
        h.by = by;
        return true;
      });
      if (!due.length) return;
      R.setRenderTarget(out);
      for (const m of due) draw(m, taken.indexOf(m));
      R.setRenderTarget(null);
      lamplight.value = out.texture;
    }
  };
}
