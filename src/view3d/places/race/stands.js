/* The stands: with two tiers and a roof, below white sails, and of scaffolding */
import { extrude, join } from '../../kit/shapes.js';
import { hash } from '../../math.js';
import { many } from '../../render/matter/placing.js';
import { rows } from './people.js';
import { FRAMES, MAIN, SAILS } from './plan.js';
import { bar, curved, feet, flank, plate, steps } from './shapes.js';
import { K, cover } from './stuff.js';
import { BRANDS } from './teams.js';
import { banner } from './words.js';

export function stands({ G, screens, printed, card, flagged, post, canvas, box, C }) {
  /* ---------- the stands ---------- */
  const A1 = { z: 14, y: 1.6, n: 12, deep: 0.82, rise: 0.4 },
    A2 = { z: 24.2, y: 9.3, n: 14, deep: 0.82, rise: 0.52 },
    B = { z: 14, y: 1.4, n: 17, deep: 0.82, rise: 0.46 },
    S = { z: 19.5, y: 1.9, n: 14, deep: 0.8, rise: 0.42 };
  const seats = (st, x, l, full, tone, n) => {
    for (let i = 0; i < st.n; i++) {
      const [y, z] = feet(st, i);
      card.push([
        x + 0.5,
        y + 0.2,
        z,
        0,
        l - 1,
        1.12,
        1,
        32 * (n * 20 + i) + 8 * tone + Math.max(1, Math.min(7, Math.round(full + 1.2 * (hash(n * 7 + i) - 0.5))))
      ]);
    }
  };
  const shellA = extrude([[14, 0], ...steps(A1), [24, 10.25], ...steps(A2), [35.84, 20.6]], 0, 1),
    roofA = extrude(
      [
        [14.4, 21.7],
        [14.4, 22.25],
        [37, 20.9],
        [37, 20.3]
      ],
      0,
      1,
      true
    ),
    ribA = join([
      plate(
        [
          [
            [35.9, 0],
            [36.9, 0],
            [36.9, 20.4],
            [35.9, 20.4]
          ],
          [
            [37, 20.8],
            [37, 23.8],
            [33.5, 23.5],
            [14.6, 22.7],
            [14.6, 22.2]
          ]
        ],
        0.34
      ),
      bar([0.17, 20.4, 36], [0.17, 21.1, 27], 0.22, 0.34)
    ]),
    endA = plate(
      [
        ...flank(A1),
        ...flank(A2, 0),
        [
          [14, 0],
          [14.16, 0],
          [14.16, 2.5],
          [14, 2.5]
        ]
      ],
      0.3
    ),
    stands = [],
    roofs = [],
    ribs = [],
    ends = [];
  for (let j = 0; j < (MAIN[1] - MAIN[0]) / 60; j++) {
    const x = MAIN[0] + 60 * j,
      mid = 1 - Math.abs(x + 30 + 20) / 260;
    stands.push([x, 0, 0, 0, 60, 1, 1, K.step]);
    roofs.push([x, 0, 0, 0, 60, 1, 1, K.white]);
    for (let i = 0; i < 5; i++) ribs.push([x + 12 * i, 0, 0, 0, 1, 1, 1, K.white]);
    ends.push([x, 0, 0, 0, 1, 1, 1, K.stone]);
    seats(A1, x, 60, 4.6 + 2.6 * mid, j % 2 ? 0 : 1, j);
    seats(A2, x, 60, 3.6 + 3.2 * mid, j % 2 ? 2 : 0, j + 10);
    C.push(box(x + 30, 6.5, 23.98, 59, 2.4, 0.12, K.glass));
    for (const d of [15, 45]) C.push(box(x + d, 2.8, 17.6, 2.6, 2.4, 1.6, K.stone), box(x + d, 2.9, 16.78, 1.9, 2.1, 0.06, K.dark));
  }
  ribs.push([MAIN[1] - 0.34, 0, 0, 0, 1, 1, 1, K.white]);
  ends.push([MAIN[1] - 0.3, 0, 0, 0, 1, 1, 1, K.stone]);
  for (let x = MAIN[0] + 3; x < MAIN[1] - 2; x += 6) printed.push(banner(x, 1.86, 13.96, 5.2, 1.3, BRANDS[Math.abs(Math.floor(x / 18)) % 8], 1));
  for (let x = MAIN[0] + 4; x < MAIN[1] - 4; x += 8) screens.push(banner(x, 9.75, 23.94, 6.4, 0.8, BRANDS[Math.abs(Math.floor(x / 40) + 3) % 8], 1));
  for (let x = MAIN[0] + 10; x < MAIN[1]; x += 20) {
    flagged.push([x, 27, 34, 0, 2.6, 1.6, 1, (Math.abs(x) / 10) % 24]);
    C.push(box(x, 23.4, 34, 0.08, 5.3, 0.08, K.white));
  }
  G.add(many(shellA, post, stands), many(roofA, post, roofs), many(ribA, post, ribs), many(endA, post, ends));
  /* one tier below sails that hang from masts, twelve metres each */
  const sail = (s, y) =>
      curved(8, 6, (u, v) => {
        const e = s > 0 ? u : 1 - u;
        return [e * 12, y + 20.6 - 6.4 * v ** 0.85 - 1.5 * Math.sin(Math.PI * e) * (1 - 0.4 * v), 14.4 + 15.4 * v + 0.9 * Math.sin(Math.PI * e) * (1 - v)];
      }),
    shellB = extrude([[14, 0], ...steps(B), [28.1, 11.2]], 0, 1),
    ribB = join([
      bar([0, 0, 30], [0, 23.4, 27], 0.5),
      bar([0, 23.3, 27], [0, 20.6, 14.5], 0.1),
      bar([0, 23.3, 27], [0, 14.3, 29.9], 0.1),
      bar([0, 23.3, 27], [0, 0, 36], 0.12),
      bar([0, 14.2, 29.7], [0, 20.5, 14.6], 0.22)
    ]),
    endB = plate(
      [
        ...flank(B),
        [
          [14, 0],
          [14.16, 0],
          [14.16, 2.3],
          [14, 2.3]
        ]
      ],
      0.3
    ),
    sB = [],
    sails = [],
    rB = [],
    eB = [];
  SAILS.forEach(([a, b], n) => {
    sB.push([a, 0, 0, 0, b - a, 1, 1, K.step]);
    for (let x = a; x < b; x += 12) sails.push([x, 0, 0, 0, 1, 1, 1, K.cloth]);
    for (let x = a; x <= b; x += 12) rB.push([x, 0, 0, 0, 1, 1, 1, K.white]);
    eB.push([a, 0, 0, 0, 1, 1, 1, K.stone], [b - 0.3, 0, 0, 0, 1, 1, 1, K.stone]);
    for (let x = a, l = (b - a) / 3, i = 0; i < 3; i++, x += l) seats(B, x, l, n ? 6.2 : 5.2, n ? 1 : 3, 30 + 4 * n + i);
    for (let x = a + 3; x < b - 2; x += 6) printed.push(banner(x, 1.7, 13.96, 4.8, 1.2, BRANDS[(Math.floor(x / 24) + n) % 8], 1));
  });
  G.add(many(shellB, post, sB), many(join([sail(1, 0), sail(-1, -0.05)]), canvas, sails), many(ribB, post, rB), many(endB, post, eB));
  /* and those of scaffolding, open below */
  const shellC = extrude([[19.5, 1.5], ...steps(S)], 0, 1),
    ribC = join([
      ...[
        [19.6, 1.8],
        [23.2, 3.6],
        [26.8, 5.5],
        [30.6, 8.4]
      ].map(([z, y]) => bar([0, 0, z], [0, y, z], 0.07)),
      ...[
        [19.6, 0, 23.2, 3.5],
        [23.2, 0, 26.8, 5.4],
        [26.8, 0, 30.6, 7.2]
      ].map(([a, y, b, h]) => bar([0, y, a], [0, h, b], 0.05)),
      bar([0, 1.6, 19.6], [5, 0, 19.6], 0.05),
      bar([0, 7.3, 30.6], [5, 0, 30.6], 0.05),
      bar([0, 8.3, 30.6], [5, 8.3, 30.6], 0.06)
    ]),
    sC = [],
    rC = [];
  FRAMES.forEach(([a, b], n) => {
    sC.push([a, 0, 0, 0, b - a, 1, 1, K.step]);
    for (let x = a; x < b; x += 5) rC.push([x, 0, 0, 0, 1, 1, 1, K.steel]);
    for (let x = a, i = 0; x < b; x += 40, i++) seats(S, x, 40, n ? 4.4 : 5.4, n ? 1 : 0, 50 + 6 * n + i);
    for (let x = a + 2.5; x < b; x += 5) printed.push(banner(x, 2.2, 19.46, 4.6, 1.15, BRANDS[(Math.floor(x / 20) + 5) % 8], 1));
  });
  G.add(many(shellC, post, sC), many(ribC, post, rC));
  G.add(rows(card, cover));
}
