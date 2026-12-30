/* Small functions for the 3D scene. The page counts the way round a ring of RING metres (sim/core.js: 2 x LOOP), where the listener stands: wrap() is the shorter way on it. The world around it is longer: it only comes again after LOOP metres, a whole number of rings. NEAR: after how many metres small things come again, which nobody sees from further away than half of that; far() tells which way is the shorter one in the world */
import { clamp } from '../util.js';

export const RING = 600, LOOP = 3000, NEAR = 600, mix = (a, b, t) => a + (b - a) * t, round = n => x => ((x + n / 2) % n + n) % n - n / 2, wrap = round(RING), far = round(LOOP);
export const hash = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
