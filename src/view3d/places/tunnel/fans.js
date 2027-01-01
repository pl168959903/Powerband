/* The jet fans below the vault */
import * as T from '../../../../three.js';
import { abs, atan, float, fract, length, max, mix, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { every } from '../../kit/placing.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { both } from '../../signs.js';
import { C } from './plan.js';

export function fans({ G, cube, iron }) {
  /* jet fans: a tube with grilles at its ends, and what holds it */
  const fan = new T.CylinderGeometry(0.52, 0.52, 3.4, 24, 1, true).rotateZ(Math.PI / 2),
    fm = mat(
      ({ W, N, wx, front }) => ({
        color: vec3(0.36, 0.37, 0.37)
          .mul(
            noise(vec2(wx.mul(0.2), W.y))
              .g.mul(0.4)
              .add(0.7)
          )
          .mul(select(front, float(1), float(0.2)))
          .mul(
            band(abs(mod(wx, 150).sub(75)), 1.1, 0.04)
              .add(band(abs(mod(wx, 150).sub(75)), 1.62, 0.05))
              .mul(0.5)
              .oneMinus()
          ),
        normal: both(N, front),
        gloss: 0.4
      }),
      { inst: 1, side: T.DoubleSide }
    );
  const fans = [C - 0.72, C + 0.72],
    grille = mat(
      ({ N, uv, front }) => {
        const q = uv.sub(0.5).mul(2).toVar(),
          r = length(q).toVar(),
          a = atan(q.y, q.x),
          blade = smoothstep(0.35, 0.65, abs(fract(a.mul(8 / 6.2832).add(r.mul(0.55))).sub(0.5)).mul(2)),
          hub = step(r, 0.3),
          al = mix(vec3(0.02, 0.02, 0.02), vec3(0.2, 0.205, 0.21), blade).toVar();
        al.assign(mix(al, vec3(0.24, 0.24, 0.24), hub));
        al.assign(mix(al, vec3(0.38, 0.38, 0.37), max(band(fract(r.mul(6)), 0.5, 0.14), band(abs(fract(a.mul(4 / 6.2832)).sub(0.5)), 0.5, 0.03)).mul(0.85)));
        return { color: al, normal: both(N, front), gloss: 0.3, open: smoothstep(1, 0.7, r).mul(0.4).add(0.6) };
      },
      { inst: 1, side: T.DoubleSide }
    );
  G.add(
    many(
      fan,
      fm,
      every(150, (i, x) => fans.map(z => [x, 5.95, z, 0]), 75)
    ),
    many(
      new T.CircleGeometry(0.515, 24).rotateY(Math.PI / 2),
      grille,
      every(
        150,
        (i, x) =>
          fans.flatMap(z => [
            [x - 1.66, 5.95, z, 0],
            [x + 1.66, 5.95, z, 0]
          ]),
        75
      )
    )
  );
  G.add(
    many(
      cube,
      iron,
      every(
        150,
        (i, x) =>
          fans.flatMap(z =>
            [-1, 1].flatMap(d => [
              [x + d, 6.62, z - 0.3, 0, 0.06, 0.5, 0.05, 0],
              [x + d, 6.62, z + 0.3, 0, 0.06, 0.5, 0.05, 0],
              [x + d, 6.44, z, 0, 0.09, 0.05, 0.8, 0]
            ])
          ),
        75
      )
    )
  );
}
