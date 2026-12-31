/* The air: what is far away takes on the colour of the sky there, or of the dusty air under a roof. And how bright a drop is that falls through it. */
import { Fn, If, cameraPosition, dot, exp, float, inverseSqrt, length, max, mix, normalize, step, vec3 } from '../../../three.js';
import { U } from '../kit/state.js';
import { beamsPast } from './lights/beams.js';
import { nearest, toLamp } from './lights/rows.js';
import { skyAt } from './lights/sky.js';
import { RED } from './lights/sparks.js';

export const haze = (c, P) => {
  const d = P.sub(cameraPosition).toVar();
  return mix(c, skyAt(normalize(vec3(d.x, max(d.y, 0).mul(0.3), d.z))).mul(0.82), exp(length(d).mul(U.fogD).negate()).oneMinus());
};
/* the light that a drop in the air catches at P: from the sky, the street lamps, and the lamps of the vehicle */
export const inAir = Fn(
  ([P]) => {
    const o = mix(U.horC, U.skyC, 0.5).toVar();
    If(U.street.greaterThan(0), () => {
      const k = nearest(P),
        e = float(0).toVar();
      for (const r of [-1, 1])
        for (const i of [-1, 0, 1]) {
          const D = toLamp(P, k.add(i), r),
            d2 = dot(D, D).toVar();
          e.addAssign(max(0, D.y).mul(inverseSqrt(d2)).div(d2.add(1)));
        }
      o.addAssign(U.lampC.mul(e).mul(U.street));
    });
    If(U.head.greaterThan(0), () => {
      o.addAssign(beamsPast(P).mul(0.8));
    });
    If(U.tail.greaterThan(0), () => {
      for (const i of [-1, 1]) {
        const D = P.sub(vec3(U.tailP.xy, U.tailP.z.mul(i))).toVar();
        o.addAssign(RED.mul(U.tail).mul(step(D.x, 0.2)).div(dot(D, D).add(0.25)).mul(0.09));
      }
    });
    return o;
  },
  { P: 'vec3', return: 'vec3' }
);
