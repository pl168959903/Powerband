/* A crane on a camera car: from the front wheel up over the bonnet, round the nose, and down again on the other side. */
import { drift, mount } from './mount.js';
import { around, feel, punch, roomy, tour } from './play.js';
import { far, high, play, side, under, zoom } from './settings.js';

const H = .5;
export default {
  id: 'crane', name: '搖臂環繞', rig: 'car', edge: .55, settings: [{ ...side }, far(), high(.3, under(2), H), { id: 'top', name: '搖臂最高', kind: 'slide', unit: 'm', min: 1, max: under(4.7), step: .1, value: 3 }, play(), zoom()],
  aim(C, k) {
    const { V, here, set } = k, L = V.meta.L, s = roomy(k), f = set.far / 100, m = V.top * .44, q = feel(C, k), top = Math.min(set.top, (here.camera.ceiling || 9) - .36), at = (side, a, d, y, hold, move, more) => ({ ...around(k, side, a, d * f, y), hold, move, tx: 0, ty: m, base: .35, air: 1, ...more });
    const p = tour(C, k, [
      at(s, 40, 1.10, set.h, 2.2, 2.6, { tx: .05 * L }),
      at(s, 72, 1.10, Math.max(set.h, top), .5, 2.8, { ty: m * .8, air: 1.05 }),
      at(-s, 14, 1.25, Math.max(set.h, top * .62), .4, 2.4, { ty: m * .9 }),
      at(-s, 44, 1.05, set.h, 2.0, 2.4, { tx: .05 * L }),
      at(-s, 10, 1.35, Math.max(set.h, top * .5), .3, 2.4, { ty: m * .9 })
    ]);
    mount(C, k, [p.x - .8 * q.pull + drift(k, 1) * .25, p.y + drift(k, 2) * .06, p.z + drift(k, 3) * .15], [p.tx, p.ty, 0], p.base, false, { air: p.air, roll: .045 * p.bank * s }); punch(C, q);
  }
};
