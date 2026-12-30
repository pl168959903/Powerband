/* Right behind the tail, close to the road: tailpipes, flames and the wide rear. The vehicle gets away under power and comes close when it brakes; now and then the camera looks past it on one side or the other. Nothing is out of focus here. */
import { drift, mount } from './mount.js';
import { feel, punch, tour } from './play.js';
import { far, high, play, under, zoom } from './settings.js';

const H = .5;
export default {
  id: 'tail', name: '車尾緊咬', rig: 'car', edge: .7, settings: [far(), { id: 'z', name: '左右位置', kind: 'slide', unit: 'm', min: -3, max: 3, step: .1, value: .6 }, high(.25, under(2.5), H), play(), zoom()],
  aim(C, k) {
    const { V, set } = k, L = V.meta.L, near = L / 2, m = V.top * .44, bk = !!V.meta.bike, f = set.far / 100, z = set.z, q = feel(C, k), fast = Math.min(1, k.o.v / 60), at = (d, y, z, more) => ({ x: -near - d * f, y: Math.max(.25, y + set.h - H), z, tx: .1 * L, ty: m, ...more });
    const p = tour(C, k, [
      { hold: 2.4, move: 1.9, ...at(bk ? 2.1 : 2.5, H, z, { base: .7, air: 1.1 }) },
      { hold: 1.5, move: 2.2, ...at(bk ? 1.5 : 2, .34, 0, { base: .85, air: 1.2, ty: V.top * .6 }) },                    // straight behind, lower. More room, and aimed higher: from so near, a square tail or a wing is larger than the outline that whole() goes by
      { hold: 1.7, move: 2.3, ...at(bk ? 1.9 : 2.2, .62, -Math.sign(z || 1) * (V.half + .75), { base: .75, air: 1.06, tx: .3 * L }) }      // a look past it
    ]);
    mount(C, k, [p.x - (1.5 * Math.max(0, q.pull) + .4 * Math.min(0, q.pull)) + drift(k, 1) * .25, p.y + drift(k, 2) * .04, p.z + drift(k, 3) * .2], [p.tx, p.ty, 0], p.base * (1 + .12 * fast), false, { air: p.air, roll: .03 * p.bank, sharp: true }); punch(C, q);
  }
};
