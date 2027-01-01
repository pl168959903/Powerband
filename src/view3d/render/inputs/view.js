/* What the camera shows, and showed the time before. Every surface asks this to tell how far it has moved in the picture. */
import * as T from '../../../../three.js';
import { shared } from '../tools/nodes.js';

/* now, was: from the world to the picture, and as it was for the picture before (without the small shift that smooths the edges, screen/settle.js).  moved: how far the origin has come since (origin.js), metres along x, y and z, since: seconds
   inside: 1 while the picture is taken from inside a closed vehicle.  exposure: how long the picture is exposed */
export const View = {
  now: shared(new T.Matrix4()),
  was: shared(new T.Matrix4()),
  moved: shared(new T.Vector3()),
  since: shared(0),
  inside: shared(0),
  exposure: shared(1)
};

export function setView({ now, was, moved, since }) {
  View.now.value.copy(now);
  View.was.value.copy(was);
  View.moved.value.copy(moved);
  View.since.value = since;
}
export function setInside(inside) {
  View.inside.value = inside ? 1 : 0;
}
export function setExposure(long) {
  View.exposure.value = long;
}
