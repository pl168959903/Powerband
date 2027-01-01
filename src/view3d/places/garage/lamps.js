/* Lamps, doors to the stairs with light behind them, and the signs */
import * as T from '../../../../three.js';
import { float, select, step, vec3 } from '../../../../three.js';
import { sign } from '../../kit/patterns.js';
import { near } from '../../kit/placing.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { band } from '../../render/tools/nodes.js';
import { cell } from '../../textures.js';
import { LIFT, WALL } from './plan.js';

export function lamps({ G, many, cube1, iron }) {
  /* lamps; doors to the stairs with light behind them (kind 1) */
  const glow = mat(
    ({ N, k, uv }) => ({
      glow: select(
        k.lessThan(0.5),
        Lamps.colour.mul(Lamps.most).mul(step(N.y, 0.5)),
        vec3(1.15, 1.0, 0.74)
          .mul(uv.y.mul(0.5).add(0.6))
          .mul(band(uv.x, 0.5, 0.03).oneMinus())
      )
    }),
    { inst: 1, kind: 'light' }
  );
  {
    const glass = many(
      cube1,
      glow,
      near(
        5,
        (i, x) => [
          [x, 2.605, 1.9, 0, 1.2, 0.045, 0.045, 0],
          [x, 2.605, -1.9, 0, 1.2, 0.045, 0.045, 0]
        ],
        2.5
      )
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
  G.add(
    many(
      cube1,
      glow,
      near(LIFT[0], (i, x) => [1, -1].map(s => [x, 1.08, 8.79 * s, 0, 1.7, 2.12, 0.04, 1]), LIFT[1])
    )
  );
  G.add(
    many(cube1, iron, [
      ...near(
        LIFT[0],
        (i, x) =>
          [1, -1].flatMap(s => [
            [x - 0.92, 1.1, 8.75 * s, 0, 0.14, 2.2, 0.14, 0],
            [x + 0.92, 1.1, 8.75 * s, 0, 0.14, 2.2, 0.14, 0],
            [x, 2.24, 8.75 * s, 0, 1.98, 0.12, 0.14, 0],
            [x, 1.08, 8.75 * s, 0, 0.06, 2.12, 0.06, 0]
          ]),
        LIFT[1]
      ),
      ...near(
        40,
        (i, x) =>
          [1, -1].flatMap(s => [
            [x, 0.95, 8.68 * s, 0, 0.7, 0.95, 0.24, 1],
            [x + 1.9, 1.5, 8.7 * s, 0, 0.8, 1.1, 0.2, 0]
          ]),
        12
      )
    ])
  );
  /* signs: painted ones on the pillars, and lit ones */
  const plate = (lamp, m = float(lamp)) =>
      mat(
        ({ k, uv }) => {
          const t = sign(k, uv).toVar();
          return { color: t, gloss: 0.3, glow: t.mul(m) };
        },
        { inst: 1 }
      ),
    flat = new T.PlaneGeometry(1, 1),
    A = Math.PI,
    z = i => cell('bay' + (Math.floor(i / 5) % 4));
  G.add(
    many(flat, plate(0.03), [
      ...near(
        8,
        (i, x) => [
          [x - 0.312, 1.72, 3.75, -A / 2, 0.42, 0.42, 1, z(i)],
          [x - 0.312, 1.72, -3.75, -A / 2, 0.42, 0.42, 1, z(i)],
          [x, 1.72, 3.438, A, 0.42, 0.42, 1, z(i)],
          [x, 1.72, -3.438, 0, 0.42, 0.42, 1, z(i)]
        ],
        4
      ),
      ...near(
        40,
        (i, x) => [
          [x, 1.55, 8.55, A, 0.4, 0.4, 1, cell('fire')],
          [x, 1.55, -8.55, 0, 0.4, 0.4, 1, cell('fire')],
          [x + 1.9, 1.75, 8.59, A, 0.24, 0.24, 1, cell('volt')],
          [x + 1.9, 1.75, -8.59, 0, 0.24, 0.24, 1, cell('volt')]
        ],
        12
      ),
      ...near(
        WALL[0],
        (i, x) => [
          [x - 0.565, 2.56, 1.5, -A / 2, 0.4, 0.4, 1, cell('tall')],
          [x - 0.565, 2.56, -1.5, -A / 2, 0.4, 0.4, 1, cell('speed')],
          [x - 0.13, 1.9, 5.0, -A / 2, 0.7, 0.7, 1, cell('level')],
          [x - 0.13, 1.9, -5.0, -A / 2, 0.7, 0.7, 1, cell('level')]
        ],
        WALL[1]
      )
    ])
  );
  G.add(
    many(flat, plate(1.2), [
      ...near(40, (i, x) => [x + 1, 2.42, -0.4, -A / 2, 1.16, 0.29, 1, cell('way')], 20),
      ...near(
        LIFT[0],
        (i, x) => [
          [x, 2.52, 8.7, A, 0.4, 0.4, 1, cell('lift')],
          [x, 2.52, -8.7, 0, 0.4, 0.4, 1, cell('lift')]
        ],
        LIFT[1]
      )
    ])
  );
}
