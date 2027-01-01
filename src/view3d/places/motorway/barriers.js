/* Crash barriers of steel on both outer edges, and the concrete divider in the middle */
import * as T from '../../../../three.js';
import { abs, floor, length, max, mix, mod, smoothstep, vec2, vec3 } from '../../../../three.js';
import { near as nearby } from '../../kit/placing.js';
import { extrude } from '../../kit/shapes.js';
import { NEAR } from '../../math.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { many, solid } from '../../render/matter/placing.js';
import { band, chance } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { both } from '../../signs.js';

export function rails({ G, X }) {
  /* crash barriers: W-beam on posts, both outer edges. Pieces of 4 m lie over each other, held by eight bolts; rust runs down from there */
  const W = [
      [0, 0.52],
      [0.055, 0.56],
      [0.055, 0.6],
      [0.012, 0.64],
      [0.012, 0.67],
      [0.055, 0.71],
      [0.055, 0.75],
      [0, 0.79]
    ],
    steel = mat(
      ({ W, N, wx, front }) => {
        const n = both(N, front),
          a = spots(vec2(wx, W.y), 0.13, 1.9),
          b = spots(vec2(wx, W.y), 1.1, 0.5, 0.3),
          x = mod(wx, 4).sub(2).toVar(),
          al = vec3(0.36, 0.365, 0.36)
            .mul(a.g.mul(0.35).add(0.74))
            .mul(
              chance(vec2(floor(wx.div(4)), 2))
                .mul(0.14)
                .add(0.9)
            )
            .toVar(),
          dots = length(vec2(abs(abs(x).sub(0.1)).sub(0.055), abs(abs(W.y.sub(0.655)).sub(0.075)).sub(0.028)));
        al.assign(
          mix(
            al,
            vec3(0.2, 0.12, 0.06),
            smoothstep(0.75, 0.9, a.b)
              .mul(0.5)
              .add(
                smoothstep(0.55, 0.85, b.g)
                  .mul(smoothstep(0.45, 0.05, abs(x)))
                  .mul(0.55)
              )
              .min(0.8)
          )
        );
        al.mulAssign(band(x, 0.17, 0.012).mul(0.65).oneMinus());
        al.mulAssign(smoothstep(0.016, 0.012, dots).mul(0.55).oneMinus());
        return { color: al, normal: n, gloss: 0.55, open: smoothstep(-0.8, 0.1, n.y).mul(0.45).add(0.55) };
      },
      { kind: 'steel', side: T.DoubleSide, casts: 1 }
    );
  G.add(
    solid(
      extrude(
        W.map(([z, y]) => [5.55 - z, y]),
        -X,
        X
      ),
      steel
    ),
    solid(
      extrude(
        W.map(([z, y]) => [-26.1 + z, y]),
        -X,
        X
      ),
      steel
    )
  );
}

export function divider({ G, X, post, cube }) {
  G.add(
    many(
      cube,
      post,
      [
        ...nearby(4, (i, x) => [
          [x, 0, 5.66, 0, 0.12, 0.74, 0.07, 0],
          [x, 0.54, 5.6, 0, 0.11, 0.24, 0.09, 0],
          [x, 0, -26.24, 0, 0.12, 0.74, 0.07, 0],
          [x, 0.54, -26.17, 0, 0.11, 0.24, 0.09, 0]
        ]),
        ...nearby(8, (i, x) => [
          [x, 0.79, 5.58, 0, 0.02, 0.1, 0.08, 4],
          [x, 0.79, -26.15, 0, 0.02, 0.1, 0.08, 4]
        ]),
        ...nearby(2, (i, x) => [x, 0.98, -10.9, 0.5, 0.02, 0.62, 0.24, 1])
      ],
      { loop: NEAR }
    )
  );
  /* concrete divider: cast in pieces of 6 m, black where tyres have climbed it, streaks below the joints, a hole for the water in each */
  G.add(
    solid(
      extrude(
        [
          [-10.55, 0],
          [-10.57, 0.07],
          [-10.74, 0.34],
          [-10.8, 0.98],
          [-11.0, 0.98],
          [-11.06, 0.34],
          [-11.23, 0.07],
          [-11.25, 0]
        ],
        -X,
        X
      ),
      mat(
        ({ W, wx }) => {
          const w = vec2(wx, W.y).toVar(),
            a = spots(w, 0.05, 0.4),
            b = spots(w, 0.9, 0.22),
            run = spots(w, 1.3, 0.05, 0.4),
            rub = spots(w, 0.045, 1.7, 0.6),
            al = vec3(0.31, 0.3, 0.28)
              .mul(a.g.mul(0.45).add(0.66))
              .mul(b.b.mul(0.25).add(0.82))
              .mul(noise(w.mul(1.3)).r.mul(0.22).add(0.85))
              .toVar(),
            x = abs(mod(wx, 6).sub(3)).toVar();
          al.mulAssign(mix(0.45, 1, smoothstep(0, 0.5, W.y.add(a.b.mul(0.25)))));
          al.mulAssign(
            smoothstep(0.5, 0.85, run.g)
              .mul(smoothstep(0.2, 0.95, W.y))
              .mul(0.42)
              .oneMinus()
          );
          al.mulAssign(
            smoothstep(0.55, 0.72, rub.g)
              .mul(smoothstep(0.62, 0.3, W.y))
              .mul(0.62)
              .oneMinus()
          );
          al.mulAssign(band(x, 0, 0.022).mul(0.7).oneMinus());
          al.mulAssign(
            smoothstep(0.16, 0.12, max(abs(x.sub(1.5)), W.y.mul(1.6)))
              .mul(0.8)
              .oneMinus()
          );
          return { color: al, gloss: 0.05, open: smoothstep(0, 0.3, W.y).mul(0.3).add(0.7) };
        },
        { casts: 1 }
      )
    )
  );
}
