/* What runs along below the ceiling: pipes, the air duct, trays of cables */
import * as T from '../../../../three.js';
import { abs, floor, mod, normalize, select, smoothstep, vec2, vec3 } from '../../../../three.js';
import { near } from '../../kit/placing.js';
import { extrude, rod, rods } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { band, chance } from '../../render/tools/nodes.js';

export function pipes({ X, both }) {
  /* pipes, with a joint every 4 m, and what carries them; the duct is put together from pieces of 1.2 m, stiffened by a cross */
  const tube = (...c) =>
    mat(({ W, N, wx }) => {
      const j = band(mod(wx, 4).sub(2), 0, 0.16).toVar();
      return {
        color: vec3(...c)
          .mul(spots(vec2(wx, W.y), 0.3, 2).g.mul(0.3).add(0.82))
          .mul(j.mul(0.35).oneMinus())
          .add(band(abs(mod(wx, 4).sub(2)), 0.08, 0.012).mul(0.06)),
        gloss: 0.5,
        open: smoothstep(0.3, -0.8, N.y).mul(0.15).add(0.85)
      };
    });
  both(rod(2.95, 2.42, 0.055, X, 12), tube(0.42, 0.03, 0.02));
  both(rod(2.72, 2.45, 0.035, X), tube(0.42, 0.42, 0.42));
  both(rod(-2.9, 2.44, 0.045, X, 10), tube(0.03, 0.12, 0.32));
  both(rod(-2.72, 2.47, 0.025, X), tube(0.36, 0.36, 0.35));
  both(rod(1.9, 2.7, 0.014, X, 6), tube(0.4, 0.4, 0.4));
  both(rod(-1.9, 2.7, 0.014, X, 6), tube(0.4, 0.4, 0.4));
  both(
    extrude(
      [
        [-5.6, 2.35],
        [-5.6, 2.8],
        [-4.8, 2.8],
        [-4.8, 2.35]
      ],
      -X,
      X,
      true
    ),
    mat(({ W, N, wx }) => {
      const q = mod(wx, 1.2).div(1.2),
        v = select(abs(N.y).greaterThan(0.5), W.z.add(5.6).div(0.8), W.y.sub(2.35).div(0.45)),
        x = abs(abs(q.sub(0.5)).sub(abs(v.sub(0.5)))),
        a = spots(vec2(wx, W.y.add(W.z)), 0.5, 1.1),
        al = vec3(0.4, 0.41, 0.42)
          .mul(a.g.mul(0.35).add(0.72))
          .mul(
            chance(vec2(floor(wx.div(1.2)), 3))
              .mul(0.16)
              .add(0.88)
          );
      return {
        color: al.mul(smoothstep(0.0, 0.05, x).mul(0.12).add(0.88)),
        normal: normalize(
          N.add(
            vec3(
              chance(vec2(floor(wx.div(1.2)), 7))
                .sub(0.5)
                .mul(0.1),
              0,
              0
            )
          )
        ),
        gloss: 0.55
      };
    })
  );
}

export function trays({ G, X, many, both, cube1, iron }) {
  both(
    rods(4, i => [5.05 + i * 0.06, 2.6, 0.022], X),
    mat(() => ({ color: vec3(0.022, 0.022, 0.024), gloss: 0.35 }))
  );
  both(
    extrude(
      [
        [4.95, 2.66],
        [4.95, 2.575],
        [5.33, 2.575],
        [5.33, 2.66]
      ].reverse(),
      -X,
      X
    ),
    mat(({ wx }) => ({ color: vec3(0.42, 0.43, 0.43).mul(band(mod(wx, 0.3), 0.15, 0.1).mul(0.5).oneMinus()), gloss: 0.4 }), { side: T.DoubleSide })
  );
  /* kind 0 galvanised, 1 red, 2 the housings of the lamps, 3 black */
  G.add(
    many(cube1, iron, [
      ...near(1.2, (i, x) => [x, 2.575, -5.2, 0, 0.035, 0.5, 0.86, 0], 0.6),
      ...near(
        4,
        (i, x) => [
          [x, 2.7, 2.95, 0, 0.02, 0.5, 0.02, 0],
          [x, 2.36, 2.95, 0, 0.04, 0.02, 0.14, 0],
          [x, 2.7, -2.9, 0, 0.02, 0.5, 0.02, 0],
          [x, 2.76, 5.14, 0, 0.02, 0.36, 0.02, 0],
          [x, 2.45, 1.5, 0, 0.034, 0.034, 2.9, 1],
          [x, 2.4, 0.1, 0, 0.03, 0.1, 0.03, 0],
          [x, 2.352, 0.1, 0, 0.075, 0.008, 0.075, 0]
        ],
        1
      ),
      ...near(
        5,
        (i, x) =>
          [1.9, -1.9].flatMap(z => [
            [x, 2.655, z, 0, 1.3, 0.05, 0.11, 2],
            [x - 0.635, 2.61, z, 0, 0.03, 0.06, 0.09, 2],
            [x + 0.635, 2.61, z, 0, 0.03, 0.06, 0.09, 2]
          ]),
        2.5
      ),
      ...near(8, (i, x) => [[x + 2, 2.49, -5.2, 0, 0.5, 0.3, 0.4, 3]], 4)
    ])
  );
}
