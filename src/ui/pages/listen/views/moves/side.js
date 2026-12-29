/* A camera car in the next lane: the vehicle from the side, always the same distance away, while the road rushes by. */
import { back, drift, mount } from './mount.js';
import { far, high, side, under, zoom } from './settings.js';

export default {
  id: 'side', name: '並排跟車', rig: 'car', edge: .5,
  settings: [{ ...side }, far(), { id: 'x', name: '前後位置', kind: 'slide', unit: 'm', min: -4, max: 4, step: .1, value: .5 }, high(.3, under(3), .9), zoom()],      // x: ahead of the vehicle's middle, or behind it
  aim(C, k) {
    const { V, here, set } = k, [a, b] = here.camera.lane, right = set.side || (b > 4.5 || b >= -a ? 1 : -1), { x, h: y } = set, to = [0, V.top * .46, 0], d = back(k, V.half + 1.8, right > 0 ? b : -a, .8, d => [x, y, d], to) * set.far / 100;      // on the side of the sun, if there is room
    mount(C, k, [x + drift(k, 1) * .55 - C.ax * .03, y + drift(k, 2) * .06, right * d + drift(k, 3) * .15], to, .3);
  }
};
