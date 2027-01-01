/* Two islands with a lighthouse */
import * as T from '../../../../three.js';
import { mix, normalize, smoothstep, vec2, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { LOOP, hash } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { noise } from '../../render/tools/noise.js';
import { gone } from '../sea.js';
import { SEA, iS } from './plan.js';

/* islands with woods on them, rocks at the water: [x, z, turn, long, high, wide]. On the first one stands a lighthouse */
export const ISLANDS = [
    [930, 700, 0.4, 150, 40, 95],
    [2260, -980, 1.1, 300, 92, 180],
    [1560, 1500, 0.2, 330, 78, 200],
    [2620, 470, 2.1, 46, 13, 30],
    [420, -1180, 0.7, 240, 66, 170]
  ],
  BEACON = [930, SEA + 40, 700];
export function isles() {
  const n = 40,
    rings = [0, 0.16, 0.32, 0.48, 0.62, 0.74, 0.84, 0.92, 0.97, 1.0, 1.02],
    wave = (a, r, s) => 0.5 + 0.5 * Math.sin(a * 2 + s + r * 3) * Math.cos(a * 3 - s * 1.7 + r * 4),
    P = [],
    Q = [],
    I = [];
  rings.forEach((r, i) => {
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * 2 * Math.PI,
        out = 1 + 0.16 * Math.sin(3 * a + 1) + 0.09 * Math.sin(5 * a + 2) + 0.05 * Math.sin(11 * a),
        h =
          i > 9
            ? -0.12
            : i === 9
              ? 0.02
              : (1 - r ** 2.1) ** 0.85 * (0.55 + 0.55 * wave(a, r, 1.3) * (0.4 + r)) + 0.05 + 0.075 * (hash(i * 41 + (j % n)) - 0.5) * (i ? 1 : 0);
      P.push(Math.cos(a) * r * out, h, Math.sin(a) * r * out);
      Q.push(r, a);
      if (i && j) {
        const k = i * (n + 1) + j;
        I.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  const land = mat(
    ({ W, N, wx }) => {
      const y = W.y.sub(SEA).toVar(),
        w = vec2(wx, W.z),
        a = noise(vec2(w.x.mul(63 / LOOP), w.y.mul(0.021))).toVar(),
        b = noise(vec2(w.x.mul(207 / LOOP).add(y.mul(0.05)), w.y.mul(0.071))).toVar(),
        n = normalize(
          vec3(N.x.div(iS.x), N.y.div(iS.y), N.z.div(iS.z))
            .mul(iS.y)
            .add(vec3(b.g.sub(0.5), 0, b.b.sub(0.5)).mul(1.0))
        ).toVar(),
        leaf = noise(vec2(w.x.mul(0.19), w.y.mul(0.17).add(y.mul(0.11)))).toVar(),
        rock = smoothstep(5.5, 3, y.add(a.b.mul(5)).add(b.g.mul(3)).sub(3)).toVar();
      const wood = mix(vec3(0.016, 0.036, 0.012), vec3(0.052, 0.082, 0.022), a.g.mul(0.6).add(b.g.mul(0.4)))
          .mul(b.b.mul(0.9).add(0.45))
          .mul(leaf.g.mul(1.1).add(0.45)),
        al = mix(wood, vec3(0.17, 0.155, 0.13).mul(b.b.mul(0.8).add(0.45)), rock).toVar();
      al.mulAssign(smoothstep(2.6, 0.6, y).mul(0.6).oneMinus());
      return { color: al, normal: n, gloss: 0.05, open: b.g.mul(0.5).add(0.55) };
    },
    { inst: 1, cut: gone }
  );
  const tower = mat(() => ({ color: vec3(0.62, 0.62, 0.59), gloss: 0.2, glow: vec3(0.9, 0.8, 0.6).mul(Mood.town).mul(0.06) }), { inst: 1, cut: gone }),
    [x, y, z] = BEACON;
  return [
    many(
      g,
      land,
      ISLANDS.map(([x, z, a, l, h, w]) => [x, SEA - 0.5, z, a, l, h, w, 0])
    ),
    many(new T.CylinderGeometry(0.36, 0.5, 1, 12).translate(0, 0.5, 0), tower, [
      [x, y - 6, z, 0, 5.4, 19, 5.4, 0],
      [x, y + 13, z, 0, 6.2, 0.5, 6.2, 0],
      [x, y + 13.5, z, 0, 3.4, 3.2, 3.4, 0],
      [x + 9, y - 6, z + 2, 0, 9, 8, 9, 0]
    ])
  ];
}
