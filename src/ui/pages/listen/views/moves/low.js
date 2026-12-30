/* Lying at the edge of the lane, close to the ground: the vehicle comes straight at the lens and rushes past right beside it, and the camera is flung round after it, and leans for a moment. */
import * as T from '../../../../../../three.js';
import { clamp } from '../../../../../util.js';
import { mix, smooth } from '../../../../../view3d/math.js';
import { focus, rolling, tremor, whole, zoomed } from '../../../../../view3d/lens.js';
import { dash } from './run.js';
import { speed, zoom } from './settings.js';
import { HOLD, flat, look, post } from './stand.js';

const from = new T.Vector3(), at = new T.Vector3(), TURN = 13;      // how fast the camera is turned
export default {
  id: 'low', name: '貼地低角度', rig: 'road', edge: .85, actions: [dash],
  settings: [
    speed,
    { id: 'gap', name: '離車身', kind: 'slide', unit: 'm', min: .4, max: 4, step: .1, value: 1 },
    { id: 'h', name: '鏡頭高度', kind: 'slide', unit: 'm', min: .2, max: 1, step: .05, value: .25 },
    zoom()
  ],
  aim(C, k) {
    const { o, V, here, dt, time, fresh, asp, set } = k, HIGH = set.h, Q = C.own, L = V.meta.L, z = Math.min(V.half + set.gap, here.camera.lane[1]), mid = V.top * .42, v = o.v, mo = rolling(v), go = v > 3 && !o.calm, widest = asp < 1.256 ? Math.min(1.6, 2 * Math.atan(.75 / asp)) : 1.05;
    const fit = x => whole(from.set(x, HIGH, z), at.set(0, mid, 0), V.box, asp, .88, .88); let ahead = L / 2 + 2.6; while (ahead < 16 && fit(ahead).fov > widest) ahead += .15;      // in front of a parked vehicle: far enough that all of it fits
    const x = post(C, k, ahead), past = x < 0, dist = Math.hypot(x, z), n = fit(x), to = Math.atan2(-x, z), size = clamp(2 * Math.atan(Math.tan(Math.min(n.fov, 3) / 2) * (go ? 1.7 : 1.05)), .14, widest);
    /* the lens opens as it comes; past the camera it stays as it is for a moment, then closes in on it again */
    if (fresh) { Q.yaw = to; Q.w = 0; Q.z = Q.hold = Math.log(size); Q.t = past ? 9 : -1; }
    if (!past) Q.t = -1; else if (Q.t < 0) { Q.t = 0; Q.hold = Q.z; } else Q.t += dt; const want = past && go ? Math.min(Q.hold, mix(Q.hold, Math.log(size), smooth(HOLD, HOLD + 1.4, Q.t))) : Math.log(size); Q.z = fresh ? want : Q.z + (want - Q.z) * (1 - Math.exp(-dt / (go ? .06 : .3))); C.fov = zoomed(Math.exp(Q.z), set.zoom);
    /* whoever holds it cannot turn as fast as it goes by: for a blink it is out of the picture */
    if (Math.abs(to - Q.yaw) < 1e-4 && Math.abs(Q.w) < 1e-4) { Q.yaw = to; Q.w = 0; } else for (let i = 0; i < 4; i++) { Q.w += (TURN * TURN * (to - Q.yaw) - 1.7 * TURN * Q.w) * dt / 4; Q.yaw += Q.w * dt / 4; }
    const blast = Math.min(1.4, v / 42) * Math.exp(-(x + 3) * (x + 3) / (x > -3 ? 25 : 300)), sh = mo * C.fov * flat(asp) * (.0008 + .009 * blast);
    C.p.set(x, HIGH, z); look(C, Q.yaw + tremor(time, 1) * sh, Math.atan2(mid - HIGH, dist) + tremor(time, 9) * sh, k, mo); C.roll += (o.calm ? 0 : .11) * mo * Math.exp(-(x + 1) * (x + 1) / 26); focus(C, { far: Math.max(n.far, dist + L / 2) });
  }
};
