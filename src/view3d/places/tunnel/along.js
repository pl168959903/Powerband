/* What runs along: hand rails, trays with cables, the rails that the lamps hang from */
import * as T from '../../../../three.js';
import { mod, smoothstep, vec2, vec3 } from '../../../../three.js';
import { every, near } from '../../kit/placing.js';
import { extrude, rod, rods } from '../../kit/shapes.js';
import { NEAR } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { many, solid } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { C } from './plan.js';

export function rails({ G, X }) {
  /* what runs along: hand rails, the trays under the vault with their cables, and the rails that the lamps hang from */
  const dull = mat(
      ({ W, wx }) => ({
        color: vec3(0.3, 0.3, 0.29)
          .mul(
            noise(vec2(wx.mul(0.1), W.y))
              .g.mul(0.4)
              .add(0.7)
          )
          .mul(band(mod(wx, 3), 1.5, 0.02).mul(0.5).oneMinus()),
        gloss: 0.35
      }),
      { side: T.DoubleSide }
    ),
    black = mat(({ N }) => ({ color: vec3(0.022, 0.022, 0.024), gloss: 0.35, open: smoothstep(0.2, -0.6, N.y).mul(-0.5).add(1) }));
  const tray = (z, s, y) =>
    [
      [-0.16, 0.09],
      [-0.16, 0],
      [0.16, 0],
      [0.16, 0.09]
    ].map(([a, b]) => [z + a * s, y + b]);
  for (const s of [1, -1]) {
    G.add(solid(rod(C + s * 5.45, 1.85, 0.025, X), dull), solid(rod(C + s * 5.45, 1.45, 0.02, X), dull));
    for (const [y, n] of [
      [4.05, 3],
      [4.45, 2]
    ]) {
      G.add(solid(extrude(tray(C + s * (y > 4.2 ? 4.92 : 5.12), s, y), -X, X), dull));
      G.add(
        solid(
          rods(n, i => [C + s * (y > 4.2 ? 4.92 : 5.12) + (i - (n - 1) / 2) * 0.085, y + 0.045, 0.03], X),
          black
        )
      );
    }
    G.add(
      solid(
        extrude(
          [
            [-0.07, 0.06],
            [-0.07, 0],
            [0.07, 0],
            [0.07, 0.06]
          ].map(([a, b]) => [C + s * 2.7 + a, 5.52 + b]),
          -X,
          X
        ),
        dull
      )
    );
  }
}

export function hangers({ G, cube, iron }) {
  /* kind 0 brackets and hangers, 1 the housings of the lamps, 2 black */
  const hold = [];
  for (const s of [1, -1])
    hold.push(
      ...near(5, (i, x) => [x, 6.0, C + s * 2.7, 0, 0.03, 0.96, 0.03, 0], 2.5),
      ...near(
        10,
        (i, x) => [
          [x, 5.45, C + s * 2.7, 0, 1.52, 0.1, 0.36, 1],
          [x - 0.62, 5.5, C + s * 2.7, 0, 0.05, 0.06, 0.4, 0],
          [x + 0.62, 5.5, C + s * 2.7, 0, 0.05, 0.06, 0.4, 0]
        ],
        5
      )
    );
  G.add(
    many(cube, iron, hold, { loop: NEAR }),
    many(
      cube,
      iron,
      every(
        2,
        (i, x) =>
          [1, -1].flatMap(s => [
            [x, 1.65, C + s * 5.5, 0, 0.03, 0.46, 0.09, 0],
            [x, 4.02, C + s * 5.27, 0, 0.035, 0.035, 0.62, 0],
            [x, 4.42, C + s * 5.08, 0, 0.035, 0.035, 0.66, 0]
          ]),
        0,
        200
      ),
      { loop: 200 }
    )
  ); // the smallest ones are a pixel wide 100 m away
}
