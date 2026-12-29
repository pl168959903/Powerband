/* A camera clamped to the vehicle, low beside the tail: the rear wheel turning, and the tailpipe. */
import { clamp } from '../../../../../util.js';
import { rolling, seen, tremor } from '../../../../../view3d/lens.js';
import { mount } from './mount.js';

const T = THREE, p = new T.Vector3(), t = new T.Vector3(), q = new T.Vector3();
export default {
  id: 'close', name: '輪圈與排氣', rig: 'car', part: true, edge: .7,      // part: it does not show the whole vehicle
  aim(C, k) {
    const { V, asp, o, time } = k, m = V.meta, bk = !!m.bike, r = m.ax[0] < m.ax[1] ? 0 : 1, R = m.R[r], pipe = [...m.exh || []].sort((a, b) => Math.abs(b[2] + .01) - Math.abs(a[2] + .01) || b[2] - a[2])[0] || [m.ax[r] - R, R, V.half * .6], side = pipe[2] < -.05 ? -1 : 1;
    const wheel = [m.ax[r], R, side * (bk ? .08 : V.half * .9)], to = [0, 1, 2].map(i => (pipe[i] + wheel[i]) / 2), at = [Math.min(pipe[0], m.ax[r]) - (bk ? .75 : 1.05), Math.max(.36, to[1] + .16), side * (V.half + (bk ? .75 : 1.0))];
    p.set(...at); t.set(...to); let need = 0; for (const [x, y, z, w] of [[...pipe, .10], [wheel[0], wheel[1] + R, wheel[2], .04], [wheel[0], wheel[1] - R, wheel[2], .04], [wheel[0] + R, wheel[1], wheel[2], .04]]) { const [a, b, d] = seen(p, t, q.set(x, y, z)); need = Math.max(need, (Math.abs(a) + w / d) / asp, Math.abs(b) + w / d); }
    const shake = rolling(o.v) * Math.min(1, o.v / 60) * .0012; mount(C, k, at, [to[0], to[1] + tremor(time, 2) * shake, to[2] + tremor(time, 6) * shake], clamp(2 * Math.atan(need / .92), .4, 1.7), true);
  }
};
