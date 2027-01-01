/* The light from all around that falls on a place: the sky, where there is one, and what everything else throws back (bounce/row.js). As long as that is not measured, figures of the light table stand in for it (table.js): what the ground throws back, and under a roof the walls.
   The vehicle does not take this one: it is lit by a picture of the whole place around it (around.js) */
import { Fn, dot, max, mix, pow, smoothstep, vec3 } from '../../../../three.js';
import { U } from '../../kit/state.js';
import { thrownBack } from '../bounce/row.js';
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
/* the light on a surface that faces N, by the figures of the table: of the sky, or the roof, and of the ground. open: how much of what is above is open there */
const above = (N, open) => U.skyC.mul(N.y.mul(0.5).add(0.5)).mul(open),
  below = (N, open) => U.groC.mul(N.y.mul(-0.5).add(0.5)).mul(open);

const ROUGH = 0.8;
/* what hides the sky above hides it only for what looks up. open: how much of it is open there */
const upwards = (open, d) => mix(1, open, smoothstep(-0.3, 0.6, d.y));
export const sky = lamp('Sky', s => {
  const open = skyOver(s.P).toVar();
  /* a dull surface mirrors a wide piece of the sky, which is as bright as its mean; seen at a flat angle its own grains hide most of that */
  const back = thrownBack(s.P, s.N).toVar(); // looked up once: a dull surface mirrors about what falls on it
  const light = N => {
    const part = upwards(open, N).toVar();
    return above(N, part)
      .mul(mix(1, U.sky, back.a))
      .add(mix(below(N, part), back.rgb, back.a));
  };
  s.ambient(light(s.N).toVar(), (way, rough) => {
    const all = light(way).toVar(),
      clear = mix(mix(U.groC, all, U.sky.oneMinus()), skyAt(way).mul(upwards(open, way)), smoothstep(-0.12, 0.04, way.y));
    return mix(clear, all, rough).mul(rough.mul(rough).mul(-ROUGH).add(1));
  });
});
