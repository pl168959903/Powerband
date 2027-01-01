/* The headlamps of the vehicle: two flat fans of light on what lies ahead. */
import { Fn, If, atan, dot, exp, float, max, smoothstep, sqrt, step, vec3 } from '../../../../three.js';
import { Vehicle } from '../inputs/vehicle.js';
import { lamp } from './lamp.js';

const COLOUR = vec3(1, 0.97, 0.9);
/* from one of the lamps to P: how far that is, squared, and how much of the fan goes there */
const fan = (P, side) => {
  const D = P.sub(vec3(Vehicle.headAt.xy, Vehicle.headAt.z.mul(side))).toVar(),
    d2 = dot(D, D).toVar();
  D.divAssign(sqrt(d2));
  const a = atan(D.z, D.x).toVar();
  return {
    D,
    d2,
    k: step(0, D.x)
      .mul(exp(a.mul(a).mul(-9)))
      .div(d2.mul(0.028).add(0.6))
  };
};
/* how bright a surface at P gets that faces N */
export const beamsAt = Fn(
  ([P, N]) => {
    const o = vec3(0).toVar();
    If(Vehicle.head.greaterThan(0), () => {
      const e = float(0).toVar();
      for (const i of [-1, 1]) {
        const { D, k } = fan(P, i),
          v = D.y;
        e.addAssign(
          k
            .mul(smoothstep(0.02, -0.02, v))
            .mul(smoothstep(-0.35, -0.03, v).mul(0.65).add(0.35))
            .mul(smoothstep(-0.85, -0.3, v)) // nothing right below the lamp: the light meets the road a little way ahead
            .mul(max(0, dot(D, N).negate()).add(0.12))
        );
      }
      o.assign(
        COLOUR.mul(e)
          .mul(Vehicle.head)
          .mul(smoothstep(75, 20, P.x))
      );
    });
    return o;
  },
  { P: 'vec3', N: 'vec3', return: 'vec3' }
);
/* how much light goes past P: for what floats in the air */
export const beamsPast = P => {
  const e = float(0).toVar();
  for (const i of [-1, 1]) {
    const { D, k } = fan(P, i);
    e.addAssign(k.mul(smoothstep(0.05, -0.02, D.y)).mul(smoothstep(-0.6, -0.03, D.y)));
  }
  return COLOUR.mul(e).mul(Vehicle.head);
};

export const beams = lamp('Beams', s => {
  if (!s.vehicle) s.diffuse(beamsAt(s.P, s.N));
});
