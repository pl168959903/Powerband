/* Banks to sit on, hills and trees */
import * as T from '../../../../three.js';
import { cameraPosition, cross, floor, fract, length, mix, normalize, sin, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { leaves } from '../../kit/patterns.js';
import { LOOP, hash, round } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { many } from '../../render/matter/placing.js';
import { noise } from '../../render/tools/noise.js';
import { grass } from './ground.js';
import { BANKS, LINK, up } from './plan.js';
import { curved } from './shapes.js';

export function country({ G }) {
  /* ---------- banks, hills, trees ---------- */
  const soft = (a, b, x) => {
      const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    },
    bank = (x, z, l) => 5.4 * soft(13.6, 27, z) * soft(46, 34, z) * soft(0, 26, x) * soft(l, l - 26, x),
    HILL = [190, 34, 130],
    bump = (x, z) => Math.max(0, 1 - x * x - z * z) ** 1.6 * (1 + 0.22 * Math.sin(x * 5 + 1) * Math.cos(z * 4)),
    H = Array.from({ length: 26 }, (_, i) => {
      const h = d => hash(i * 2.3 + d),
        s = i % 2 ? 1 : -1;
      const x = ((i + 0.7 * h(0.1)) * LOOP) / 26,
        back = s < 0 && Math.abs(x - LINK) < 240 ? 130 : 0;
      return [x, up(s * (300 + back)) - 14, s * (265 + 120 * h(0.2) + back), 0, 0.7 + 0.6 * h(0.3), 0.55 + 0.85 * h(0.4), 0.7 + 0.5 * h(0.5), 1];
    });
  const land = (x, z) => {
    let y = up(z);
    if (z > 13) for (const [a, b] of BANKS) if (x > a && x < b) y = Math.max(y, bank(x - a, z, b - a));
    for (const [hx, hy, hz, , a, b, c] of H) {
      const u = round(LOOP)(x - hx) / (HILL[0] * a),
        v = (z - hz) / (HILL[2] * c);
      if (u * u + v * v < 1) y = Math.max(y, hy + HILL[1] * b * bump(u, v));
    }
    return y;
  };
  const turf = mat(
    ({ P, W, N, wx, k }) => {
      const w = vec2(wx, W.z.add(W.y)),
        t = grass(w, smoothstep(26, 4, length(P.sub(cameraPosition)))),
        wood = spots(w, 0.053, 0.053).toVar(),
        al = mix(
          t.al,
          mix(vec3(0.03, 0.052, 0.014), vec3(0.082, 0.098, 0.03), wood.g)
            .mul(spots(w, 0.013, 0.013).b.mul(0.5).add(0.75))
            .mul(noise(w.mul(0.11)).r.mul(0.5).add(0.7)),
          step(0.5, k)
        );
      return { color: al, normal: normalize(N.add(t.bump).add(vec3(wood.r.sub(0.4), 0, wood.b.sub(0.5)).mul(k))), open: 0.85, through: al };
    },
    { inst: 1, kind: 'leaf' }
  );
  for (const [a, b] of BANKS) {
    const m = curved(40, 14, (u, v) => {
      const x = u * (b - a),
        z = 13 + 33 * v;
      return [x, bank(x, z, b - a) - 0.03, z];
    });
    G.add(many(m, turf, [[a, 0, 0, 0, 1, 1, 1, 0]]));
  }
  {
    const m = curved(16, 9, (u, v) => {
      const x = u * 2 - 1,
        z = v * 2 - 1;
      return [x * HILL[0], HILL[1] * bump(x, z), z * HILL[2]];
    });
    G.add(many(m, turf, H));
  }
  /* no tree where something else stands: [from, to, z, z] */
  const TAKEN = [
      [-275, 215, 8, 50],
      [215, 412, 8, 42],
      [430, 720, 8, 31],
      [815, 845, -60, 60],
      [865, 1095, 8, 40],
      [1405, 1592, 8, 42],
      [1640, 1960, 8, 31],
      [1995, 2250, 8, 50],
      [2115, 2145, -60, 60],
      [2225, 2415, 8, 42],
      [-420, 425, -140, 0],
      [400, 670, -30, 0],
      [-670, -400, -30, 0],
      [1545, 1775, -175, 0],
      [885, 1030, -102, -20],
      [672, 728, -56, -20],
      [1845, 1955, -86, -20],
      [2460, 2540, -84, -20],
      [1205, 1295, -170, -118],
      [2060, 2330, -48, 0]
    ],
    free = (x, z, r) => !TAKEN.some(([a, b, c, d]) => Math.abs(round(LOOP)(x - (a + b) / 2)) < (b - a) / 2 + r && z > c - r && z < d + r),
    trees = [];
  for (let i = 0; i < 2600; i++) {
    const h = d => hash(i * 1.31 + d),
      x = h(0.1) * LOOP,
      s = h(0.2) > 0.5 ? 1 : -1,
      band1 = i % 5,
      z = s * (band1 < 2 ? 21 + 50 * h(0.3) ** 1.3 : band1 < 4 ? 60 + 130 * h(0.3) : 190 + 200 * h(0.3)),
      wood = Math.sin((x / LOOP) * 6.283 * 7 + s) + Math.sin((x / LOOP) * 6.283 * 17 + 2 * s) * 0.6;
    if ((band1 < 2 && wood < -0.35) || !free(x, z, 3.5)) continue;
    const k = Math.floor(h(0.5) * 4.7),
      t = (6.5 + 7.5 * h(0.4)) * (k > 3 ? 1.35 : 1) * (band1 === 4 ? 1.25 : 1);
    trees.push([x, land(x, z) - 0.8, z, 0, t * (0.92 + 0.3 * h(0.6)) * (k > 3 ? 0.8 : 1), t, 1, k]);
    if (band1 < 3 && h(0.7) > 0.45) {
      const x1 = x + 6 * (h(0.8) - 0.5),
        z1 = z - s * 3 * h(0.9);
      if (free(x1, z1, 2) && Math.abs(z1) > 19) trees.push([x1, land(x1, z1) - 0.4, z1, 0, 3 + 3 * h(0.91), 1.6 + 1.8 * h(0.92), 1, Math.floor(h(0.93) * 4)]);
    }
  }
  for (const [i, [hx, , hz, , a, , c]] of H.entries())
    for (let j = 0; j < 34; j++) {
      const h = d => hash(i * 40 + j * 1.7 + d),
        x = hx + HILL[0] * a * (1.7 * h(0.1) - 0.85),
        z = hz + HILL[2] * c * (1.5 * h(0.2) - 0.75),
        t = 11 + 8 * h(0.3),
        k = Math.floor(h(0.4) * 4.8);
      trees.push([(x + LOOP) % LOOP, land((x + LOOP) % LOOP, z) - 1.5, z, 0, t * (1.0 + 0.5 * h(0.5)) * (k > 3 ? 0.65 : 1), t, 1, k]);
    }
  /* each is a flat board, but takes the light like a ball */
  const green = mat(
    ({ W, N, uv, k }) => {
      const t = leaves(uv, k),
        al = t.rgb.mul(t.rgb).mul(1.75).toVar(),
        r = fract(sin(k.add(floor(W.z)).mul(12.9898)).mul(43758.5453)),
        rt = normalize(cross(vec3(0, 1, 0), vec3(N.x, 0, N.z))),
        q = uv.sub(vec2(0.5, 0.42)).mul(2),
        n = normalize(
          N.mul(0.75)
            .add(rt.mul(q.x))
            .add(vec3(0, q.y.mul(0.9), 0))
        );
      al.mulAssign(mix(vec3(0.86, 1, 0.8), vec3(1.18, 1.05, 0.7), r));
      return { color: al, normal: n, open: uv.y.mul(0.65).add(0.4), through: al };
    },
    { kind: 'leaf', inst: 1, tall: 1, side: T.DoubleSide, casts: 1, apart: 2.5, cut: q => leaves(q.uv, q.k).a.lessThan(0.45) }
  );
  G.add(many(new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), green, trees));

  return { bank };
}
