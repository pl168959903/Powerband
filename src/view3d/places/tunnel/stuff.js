/* The one material for what is small and of metal */
import { select, vec2, vec3 } from '../../../../three.js';
import { boxG } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { noise } from '../../render/tools/noise.js';

export function stuff() {
  const cube = boxG(1, 1, 1),
    iron = mat(
      ({ W, wx, k }) => ({
        color: select(k.lessThan(0.5), vec3(0.26, 0.26, 0.25), select(k.lessThan(1.5), vec3(0.42, 0.42, 0.4), vec3(0.05, 0.05, 0.055))).mul(
          noise(vec2(wx.mul(0.3), W.y))
            .g.mul(0.4)
            .add(0.72)
        ),
        gloss: 0.35
      }),
      { inst: 1 }
    );

  return { cube, iron };
}
