/* A drone behind and above the vehicle, drifting slowly from one side to the other. Under a ceiling it flies just below that. */
import { back, drift, mount } from './mount.js';
import { across, far, high, under, zoom } from './settings.js';

export default {
  id: 'drone', name: '空拍跟隨', rig: 'car', edge: .5, settings: [far(), across(1.5), high(1.5, under(4.7), 4.7), zoom()],
  aim(C, k) {
    const { V, here, set } = k, y = Math.min(set.h, (here.camera.ceiling || 9) - .36), z = set.z, to = [V.meta.L * .22, V.top * .3, 0], near = V.meta.L / 2, d = near + (back(k, near + 4, 16, .74, d => [-d, y, z], to) - near) * set.far / 100;
    mount(C, k, [-d + drift(k, 1) * .8, y + drift(k, 2) * .2, z + drift(k, 3) * 2.4], to, .3);
  }
};
