/* A camera car in the next lane: it drops back to the rear quarter, runs up past the vehicle to the front wheel, and comes back beside it. When the vehicle gathers speed it gets away from the camera a little; when it brakes the camera overshoots. */
import { back, drift, mount } from './mount.js';
import { around, feel, punch, roomy, soft, tour } from './play.js';
import { far, high, play, side, under, zoom } from './settings.js';

const H = .9;
export default {
  id: 'side', name: '並排跟車', rig: 'car', edge: .5,
  settings: [{ ...side }, far(), { id: 'x', name: '前後位置', kind: 'slide', unit: 'm', min: -4, max: 4, step: .1, value: .5 }, high(.3, under(3), H), play(), zoom()],
  aim(C, k) {
    const { V, here, set } = k, L = V.meta.L, right = roomy(k), room = right > 0 ? here.camera.lane[1] : -here.camera.lane[0], f = set.far / 100, m = V.top * .46, up = set.h - H, q = feel(C, k);
    const z0 = back(k, V.half + 1.8, room, .8, d => [set.x, set.h, d], [0, m, 0]) * f, to = (a, d, y, more) => { const p = around(k, right, a, d * f, Math.max(.3, y + up)); return { ...p, x: p.x + set.x - .5, ...more }; };
    const p = tour(C, k, [
      { hold: 2.4, move: 2.2, x: set.x, y: set.h, z: right * z0, tx: 0, ty: m, base: .3, air: 1 },
      to(138, 1.12, .55, { hold: 1.6, move: 3.4, tx: .20 * L, ty: m, base: .4, air: 1.06 }),       // the rear quarter, with room to drive into
      ...room > 4 ? [to(58, 1.02, .45, { hold: 1.8, move: 2.4, tx: .06 * L, ty: m * .95, base: .5, air: 1 })] : []         // low before the front wheel; only where there is room to pass the whole vehicle
    ]);
    const pull = room > 4 ? 1.1 * q.pull : 0;      // in a narrow place the lens is as wide as it gets already
    mount(C, k, [p.x - pull + drift(k, 1) * .3, p.y + drift(k, 2) * .05, right * Math.max(right * p.z, z0 * (1 - .32 * soft((Math.abs(p.x - set.x) - L * .32) / (L * .5)))) + drift(k, 3) * .15], [p.tx - .22 * pull, p.ty, 0], p.base, false, { air: p.air, roll: .035 * p.bank * right }); punch(C, q);
  }
};
