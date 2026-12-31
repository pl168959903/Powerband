/* The light from all around: the sky, and what the ground throws back. Under a roof it is what the walls throw back of the lamps; the table (table.js) puts one or the other into the same figures.
   The vehicle does not take this one: it is lit by a picture of the whole place around it (scene.js, around). */
import { Fn, dot, max, mix, pow, smoothstep } from '../../../../three.js';
import { U } from '../../kit/state.js';
import { skyOver } from '../shadows/world.js';
import { lamp } from './lamp.js';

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
/* the light on a surface that faces N */
export const ambient = N => mix(U.groC, U.skyC, N.y.mul(0.5).add(0.5));

const ROUGH = 0.8;
/* what hides the sky above hides it only for what looks up. open: how much of it is open there */
export const upwards = (open, d) => mix(1, open, smoothstep(-0.3, 0.6, d.y));
export const sky = lamp('Sky', s => {
  const open = skyOver(s.P).toVar();
  /* a dull surface mirrors a wide piece of the sky, which is as bright as its mean; seen at a flat angle its own grains hide most of that */
  s.ambient(ambient(s.N).mul(upwards(open, s.N)), (way, rough) =>
    mix(mix(U.groC, skyAt(way), smoothstep(-0.12, 0.04, way.y)), ambient(way), rough)
      .mul(rough.mul(rough).mul(-ROUGH).add(1))
      .mul(upwards(open, way))
  );
});
