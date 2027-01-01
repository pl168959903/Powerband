/* Where on the way the vehicle is. It stays in the middle; the road goes past below it. */
import { shared } from '../tools/nodes.js';

/* The world is a straight road that comes again after LOOP metres. The renderer needs to know that wherever something has to fit into it */
export const LOOP = 3000;
/* at: metres along the way, speed: metres a second */
export const Way = { at: shared(0), speed: shared(0) };

export function setWay(at, speed) {
  Way.at.value = at;
  Way.speed.value = speed;
}
/* does f as if the vehicle were at that place */
export function asIfAt(at, f) {
  const now = Way.at.value;
  Way.at.value = at;
  try {
    f();
  } finally {
    Way.at.value = now;
  }
}
