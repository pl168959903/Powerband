/* What the moves share whose camera goes along beside, before or above the vehicle, or sits on it: it stays between the walls, and the lens takes in all that must be seen. */
import * as T from '../../../../../../three.js';
import { clamp } from '../../../../../util.js';
import { focus, rolling, wander, whole, zoomed } from '../../../../../view3d/lens.js';

/* drift(k, axis): how far a camera car or a drone strays, slowly, in metres: 1 at most. None while the vehicle stands */
export const drift = ({ o, time }, axis) => wander(time * .28, axis * 3.7) * rolling(o.v);
/* the camera at x, y, z looks at tx, ty, tz, with a lens as wide as base or wide enough for the whole vehicle (part: only what is said), times what the setting zoom says.  A little wider when it goes fast.  air: how much room is left around the vehicle (1: it just fits), roll: how far the camera leans, in radians (the lens opens a little, so that no corner is cut off), sharp: nothing is out of focus */
export function mount(C, k, [x, y, z], [tx, ty, tz], base, part, { air = 1, roll = 0, sharp } = {}) {
  const { here, V, asp, o, set } = k, { lane, ceiling } = here.camera; C.p.set(x, Math.min(y, ceiling ? ceiling - .36 : 9), clamp(z, ...lane)); C.t.set(tx, ty, tz);
  const n = whole(C.p, C.t, V.box, asp, .9, .88); C.fov = zoomed(Math.min(2.2, part ? base : Math.max(base, 2 * Math.atan(Math.tan(Math.min(n.fov, 2.6) / 2) * air * (1 + 1.3 * Math.abs(roll))))) * (1 + .07 * Math.min(1, o.v / 70)), set.zoom); C.roll = roll; if (!sharp) focus(C, n);
}
/* the smallest distance d between lo and hi from which the vehicle fits into a lens no wider than `most` (wider in an upright picture). at(d): where the camera is then */
const p = new T.Vector3(), t = new T.Vector3();
export function back({ V, asp }, lo, hi, most, at, to) { let d = lo; if (asp < 1.256) most *= 1.3; while (d < hi) { p.set(...at(d)); t.set(...to); if (whole(p, t, V.box, asp, .9, .88).fov <= most) break; d += .1; } return Math.min(d, hi); }
