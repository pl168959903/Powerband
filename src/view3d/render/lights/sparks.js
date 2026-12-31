/* The small lights of the vehicle itself: a flame from the exhaust, and the red lamps at the rear. */
import { Fn, If, dot, inverseSqrt, max, pow, reflect, step, vec3 } from '../../../../three.js';
import { U } from '../../kit/state.js';
import { lamp } from './lamp.js';

export const RED = vec3(1, 0.03, 0.015);
const flame = (P, N) => {
  const D = U.flashP.sub(P).toVar(),
    d2 = dot(D, D).add(0.03).toVar();
  D.mulAssign(inverseSqrt(d2));
  return { D, light: U.flashC.mul(U.flash).div(d2).toVar(), falls: max(0, dot(D, N)).mul(0.8).add(0.2) };
};
/* how bright a surface at P gets that faces N */
export const sparksAt = Fn(
  ([P, N]) => {
    const o = vec3(0).toVar();
    If(U.flash.greaterThan(0), () => {
      const { light, falls } = flame(P, N);
      o.addAssign(light.mul(falls).mul(0.32));
    });
    If(U.tail.greaterThan(0), () => {
      for (const i of [-1, 1]) {
        const D = vec3(U.tailP.xy, U.tailP.z.mul(i)).sub(P).toVar(),
          d2 = dot(D, D).add(0.05).toVar();
        o.addAssign(
          RED.mul(U.tail)
            .mul(step(P.x, U.tailP.x.add(0.3)))
            .mul(max(0, dot(D, N)).mul(inverseSqrt(d2)).add(0.1))
            .div(d2)
            .mul(0.1)
        );
      }
    });
    return o;
  },
  { P: 'vec3', N: 'vec3', return: 'vec3' }
);

export const sparks = lamp('Sparks', s => {
  const { P, N, V } = s;
  if (!s.vehicle) return s.diffuse(sparksAt(P, N));
  /* the flame right beside the bodywork: less, or the rear would go white */
  If(U.flash.greaterThan(0), () => {
    const { D, light, falls } = flame(P, N);
    s.diffuse(light.mul(falls).mul(0.1));
    s.mirrors.at(-1).add(light.mul(pow(max(0, dot(reflect(V.negate(), N), D)), 24)).mul(0.3));
  });
});
