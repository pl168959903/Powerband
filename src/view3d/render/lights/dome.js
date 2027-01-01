/* The sky and the ground as the light table has them: a few colours, nothing that stands in between. The sky itself is made of this (sky.js), water that mirrors nothing else shows it (matter/wet.js), and so does a vehicle when no pictures of its surroundings are wanted (mirrors/around.js). */
import { Fn, dot, max, mix, pow, smoothstep } from '../../../../three.js';
import { U } from '../../kit/state.js';

/* what the sky looks like in the direction d */
export const skyAt = Fn(
  ([d]) => {
    const h = max(d.y, 0).toVar(),
      g = max(0, dot(d, U.uSun)).toVar(),
      c = mix(U.horC, U.sky1, smoothstep(0, 0.14, h)).toVar();
    c.assign(mix(c, U.sky2, smoothstep(0.08, 0.55, h)));
    c.assign(mix(c, U.sky3, smoothstep(0.5, 1, h)));
    return c.add(U.glow1.mul(pow(g, 14)).mul(0.55)).add(U.glow2.mul(pow(g, 220)).mul(1.2));
  },
  { d: 'vec3', return: 'vec3' }
);
/* the light on a surface that faces N, by the figures of the table: of the sky, or the roof, and of the ground. open: how much of what is above is open there */
export const above = (N, open) => U.skyC.mul(N.y.mul(0.5).add(0.5)).mul(open),
  below = (N, open) => U.groC.mul(N.y.mul(-0.5).add(0.5)).mul(open);

/* all of it where nothing hides any: the light on what faces N, and what is seen in the direction d by a surface that is so rough, 0 to 1 */
export const evenly = N => above(N, 1).add(below(N, 1));
export const plainly = (d, rough) => mix(mix(U.groC, skyAt(d), smoothstep(-0.12, 0.04, d.y)), evenly(d), rough);
