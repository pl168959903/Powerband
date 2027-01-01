/* Road tunnel: a bored tube, enamelled panels up to 3.1 m, bare rings of concrete above. */
import * as T from '../../../three.js';
import { LOOP } from '../math.js';
import { hangers, rails } from './tunnel/along.js';
import { doors } from './tunnel/doors.js';
import { fans } from './tunnel/fans.js';
import { lamps } from './tunnel/lamps.js';
import { shell } from './tunnel/shell.js';
import { stuff } from './tunnel/stuff.js';

export default {
  id: 'tunnel',
  name: '隧道',
  loop: LOOP,
  sound: {
    dry: 0.75,
    wet: 0.9,
    tail: 3.2,
    echo: [
      [19, 0.7],
      [41, 0.6],
      [73, 0.5],
      [118, 0.35]
    ]
  },
  lamps: { color: [1, 0.82, 0.58], high: 5.35, side: 2.7, every: 10, long: 1.4, middle: -1.65 },
  fog: 0.0034,
  dust: 0.018,
  back: [0.26, 0.213, 0.15],
  exposure: 1.5,
  dark: true,
  beam: 1.15,
  camera: { lane: [-6.1, 2.75], far: 3.3, height: z => (z > 2.7 ? 1.95 : 1.5), ground: z => (z > 2.9 ? 0.9 : 0), top: 4.4, side: [-6.6, 3.4] },
  build
};
function build() {
  const G = new T.Group(),
    X = 1500;
  shell({ G, X });
  rails({ G, X });
  const kit = { G, ...stuff() }; // what the other parts build with
  hangers(kit);
  lamps(kit);
  fans(kit);
  doors(kit);
  return G;
}
