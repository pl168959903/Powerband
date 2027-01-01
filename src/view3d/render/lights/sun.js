/* The sun: parallel light from far away. What stands in its way: the movers (shadows/movers.js) and everything along the road (shadows/world.js). */
import { If } from '../../../../three.js';
import { Sky } from '../inputs/sky.js';
import { sunOnMovers } from '../shadows/movers.js';
import { sunOnWorld } from '../shadows/world.js';
import { lamp } from './lamp.js';

/* how much of the sun arrives at P, where a surface faces N */
const sunAt = (P, N) => sunOnWorld(P, N).mul(sunOnMovers(P, N));
export const sun = lamp('Sun', s => {
  If(Sky.sunlight.r.greaterThan(0), () => {
    s.direct(Sky.sun, Sky.sunlight.mul(sunAt(s.nearer ? s.P.add(Sky.sun.mul(s.nearer)) : s.P, s.N)));
  });
});
