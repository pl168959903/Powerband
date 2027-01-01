/* The town around it: houses, towers, the mast */
import { aglow, balconies, beacons, fronts, mast, neons, storeys, towers } from '../../city.js';
import { LOOP, hash } from '../../math.js';
import { many } from '../../render/matter/placing.js';
import { ABOVE, BEND, BESIDE, CROSS, MAST, RIVER, STREET, covered } from './plan.js';

export function town({ G, post, cube, piers, tube }) {
  /* Houses. Nothing stands in the river, under the decks across, or where the deck beside the road swings away.  Those on the right are low, one looks over their roofs and the evening sun shines across them; the high ones on the left stand in its light */
  const H = [],
    W = [],
    S = [],
    A = [],
    C = [],
    D = [],
    hits = (a, b, z0, z1) =>
      (b > RIVER[0] - 3 && a < RIVER[1] + 3) ||
      CROSS.some(([x]) => b > x - 8 && a < x + 8 && Math.min(Math.abs(z0), Math.abs(z1)) < 232) ||
      (z1 < 0 &&
        [
          [ABOVE[1], ABOVE[1] + BEND],
          [ABOVE[0] - BEND, ABOVE[0]]
        ].some(([p, q], i) => b > (z1 > -72 ? p - 6 : i ? p - 8 : q - 8) && a < (z1 > -72 ? q + 8 : i ? p + 8 : q + 8) && z1 > -330));
  for (const s of [1, -1])
    for (let x = 4, n = s > 0 ? 500 : 0, i = 0; x < LOOP - 12; i++, n++) {
      const h = d => hash(n + d),
        w = 10 + 13 * h(0.1),
        b = 12 + 7 * h(0.2),
        gap = i % 7 === 6 ? 11 : 0.5 + 1.1 * h(0.3),
        cx = x + w / 2,
        front = s > 0 ? 10 + 2.2 * h(0.4) : (covered(cx) || cx > ABOVE[0] - 70 || cx < ABOVE[1] + 70 ? -16.6 : -10.4) - 1.8 * h(0.4),
        z = front + (s * b) / 2;
      x += w + gap;
      if (hits(cx - w / 2, cx + w / 2, Math.min(front, front + s * b), Math.max(front, front + s * b))) continue;
      const big = s > 0 ? h(0.5) > 0.88 : h(0.5) > 0.3,
        k = Math.floor(h(0.6) * 40),
        tall = big ? 24 + 26 * h(0.7) : 9.5 + 9 * h(0.7),
        [, high] = storeys(tall, k),
        top = STREET + high;
      H.push([cx, STREET, z, 0, w, high, b, k]);
      /* on the roof: a parapet, the head of the stairs, a tank for the water, machines */
      const near = top < (s > 0 ? 9 : 2),
        px = cx + (h(0.11) - 0.5) * w * 0.5,
        pz = z + s * b * 0.2;
      W.push([cx, top, front + s * 0.12, 0, w, 0.55 + 0.5 * h(0.12), 0.24, 1]);
      if (near) W.push([cx - w / 2 + 0.12, top, z, 0, 0.24, 0.8, b, 1], [cx + w / 2 - 0.12, top, z, 0, 0.24, 0.8, b, 1]);
      W.push([px, top, pz, 0, 3.0, 2.7, 3.4, 1]);
      if (h(0.13) > 0.35) {
        const tx = cx - (px - cx) * 0.9,
          tz = z - s * b * 0.12,
          r = 1.5 + 0.8 * h(0.14);
        if (h(0.15) > 0.5) C.push([tx, top + 1.1, tz, 0, r, r * 1.05, r, 7]);
        else W.push([tx, top + 1.1, tz, 0, r * 1.2, r, r, 7]);
        W.push([tx, top, tz, 0, r * 0.8, 1.1, r * 0.8, 0]);
      }
      if (near)
        for (let j = 0; j < 1 + h(0.16) * 3; j++) W.push([cx - w * 0.38 + j * 1.35, top + 0.15, front + s * (1.6 + 1.2 * h(0.17)), 0, 1.05, 1.15, 0.85, 8]);
      /* signs that stick out from the corner, and some on the roof */
      const lo = Math.max(1.2, STREET + 5),
        hi = Math.min(top - 1, 9);
      if (h(0.18) > 0.55 && hi - lo > 4.5) {
        const a = lo + (hi - lo) * 0.2 * h(0.19),
          l = Math.min(hi - a, 4 + 4 * h(0.21));
        S.push([cx + (h(0.22) > 0.5 ? 1 : -1) * (w / 2 - 0.5), a, front - s * 0.75, 0, 0.24, l, 1.15, n]);
      }
      if (h(0.23) > (s > 0 ? 0.72 : 0.86) && top > -6 && top < 14) {
        const l = w * 0.72,
          t = 2.2 + 1.4 * h(0.24);
        S.push([cx, top + 1.5, front + s * 0.7, 0, l, t, 0.3, n + 40]);
        W.push(...[-0.35, 0.35].map(d => [cx + d * l, top, front + s * 1.0, 0, 0.14, 1.5 + t, 0.14, 0]));
      }
    }
  const lift = { street: STREET },
    more = (al, N, W) => aglow(al, W, STREET);
  G.add(fronts(H, { ...lift, more }), balconies(H, { from: -5, to: 17, more }));
  G.add(many(cube, post, W), neons(S));
  /* the columns: under the deck beside the road, and under those across */
  G.add(
    many(tube, post, [
      ...C,
      ...piers.map(x => [x, STREET, BESIDE, 0, 1.9, 5.1 - STREET, 1.9, 2]),
      ...CROSS.flatMap(([x, y]) => [12.6, -20.5].map(z => [x, STREET, z, 0, 1.9, 5.1 + y - STREET, 1.9, 2]))
    ])
  );
  /* further away: towers in three rows, the highest in the middle one; not where the mast stands */
  for (const s of [1, -1])
    for (const [d, z0, dz, h0, h1] of [
      [24, 40, 26, 24, 34],
      [37, 92, 190, 34, 92],
      [60, 300, 300, 26, 46]
    ])
      for (let i = 0; i < LOOP / d; i++) {
        const h = q => hash(i * 1.7 + d + s * 91 + q),
          a = Math.min(d, 40) * (0.55 + 0.35 * h(0.1)),
          b = 14 + 14 * h(0.2),
          x = (i + 0.5 + 0.2 * (h(0.3) - 0.5)) * d,
          z = s * (z0 + dz * h(0.4)),
          high = (h0 + h1 * h(0.5) ** 1.7) * (s > 0 && z0 < 50 ? 0.8 : 1);
        if (!hits(x - a / 2, x + a / 2, z - b / 2, z + b / 2) && Math.hypot(x - MAST[0], z - MAST[1]) > 48)
          A.push([x, STREET, z, 0, a, high, b, i + (s > 0 ? 200 : 0)]);
      }
  G.add(towers(A, lift), beacons(A));
  G.add(...mast([MAST[0], STREET, MAST[1]], 238));
}
