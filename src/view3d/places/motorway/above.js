/* What stands high: lamp posts, bridges, and frames with their signs */
import * as T from '../../../../three.js';
import { step, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { every, near as nearby } from '../../kit/placing.js';
import { boxG, join } from '../../kit/shapes.js';
import { NEAR } from '../../math.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { board, plates, screens } from '../../signs.js';
import { cell } from '../../textures.js';
import { ARMS, BOARDS, BRIDGES, FRAMES, POSTS, WALLS } from './plan.js';

export function above({ G, post, cube }) {
  /* lamp posts: a foot with a small door, a tapered pole, two arms that bend over, flat heads */
  const pole = new T.CylinderGeometry(0.055, 0.11, 11.3, 12, 1, true).translate(0, 5.65, 0),
    bend = [
      [0, 11.2],
      [0.25, 11.55],
      [0.8, 11.72],
      [2.45, 11.74]
    ],
    bow = s =>
      bend.slice(1).map(([z1, y1], i) => {
        const [z0, y0] = bend[i],
          l = Math.hypot(z1 - z0, y1 - y0);
        return new T.CylinderGeometry(0.04, 0.045, l, 8, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0) * s).translate(0, (y0 + y1) / 2, ((z0 + z1) / 2) * s);
      }),
    head = s => boxG(0.32, 0.07, 0.8, 0, 11.72, 2.75 * s);
  G.add(
    many(
      join([pole, ...bow(1), ...bow(-1), head(1), head(-1), boxG(0.34, 0.03, 0.34, 0, 0.015, 0), boxG(0.15, 0.42, 0.06, -0.02, 0.75, 0.085)]),
      post,
      nearby(POSTS.every, (i, x) => [x, 0.9, -10.9, 0, 1, 1, 1, 3], POSTS.first),
      { loop: NEAR }
    )
  );
  G.add(
    many(
      join([boxG(0.16, 11.5, 0.16, 0, 5.75, 0), boxG(0.09, 0.09, 5.4, 0, 11.7, 0)]),
      post,
      every(POSTS.every, (i, x) => [x, 0.9, -10.9, 0, 1, 1, 1, 3], POSTS.first),
      { from: NEAR / 2 }
    )
  ); // the same, seen from far away
  {
    const glass = many(
      boxG(0.24, 0.03, 0.56),
      mat(({ N }) => ({ color: vec3(0.4, 0.4, 0.38), gloss: 0.4, glow: Lamps.colour.mul(Mood.street).mul(step(N.y, 0.5)).mul(0.2) }), { inst: 1 }),
      every(
        POSTS.every,
        (i, x) => [
          [x, 12.57, -13.65, 0],
          [x, 12.57, -8.15, 0]
        ],
        POSTS.first
      )
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
  /* a bridge on five girders, and the frames that carry the signs. On the listener's side the bridge rests on the bank, not on columns: they would hide the passing vehicle from someone standing 30 m away */
  const frame = x => [
    [x, 0, 6.6, 0, 0.3, 8.3, 0.3, 0],
    [x, 0, -10.9, 0, 0.3, 8.3, 0.3, 0],
    [x, 0, 6.6, 0, 0.6, 0.25, 0.6, 5],
    ...[6.3, 8.1].flatMap(y => [-0.35, 0.35].map(d => [x + d, y, -2.15, 0, 0.09, 0.09, 17.6, 0])),
    ...Array.from({ length: 13 }, (_, i) => [x, 6.3, -10.6 + i * 1.42, 0, 0.8, 1.84, 0.05, 0]),
    [x - 0.5, 6.16, -2.6, 0, 0.5, 0.05, 13.4, 7]
  ];
  const bridge = x => [
    [x, 7.0, -2.5, 0, 10.2, 0.32, 78, 5],
    ...[-4.2, -2.1, 0, 2.1, 4.2].map(d => [x + d, 5.85, -2.5, 0, 0.55, 1.2, 78, 5]),
    ...[-5, 5].flatMap(d => [
      [x + d, 7.3, -2.5, 0, 0.22, 0.95, 78, 5],
      [x + d, 8.5, -2.5, 0, 0.06, 0.06, 78, 0],
      ...Array.from({ length: 40 }, (_, i) => [x + d, 8.2, -40 + i * 1.95, 0, 0.05, 0.34, 0.05, 0])
    ]),
    [x, 2, 33.5, 0, 10.4, 4.1, 3, 5],
    ...[-10.9, -28.2].flatMap(z => [
      [x - 3.2, 0, z, 0, 1.0, 5.3, 1.0, 5],
      [x + 3.2, 0, z, 0, 1.0, 5.3, 1.0, 5],
      [x, 5.05, z, 0, 9.4, 0.8, 1.4, 5]
    ])
  ];
  const arm = x => [
      [x, 0, -10.9, 0, 0.22, 8.0, 0.22, 0],
      [x, 7.5, -8.7, 0, 0.16, 0.16, 4.4, 0],
      [x, 6.4, -8.7, 0, 0.16, 0.16, 4.4, 0]
    ],
    fence = WALLS.flatMap(([a, b]) =>
      Array.from({ length: (b - a) / 4 + 1 }, (_, i) => [
        [a + 4 * i, 0.3, -27.6, 0, 0.16, 4.4, 0.16, 0],
        ...(a + 4 * i < b ? [[a + 4 * i + 2, 0.3, -27.6, 0, 3.86, 4.2, 0.08, 6]] : [])
      ]).flat()
    );
  G.add(
    many(cube, post, [
      ...BRIDGES.flatMap(bridge),
      ...[...FRAMES.map(q => q[0]), ...BOARDS].flatMap(frame),
      ...ARMS.flatMap(q => arm(q[0])),
      ...BOARDS.map(x => [x + 0.1, 6.42, -3.65, 0, 0.5, 1.6, 6.5, 7]),
      ...fence
    ])
  );
  /* what they say is in textures.js. kind + the number of a sign; the lit one is made of lamps */
  const plate = plates(),
    flat = new T.PlaneGeometry(1, 1);
  G.add(
    many(flat, plate, [
      ...FRAMES.flatMap(([x, ...n]) => n.map((q, i) => board(x - 0.55, 7.25, 0.15 - 3.8 * (2 - i), 3.5, q))),
      ...ARMS.map(([x, n]) => board(x - 0.15, 6.95, -7.6, 3.9, n)),
      ...BRIDGES.flatMap((x, i) => [
        board(x - 5.14, 7.75, -1.8, 4.2, ['air', 'mid', 'bridge'][i]),
        board(x - 5.14, 7.75, -7.3, 4.2, ['loop', 'down', 'air'][i])
      ])
    ])
  );
  G.add(
    many(
      new T.CircleGeometry(0.5, 32),
      plate,
      every(200, (i, x) => [[x - 0.02, 2.35, -10.9, -Math.PI / 2, 0.9, 0.9, 1, cell('speed')]], 95)
    ),
    many(
      flat,
      screens(),
      BOARDS.map(x => [x - 0.2, 7.22, -3.65, -Math.PI / 2, 6.2, 1.5, 1, cell('slow')])
    ),
    many(
      cube,
      post,
      every(200, (i, x) => [x + 0.04, 0.95, -10.9, 0, 0.05, 1.8, 0.05, 0], 95)
    )
  );
}
