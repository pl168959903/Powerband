/* The main straight of a race circuit: the pits on the left, the stands on the right. The light comes from skies.js; its parts are in the folder race/. */
import * as T from '../../../three.js';
import { vec3 } from '../../../three.js';
import { dome } from '../dome.js';
import { boxG } from '../kit/shapes.js';
import { LOOP } from '../math.js';
import { many } from '../render/matter/placing.js';
import { airs, outdoors } from '../skies.js';
import { edges } from './race/edges.js';
import { fair } from './race/fair.js';
import { gates } from './race/gates.js';
import { ground } from './race/ground.js';
import { floodlights } from './race/lamps.js';
import { country } from './race/land.js';
import { paddock } from './race/paddock.js';
import { folks } from './race/people.js';
import { BRIDGES, LAMP, MORE, PITWALL, WALL } from './race/plan.js';
import { wire } from './race/shapes.js';
import { stands } from './race/stands.js';
import { K, cover, stuff } from './race/stuff.js';
import { lampwall, prints } from './race/words.js';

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
  camera: { lane: [-11.2, 7.9], far: 7.9, height: () => 1.5, ground: () => 0, top: 6 },
  build
};

/* the same shape without the side it stands on */
const open = g => {
  const N = g.attributes.normal,
    I = g.index.array,
    o = [];
  for (let i = 0; i < I.length; i += 3) if (N.getY(I[i]) > -0.5) o.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(o);
  return g;
};
function build() {
  const G = new T.Group(),
    X = LOOP / 2,
    white = vec3(0.66, 0.66, 0.65),
    red = vec3(0.5, 0.022, 0.018);

  ground({ G, X, white, red });

  /* many parts put something into these. screens: lit ones, printed: boards and banners, card: rows of people, persons: single ones, flagged: flags */
  const screens = [],
    printed = [],
    card = [],
    persons = [],
    flagged = [];
  const post = stuff(),
    canvas = stuff({ kind: 'cloth', side: T.DoubleSide, apart: 3 }),
    cube = open(boxG(1, 1, 1, 0, 0.5, 0)),
    box = (x, y, z, a, h, b, k, turn = 0) => [x, y, z, turn, a, h, b, k],
    C = [],
    pole = open(new T.CylinderGeometry(0.5, 0.5, 1, 9).translate(0, 0.5, 0)),
    O = []; // C: whatever is a box, O: what is round
  /* pieces along a line of points [x, z]: f(x, z, turn, length) */
  const along = (l, most, f) =>
    l.slice(1).flatMap(([x1, z1], i) => {
      const [x0, z0] = l[i],
        n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / most - 1e-6),
        a = Math.atan2(z0 - z1, x1 - x0);
      return Array.from({ length: n }, (_, j) => f(x0 + ((x1 - x0) * j) / n, z0 + ((z1 - z0) * j) / n, a, Math.hypot(x1 - x0, z1 - z0) / n));
    });

  /* what every part of the circuit builds with */
  const yard = { G, post, C, O, along, screens, printed, card, persons, flagged, box, canvas };
  const { wires } = edges(yard);

  paddock(yard);

  stands(yard);

  const { bank } = country(yard);

  gates(yard);

  floodlights(yard);

  fair({ ...yard, bank });
  G.add(
    folks(persons, cover),
    many(
      cube,
      post,
      C.filter(q => q[7] !== K.cloth)
    ),
    many(
      cube,
      canvas,
      C.filter(q => q[7] === K.cloth)
    ),
    many(pole, post, O),
    many(new T.PlaneGeometry(1, 1), prints(cover), printed),
    many(new T.PlaneGeometry(1, 1), lampwall(), screens),
    wire(wires)
  );
  G.add(dome({ hills: true }));
  return G;
}
