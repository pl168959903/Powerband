/* The one material for what is small and of metal */
import { select, vec2, vec3 } from '../../../../three.js';
import { boxG } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { noise } from '../../render/tools/noise.js';

export function stuff() {
  const cube1 = boxG(1, 1, 1),
    iron = mat(
      ({ W, k, wx }) => ({
        color: select(
          k.lessThan(0.5),
          vec3(0.42, 0.43, 0.43),
          select(k.lessThan(1.5), vec3(0.42, 0.03, 0.02), select(k.lessThan(2.5), vec3(0.5, 0.5, 0.49), vec3(0.03, 0.03, 0.032)))
        ).mul(
          noise(vec2(wx.add(W.z).mul(0.4), W.y))
            .g.mul(0.3)
            .add(0.8)
        ),
        gloss: 0.4
      }),
      { inst: 1 }
    );

  return { cube1, iron };
}
