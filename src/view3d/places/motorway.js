/* Expressway at the edge of a city. The light, by time of day and weather, comes from skies.js. */
import * as T from '../../../three.js';
import { dome } from '../dome.js';
import { LOOP } from '../math.js';
import { AIR, outdoors } from '../skies.js';
import { above } from './motorway/above.js';
import { divider, rails } from './motorway/barriers.js';
import { city } from './motorway/city.js';
import { green } from './motorway/green.js';
import { ground } from './motorway/ground.js';
import { BRIDGES, POSTS, up } from './motorway/plan.js';
import { stuff } from './motorway/stuff.js';

export default {
  id: 'open',
  name: '公路',
  loop: LOOP,
  outline: {
    solid: [1.93],
    dashed: [-1.825, -5.475],
    centre: [-9.05],
    rails: [
      [-10.6, 0.9],
      [5.6, 0.75]
    ],
    lamps: { every: 50, first: 20, at: -10.9, high: 12.3, arm: 2.75 }
  }, // the road as lines, for the start screen (ui/start/neon.js): z of the painted lines, z and height of the rails, the lamps
  sound: { dry: 1, wet: 0, tail: 0.3, echo: [] },
  settings: AIR,
  light: outdoors({ sun: { bridge: BRIDGES }, lamps: { ...POSTS, color: [1, 0.86, 0.66], high: 12.5, side: 2.75, middle: -10.9, long: 0.3 } }), // bridge: where bridges throw their shadow across the road
  camera: { lane: [-8, 5.1], height: z => Math.max(1.35, z * 0.21), ground: z => up(z), top: 9 },
  build
};
function build() {
  const G = new T.Group(),
    X = 1500;
  ground({ G, X });
  rails({ G, X });
  const kit = { G, X, ...stuff() }; // what the other parts build with
  divider(kit);
  above(kit);
  green(kit);
  city(kit);
  G.add(dome({ hills: true }));
  return G;
}
