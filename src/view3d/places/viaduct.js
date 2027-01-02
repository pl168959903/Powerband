/* A city expressway on stilts, two narrow lanes between the houses, with another deck beside and above it. The light comes from skies.js, the houses from city.js. */
import * as T from '../../../three.js';
import { mod } from '../../../three.js';
import { dome } from '../dome.js';
import { LOOP } from '../math.js';
import { airs, outdoors } from '../skies.js';
import { below } from './viaduct/below.js';
import { beside } from './viaduct/beside.js';
import { decks } from './viaduct/decks.js';
import { CROSS, L, LAMP, MORE, R, RIVER, STREET } from './viaduct/plan.js';
import { road } from './viaduct/road.js';
import { stuff } from './viaduct/stuff.js';
import { town } from './viaduct/town.js';

export default {
  id: 'high',
  name: '高架',
  loop: LOOP,
  outline: {
    solid: [1.75, -5],
    dashed: [-1.625],
    centre: [],
    rails: [
      [L, 0.9],
      [R, 0.9]
    ],
    lamps: { every: LAMP.every, first: LAMP.first, at: -6.3, high: LAMP.high, arm: 2.1 }
  },
  sound: {
    dry: 1,
    wet: 1.6,
    tail: 0.8,
    echo: [],
    sides: [
      [-12.5, 0.85, 0.35],
      [11, 0.5, 0.35]
    ]
  }, // the high houses on the left, the low ones on the right
  settings: airs({ time: 'night' }),
  light: outdoors({
    first: { time: 'night' },
    sun: { bridge: CROSS.map(q => q[0]) },
    lamps: { every: LAMP.every, first: LAMP.first, color: [1, 0.8, 0.54], high: LAMP.high, side: 0, middle: LAMP.at, long: 0.5, strong: 0.7, spill: 0.12 },
    water: { high: STREET, strong: 3, reach: 6.5, wide: 2.5, along: RIVER },
    more: MORE,
    misty: 0.3
  }),
  /* where two decks meet: steel combs (viaduct/road.js draws them at the same places), 2 mm below the asphalt, as the Japanese rules for building them want it (0 to 2 mm, 要求/畫面.md): a light tick, and no more */
  bumps: { every: 40, list: [{ at: 20, long: 0.45, high: -0.002, flat: 0.8 }] },
  camera: { lane: [-5.75, 2.75], far: 4.9, height: () => 1.55, ground: () => 0, top: 6.2 },
  build
};
/* wx, but always between 0 and LOOP */
export const once = wx => mod(wx, LOOP);

function build() {
  const G = new T.Group(),
    X = 1500;
  road({ G, X });
  const kit = { G, X, ...stuff() }, // what the other parts build with
    { piers, tube } = beside(kit);
  decks(kit);
  town({ ...kit, piers, tube });
  below(kit);
  G.add(dome({ hills: false }));
  return G;
}
