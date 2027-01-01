/* Where in the world the picture is. The world has metres of its own, x, y up, z, and what stands in it stands still. But far away from its middle figures are too coarse for a shader, and small things would tremble. So there is an origin that goes along with whatever is looked at, and everything is drawn around that. Hence two ways to say where something is:
     P         in the picture: metres from the origin. three.js calls that the world (positionWorld, cameraPosition). For what has to do with the eye, a light or something else nearby
     world(P)  in the world. For what stays where it is, whoever looks: what the ground is like there, which lamp is the next one
   Only the place differs: both look the same way.
   What the picture is about stands at the origin, or near it. */
import * as T from '../../../../three.js';
import { mod, select } from '../../../../three.js';
import { round } from '../tools/math.js';
import { shared } from '../tools/nodes.js';

/* What is scattered over the ground, such as stains and mist (tools/noise.js), comes again after so many metres along x, without a seam. So may a whole world, a straight road for instance: after PERIOD metres, or twice, three times as many */
export const PERIOD = 3000;

/* at: where the origin is in the world.  loop: after how many metres along x the world comes again, 0: it does not */
export const Origin = { at: shared(new T.Vector3()), loop: shared(0) };

export const world = P => P.add(Origin.at);
/* x metres along, by the shorter way where things come again after n of them (n: a figure for the shader) */
export const shorter = (x, n = Origin.loop) => select(n.greaterThan(0), mod(x.add(n.mul(0.5)), n).sub(n.mul(0.5)), x);

/* the same counted from 0 to n, as the plan of such a world has it */
export const lap = (x, n = Origin.loop) => select(n.greaterThan(0), mod(x, n), x);

/* at: [x, y, z] */
export function setOrigin(at) {
  Origin.at.value.set(...at);
}
/* another world.  loop: as above */
export function setLoop(loop = 0) {
  if (loop % PERIOD) throw Error(`A world comes again after ${PERIOD} metres, or a multiple of that, not after ${loop}`);
  Origin.loop.value = loop;
}
/* where the origin is now, to be kept */
export const origin = () => Origin.at.value.clone();
/* the way there from `from`, the shorter one.  to: what it is written to */
export function since(from, to = new T.Vector3()) {
  const loop = Origin.loop.value;
  to.subVectors(Origin.at.value, from);
  if (loop) to.x = round(loop)(to.x);
  return to;
}
/* does f as if the origin were there */
export function asIfAt(at, f) {
  const now = origin();
  Origin.at.value.copy(at);
  try {
    f();
  } finally {
    Origin.at.value.copy(now);
  }
}
