/* Flyby: standing at the roadside with a long lens while the vehicle rushes past the line. Wherever one stands, the camera does what an operator would do from there. */
import { clamp } from '../../../../../util.js';
import { mix, smooth } from '../../../../../view3d/math.js';
import { focus, rolling, tremor, zoomed } from '../../../../../view3d/lens.js';
import { dash } from './run.js';
import { speed, zoom } from './settings.js';
import { HOLD, LEAST, flat as level, look, stand } from './stand.js';

/* the lens snaps to its new length and overshoots a little */
const punch = u => u <= 0 ? 0 : 1 - Math.exp(-5.5 * u) * (Math.cos(5.6 * u) + .98 * Math.sin(5.6 * u));
export default {
  id: 'road', name: 'Flyby', rig: 'road', edge: .75, actions: [dash],
  settings: [
    speed,
    { id: 'd', key: 'flyby.d', name: '離路邊', kind: 'slide', unit: 'm', min: 2, max: 30, step: 1, value: 5, brief: true },
    { id: 'h', name: '鏡頭高度', kind: 'slide', unit: 'm', min: (car, at) => Math.ceil((at.place.camera.ground(Math.min(at.of('d'), at.place.camera.far || 99)) + LEAST) * 10 - 1e-6) / 10, max: (car, at) => at.place.camera.top, step: .1, value: (car, at) => at.place.camera.height(Math.min(at.of('d'), at.place.camera.far || 99)) },      // as long as it is not set, it goes with the place and the distance
    zoom(),
    { id: 'hold', name: '過線後停留', kind: 'slide', unit: '秒', min: 0, max: 2, step: .1, value: HOLD },      // so long the lens stays as it was at the line, before it follows again
    { id: 'sway', name: '手持晃動', kind: 'slide', unit: '%', min: 0, max: 300, step: 10, value: 100 }
  ],
  aim(C, k) {
    const { o, V, dt, time, fresh, asp, set } = k;
    const m = V.meta, bk = !!m.bike, L = m.L, hw = V.half, top = V.top, s = o.s, v = o.v, Q = C.own, go = v > 3 && !o.calm, mo = rolling(v);
    const { z, h, widest, mid, fit } = stand(k), ah = s < 0 ? Math.min(0, s + v * .10) : s, r = Math.hypot(ah, z), si = z / r, co = Math.abs(ah) / r, aw = (L * si + 2 * hw * co) / r, av = (top + L * .10 * co) / r, ahead = fit(z, ah), now = fit(z, s);
    const f = Math.max(clamp(2 * Math.atan(Math.max(aw / (bk ? .50 : .66) / 2 / asp, av / .56 / 2)), .024, widest), Math.min(ahead.fov, 2.1)), dist = Math.hypot(s, z);
    /* a flyby the way an operator shoots it: look over to the car with a wide lens, punch in, pull back as it comes; past the line keep the lens as it is for a moment, then punch in and zoom further the further it gets */
    const wide = Math.log(.60 / Math.max(1, asp / 2.2)), tz = Math.log(f), flat = level(asp);
    if (fresh) { Q.tp = go ? 0 : 9; Q.tx = s > 0 ? (go ? 0 : 9) : -1; Q.z = Q.hold = tz; }
    Q.tp += dt; if (s < 0) Q.tx = -1; else if (Q.tx < 0) { Q.tx = 0; Q.hold = Q.z; } else Q.tx += dt;
    const past = s >= 0, t = past ? Q.tx - set.hold : Q.tp - 1.0, u = go ? punch(t) : 1, to = past && go ? Math.min(Q.hold, Math.max(tz - .16, mix(Q.hold, tz, u))) : Math.max(tz - .16, mix(wide, tz, u)); Q.z = fresh ? to : Q.z + (to - Q.z) * (1 - Math.exp(-dt / (go ? .06 : .4))); if (Math.abs(to - Q.z) < 1e-4) Q.z = to; C.fov = zoomed(Math.exp(Q.z), set.zoom);
    /* the operator is always a little late, and the passing car shakes them a little. Otherwise the camera only sways slowly in the hand, so that the picture is never dead */
    const want = clamp(v * z / (s * s + z * z) * .022, 0, .07) * C.fov * asp; Q.lag = fresh ? want : Q.lag + (want - Q.lag) * (1 - Math.exp(-dt / .12)); if (v < .01 && Q.lag < 1e-5) Q.lag = 0;
    const blast = Math.min(1.4, v / 42) * Math.exp(-(s - 5) * (s - 5) / (s < 5 ? 60 : 420)), sh = set.sway / 100 * mo * C.fov * flat * (.0008 + .005 * blast), turn = !past && go ? smooth(.05, .85, Q.tp) : 1, slip = go && t > 0 ? .10 * C.fov * asp * Math.exp(-4 * t) * Math.sin(Math.min(3.14, 5 * t)) : 0;
    const yaw = mix(Math.max(Math.atan2(s, z), -.25), Math.atan2(s, z), turn) - Q.lag - slip + tremor(time, 1) * sh, pit = Math.atan2(mid - h, dist) + tremor(time, 9) * sh;
    C.p.set(-s, h, z); C.near = Math.max(.06, z * .2); look(C, yaw, pit, k, mo); C.roll += mo * tremor(time, 4) * .0004;
    focus(C, now);
    /* for a blink the focus has to catch up: after the lens has snapped, and when the car has just passed */
    C.soft = go ? flat * (.0045 * Math.exp(-4.5 * Math.max(0, t)) * Math.abs(Math.cos(6.5 * t)) * smooth(-.10, .05, t) + .0018 * blast * smooth(0, 6, s) * smooth(26, 14, s)) : 0;
  }
};
