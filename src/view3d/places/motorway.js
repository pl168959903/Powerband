/* Expressway at the edge of a city. The light, by time of day and weather, comes from skies.js. */
import * as T from '../../../three.js';
import { beacons, towers } from '../city.js';
import { dome } from '../dome.js';
import { LOOP, hash } from '../math.js';
import { AIR, outdoors } from '../skies.js';
import { above } from './motorway/above.js';
import { divider, rails } from './motorway/barriers.js';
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
/* the city behind the trees */
function city({ G }) {
  /* towers, the nearest 130 m away, higher in three places */
  const N = LOOP / 13,
    C = Array.from({ length: N }, (_, i) => {
      const l = i % 3,
        z = l ? -130 - 230 * hash(i + 0.5) : 150 + 200 * hash(i + 0.5),
        h = 16 + (50 + 34 * Math.sin((i / N) * 6.283 * 3 + 1.2)) * hash(i + 0.9) ** 2;
      return [((i + hash(i + 0.1) * 0.8) * LOOP) / N, l ? 5 : 8, z, 0, 14 + 20 * hash(i + 0.2), h, 14 + 22 * hash(i + 0.3), i];
    });
  G.add(towers(C), beacons(C));
}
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
