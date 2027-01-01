/* What stands on the barriers and across the road: pipes, frames for the signs, piers of the decks above, lamp posts */
import * as T from '../../../../three.js';
import { mod, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { every, near as nearby } from '../../kit/placing.js';
import { boxG, join, rod } from '../../kit/shapes.js';
import { LOOP, NEAR, round } from '../../math.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { many, solid } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { ABOVE, ARMS, BESIDE, BOARD, CROSS, FRAMES, L, LAMP, R, RAILS, STREET, WALLS, covered, edge } from './plan.js';

export function beside({ G, X, post, cube }) {
  /* on the barrier on the left two steel pipes on posts; on the right only far away from the lay-bys */
  const pipe = mat(
    ({ W, wx }) => {
      const al = vec3(0.33, 0.335, 0.33)
        .mul(spots(vec2(wx, W.y), 0.13, 1.9).g.mul(0.4).add(0.72))
        .mul(band(mod(wx, 8), 4, 0.03).mul(0.5).oneMinus());
      return { color: al, gloss: 0.5, glow: aglow(al, W, STREET) };
    },
    { kind: 'steel', casts: 1 }
  );
  G.add(solid(join([rod(L - 0.14, 1.12, 0.05, X, 7), rod(L - 0.14, 1.36, 0.05, X, 7)]), pipe));
  const spread = (list, d, f) => list.flatMap(([a, b]) => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => f(a + d * i, a + d * i < b)).flat());
  const rails = Array.from({ length: LOOP / 600 }, (_, i) => RAILS.map(x => 600 * i + x)); // no wall against the noise on this side: it would have to throw a shade on road and vehicle
  const fence = (x, more) => [[x, 0.9, L - 0.14, 0, 0.14, 2.15, 0.16, 0], ...(more ? [[x + 2, 0.92, L - 0.16, 0, 3.88, 2.06, 0.1, 5]] : [])];
  /* signs: a frame right across the road, arms from one side, and one of lamps that hangs from the deck above */
  const frame = x => [
    ...[3.62, -6.55].map(z => [x, -1.2, z, 0, 0.32, 8.9, 0.32, 0]),
    ...[5.5, 7.4].flatMap(y => [-0.3, 0.3].map(d => [x + d, y, -1.46, 0, 0.1, 0.1, 10.2, 0])),
    ...Array.from({ length: 9 }, (_, i) => [x, 5.5, -6.2 + i * 1.19, 0, 0.06, 2, 0.06, 0]),
    [x - 0.42, 5.3, -1.5, 0, 0.5, 0.05, 7.4, 6]
  ];
  const arm = ([x, , s]) => {
    const z = s > 0 ? 3.62 : -6.55,
      to = s > 0 ? -2.3 : -2.4;
    return [[x, -1.2, z, 0, 0.3, 8.7, 0.3, 0], ...[5.75, 7.15].map(y => [x, y, (z + to) / 2, 0, 0.16, 0.16, Math.abs(z - to), 0])];
  };
  const lampAt = every(LAMP.every, (i, x) => [x, 0, 0], LAMP.first),
    hung = lampAt.filter(q => covered(q[0])),
    stand = lampAt.filter(q => !covered(q[0]));
  /* piers of the deck beside the road, one under each of its joints: round columns with a beam on top; and those of the decks across */
  const piers = [];
  for (let x = ABOVE[0] + 20; x < ABOVE[1] + LOOP; x += 40) piers.push(x % LOOP);
  const beams = [
    ...piers.flatMap(x => [
      [x, 5.0, BESIDE, 0, 2.0, 1.55, 6.4, 2],
      [x, 6.5, BESIDE - 1.7, 0, 0.8, 0.42, 0.8, 6],
      [x, 6.5, BESIDE + 1.7, 0, 0.8, 0.42, 0.8, 6],
      [x, -13, BESIDE, 0, 2.9, 1.4, 2.9, 1]
    ]),
    ...CROSS.flatMap(([x, y]) =>
      [12.6, -20.5].flatMap(z => [
        [x, 5.0 + y, z, 0, 6.4, 1.55, 2.0, 2],
        [x, STREET, z, 0, 2.9, 1.4, 2.9, 1]
      ])
    )
  ];
  G.add(
    many(cube, post, [
      ...spread(WALLS, 4, fence),
      ...FRAMES.flatMap(q => frame(q[0])),
      ...ARMS.flatMap(arm),
      ...beams,
      ...hung.flatMap(([x]) => [[x, 8.32, LAMP.at, 0, 0.74, 0.12, 0.42, 3], ...[-0.25, 0.25].map(d => [x + d, 8.4, LAMP.at, 0, 0.04, 0.75, 0.04, 0])]),
      [BOARD, 7.98, -1.9, 0, 0.16, 0.16, 4.4, 0],
      [BOARD, 6.55, -1.6, 0, 0.4, 1.4, 4.7, 6]
    ])
  );
  G.add(
    many(
      cube,
      post,
      [
        ...nearby(2.5, (i, x) => [x, 0.9, L - 0.14, 0, 0.07, 0.5, 0.05, 0]),
        ...nearby(10, (i, x) => [
          [x, 0.9, L - 0.05, 0, 0.02, 0.16, 0.1, 4],
          ...(Math.abs(round(600)(x)) > 232 ? [] : [[x, 0.9, edge(round(600)(x)) + 0.14, 0, 0.02, 0.16, 0.1, 4]])
        ]),
        ...nearby(100, (i, x) => [[x, 0.08, L + 0.04, 0, 0.55, 0.45, 0.08, 8]], 45),
        [38, 0, 5.72, 0, 0.62, 1.55, 0.32, 9]
      ],
      { loop: NEAR }
    )
  );
  /* the pipe on the right, and columns, tanks: whatever is round */
  const tube = new T.CylinderGeometry(0.5, 0.5, 1, 11).translate(0, 0.5, 0),
    pole = new T.CylinderGeometry(0.045, 0.045, 1, 6, 1, true).rotateZ(-Math.PI / 2).translate(0.5, 0, 0);
  G.add(
    many(
      pole,
      post,
      spread(rails, 20, (x, more) => (more ? [1.12, 1.36].map(y => [x, y, R + 0.14, 0, 20, 1, 1, 0]) : []))
    )
  );
  /* lamp posts on the barrier, bent over the road in an arc */
  {
    const l = [
        [0, 0],
        [0, 5.3],
        [0.1, 6.1],
        [0.4, 6.85],
        [0.95, 7.35],
        [1.95, 7.52]
      ],
      g = l.slice(1).map(([z1, y1], i) => {
        const [z0, y0] = l[i],
          n = Math.hypot(z1 - z0, y1 - y0),
          r = q => 0.085 - q * 0.011;
        return new T.CylinderGeometry(r(i + 1), r(i), n + 0.02, 7, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
      });
    G.add(
      many(
        join([...g, boxG(0.3, 0.1, 0.86, 0, 7.5, 2.05), boxG(0.32, 0.04, 0.32, 0, 0.02, 0), boxG(0.14, 0.5, 0.05, 0, 0.9, 0.09)]),
        post,
        stand.map(([x]) => [x, 0.9, L - 0.14, 0, 1, 1, 1, 3])
      )
    );
  }
  {
    const glass = many(
      boxG(0.6, 0.03, 0.3),
      mat(
        ({ N }) => ({
          color: vec3(0.4, 0.4, 0.38),
          gloss: 0.4,
          glow: Lamps.colour
            .mul(smoothstep(0, 30, Mood.street))
            .mul(step(N.y, 0.5))
            .mul(26)
        }),
        { inst: 1 }
      ),
      lampAt.map(([x]) => [x, LAMP.high, LAMP.at, 0])
    );
    glass.userData.lamp = true;
    G.add(glass);
  }

  return { piers, tube };
}
