/* A farm road between rice fields: old asphalt with patches, then full of holes, then gravel. It is there to be shaken on: what lies in the road is what one feels (lane/plan.js). The light comes from skies.js. */
import * as T from '../../../three.js';
import { dome } from '../dome.js';
import { LOOP } from '../math.js';
import { airs, outdoors } from '../skies.js';
import { deep, ground } from './lane/ground.js';
import { EVERY, HALF, LAMP, POLES, height, loose, up } from './lane/plan.js';
import { things } from './lane/things.js';

export default {
  id: 'lane',
  name: '產業道路',
  loop: LOOP,
  outline: { solid: [HALF, -HALF], dashed: [], centre: [], rails: [], lamps: { every: LAMP.every, first: LAMP.first, at: POLES.at, high: LAMP.high, arm: LAMP.at - POLES.at } },
  sound: { dry: 1, wet: 0, tail: 0.3, echo: [] },
  settings: airs({ time: 'day' }),
  light: outdoors({ first: { time: 'day' }, sun: {}, lamps: { every: LAMP.every, first: LAMP.first, color: [1, 0.86, 0.66], high: LAMP.high, side: 0, middle: LAMP.at, long: 0.4, strong: 0.3 } }),
  deep,
  bumps: { every: EVERY, height, loose },
  camera: { lane: [-2.4, 5], height: z => Math.max(1.2, z * 0.18), ground: z => Math.max(0, up(z)), top: 7 },
  build
};
function build() {
  const G = new T.Group();
  ground({ G, X: 1500 });
  things({ G });
  G.add(dome({ hills: true }));
  return G;
}
