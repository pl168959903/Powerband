/* A camera on its stand beside the road: it does not move, and the vehicle crosses the picture. */
import { focus, rolling } from '../../../../../view3d/lens.js';
import { away, look, post, stand } from './stand.js';

export default {
  id: 'fixed', name: '路邊定鏡', rig: 'road', still: true, edge: .75, settings: [away],
  aim(C, k) {
    const { V, asp, o } = k, { z, h, mid, widest, fit } = stand(k), n = fit(z, 0), wide = V.meta.L / (asp < 1.256 ? .82 : .5) / asp, high = V.top / .6;      // the vehicle takes this share of the width, or of the height
    C.fov = Math.max(n.fov, Math.min(widest, 2 * Math.atan(Math.max(wide, high) / 2 / z))); C.p.set(post(C, k, 0), h, z); C.near = Math.max(.06, z * .2);
    look(C, 0, Math.atan2(mid - h, z), k, rolling(o.v)); focus(C, n);
  }
};
