/* The light from all around that falls on a place: the sky, where there is one, and what everything else throws back (bounce/row.js). As long as that is not measured, figures of the light table stand in for it (inputs/): what the ground throws back, and under a roof the walls.
   The vehicle does not take this one: it is lit by a picture of the whole place around it (around.js) */
import { mix, smoothstep } from '../../../../three.js';
import { thrownBack } from '../bounce/row.js';
import { Sky } from '../inputs/sky.js';
import { skyOver } from '../shadows/world.js';
import { above, below, skyAt } from './dome.js';
import { lamp } from './lamp.js';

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
      .mul(mix(1, Sky.open, back.a))
      .add(mix(below(N, part), back.rgb, back.a));
  };
  s.ambient(light(s.N).toVar(), (way, rough) => {
    const all = light(way).toVar(),
      clear = mix(mix(Sky.ground, all, Sky.open.oneMinus()), skyAt(way).mul(upwards(open, way)), smoothstep(-0.12, 0.04, way.y));
    return mix(clear, all, rough).mul(rough.mul(rough).mul(-ROUGH).add(1));
  });
});
