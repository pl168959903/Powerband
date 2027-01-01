/* Trees, bushes and tufts of grass */
import * as T from '../../../../three.js';
import { cross, float, floor, fract, mix, normalize, select, sin, step, vec2, vec3 } from '../../../../three.js';
import { leaves } from '../../kit/patterns.js';
import { LOOP, hash } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { up } from './plan.js';

export function green({ G }) {
  /* trees and bushes on both banks. On the listener's side no leaf reaches nearer than 31.5 m, or it would hang in front of the camera */
  const L = [];
  for (let i = 0; i < LOOP * 0.7; i++) {
    const l = i % 5 > 1,
      x = hash(i) * LOOP,
      z = l ? -34 - 44 * hash(i + 0.3) ** 1.5 : 34 + 50 * hash(i + 0.3) ** 1.4,
      h = 5.5 + 6.5 * hash(i + 0.6),
      k = Math.floor(hash(i + 0.1) * 4.6);
    L.push([x, up(z) - 0.9, z, 0, h * (0.95 + 0.35 * hash(i + 0.8)), h * (k > 3 ? 1.25 : 1), 1, k]);
  }
  for (let i = 0; i < LOOP * 0.7; i++) {
    const l = i % 5 > 1,
      z = l ? -29.5 - 14 * hash(i + 7.3) : 33 + 14 * hash(i + 7.3),
      h = 1.2 + 2.6 * hash(i + 7.6) ** 1.5;
    L.push([hash(i + 7) * LOOP, up(z) - 0.4, z, 0, h * 1.7, h * 1.5, 1, Math.floor(hash(i + 7.1) * 4)]);
  }
  for (const q of L)
    if (q[2] > 0) {
      q[2] = Math.max(q[2], 31.5 + q[4] / 2);
      q[1] = up(q[2]) - 0.6;
    }
  /* each is a flat board, but takes the light like a ball: brighter towards the sun and above, dark inside and below */
  const green = mat(
      ({ W, N, uv, k }) => {
        const t = leaves(uv, k),
          al = t.rgb.mul(t.rgb).mul(1.6).toVar(),
          r = fract(sin(k.add(floor(W.z)).mul(12.9898)).mul(43758.5453)),
          right = normalize(cross(vec3(0, 1, 0), vec3(N.x, 0, N.z))),
          q = uv.sub(vec2(0.5, 0.42)).mul(2),
          n = normalize(
            N.mul(0.75)
              .add(right.mul(q.x))
              .add(vec3(0, q.y.mul(0.9), 0))
          ).toVar();
        al.mulAssign(mix(vec3(1), vec3(1.25, 1.05, 0.7), r.mul(0.6)));
        const low = step(4.5, k).toVar();
        al.assign(mix(al, mix(vec3(0.05, 0.074, 0.02), vec3(0.09, 0.084, 0.036), r.mul(0.7)).mul(t.g.mul(4.6).add(0.12)), low));
        n.assign(normalize(mix(n, vec3(0, 1, 0), low.mul(0.85))));
        return { color: al, normal: n, open: uv.y.mul(0.65).add(0.4), through: al };
      },
      {
        kind: 'leaf',
        inst: 1,
        tall: 1,
        side: T.DoubleSide,
        casts: 1,
        apart: 2.5,
        cut: q => leaves(q.uv, q.k).a.lessThan(select(q.k.greaterThan(4.5), float(0.62), float(0.45)))
      }
    ),
    board1 = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  G.add(many(board1, green, L));
  /* tufts of grass along both edges. There are so many that the same ones come again every 200 m */
  G.add(
    many(
      board1,
      green,
      Array.from({ length: 1500 }, (_, i) => {
        const q = hash(i + 0.7) ** 2.4,
          z = i % 3 ? 5.78 + q * 1.9 : -26.42 - q * 1.6,
          h = 0.12 + 0.26 * hash(i + 0.2) ** 1.6;
        return [hash(i + 0.4) * 200, up(z) - 0.06, z, 0, h * 1.7, h, 1, 5];
      }),
      { loop: 200 }
    )
  );
}
