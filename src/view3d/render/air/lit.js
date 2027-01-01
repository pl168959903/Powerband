/* How much light there is at a point in the air, P: for whatever floats or falls there. */
import { Fn, If, dot, float, mix, step, vec3 } from '../../../../three.js';
import { Lamps } from '../inputs/lamps.js';
import { Sky } from '../inputs/sky.js';
import { each } from '../inputs/movers.js';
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
/* from the movers: their headlamps, and the red ones behind them */
export const fromMovers = P => {
  const o = vec3(0).toVar();
  each(m => {
    If(m.head.add(m.tail).greaterThan(0), () => {
      const p = m.to(P).toVar();
      If(m.head.greaterThan(0), () => {
        o.addAssign(beamsPast(m, p));
      });
      If(m.tail.greaterThan(0), () => {
        for (const side of [-1, 1]) {
          const D = p.sub(vec3(m.tailAt.xy, m.tailAt.z.mul(side))).toVar();
          o.addAssign(RED.mul(m.tail).mul(step(D.x, 0.2)).div(dot(D, D).add(0.25)).mul(0.11));
        }
      });
    });
  });
  return o;
};
/* what a drop catches of all that (moving/drops.js) */
export const inAir = Fn(([P]) => around().add(fromRows(P)).add(fromMovers(P).mul(0.8)), { P: 'vec3', return: 'vec3' });
