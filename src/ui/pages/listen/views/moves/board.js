/* The small cameras that race broadcasts fix to the vehicle: high on the tail, looking over the rider or the roof (the tail camera of MotoGP, the T-cam of Formula 1), beside the front wheel looking back, and behind the rear corner looking ahead. The vehicle stands still in the picture and the road tears past. It cuts from one to the next, or keeps the one that is set. */
import { rolling, tremor } from '../../../../../view3d/lens.js';
import { mount } from './mount.js';
import { feel, punch } from './play.js';
import { high, side, zoom } from './settings.js';

const H = 0, LONG = [4.6, 3.2, 3.8];
export default {
  id: 'board', name: '轉播車載', rig: 'car', part: true, edge: .75, settings: [{ id: 'at', name: '裝在哪裡', kind: 'pick', options: [[0, '自動切換'], [1, '車尾上方'], [2, '前輪旁'], [3, '後輪旁']], value: 0 }, { ...side }, { ...high(-.2, .8, H), name: '再高一點' }, zoom()],
  aim(C, k) {
    const { V, o, set, dt, busy, time } = k, Q = C.own, m = V.meta, bk = !!m.bike, L = m.L, r = Math.max(...m.ax), b = Math.min(...m.ax), R = m.R[m.ax[0] > m.ax[1] ? 0 : 1], s = set.side || 1, out = V.half + (bk ? .5 : .42), f = feel(C, k);
    /* standing still it is the first one. A cut only while it drives, not while the picture is on its way to something else, and never by itself when the director (auto.js) has chosen it */
    if (Q.n === undefined) { Q.n = k.start ? k.start * 3 | 0 : 0; Q.t = 0; } if (o.v > 3 && !o.calm) Q.t += dt; const to = k.start ? Q.n : o.v < .5 || o.calm ? 0 : Q.t > LONG[Q.n] ? (Q.n + 1) % 3 : Q.n; if (to !== Q.n && !busy) { Q.n = to; Q.t = 0; if (!set.at) C.cut = 1; } const n = set.at ? set.at - 1 : Q.n;
    const [p, t, fov] = [
      [[bk ? -L / 2 - .3 : -.4 * L, V.top + (bk ? .16 : .42) + set.h, 0], [L * 1.1, V.top * (bk ? .5 : .55), 0], bk ? 1.12 : 1.0],
      [[r + R + (bk ? .75 : .85), R + .16 + set.h, s * (out + .06)], [b, R * 1.15, s * (V.half + (bk ? .12 : -.2))], 1.02],
      [[b - R - (bk ? .5 : .7), R + .42 + set.h, s * (out + .1)], [r + 1.2, R * 1.5, s * V.half * (bk ? .1 : .7)], .98]
    ][n], shake = rolling(o.v) * Math.min(1, o.v / 60) * .004;      // it shakes with the vehicle, a very little
    p[1] = Math.max(.27, p[1]); mount(C, k, p, [t[0], t[1] + tremor(time, 2) * shake * 3, t[2] + tremor(time, 6) * shake * 3], fov, true, { sharp: true }); punch(C, f);
  }
};
