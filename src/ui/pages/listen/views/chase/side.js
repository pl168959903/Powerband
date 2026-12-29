/* A camera car in the next lane: the vehicle from the side, always the same distance away, while the road rushes by. */
import { back, drift, mount } from './mount.js';

export default {
  id: 'side', name: '並排跟車', rig: 'car', edge: .5,
  aim(C, k) {
    const { V, here } = k, [a, b] = here.camera.lane, right = b > 4.5 || b >= -a ? 1 : -1, y = V.meta.bike ? .95 : .88, to = [0, V.top * .46, 0], d = back(k, V.half + 1.8, right > 0 ? b : -a, .8, d => [V.meta.L * .16, y, d], to);      // on the side of the sun, if there is room
    mount(C, k, [V.meta.L * .16 + drift(k, 1) * .55 - C.ax * .03, y + drift(k, 2) * .06, right * d + drift(k, 3) * .15], to, .3);
  }
};
