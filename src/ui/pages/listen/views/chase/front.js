/* From the camera car in front, looking back: the face of the vehicle that follows. */
import { back, drift, mount } from './mount.js';

export default {
  id: 'front', name: '前方回拍', rig: 'car', edge: .5,
  aim(C, k) {
    const { V } = k, bk = !!V.meta.bike, y = bk ? .82 : .66, z = V.half * .8 + (bk ? .75 : .6), to = [0, V.top * .45, 0], d = back(k, V.meta.L / 2 + 2.2, 14, .72, d => [d, y, z], to);
    mount(C, k, [d + drift(k, 1) * .4 - C.ax * .03, y + drift(k, 2) * .05, z + drift(k, 3) * .35], to, .25);
  }
};
