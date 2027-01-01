/* The parapets, pipes and ducts along the bridge, and its lamps */
import * as T from '../../../../three.js';
import { abs, mix, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { every, near as nearby } from '../../kit/placing.js';
import { boxG, extrude, join, rod } from '../../kit/shapes.js';
import { NEAR } from '../../math.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { many, solid } from '../../render/matter/placing.js';
import { L, LAMP, MID, R, RIM, facets, mid0, other } from './plan.js';

export function parapets({ G, X, HALF, post, cube }) {
  /* the parapets: three rails of steel on posts, open between them, so that one sees the sea. All four edges of the road have one */
  const box = (z0, z1, y0, y1, c = 0.02) => [
      [z0, y1 - c],
      [z0 + c, y1],
      [z1 - c, y1],
      [z1, y1 - c],
      [z1, y0 + c],
      [z1 - c, y0],
      [z0 + c, y0],
      [z0, y0 + c]
    ],
    EDGES = [
      [R, 1],
      [L, -1],
      [HALF, 1],
      [other(R), -1]
    ];
  const pipe = mat(
    ({ W, wx }) => {
      const a = spots(vec2(wx, W.y.add(W.z.mul(0.7))), 0.13, 1.9),
        al = mix(vec3(0.42, 0.435, 0.42), vec3(0.33, 0.335, 0.33), step(R + 0.6, W.z).add(step(W.z, other(R + 0.6))))
          .mul(a.g.mul(0.36).add(0.74))
          .mul(
            smoothstep(0.16, 0.15, abs(mid0(wx, 8, 1)))
              .mul(0.16)
              .oneMinus()
          )
          .mul(
            smoothstep(0.012, 0.004, abs(abs(mid0(wx, 8, 1)).sub(0.155)))
              .mul(0.6)
              .oneMinus()
          );
      return { color: al, gloss: 0.45, glow: aglow(al, W, 0).mul(0.35) };
    },
    { casts: 1 }
  );
  G.add(
    solid(
      join([
        ...EDGES.flatMap(([z, s]) =>
          [0.56, 0.86, 1.16].map(y => extrude(s > 0 ? box(z + 0.06, z + 0.16, y - 0.06, y + 0.06) : box(z - 0.16, z - 0.06, y - 0.06, y + 0.06), -X, X, true))
        ),
        ...[0.42, 0.78, 1.12].flatMap(y => [RIM - 0.22, other(RIM - 0.22)].map(z => rod(z, y, y > 1 ? 0.026 : 0.014, X, 5)))
      ]),
      pipe
    )
  );
  {
    const up = (x0, z0, x1, z1, h, way) => [[x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, h, z0], way],
      lid = (x, z0, z1, y) => [
        [-x, y, z0],
        [x, y, z0],
        [x, y, z1],
        [-x, y, z1],
        [0, 1, 0]
      ],
      beam = (z0, z1, h) => [
        up(-0.06, z0, 0.06, z0, h, [0, 0, -1]),
        up(-0.06, z1, 0.06, z1, h, [0, 0, 1]),
        up(-0.06, z0, -0.06, z1, h, [-1, 0, 0]),
        up(0.06, z0, 0.06, z1, h, [1, 0, 0]),
        lid(0.06, z0, z1, h)
      ],
      stem = facets([
        ...beam(0.16, 0.175, 0.98),
        ...beam(0.325, 0.34, 0.92),
        up(-0.006, 0.175, -0.006, 0.325, 0.9, [-1, 0, 0]),
        up(0.006, 0.175, 0.006, 0.325, 0.9, [1, 0, 0]),
        lid(0.12, 0.08, 0.38, 0.02),
        up(-0.12, 0.08, 0.12, 0.08, 0.02, [0, 0, -1]),
        up(-0.12, 0.08, -0.12, 0.38, 0.02, [-1, 0, 0])
      ]),
      bolts = join([
        stem,
        ...[-1, 1].flatMap(x => [-1, 1].map(z => new T.PlaneGeometry(0.036, 0.036).rotateX(-Math.PI / 2).translate(x * 0.09, 0.045, 0.23 + z * 0.115)))
      ]);
    G.add(
      many(
        bolts,
        post,
        nearby(2, (i, x) => [
          [x, 0.22, R, 0, 1, 1, 1, 2],
          [x, 0.22, L, Math.PI, 1, 1, 1, 2]
        ]),
        { loop: NEAR }
      )
    );
  }
  G.add(
    many(
      cube,
      post,
      [
        ...nearby(2, (i, x) => [
          [x, 0.22, HALF + 0.25, 0, 0.12, 0.97, 0.18, 2],
          [x, 0.22, other(R) - 0.25, 0, 0.12, 0.97, 0.18, 2]
        ]),
        ...nearby(2.5, (i, x) => [
          [x, 0, RIM - 0.22, 0, 0.045, 1.12, 0.045, 0],
          [x, 0, other(RIM - 0.22), 0, 0.045, 1.12, 0.045, 0]
        ]),
        ...nearby(20, (i, x) => [
          [x + 1, 1.24, R + 0.11, 0, 0.03, 0.12, 0.09, 4],
          [x + 1, 1.24, L - 0.11, 0, 0.03, 0.12, 0.09, 4]
        ]),
        /* in the gap: beams across it, and boxes on the way beside the road */
        ...nearby(5, (i, x) => [x + 1.3, -0.3, MID, 0, 0.14, 0.22, HALF - L - 0.8, 0]),
        ...nearby(
          100,
          (i, x) => [
            [x, 0.02, R + 0.72, 0, 0.62, 0.95, 0.34, 8],
            [x + 0.9, 0.02, R + 0.7, 0, 0.36, 0.6, 0.28, 8]
          ],
          44
        ),
        [36, 0.0, R + 0.72, 0, 0.55, 1.72, 0.36, 7]
      ],
      { loop: NEAR }
    )
  );
  /* two pipes and a duct for cables, in the gap */
  G.add(
    solid(join([rod(MID - 0.62, -0.12, 0.11, X, 8), rod(MID - 0.3, -0.15, 0.08, X, 7), extrude(box(MID + 0.34, MID + 0.72, -0.24, -0.06), -X, X, true)]), pipe)
  );

  /* lamps, two to a post, in the middle of the bridge */
  const lampAt = every(LAMP.every, (i, x) => [x, 0, 0], LAMP.first);
  {
    const arc = [
        [0, 0],
        [0, 8.6],
        [0.12, 9.7],
        [0.55, 10.7],
        [1.25, 11.25],
        [2.45, 11.45]
      ],
      tube = (l, r0, r1) =>
        l.slice(1).map(([z1, y1], i) => {
          const [z0, y0] = l[i],
            n = Math.hypot(z1 - z0, y1 - y0),
            r = q => r0 + ((r1 - r0) * q) / (l.length - 1);
          return new T.CylinderGeometry(r(i + 1), r(i), n + 0.02, 6, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2);
        }),
      arm = tube(arc.slice(1), 0.075, 0.045),
      head = boxG(0.34, 0.09, 0.8, 0, 11.46, 2.72);
    const one = join([...arm, head]),
      two = one.clone().rotateY(Math.PI);
    G.add(
      many(
        join([...tube(arc.slice(0, 2), 0.125, 0.08), one, two, boxG(0.46, 0.05, 0.46, 0, 0.02, 0), boxG(0.05, 1.4, 0.13, 0.0, 1.2, 0.12)]),
        post,
        lampAt.map(([x]) => [x, -0.05, MID, 0, 1, 1, 1, 3])
      ),
      many(
        cube,
        post,
        lampAt.map(([x]) => [x, -0.32, MID, 0, 0.7, 0.3, HALF - L - 0.8, 0])
      )
    );
  }
  {
    const glass = many(
      boxG(0.28, 0.07, 0.66),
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
      lampAt.flatMap(([x]) => [-1, 1].map(s => [x, LAMP.high - 0.01, MID + s * 2.72, 0]))
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
}
