/* What the shots beside the road share: how far back one has to stand, where along the road, and the hand that holds the camera. */
import { mix, wrap } from '../../../../../view3d/math.js';
import { wander, whole } from '../../../../../view3d/lens.js';

const T = THREE, at = new T.Vector3(), from = new T.Vector3();
export const HAND = .007;    // how far the camera in the hand sways, slowly, also while the vehicle stands: share of the picture's height (of an upright picture only the part that a wide one would have, as the vehicle is no larger there: flat)
export const HOLD = .6;      // seconds after the line during which the lens stays as it is
export const flat = asp => Math.min(1, asp / 1.9);
/* the setting of those that keep a distance; key: they share one value */
export const away = { id: 'd', key: 'flyby.d', name: '離路邊', kind: 'slide', unit: 'm', min: 2, max: 30, step: 1, value: 5 };
/* z: from there the whole vehicle fits into the picture, at least the chosen distance. In rooms there is a wall behind: there the lens gets wider instead.  h: how high, widest: the widest lens (in an upright picture it is the width that counts), mid: the height one looks at, fit(z, x): the vehicle x metres past, as whole() in lens.js sees it */
export function stand({ V, here, asp, set }) {
  const widest = asp < 1.256 ? Math.min(1.6, 2 * Math.atan(.814 / asp)) : 1.15 / Math.max(1, asp * .55), far = here.camera.far || 1e3, mid = V.top * .47; let z = Math.min(Math.max(set.d, V.half + .9), far);
  const fit = (z, x) => whole(from.set(0, here.camera.height(z), z), at.set(x, mid, 0), V.box, asp, .88, .92, x); while (z < far && fit(z, 0).fov > widest) z = Math.min(z + .1, far);
  return { z, h: here.camera.height(z), widest, mid, fit };
}
/* for a camera that does not follow the vehicle: it stands at the line. When the vehicle stands still somewhere else, it stands `ahead` metres in front of that place, so that there is something to see.  Returns where the camera is, in metres ahead of the vehicle */
export function post(C, { o, fresh }, ahead) {
  const Q = C.own; if (fresh) Q.x = o.v > 3 ? 0 : o.s + ahead; else if (o.v < .3 && Math.abs(wrap(Q.x - o.s - ahead)) > 3) Q.x = o.s + ahead; return wrap(Q.x - o.s);
}
/* where the camera at C.p looks: yaw 0 = straight across the road, to the right of it above 0. hand: how much it sways, 1 = as a hand does */
export function look(C, yaw, pit, { time, asp }, mo) {
  const sway = C.fov * flat(asp) * mix(HAND, HAND + .003, mo); yaw += wander(time, 1) * sway; pit += wander(time * 1.1, 5) * sway;
  C.t.set(C.p.x + Math.sin(yaw) * Math.cos(pit) * 10, C.p.y + Math.sin(pit) * 10, C.p.z - Math.cos(yaw) * Math.cos(pit) * 10); C.roll = wander(time * .7, 3) * (.0025 + .002 * mo);
}
