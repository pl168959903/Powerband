/* The city behind the trees */
import { beacons, towers } from '../../city.js';
import { LOOP, hash } from '../../math.js';

export function city({ G }) {
  /* towers, the nearest 130 m away, higher in three places */
  const N = LOOP / 13,
    C = Array.from({ length: N }, (_, i) => {
      const l = i % 3,
        z = l ? -130 - 230 * hash(i + 0.5) : 150 + 200 * hash(i + 0.5),
        h = 16 + (50 + 34 * Math.sin((i / N) * 6.283 * 3 + 1.2)) * hash(i + 0.9) ** 2;
      return [((i + hash(i + 0.1) * 0.8) * LOOP) / N, l ? 5 : 8, z, 0, 14 + 20 * hash(i + 0.2), h, 14 + 22 * hash(i + 0.3), i];
    });
  G.add(towers(C), beacons(C));
}
