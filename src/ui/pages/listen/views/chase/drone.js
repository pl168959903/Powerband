/* A drone behind and above the vehicle, drifting slowly from one side to the other. Under a ceiling it flies just below that. */
import { back, drift, mount } from './mount.js';

export default {
  id: 'drone', name: '空拍跟隨', rig: 'car', edge: .5,
  aim(C, k) {
    const { V, here } = k, y = Math.min(4.7, (here.camera.ceiling || 9) - .36), z = 1.5, to = [V.meta.L * .22, V.top * .3, 0], d = back(k, V.meta.L / 2 + 4, 16, .74, d => [-d, y, z], to);
    mount(C, k, [-d + drift(k, 1) * .8, y + drift(k, 2) * .2, z + drift(k, 3) * 2.4], to, .3);
  }
};
