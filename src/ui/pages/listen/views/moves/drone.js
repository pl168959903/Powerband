/* A drone: behind and above, then nearly straight above the vehicle, then swinging round before it. It leans into its turns. Under a ceiling it flies just below that, and leaves out the place above. */
import { back, drift, mount } from './mount.js';
import { around, feel, punch, tour } from './play.js';
import { across, far, high, play, under, zoom } from './settings.js';

export default {
  id: 'drone', name: '空拍跟隨', rig: 'car', edge: .5, settings: [far(), across(1.5), high(1.5, under(4.7), 4.7), play(), zoom()],
  aim(C, k) {
    const { V, here, set } = k, L = V.meta.L, y = Math.min(set.h, (here.camera.ceiling || 9) - .36), z = set.z, f = set.far / 100, near = L / 2, s = Math.sign(z) || 1, q = feel(C, k), d = near + (back(k, near + 4, 16, .74, d => [-d, y, z], [L * .22, V.top * .3, 0]) - near) * f, high1 = y - V.top > 2.2;
    const p = tour(C, k, [
      { hold: 2.6, move: 3.0, x: -d, y, z, tx: L * .22, ty: V.top * .3, base: .3, air: 1 },
      ...high1 ? [{ hold: 1.8, move: 3.8, x: -.42 * L, y, z: .25 * s, tx: .16 * L, ty: 0, base: .5, air: 1.12 }] : [],      // the road as a line, the vehicle on it
      { ...high1 ? around(k, s, 50, 1.3 * f, y * .72) : { x: -d, y: y * .8, z: -z }, hold: 1.8, move: 4.8, tx: high1 ? -.06 * L : L * .22, ty: V.top * .3, base: .35, air: 1.05 }
    ]);
    mount(C, k, [p.x - 1.2 * q.pull + drift(k, 1) * .6, p.y + drift(k, 2) * .2, p.z + drift(k, 3) * 1.6], [p.tx, p.ty, 0], p.base, false, { air: p.air, roll: .06 * p.bank * s + .012 * drift(k, 4) }); punch(C, q);
  }
};
