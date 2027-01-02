/* The main straight of a race circuit: the pits on the left, the stands on the right. The light comes from skies.js; its parts are in the folder race/. */
import * as T from '../../../three.js';
import { dome } from '../dome.js';
import { plain } from '../kit/standing.js';
import { LOOP } from '../math.js';
import { airs, outdoors } from '../skies.js';
import { edges } from './race/edges.js';
import { fair } from './race/fair.js';
import { gates } from './race/gates.js';
import { ground } from './race/ground.js';
import { floodlights } from './race/lamps.js';
import { country } from './race/land.js';
import { paddock } from './race/paddock.js';
import { BRIDGES, LAMP, MORE, PITWALL, WALL } from './race/plan.js';
import { wire } from './race/shapes.js';
import { stands } from './race/stands.js';
import { gathered, yard } from './race/yard.js';

export default {
  id: 'race',
  name: '賽車場',
  loop: LOOP,
  outline: {
    solid: [3.8, -9.8],
    dashed: [],
    centre: [],
    rails: [
      [PITWALL, 1.1],
      [WALL - 0.05, 1]
    ],
    lamps: { every: LAMP.every, first: LAMP.first, at: 17, high: LAMP.high, arm: 1.2 }
  },
  sound: {
    dry: 1,
    wet: 0.15,
    tail: 0.7,
    echo: [],
    sides: [
      [14, 0.5],
      [-27, 0.6]
    ]
  },
  settings: airs({ time: 'day' }),
  light: outdoors({
    first: { time: 'day' },
    sun: { bridge: BRIDGES },
    lamps: { ...LAMP, color: [1, 0.97, 0.91], long: 2.2, strong: 5.2 },
    more: MORE,
    misty: 0.3
  }),
  deep: plain,
  camera: { lane: [-11.2, 7.9], far: 7.9, height: () => 1.5, ground: () => 0, top: 6 },
  build
};

function build() {
  const G = new T.Group();
  ground({ G, X: LOOP / 2 });
  const kit = yard(G), // what the other parts build with
    { wires } = edges(kit);
  paddock(kit);
  stands(kit);
  const { bank } = country(kit);
  gates(kit);
  floodlights(kit);
  fair({ ...kit, bank });
  gathered(kit);
  G.add(wire(wires), dome({ hills: true }));
  return G;
}
