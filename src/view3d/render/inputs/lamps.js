/* The lamps in two rows above the road, in a tunnel or along a street. */
import * as T from '../../../../three.js';
import { black, tint, shared } from '../tools/nodes.js';

export const Lamps = {
  /* where: the first one; how high (x), how far to the side (y), one every so many metres (z), how long (w); the middle of the two rows */
  first: shared(0),
  rows: shared(new T.Vector4()),
  middle: shared(0),
  /* how strong: their colour; how bright one makes a white surface at a distance of 1 m; how much of that also goes to the side (0: only down); how bright one is to look at; no brighter than that in a mirror. All 0 while they are off */
  colour: black(),
  strength: shared(0),
  spill: shared(0),
  shine: shared(0),
  most: shared(0)
};

const NONE = { color: [1, 0.96, 0.88], high: 2.6, side: 1.9, every: 5, long: 1.2, middle: 0, share: 1, street: 0 };
/* LAMP: how strong a lamp under a roof is.  WIDE: how wide lamps are, metres.  DAZZLE: no brighter than that in a mirror: a true one would burn out the picture.
   SPILL: how much of its light a lamp also throws to the side, under a roof and on a street, if the place does not say so itself (spill): where it is seen from there it shines, too */
const LAMP = 17,
  WIDE = 0.3,
  DAZZLE = 26,
  SPILL = [0.25, 0.4];

/* the lamps as a place gives them, with all that it has left out */
export const complete = lamps => ({ ...NONE, ...lamps });
/* those of a street only shine down, and are weaker the flatter their light falls */
const strengthOf = (l, sun) => l.street || (sun ? 0 : LAMP * l.share);

/* l: from complete().  on: the place has lamps.  sun: there is a sky above them */
export function setLamps(l, on, sun) {
  const strong = on ? strengthOf(l, sun) : 0;
  Lamps.first.value = l.first ?? l.every / 2;
  Lamps.rows.value.set(l.high, l.side, l.every, l.long);
  Lamps.middle.value = l.middle;
  tint(Lamps.colour, l.color);
  Lamps.strength.value = strong;
  Lamps.spill.value = l.spill ?? SPILL[l.street ? 1 : 0];
  Lamps.shine.value = (strong * Math.PI) / (l.long * WIDE);
  Lamps.most.value = strong ? DAZZLE * Math.min(1, l.street ? 1 : l.share) : 0;
}
