/* From the camera car in front, looking back: the face of the vehicle that follows. */
import { back, drift, mount } from './mount.js';
import { across, far, high, under, zoom } from './settings.js';

export default {
  id: 'front', name: '前方回拍', rig: 'car', edge: .5, settings: [far(), across(1.2), high(.3, under(3), .7), zoom()],
  aim(C, k) {
    const { V, set } = k, { h: y, z } = set, to = [0, V.top * .45, 0], near = V.meta.L / 2, d = near + (back(k, near + 2.2, 14, .72, d => [d, y, z], to) - near) * set.far / 100;
    mount(C, k, [d + drift(k, 1) * .4 - C.ax * .03, y + drift(k, 2) * .05, z + drift(k, 3) * .35], to, .25);
  }
};
