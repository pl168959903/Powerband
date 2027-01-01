/* What keeps vehicles on the track: walls with their fence, rails of steel, stacks of tyres */
import { every, near } from '../../kit/placing.js';
import { boxG, extrude, join } from '../../kit/shapes.js';
import { LOOP, NEAR, round } from '../../math.js';
import { many } from '../../render/matter/placing.js';
import { LINK, PITWALL, WALL } from './plan.js';
import { bar } from './shapes.js';
import { K } from './stuff.js';

export function edges({ G, post, C, O, along }) {
  /* the wall on the right with its fence, open where photographers stand; and the pit wall */
  const wall = extrude(
      [
        [0, 0],
        [0.03, 1],
        [0.32, 1],
        [0.32, 0]
      ],
      0,
      1
    ),
    HOLE = 4,
    right = every(20, (i, x) => [x, 0, WALL, 0, 20, 1, 1, K.stone]),
    wires = [];
  for (let i = 0; i < 5; i++)
    wires.push(
      ...along(
        [
          [600 * i + HOLE, 0],
          [600 * i + 600 - HOLE, 0]
        ],
        60,
        (x, z, a, l) => [x, 1, WALL + 0.16, 0, l, 2.9, 1, 0]
      )
    );
  const pw = along(
    [
      [-400, 0],
      [400, 0]
    ],
    20,
    (x, z, a, l) => [x + l, 0, PITWALL, Math.PI, l, 1.1, 1, K.white]
  );
  wires.push(
    ...along(
      [
        [-396, 0],
        [396, 0]
      ],
      44,
      (x, z, a, l) => [x + l, 1.1, PITWALL - 0.16, Math.PI, l, 1.35, 0.35, 0]
    )
  );
  G.add(many(wall, post, [...right, ...pw]));
  const stake = join([boxG(0.1, 2.3, 0.14, 0, 1.15, 0), bar([0, 2.27, 0], [0, 2.92, -0.62], 0.08, 0.1), boxG(0.22, 0.5, 0.04, 0, -0.3, -0.13)]);
  G.add(
    many(
      stake,
      post,
      near(4, (i, x) => (Math.abs(round(NEAR)(x)) < HOLE - 0.1 ? null : [x, 1, WALL + 0.22, 0, 1, 1, 1, K.steel])),
      { loop: NEAR }
    ),
    many(
      stake,
      post,
      every(6, (i, x) => (Math.abs(round(LOOP)(x)) > 397 ? null : [x, 1.1, PITWALL - 0.22, Math.PI, 0.8, 0.46, 0.35, K.steel]))
    )
  );

  /* rails of steel, three on top of each other: along the pit lane's way out and in, the left of the track, and around the road that leaves */
  const W = [
      [0, 0],
      [0.06, 0.05],
      [0.06, 0.1],
      [0.012, 0.14],
      [0.012, 0.18],
      [0.06, 0.22],
      [0.06, 0.27],
      [0, 0.32]
    ],
    beam = join([0.16, 0.52, 0.88].map(y => extrude(W.map(([z, h]) => [z, y + h]).reverse(), 0, 1))),
    ring = (r, a, b) =>
      Array.from({ length: 9 }, (_, i) => {
        const q = ((a + ((b - a) * i) / 8) * Math.PI) / 180;
        return [LINK - 100 + r * Math.sin(q), -73 + r * Math.cos(q)];
      }),
    flip = (l, m) => l.map(([x, z]) => [2 * m - x, z]).reverse();
  const out = [
      [152, -24.6],
      [440, -24.6],
      [500, -21.8],
      [560, -15.6],
      [620, -12.7],
      [660, -12.4]
    ],
    inner = [[660, -12.4], ...ring(60.6, 0, 90), [1620.6, -190]],
    isle = ring(79.5, 42, 90),
    front = [isle[0], [2 * LINK - isle[0][0], isle[0][1]]],
    RAILS = [out, inner, [...isle].reverse(), front, flip(isle, LINK).reverse(), flip(inner.slice(1), LINK), flip(out, 0)];
  /* the last ends where the way into the pits begins */
  RAILS[5] = [...RAILS[5], [LOOP - 660, -12.4]];
  const rail = [],
    leg = [];
  for (const l of RAILS) {
    rail.push(...along(l, 40, (x, z, a, d) => [x, 0, z, a, d, 1, 1, K.steel]));
    leg.push(...along(l, 5, (x, z, a) => [x, 0, z - 0.06, a, 0.1, 1.2, 0.12, K.steel]));
  }
  G.add(many(beam, post, rail));
  C.push(...leg.filter(q => q[2] > -80));
  /* tyres before the rails where somebody might hit them, wrapped in red and white, and the wall there */
  const tyres = (l, n, k = 0) =>
    along(l, 0.66, (x, z, a) =>
      Array.from({ length: n }, (_, j) => [x + Math.sin(a) * j * 0.64, 0, z + Math.cos(a) * j * 0.64, 0, 0.64, 1.14, 0.64, K.tyre])
    ).flat();
  O.push(
    ...tyres(
      front.map(([x, z]) => [x, z + 0.45]),
      2
    ),
    ...tyres(
      [
        [isle[1][0] - 1, isle[1][1] + 1],
        [isle[0][0] - 0.5, isle[0][1] + 0.5]
      ],
      1
    )
  );
  C.push(...along(front, 3, (x, z, a, l) => [x + l / 2, 0.1, z + 1.46, 0, l - 0.02, 0.92, 0.05, Math.floor(x / 3) % 2 ? K.red : K.white]));

  return { wires };
}
