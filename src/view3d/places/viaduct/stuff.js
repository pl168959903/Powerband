/* The one material for posts, frames, houses by the way and whatever else is small */
import { abs, cameraPosition, float, fract, length, mod, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { aglow } from '../../city.js';
import { boxG } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { back } from '../../signs.js';
import { STREET } from './plan.js';

export function stuff() {
  /* 0 galvanised steel, 1 concrete, 2 the paint of the decks, 3 lamp posts, 4 reflectors, 5 noise barriers, 6 black, 7 cream plastic, 8 grey sheet metal of machines, 9 dark green */
  const post = mat(
      ({ P, W, N, wx, k }) => {
        const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035))).toVar(),
          on = i => k.lessThan(i + 0.5),
          dirt = a.g.mul(0.4).add(0.72).toVar(),
          al = select(
            on(0),
            vec3(0.3, 0.305, 0.3),
            select(
              on(1),
              vec3(0.25, 0.245, 0.23),
              select(
                on(2),
                vec3(0.3, 0.34, 0.31),
                select(
                  on(3),
                  vec3(0.36, 0.365, 0.35),
                  select(
                    on(4),
                    vec3(0.95, 0.42, 0.03),
                    select(
                      on(5),
                      vec3(0.4, 0.41, 0.38),
                      select(
                        on(6),
                        vec3(0.02, 0.02, 0.022),
                        select(on(7), vec3(0.52, 0.5, 0.42), select(on(8), vec3(0.34, 0.345, 0.33), vec3(0.03, 0.11, 0.07)))
                      )
                    )
                  )
                )
              )
            )
          )
            .mul(dirt)
            .toVar();
        al.mulAssign(
          smoothstep(0.5, 0.85, b.g)
            .mul(step(k, 3.5).add(step(4.5, k)).min(1))
            .mul(0.4)
            .oneMinus()
        );
        /* louvres in the noise barriers and the machines; seams in the paint */
        const lo = step(4.5, k).mul(step(k, 5.5)),
          fan = step(7.5, k).mul(step(k, 8.5));
        al.mulAssign(
          step(0.62, fract(W.y.mul(11)))
            .mul(0.45)
            .mul(smoothstep(60, 20, length(P.sub(cameraPosition))))
            .mul(lo)
            .oneMinus()
        );
        al.mulAssign(
          step(0.5, fract(W.y.mul(16)))
            .mul(0.5)
            .mul(smoothstep(50, 15, length(P.sub(cameraPosition))))
            .mul(fan)
            .mul(step(abs(N.y), 0.5))
            .oneMinus()
        );
        al.mulAssign(band(mod(W.y, 3), 1.5, 0.03).mul(0.4).mul(step(1.5, k)).mul(step(k, 2.5)).oneMinus());
        return {
          color: al,
          gloss: select(k.lessThan(0.5), float(0.4), float(0.15)),
          metal: step(k, 0.5).mul(0.5),
          glow: al
            .mul(back(P))
            .mul(step(3.5, k))
            .mul(step(k, 4.5))
            .mul(1.4)
            .add(aglow(al, W, STREET))
        };
      },
      { inst: 1, casts: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);

  return { post, cube };
}
