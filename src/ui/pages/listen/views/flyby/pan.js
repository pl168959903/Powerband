/* Standing at the roadside with a long lens. */
import { clamp } from '../../../../../util.js';
import { mix, smooth } from '../../../../../view3d/math.js';
import { focus, rolling, tremor, wander, whole } from '../../../../../view3d/lens.js';

const T = THREE, at = new T.Vector3(), from = new T.Vector3();
/* the lens snaps to its new length and overshoots a little */
const punch = u => u <= 0 ? 0 : 1 - Math.exp(-5.5 * u) * (Math.cos(5.6 * u) + .98 * Math.sin(5.6 * u));
const HAND = .007;    // how far the camera in the hand sways, slowly, also while the vehicle stands: share of the picture's height (of an upright picture only the part that a wide one would have, as the vehicle is no larger there: flat)
const HOLD = .6;      // seconds after the line during which the lens stays as it is
export default {
  id: 'road', name: '轉頭跟拍', hear: 'road', edge: .75,
  /* the ear stands as far from the road as was chosen and faces it, so that the vehicle passes from left to right. It neither sways with the hand nor steps back with the camera */
  ears(C, { set }, E) { E.p.set(0, 1.6, set.d); E.t.set(0, 1.6, 0); },
  aim(C, { o, V, here, dt, time, fresh, asp, set }) {
    const m = V.meta, bk = !!m.bike, L = m.L, hw = V.half, top = V.top, s = o.s, v = o.v, Q = C.own, go = v > 3 && !o.calm, mo = rolling(v);
    /* stand back until the whole vehicle fits into the picture. What one hears still counts from the distance that was chosen.  In rooms there is a wall behind: there the lens gets wider instead.  widest: in an upright picture it is the width that counts */
    const widest = asp < 1.256 ? Math.min(1.6, 2 * Math.atan(.814 / asp)) : 1.15 / Math.max(1, asp * .55), far = here.camera.far || 1e3, mid = top * .47; let z = Math.min(Math.max(set.d, hw + .9), far);
    const fit = (z, x) => whole(from.set(0, here.camera.height(z), z), at.set(x, mid, 0), V.box, asp, .88, .92, x); while (z < far && fit(z, 0).fov > widest) z = Math.min(z + .1, far);
    const h = here.camera.height(z), ah = s < 0 ? Math.min(0, s + v * .10) : s, r = Math.hypot(ah, z), si = z / r, co = Math.abs(ah) / r, aw = (L * si + 2 * hw * co) / r, av = (top + L * .10 * co) / r, ahead = fit(z, ah), now = fit(z, s);
    const f = Math.max(clamp(2 * Math.atan(Math.max(aw / (bk ? .50 : .66) / 2 / asp, av / .56 / 2)), .024, widest), Math.min(ahead.fov, 2.1)), dist = Math.hypot(s, z);
    /* a flyby the way an operator shoots it: look over to the car with a wide lens, punch in, pull back as it comes; past the line keep the lens as it is for a moment, then punch in and zoom further the further it gets */
    const wide = Math.log(.60 / Math.max(1, asp / 2.2)), tz = Math.log(f), flat = Math.min(1, asp / 1.9);
    if (fresh) { Q.tp = go ? 0 : 9; Q.tx = s > 0 ? (go ? 0 : 9) : -1; Q.z = Q.hold = tz; }
    Q.tp += dt; if (s < 0) Q.tx = -1; else if (Q.tx < 0) { Q.tx = 0; Q.hold = Q.z; } else Q.tx += dt;
    const past = s >= 0, t = past ? Q.tx - HOLD : Q.tp - 1.0, k = go ? punch(t) : 1, to = past && go ? Math.min(Q.hold, Math.max(tz - .16, mix(Q.hold, tz, k))) : Math.max(tz - .16, mix(wide, tz, k)); Q.z = fresh ? to : Q.z + (to - Q.z) * (1 - Math.exp(-dt / (go ? .06 : .4))); if (Math.abs(to - Q.z) < 1e-4) Q.z = to; C.fov = Math.exp(Q.z);
    /* the operator is always a little late, and the passing car shakes them a little. Otherwise the camera only sways slowly in the hand, so that the picture is never dead */
    const want = clamp(v * z / (s * s + z * z) * .022, 0, .07) * C.fov * asp; Q.lag = fresh ? want : Q.lag + (want - Q.lag) * (1 - Math.exp(-dt / .12)); if (v < .01 && Q.lag < 1e-5) Q.lag = 0;
    const blast = Math.min(1.4, v / 42) * Math.exp(-(s - 5) * (s - 5) / (s < 5 ? 60 : 420)), sh = mo * C.fov * flat * (.0008 + .005 * blast), sway = C.fov * flat * (HAND + .003 * mo), look = !past && go ? smooth(.05, .85, Q.tp) : 1, slip = go && t > 0 ? .10 * C.fov * asp * Math.exp(-4 * t) * Math.sin(Math.min(3.14, 5 * t)) : 0;
    const yaw = mix(Math.max(Math.atan2(s, z), -.25), Math.atan2(s, z), look) - Q.lag - slip + wander(time, 1) * sway + tremor(time, 1) * sh, pit = Math.atan2(mid - h, dist) + wander(time * 1.1, 5) * sway + tremor(time, 9) * sh;
    C.p.set(-s, h, z); C.t.set(C.p.x + Math.sin(yaw) * Math.cos(pit) * 10, C.p.y + Math.sin(pit) * 10, C.p.z - Math.cos(yaw) * Math.cos(pit) * 10); C.near = Math.max(.06, z * .2); C.roll = wander(time * .7, 3) * (.0025 + .002 * mo) + mo * tremor(time, 4) * .0004;
    focus(C, now);
    /* for a blink the focus has to catch up: after the lens has snapped, and when the car has just passed */
    C.soft = go ? flat * (.0045 * Math.exp(-4.5 * Math.max(0, t)) * Math.abs(Math.cos(6.5 * t)) * smooth(-.10, .05, t) + .0018 * blast * smooth(0, 6, s) * smooth(26, 14, s)) : 0;
  }
};
