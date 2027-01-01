/* The one material for posts, lamps, towers and whatever else is small */
import { abs, cameraPosition, float, fract, length, max, mix, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { boxG } from '../../kit/shapes.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { back } from '../../signs.js';

export function stuff() {
  /* 0 galvanised steel, 1 concrete, 2 the paint of the parapets, 3 lamp posts, 4 reflectors, 5 slats against the wind, 6 black, 7 orange, 8 machines, 9 the paint of the towers */
  const post = mat(
      ({ P, W, N, wx, k }) => {
        const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035).add(W.z.mul(max(0, N.y)).mul(0.23)))).toVar(),
          on = i => k.lessThan(i + 0.5),
          dirt = a.g
            .mul(0.36)
            .add(0.75)
            .mul(max(0, N.y).mul(step(0.5, k)).mul(step(k, 1.5)).mul(0.35).oneMinus()),
          al = select(
            on(0),
            vec3(0.3, 0.305, 0.3),
            select(
              on(1),
              vec3(0.27, 0.265, 0.25),
              select(
                on(2),
                vec3(0.42, 0.435, 0.42),
                select(
                  on(3),
                  vec3(0.36, 0.365, 0.355),
                  select(
                    on(4),
                    vec3(0.95, 0.42, 0.03),
                    select(
                      on(5),
                      vec3(0.34, 0.37, 0.36),
                      select(
                        on(6),
                        vec3(0.02, 0.02, 0.022),
                        select(on(7), vec3(0.62, 0.15, 0.02), select(on(8), vec3(0.34, 0.345, 0.33), vec3(0.4, 0.42, 0.405)))
                      )
                    )
                  )
                )
              )
            )
          )
            .mul(dirt)
            .toVar();
        al.mulAssign(smoothstep(0.5, 0.85, b.g).mul(step(k, 3.5)).mul(0.34).oneMinus());
        al.assign(
          mix(
            al,
            vec3(0.18, 0.095, 0.045),
            smoothstep(0.74, 0.92, a.b)
              .mul(step(k, 2.5))
              .mul(smoothstep(0.55, 0.1, W.y))
              .mul(0.5)
          )
        );
        al.mulAssign(
          step(0.5, fract(W.y.mul(16)))
            .mul(0.5)
            .mul(smoothstep(50, 15, length(P.sub(cameraPosition))))
            .mul(step(7.5, k))
            .mul(step(k, 8.5))
            .mul(step(abs(N.y), 0.5))
            .oneMinus()
        );
        al.mulAssign(
          band(mod(W.y, 2.6), 1.3, 0.03)
            .mul(0.35)
            .mul(step(abs(N.y), 0.5))
            .mul(step(0.5, k))
            .mul(step(k, 1.5))
            .oneMinus()
        );
        return {
          color: al,
          gloss: select(k.lessThan(0.5), float(0.4), float(0.2)),
          metal: step(k, 0.5).mul(0.5),
          glow: al
            .mul(back(P))
            .mul(step(3.5, k))
            .mul(step(k, 4.5))
            .mul(1.4)
            .add(aglow(al, W, 0).mul(0.35))
            .add(
              al
                .mul(Lamps.colour)
                .mul(Mood.street)
                .mul(step(2.5, k))
                .mul(step(k, 3.5))
                .mul(smoothstep(9.6, 11.2, W.y))
                .mul(0.001)
            )
        }; // the arms of the lamps, which hang at their own height
      },
      { inst: 1, casts: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);

  return { post, cube };
}
