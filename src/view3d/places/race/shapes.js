/* Shapes that only the circuit needs: bars and plates, bent surfaces, steps of the stands, wire, flags */
import * as T from '../../../../three.js';
import {
  Fn,
  abs,
  attribute,
  dot,
  float,
  floor,
  fract,
  fwidth,
  max,
  min,
  mix,
  mod,
  normalize,
  pow,
  select,
  smoothstep,
  step,
  varying,
  vec2,
  vec3
} from '../../../../three.js';
import { extrude } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { flying, sheet } from '../../render/moving/cloth.js';
import { band } from '../../render/tools/nodes.js';
import { both } from '../../signs.js';
import { TEAMS } from './teams.js';
import { says } from './words.js';

export const size = varying(attribute('iS', 'vec4')),
  by = (n, l) => l.slice(0, -1).reduceRight((r, q, i) => select(n.lessThan(i + 0.5), q, r), l[l.length - 1]);

/* ---------- shapes ---------- */
/* a bar from p to q, w wide and h high */
export function bar(p, q, w, h = w) {
  const a = new T.Vector3(...p),
    b = new T.Vector3(...q),
    l = a.distanceTo(b);
  return new T.BoxGeometry(w, h, l).applyMatrix4(
    new T.Matrix4().lookAt(b, a, new T.Vector3(...(Math.abs(b.y - a.y) > l * 0.99 ? [1, 0, 0] : [0, 1, 0]))).setPosition(a.add(b).multiplyScalar(0.5))
  );
}
/* plates standing across the road, t thick from x on: each a convex outline [[z, y], …] */
export function plate(list, t, x = 0) {
  const P = [],
    N = [],
    Q = [],
    I = [],
    face = (l, n) => {
      const b = P.length / 3,
        [p, q, r] = l.map(v => new T.Vector3(...v)),
        turn =
          q
            .clone()
            .sub(p)
            .cross(r.clone().sub(p))
            .dot(new T.Vector3(...n)) < 0;
      for (const v of l) {
        P.push(...v);
        N.push(...n);
        Q.push(v[2], v[1]);
      }
      for (let i = 1; i < l.length - 1; i++) turn ? I.push(b, b + i + 1, b + i) : I.push(b, b + i, b + i + 1);
    };
  for (const l of list) {
    for (const [d, s] of [
      [0, -1],
      [t, 1]
    ])
      face(
        l.map(([z, y]) => [x + d, y, z]),
        [s, 0, 0]
      );
    const mz = l.reduce((a, q) => a + q[0], 0) / l.length,
      my = l.reduce((a, q) => a + q[1], 0) / l.length;
    l.forEach(([z, y], i) => {
      const [z1, y1] = l[(i + 1) % l.length],
        k = Math.hypot(z1 - z, y1 - y) || 1;
      let n = [0, (z1 - z) / k, -(y1 - y) / k];
      if (n[1] * ((y + y1) / 2 - my) + n[2] * ((z + z1) / 2 - mz) < 0) n = n.map(v => -v);
      face(
        [
          [x, y, z],
          [x + t, y, z],
          [x + t, y1, z1],
          [x, y1, z1]
        ],
        n
      );
    });
  }
  return shape(P, N, Q, I);
}
const shape = (P, N, Q, I) => {
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  if (N) o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  if (!N) o.computeVertexNormals();
  return o;
};
/* a curved sheet of a by b pieces, f(u, v) = [x, y, z] with u and v from 0 to 1. It is seen from above when u goes along the road and v to the right */
export function curved(a, b, f) {
  const P = [],
    Q = [],
    I = [];
  for (let i = 0; i <= a; i++)
    for (let j = 0; j <= b; j++) {
      P.push(...f(i / a, j / b));
      Q.push(i / a, j / b);
      if (i && j) {
        const k = i * (b + 1) + j;
        I.push(k - b - 2, k - b - 1, k, k - b - 2, k, k - 1);
      }
    }
  return shape(P, null, Q, I);
}

/* ---------- a stand ----------
   steps(z, y, n, deep, rise): the floors of n rows as a cross-section, the lowest at y; behind a wall as high as a hand rail.  at: where the feet of row i are */
export const steps = ({ z, y, n, deep, rise, wall = 0.95 }) => [
  [z, y + wall],
  [z + 0.16, y + wall],
  [z + 0.16, y],
  ...Array.from({ length: n }, (_, i) => [
    [z + 0.16 + deep * i, y + rise * i],
    [z + 0.16 + deep * (i + 1), y + rise * i]
  ])
    .flat()
    .slice(1)
];
export const feet = ({ z, y, deep, rise }, i) => [y + rise * i, z + 0.16 + deep * (i + 0.52)];
/* the closed side of one: from the ground, or from low on, up to each floor */
export const flank = ({ z, y, n, deep, rise }, low = 0) =>
  Array.from({ length: n }, (_, i) => [
    [z + 0.16 + deep * i, low],
    [z + 0.16 + deep * (i + 1), low],
    [z + 0.16 + deep * (i + 1), y + rise * i + (i === n - 1 ? 0 : 0.02)],
    [z + 0.16 + deep * i, y + rise * i + 0.02]
  ]);

/* ---------- a fence of wire ----------
   list: [x, y, z, turn, long, high, 1, 0]. Close by one sees every wire, from further away only a veil, the denser the more one looks along it; and the cables that hold it */
export function wire(list) {
  const share = Fn(([W, V]) => {
    const x = W.x.add(W.z),
      y = W.y,
      cell = 0.075,
      u = vec2(x.add(y), x.sub(y)).div(cell).toVar(),
      px = max(fwidth(u.x), fwidth(u.y)).toVar(),
      f = abs(fract(u).sub(0.5)),
      w = float(0.045).add(px.mul(0.5)),
      one = max(smoothstep(w, w.mul(0.4), f.x), smoothstep(w, w.mul(0.4), f.y)).mul(float(0.045).div(w).mul(0.6).add(0.4)),
      much = float(0.115),
      along = max(abs(V.z), 0.09),
      veil = mix(one, much, smoothstep(0.25, 0.9, px)),
      rope = max(band(mod(y, 0.52), 0.26, 0.022), band(y, 1.02, 0.05));
    return min(max(pow(veil.oneMinus(), float(1).div(along).min(5)).oneMinus(), rope.mul(0.9)), 0.92);
  });
  return many(
    extrude(
      [
        [0, 0],
        [0, 0.78],
        [-0.62, 1]
      ],
      0,
      1
    ),
    mat(
      ({ N, V }) => ({
        color: vec3(0.3, 0.305, 0.3),
        normal: normalize(
          select(dot(N, V).greaterThan(0), N, N.negate())
            .mul(0.4)
            .add(vec3(0, 0.7, 0))
        ),
        gloss: 0.3,
        open: 0.9
      }),
      { inst: 1, side: T.DoubleSide, share: ({ W, V }) => share(W, V) }
    ),
    list
  );
}

/* ---------- flags ---------- [x, y, z, turn, long, high, 1, kind]: kind below 100 a colour with a stripe, else a sign of the picture above. How they fly: render/moving/cloth.js */
export function flags(list, cover) {
  return many(
    sheet(),
    mat(
      ({ W, N, k, uv, front }) => {
        const r = floor(k.add(0.5)),
          a = by(
            mod(r, 8),
            TEAMS.map(q => vec3(...q))
          ),
          b = by(mod(floor(r.div(8)), 3), [vec3(0.62, 0.62, 0.6), vec3(0.05, 0.055, 0.065), vec3(0.6, 0.44, 0.04)]),
          al = select(r.greaterThan(99.5), says(k, uv).mul(0.7), mix(a, b, step(abs(uv.y.sub(0.5)), 0.17))).toVar(),
          n = both(N, front);
        return cover({ W, N: n }, { color: al, normal: n, gloss: 0.05, open: 0.95, through: al });
      },
      { inst: 1, kind: 'cloth', side: T.DoubleSide, shape: flying() }
    ),
    list
  );
}
