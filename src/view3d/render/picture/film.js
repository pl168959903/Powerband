/* The last step: light becomes a picture on a screen. How long it is exposed, darker towards the edges, the curve of film (tone mapping: bright things lose their colour and never burn out hard), and a little grain, which also hides the steps in a dark sky. */
import { Fn, clamp, dot, max, mix, pow, screenCoordinate, step, uniform, vec3 } from '../../../../three.js';
import { chance, rows } from '../tools/nodes.js';

const GRAIN = 0.012;

/* the curve of film (ACES), and the figures a screen expects */
export const curve = Fn(
  ([c]) => {
    const x = rows(c.mul(0.6), [
      [0.59719, 0.35458, 0.04823],
      [0.076, 0.90834, 0.01566],
      [0.0284, 0.13383, 0.83777]
    ]).toVar();
    x.assign(
      x
        .mul(x.add(0.0245786))
        .sub(0.000090537)
        .div(x.mul(x.mul(0.983729).add(0.432951)).add(0.238081))
    );
    const out = [
      [1.60475, -0.53108, -0.07367],
      [-0.10208, 1.10813, -0.00605],
      [-0.00327, -0.07276, 1.07602]
    ];
    return clamp(rows(x, out), 0, 1);
  },
  { c: 'vec3', return: 'vec3' }
);
export const shown = Fn(
  ([o]) =>
    mix(
      o.mul(12.92),
      pow(max(o, vec3(1e-5)), vec3(1 / 2.4))
        .mul(1.055)
        .sub(0.055),
      step(0.0031308, o)
    ),
  {
    o: 'vec3',
    return: 'vec3'
  }
);

export function film() {
  const exposure = uniform(1),
    edge = uniform(0.5),
    time = uniform(0);
  return {
    set(shot) {
      exposure.value = shot.exposure;
      edge.value = shot.lens.edge;
      time.value = shot.time % 10;
    },
    /* the colour c, seen at u of the picture */
    print(c, u) {
      const e = u.sub(0.5).toVar(),
        lit = c.mul(edge.mul(dot(e, e)).oneMinus()).mul(exposure);
      return shown(curve(lit)).add(
        chance(screenCoordinate.xy.add(time.mul(61)))
          .sub(0.5)
          .mul(GRAIN)
      );
    }
  };
}
