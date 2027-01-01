/* What every part of the circuit builds with, and the lists that the parts put things into: what is in those is made at once, when all are done (gathered) */

import * as T from '../../../../three.js';
import { boxG } from '../../kit/shapes.js';
import { many } from '../../render/matter/placing.js';
import { folks } from './people.js';
import { K, cover, stuff } from './stuff.js';
import { lampwall, prints } from './words.js';

/* the same shape without the side it stands on */
const open = g => {
  const N = g.attributes.normal,
    I = g.index.array,
    o = [];
  for (let i = 0; i < I.length; i += 3) if (N.getY(I[i]) > -0.5) o.push(I[i], I[i + 1], I[i + 2]);
  g.setIndex(o);
  return g;
};
export function yard(G) {
  const post = stuff(),
    canvas = stuff({ kind: 'cloth', side: T.DoubleSide, apart: 3 }),
    box = (x, y, z, a, h, b, k, turn = 0) => [x, y, z, turn, a, h, b, k];
  /* pieces along a line of points [x, z]: f(x, z, turn, length) */
  const along = (l, most, f) =>
    l.slice(1).flatMap(([x1, z1], i) => {
      const [x0, z0] = l[i],
        n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / most - 1e-6),
        a = Math.atan2(z0 - z1, x1 - x0);
      return Array.from({ length: n }, (_, j) => f(x0 + ((x1 - x0) * j) / n, z0 + ((z1 - z0) * j) / n, a, Math.hypot(x1 - x0, z1 - z0) / n));
    });

  return {
    G,
    post,
    canvas,
    box,
    along,
    /* C: whatever is a box, O: what is round */
    C: [],
    O: [],
    /* screens: lit ones, printed: boards and banners, card: rows of people, persons: single ones, flagged: flags */
    screens: [],
    printed: [],
    card: [],
    persons: [],
    flagged: []
  };
}
export function gathered({ G, post, canvas, C, O, screens, printed, persons }) {
  const cube = open(boxG(1, 1, 1, 0, 0.5, 0)),
    pole = open(new T.CylinderGeometry(0.5, 0.5, 1, 9).translate(0, 0.5, 0)),
    cloth = q => q[7] === K.cloth;
  G.add(
    folks(persons, cover),
    many(
      cube,
      post,
      C.filter(q => !cloth(q))
    ),
    many(cube, canvas, C.filter(cloth)),
    many(pole, post, O),
    many(new T.PlaneGeometry(1, 1), prints(cover), printed),
    many(new T.PlaneGeometry(1, 1), lampwall(), screens)
  );
}
