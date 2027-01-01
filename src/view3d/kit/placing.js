/* Lists of things that stand again and again along the road, for many() in render/matter/placing.js. */
import { LOOP, NEAR } from '../math.js';

/* every d metres, from off on, f(which one, where). near(): the same for a set that only stands nearby, to be drawn with { loop: NEAR } */
export const near = (d, f, off = 0) => every(d, f, off, NEAR),
  every = (d, f, off = 0, loop = LOOP) => {
    const o = [];
    for (let i = 0; i < loop / d; i++) {
      const r = f(i, i * d + off);
      if (r) Array.isArray(r[0]) ? o.push(...r) : o.push(r);
    }
    return o;
  };
