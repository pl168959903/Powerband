/* Small functions for the 3D scene. The page counts the way round a ring of RING metres (sim/core.js: 2 x LOOP), where the listener stands: wrap() is the shorter way on it. The places with a straight road are longer: theirs only comes again after LOOP metres, a whole number of rings. NEAR: after how many metres small things come again, which nobody sees from further away than half of that */
import { PERIOD } from './render/inputs/origin.js';
import { round } from './render/tools/math.js';

export { hash, mix, round, smooth } from './render/tools/math.js';
export const LOOP = PERIOD,
  RING = 600,
  NEAR = 600,
  wrap = round(RING);
/* swings hz times a second, good: 1 comes to rest without swinging over. push: an acceleration from outside */
export class Spring {
  constructor(hz, good) {
    this.k = (hz * 2 * Math.PI) ** 2;
    this.c = 2 * good * Math.sqrt(this.k);
    this.x = this.v = 0;
  }
  go(dt, to, push = 0) {
    for (let n = Math.ceil(dt / 0.008), h = dt / n; n--;) {
      this.v += ((to - this.x) * this.k - this.v * this.c + push) * h;
      this.x += this.v * h;
    }
    if (Math.abs(to - this.x) < 1e-5 && Math.abs(this.v) < 1e-4 && !push) {
      this.x = to;
      this.v = 0;
    }
    return this.x;
  }
  at(x) {
    this.x = x;
    this.v = 0;
  }
}
