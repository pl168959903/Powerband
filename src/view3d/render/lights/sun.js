/* The sun: parallel light from far away. What stands in its way: the vehicle (shadows/vehicle.js) and everything along the road (shadows/world.js). */
import { If } from '../../../../three.js';
import { U } from '../../kit/state.js';
import { sunOnVehicle } from '../shadows/vehicle.js';
import { sunOnWorld } from '../shadows/world.js';
import { lamp } from './lamp.js';

/* how much of the sun arrives at P, where a surface faces N */
export const sunAt = (P, N) => sunOnWorld(P, N).mul(sunOnVehicle(P, N));
export const sun = lamp('Sun', s => {
  If(U.sunC.r.greaterThan(0), () => {
    s.direct(U.uSun, U.sunC.mul(sunAt(s.nearer ? s.P.add(U.uSun.mul(s.nearer)) : s.P, s.N)));
  });
});
