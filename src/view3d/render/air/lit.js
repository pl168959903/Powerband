/* How much light there is at a point in the air, P: for whatever floats or falls there. */
import { Fn, If, dot, float, mix, step, vec3 } from '../../../../three.js';
import { Lamps } from '../inputs/lamps.js';
import { Sky } from '../inputs/sky.js';
import { Vehicle } from '../inputs/vehicle.js';
import { beamsPast } from '../lights/beams.js';
import { lampsPast } from '../lights/rows.js';
import { RED } from '../lights/sparks.js';

/* from the sky, or from the walls under a roof: the same on all sides */
export const around = () => mix(Sky.horizon, Sky.above, 0.5);
/* from the lamps along the road */
export const fromRows = P => {
  const o = float(0).toVar();
  If(Lamps.strength.greaterThan(0), () => {
    o.assign(lampsPast(P));
  });
  return Lamps.colour.mul(o);
};
/* from the vehicle: its headlamps, and the red ones behind it */
export const fromVehicle = P => {
  const o = vec3(0).toVar();
  If(Vehicle.head.greaterThan(0), () => {
    o.addAssign(beamsPast(P));
  });
  If(Vehicle.tail.greaterThan(0), () => {
    for (const i of [-1, 1]) {
      const D = P.sub(vec3(Vehicle.tailAt.xy, Vehicle.tailAt.z.mul(i))).toVar();
      o.addAssign(RED.mul(Vehicle.tail).mul(step(D.x, 0.2)).div(dot(D, D).add(0.25)).mul(0.11));
    }
  });
  return o;
};
/* what a drop catches of all that (moving/drops.js) */
export const inAir = Fn(([P]) => around().add(fromRows(P)).add(fromVehicle(P).mul(0.8)), { P: 'vec3', return: 'vec3' });
