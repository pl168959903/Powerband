/* Far below: the streets with the light of their lamps, and the river */
import { If, abs, cameraPosition, dot, exp, floor, fract, length, max, mix, mod, normalize, pow, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { extrude } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { many, solid } from '../../render/matter/placing.js';
import { wideWater } from '../../render/moving/water.js';
import { chance } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { once } from '../viaduct.js';
import { RIVER, STREET } from './plan.js';

export function below({ G, X, post, cube }) {
  /* the streets, with the light of their lamps; and the river */
  G.add(
    solid(
      extrude(
        [-900, -420, -160, -60, -24, -6, 5, 24, 60, 160, 420, 900].map(z => [z, STREET]),
        -X,
        X
      ),
      mat(({ P, W, V, wx: along }) => {
        const wx = once(along).toVar(),
          z = W.z,
          w = vec2(wx, z).toVar(),
          a = spots(w, 0.021, 0.05),
          river = smoothstep(RIVER[0], RIVER[0] + 1, wx)
            .mul(smoothstep(RIVER[1], RIVER[1] - 1, wx))
            .toVar(),
          glow = exp(length(vec2(mod(wx, 28).sub(14), mod(z, 34).sub(17))).mul(-0.16)),
          q = w.div(vec2(24, 34)),
          id = floor(q).toVar(),
          f = abs(fract(q).sub(0.5)).mul(vec2(24, 34)),
          block = step(max(f.x.sub(8.5), f.y.sub(13.5)), 0).mul(step(60, abs(z))),
          al = mix(
            vec3(0.075, 0.074, 0.072),
            mix(vec3(0.2, 0.195, 0.185), vec3(0.1, 0.115, 0.12), chance(id)).mul(
              chance(floor(q.mul(2)).add(0.7))
                .mul(0.6)
                .add(0.5)
            ),
            block
          )
            .mul(a.g.mul(0.6).add(0.6))
            .toVar(),
          c = aglow(al, W, STREET).mul(glow.mul(3.2).mul(block.oneMinus()).add(0.6)).toVar();
        If(river.greaterThan(0), () => {
          const { light, slope } = wideWater(
              { P, W, V, far: length(P.sub(cameraPosition)).toVar() },
              { depth: vec3(0.012, 0.018, 0.017), wind: 0.55, short: 2, shaded: true }
            ),
            r0 = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar(),
            fr = pow(max(0, dot(r0, V)).oneMinus(), 5)
              .mul(0.94)
              .add(0.05),
            r = normalize(r0.mul(dot(r0, V).mul(2)).sub(V)).toVar();
          /* the lights of the far banks, drawn out towards whoever looks */
          const shine = pow(noise(vec2(r.x.div(abs(r.z).add(0.08)).mul(0.45), 0.37)).b, 3)
            .mul(smoothstep(0.45, 0.02, abs(r.y)))
            .mul(1.1);
          c.assign(mix(c, light.add(vec3(1, 0.7, 0.4).mul(Mood.town).mul(shine).mul(fr).mul(1.5)), river));
        });
        return { color: al.mul(river.oneMinus()), gloss: 0.1, open: 0.45, glow: c };
      })
    )
  );
  /* its walls, and a low bridge further up on either side */
  const BANK = RIVER.flatMap((x, i) => [-300, 300].map(z => [x + (i ? 0.6 : -0.6), STREET - 1, z, 0, 1.2, 5.2, 590, 1])),
    SPAN = RIVER[1] - RIVER[0],
    mid = (RIVER[0] + RIVER[1]) / 2;
  G.add(
    many(cube, post, [
      ...BANK,
      ...[-190, 230].flatMap(z => [
        [mid, -8.6, z, 0, SPAN + 6, 1.5, 12, 2],
        ...[-0.25, 0.25].map(d => [mid + d * SPAN, STREET - 1, z, 0, 4, 5.6, 11, 1]),
        ...[-1, 1].map(d => [mid, -7.1, z + d * 5.9, 0, SPAN + 6, 1.0, 0.1, 0])
      ])
    ])
  );
}
