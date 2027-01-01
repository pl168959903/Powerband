/* The one material for posts, bridges, reflectors and whatever else is small */
import { float, mix, mod, select, sin, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { boxG } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { band } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { back } from '../../signs.js';

export function stuff() {
  /* kind 0 galvanised steel, 1 glare screen, 2 pale paint, 3 lamp posts, 4 reflectors, 5 concrete, 6 noise barriers, 7 black */
  const post = mat(
      ({ P, W, wx, k }) => {
        const a = noise(vec2(wx.add(W.z.mul(0.3)).mul(0.7), W.y.mul(0.7))).toVar(),
          b = noise(vec2(wx.add(W.z).mul(0.31), W.y.mul(0.035))).toVar(),
          on = i => k.lessThan(i + 0.5),
          rough = vec3(0.26, 0.25, 0.235)
            .mul(a.g.mul(0.4).add(0.72))
            .mul(smoothstep(0.55, 0.85, b.g).mul(0.45).oneMinus())
            .mul(
              band(mod(W.z.add(wx), 2.4), 1.2, 0.02)
                .mul(0.35)
                .oneMinus()
            ),
          wave = sin(wx.mul(31.4)).mul(0.18).add(0.82);
        const al = select(
          on(0),
          vec3(0.3, 0.305, 0.3).mul(a.g.mul(0.5).add(0.7)),
          select(
            on(1),
            vec3(0.05, 0.16, 0.09).mul(a.g.mul(0.4).add(0.8)),
            select(
              on(2),
              vec3(0.62, 0.6, 0.52),
              select(
                on(3),
                vec3(0.33, 0.33, 0.32).mul(a.g.mul(0.3).add(0.8)),
                select(
                  on(4),
                  vec3(0.9, 0.35, 0.02),
                  select(
                    on(5),
                    rough,
                    select(
                      on(6),
                      mix(vec3(0.16, 0.22, 0.19), vec3(0.3, 0.33, 0.31), step(3.0, W.y))
                        .mul(wave)
                        .mul(b.b.mul(0.4).add(0.75)),
                      vec3(0.02, 0.02, 0.022)
                    )
                  )
                )
              )
            )
          )
        ).toVar();
        return {
          color: al,
          gloss: select(k.lessThan(1.5), float(0.4), float(0.15)),
          metal: step(k, 0.5).mul(0.5),
          open: smoothstep(0, 0.35, W.y).mul(0.35).add(0.65),
          glow: al.mul(back(P)).mul(step(3.5, k)).mul(step(k, 4.5))
        };
      },
      { inst: 1, casts: 1 }
    ),
    cube = boxG(1, 1, 1, 0, 0.5, 0);

  return { post, cube };
}
