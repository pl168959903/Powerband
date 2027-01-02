/* Small functions for the 3D scene. The page counts the way round a ring of RING metres (sim/core.js: 2 x LOOP), where the listener stands: wrap() is the shorter way on it. The places with a straight road are longer: theirs only comes again after LOOP metres, a whole number of rings. NEAR: after how many metres small things come again, which nobody sees from further away than half of that */
import { PERIOD, round } from '../render/parts.js';

export { hash, mix, round, smooth } from '../render/parts.js';
export const LOOP = PERIOD,
  RING = 600,
  NEAR = 600,
  wrap = round(RING);
