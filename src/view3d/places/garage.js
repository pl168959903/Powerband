/* Underground car park. */
import * as T from '../../../three.js';
import { extrude } from '../kit/shapes.js';
import { LOOP, NEAR } from '../math.js';
import { many as all, solid } from '../render/matter/placing.js';
import { floor0 } from './garage/floor.js';
import { lamps } from './garage/lamps.js';
import { pillars } from './garage/pillars.js';
import { pipes, trays } from './garage/pipes.js';
import { shell } from './garage/shell.js';
import { stuff } from './garage/stuff.js';

export default {
  id: 'garage',
  name: '車庫',
  loop: LOOP,
  sound: {
    dry: 0.85,
    wet: 0.5,
    tail: 0.9,
    echo: [
      [7, 0.8],
      [13, 0.6],
      [23, 0.45],
      [31, 0.3]
    ]
  },
  lamps: { high: 2.62, long: 1.25, share: 0.62 },
  fog: 0.005,
  back: [0.13, 0.14, 0.145],
  exposure: 1.42,
  dark: true,
  beam: 1.15,
  mirror: true, // mirror: the floor reflects the vehicle, softly
  camera: { lane: [-3.2, 3.2], far: 3.05, height: () => 1.45, ground: () => 0, top: 2.1, side: [-7.8, 7.8], ceiling: 2.5 },
  build
};
function build() {
  const G = new T.Group(),
    X = 220,
    both = (g, m) => G.add(solid(g, m));
  shell({ X, both });
  const kit = { G, X, both, many: (g, m, l, o) => all(g, m, l, { loop: NEAR, ...o }), ...stuff() }; // what the other parts build with
  pillars(kit);
  pipes(kit);
  trays(kit);
  lamps(kit);
  both(
    extrude(
      [
        [-8.8, 0],
        [8.8, 0]
      ],
      -X,
      X
    ),
    floor0()
  );
  return G;
}
