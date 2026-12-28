/* Small functions for the 3D scene. The world repeats every LOOP metres. */
import { clamp } from '../util.js';

export const LOOP = 600, mix = (a, b, t) => a + (b - a) * t, wrap = x => ((x + LOOP / 2) % LOOP + LOOP) % LOOP - LOOP / 2;
export const hash = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
