/* What goes across the track and stands beside it to be read: gates, footbridges, posts of the marshals, boards, walls of lamps */
import * as T from '../../../../three.js';
import { floor, fract, length, mix, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { boxG, join } from '../../kit/shapes.js';
import { hash, round } from '../../math.js';
import { mover } from '../../render/inputs/movers.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { one } from './people.js';
import { BRIDGES, GATE, GATES, PITWALL, POSTS, WALL } from './plan.js';
import { bar } from './shapes.js';
import { K } from './stuff.js';
import { BRANDS } from './teams.js';
import { banner, facing, said } from './words.js';

export function gates({ G, screens, printed, persons, post, box, C }) {
  /* ---------- across the road, and beside it ---------- */
  /* a frame of steel tubes: both feet behind the walls */
  const Z0 = -13.6,
    Z1 = 10.6,
    girder = (() => {
      const l = [],
        n = 14,
        d = (Z1 - Z0) / n;
      for (const x of [-0.45, 0.45]) {
        for (const y of [6.7, 8.3]) l.push(bar([x, y, Z0], [x, y, Z1], 0.13));
        for (let i = 0; i < n; i++) l.push(bar([x, i % 2 ? 8.3 : 6.7, Z0 + d * i], [x, i % 2 ? 6.7 : 8.3, Z0 + d * (i + 1)], 0.07));
      }
      for (let i = 0; i <= n; i += 2) for (const y of [6.7, 8.3]) l.push(bar([-0.45, y, Z0 + d * i], [0.45, y, Z0 + d * i], 0.07));
      return join(l);
    })();
  const leg0 = join([
    ...[-0.45, 0.45].map(x => bar([x, 0, 0], [x, 8.3, 0], 0.2)),
    ...Array.from({ length: 6 }, (_, i) => bar([-0.45, i * 1.1, 0], [0.45, i * 1.1 + 1.1, 0], 0.06)),
    boxG(1.5, 0.5, 1.0, 0, 0.25, 0)
  ]);
  G.add(
    many(
      girder,
      post,
      [GATE, ...GATES].map(x => [x, 0, 0, 0, 1, 1, 1, K.steel])
    ),
    many(
      leg0,
      post,
      [GATE, ...GATES].flatMap(x => [Z0, Z1].map(z => [x, 0, z, 0, 1, 1, 1, K.steel]))
    )
  );
  printed.push(
    facing(GATE - 0.56, 7.75, -1.5, 16, 2.0, 'start'),
    ...GATES.flatMap((x, i) => [facing(x - 0.56, 7.6, -5.4, 7.6, 1.9, BRANDS[i * 3 + 1]), facing(x - 0.56, 7.6, 2.4, 7.6, 1.9, BRANDS[i * 3 + 1])]),
    [GATE + 0.56, 7.6, -1.5, Math.PI / 2, 16, 2, 1, said('ring')]
  );
  /* the lights of the start: red as long as the vehicle stands */
  C.push(...[-2, -1, 0, 1, 2].map(i => box(GATE - 0.55, 5.25, i * 1.35 - 3, 0.28, 1.45, 0.95, K.dark)));
  G.add(
    many(
      new T.PlaneGeometry(1, 1),
      mat(
        ({ uv }) => {
          const q = vec2(uv.x.mul(2), uv.y.mul(3)),
            i = floor(q),
            r = length(fract(q).sub(0.5)),
            on = step(i.y, 1.5).mul(smoothstep(1.2, 0.3, mover(0).speed));
          return { glow: mix(vec3(0.012, 0.012, 0.013), vec3(1, 0.035, 0.02).mul(on.mul(5).add(0.06)).add(0.004), smoothstep(0.36, 0.3, r)) };
        },
        { inst: 1, kind: 'light' }
      ),
      [-2, -1, 0, 1, 2].map(i => [GATE - 0.7, 5.975, i * 1.35 - 3, -Math.PI / 2, 0.86, 1.36, 1, 0])
    )
  );
  /* footbridges, with stairs at both ends; what they carry can be read from the road */
  for (const [i, x] of BRIDGES.entries()) {
    C.push(
      box(x, 6.0, 1, 8.6, 0.55, 58, K.stone),
      ...[-4.2, 4.2].flatMap(d => [box(x + d, 6.5, 1, 0.14, 1.9, 58, K.white), box(x + d, 9.0, 1, 0.12, 0.12, 58, K.steel)]),
      box(x, 9.3, 1, 9.0, 0.22, 58.6, K.white),
      ...Array.from({ length: 11 }, (_, j) => [-4.2, 4.2].map(d => box(x + d, 8.4, -27 + 5.6 * j, 0.1, 1.0, 0.1, K.steel))).flat(),
      ...[-15.4, 11.2].map(z => box(x, 0, z, 5, 6, 0.9, K.stone)),
      ...[-28.5, 30.5].flatMap(z => [box(x, 0, z, 8.6, 6, 1.2, K.stone), box(x - 7, 0, z, 5.6, 4.4, 2.4, K.stone), box(x - 11, 0, z, 3.6, 2.4, 2.4, K.stone)])
    );
    for (const z of [-4, 6.5, -14.5])
      printed.push(facing(x - 4.3, 7.46, z, 10, 1.85, z === -4 ? 'welcome' : BRANDS[i * 2 + 4]), [
        x + 4.3,
        7.46,
        z,
        Math.PI / 2,
        10,
        1.85,
        1,
        said(BRANDS[i * 2 + 5])
      ]);
    persons.push(...Array.from({ length: 12 }, (_, j) => one(x - 3.4 + 6.8 * hash(j), 7.3, -10 + 24 * hash(j + 40 * i + 0.5), 'visitor', 700 + j + 20 * i)));
  }
  /* how far it is to where one has to brake; posts of the marshals with their lit panel; boards on the walls */
  for (const [n, x] of [
    ['b150', 1410],
    ['b100', 1460],
    ['b50', 1510]
  ]) {
    printed.push(facing(x, 1.95, 9.12, 1.15, 1.53, n));
    C.push(box(x + 0.05, 1, 9.12, 0.06, 1.7, 0.06, K.steel));
  }
  for (const [i, x] of POSTS.entries()) {
    C.push(
      box(x, 0, 10.9, 3.0, 1.0, 1.9, K.orange),
      box(x, 3.2, 10.9, 3.4, 0.12, 2.3, K.white),
      ...[-1.4, 1.4].flatMap(d => [10.05, 11.75].map(z => box(x + d, 1, z, 0.07, 2.2, 0.07, K.steel))),
      box(x - 2.05, 1, 9.75, 0.14, 1.55, 0.14, K.steel),
      box(x - 2.0, 2.5, 9.75, 0.16, 1.2, 1.2, K.dark)
    );
    screens.push(facing(x - 2.09, 3.1, 9.75, 1.08, 1.08, 'clear'));
    persons.push(one(x - 0.7, 1, 10.7, 'marshal', i * 3), one(x + 0.6, 1, 10.9, 'marshal', i * 3 + 1), one(x + 3, 0, 10.6, 'marshal', i * 3 + 2));
  }
  for (const [a, b, n] of [
    [-258, 418, 0],
    [862, 1096, 3],
    [1400, 1590, 5],
    [1650, 1950, 1],
    [2224, 2416, 6]
  ])
    for (let x = a, i = 0; x < b; x += 3.75, i++)
      if (Math.abs(round(600)(x)) > 5) printed.push(banner(x + 1.875, 0.5, WALL - 0.012, 3.6, 0.9, BRANDS[(Math.floor(i / 6) + n) % 8], 1));
  for (let x = -396; x < 396; x += 7.5) printed.push(banner(x + 3.75, 0.62, PITWALL + 0.012, 3.2, 0.8, BRANDS[Math.abs(Math.floor(x / 60) + 2) % 8], -1));
  for (const [a, b, n] of [
    [700, 820, 2],
    [1080, 1200, 4],
    [1320, 1500, 0],
    [1800, 1890, 6],
    [2010, 2060, 7],
    [2150, 2300, 3]
  ])
    for (let x = a, i = 0; x < b; x += 10.4, i++) {
      printed.push(banner(x + 5, 1.35, -14.8, 9.6, 2.4, BRANDS[(Math.floor(i / 3) + n) % 8], -1));
      C.push(box(x + 1, 0, -14.95, 0.1, 2.5, 0.1, K.steel), box(x + 9, 0, -14.95, 0.1, 2.5, 0.1, K.steel));
    }
  /* walls of lamps: a high one beside the way out of the pits, wide ones opposite the stands */
  C.push(box(196.3, 0, -30, 1.0, 22.6, 4.4, K.dark));
  screens.push(facing(195.7, 13, -30, 4.0, 18.6, 'pylon'));
  for (const [x, z, n] of [
    [200, 18.5, 'lap'],
    [760, 19, 'order'],
    [1376, 20, 'lap'],
    [2190, -21, 'order'],
    [2430, 21, 'lap']
  ]) {
    screens.push(facing(x - 0.45, 7.9, z, 11, 5.5, n));
    C.push(box(x, 5.0, z, 0.8, 5.9, 11.4, K.dark), ...[-4, 4].map(d => box(x + 0.2, 0, z + d, 0.35, 5.2, 0.35, K.steel)));
  }
  printed.push(facing(405, 2.4, -13.4, 3.2, 0.8, 'exit'));
  C.push(box(405.1, 0, -13.4, 0.08, 2.9, 0.08, K.steel));
}
