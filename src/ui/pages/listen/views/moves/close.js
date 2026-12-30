/* A camera clamped to the vehicle, low beside the tail: the rear wheel turning, and the tailpipe. */
import * as T from '../../../../../../three.js';
import { clamp } from '../../../../../util.js';
import { rolling, seen, tremor } from '../../../../../view3d/lens.js';
import { mount } from './mount.js';
import { feel, punch, tour } from './play.js';
import { far, high, play, side as which, zoom } from './settings.js';

const p = new T.Vector3(), t = new T.Vector3(), q = new T.Vector3();
export default {
  id: 'close', name: '輪圈與排氣', rig: 'car', part: true, edge: .7, settings: [{ ...which }, far(), high(.2, 1.2, .5), play(), zoom()],      // part: it does not show the whole vehicle
  aim(C, k) {
    const { V, asp, o, time, set } = k, m = V.meta, bk = !!m.bike, r = m.ax[0] < m.ax[1] ? 0 : 1, R = m.R[r], pipe = (m.exh || []).filter(p => !set.side || p[2] * set.side > -.05).sort((a, b) => Math.abs(b[2] + .01) - Math.abs(a[2] + .01) || b[2] - a[2])[0] || [m.ax[r] - R, R, V.half * .6 * (set.side || 1)], side = set.side || (pipe[2] < -.05 ? -1 : 1), out = set.far / 100;
    const wheel = [m.ax[r], R, side * (bk ? .08 : V.half * .9)], to = [0, 1, 2].map(i => (pipe[i] + wheel[i]) / 2), at = [Math.min(pipe[0], m.ax[r]) - (bk ? .75 : 1.05) * out, set.h, side * (V.half + (bk ? .75 : 1.0) * out)];
    p.set(...at); t.set(...to); let need = 0; for (const [x, y, z, w] of [[...pipe, .10], [wheel[0], wheel[1] + R, wheel[2], .04], [wheel[0], wheel[1] - R, wheel[2], .04], [wheel[0] + R, wheel[1], wheel[2], .04]]) { const [a, b, d] = seen(p, t, q.set(x, y, z)); need = Math.max(need, (Math.abs(a) + w / d) / asp, Math.abs(b) + w / d); }
    const shake = rolling(o.v) * Math.min(1, o.v / 60) * .0012, f = feel(C, k), sill = [m.ax[r] + .15 * m.L, R * 1.05, side * V.half], place = (x, y, z, to, fov, hold, move) => ({ x, y, z, tx: to[0], ty: to[1], tz: to[2], fov, hold, move }), z1 = side * (V.half + (bk ? .62 : .8) * out);
    /* wheel and pipe; the pipe alone; along the sill, past the wheel, towards the front */
    const w = tour(C, k, [place(...at, to, clamp(2 * Math.atan(need / .92), .4, 1.7), 2.4, 1.8), place(pipe[0] - .8 * out, Math.max(.22, set.h * .8), pipe[2] + side * (bk ? .5 : .62) * out, pipe, clamp(2 * Math.atan(.42 / Math.min(1, asp)), .4, 1.2), 1.6, 2.0), place(m.ax[r] - R * 1.9, set.h * 1.15, z1, sill, clamp(2 * Math.atan(.62 / Math.min(1, asp)), .5, 1.4), 1.6, 2.2)]);
    mount(C, k, [w.x, w.y, w.z], [w.tx, w.ty + tremor(time, 2) * shake, w.tz + tremor(time, 6) * shake], w.fov, true); punch(C, f);
  }
};
