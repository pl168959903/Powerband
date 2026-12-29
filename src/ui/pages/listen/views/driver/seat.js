/* The driver's own eyes, or the rider's. */
import { clamp } from '../../../../../util.js';
import { rolling, wander, zoomed } from '../../../../../view3d/lens.js';

export default {
  id: 'in', name: '駕駛的眼睛', hear: 'in', inside: true, edge: .5, zoom: [.8, 3],
  aim(C, k) {
    const { o, V, time, asp } = k, m = V.meta, bk = !!m.bike, e = V.eye, O = C.orbit;
    const shake = Math.min(1, o.v / 70), vib = shake * .0016 * rolling(o.v); C.p.set(e[0] - C.ax * .006, e[1] + C.pit * .4 + wander(time * 9, 2) * vib, e[2] + wander(time * 8, 7) * vib * .6);
    const fov = clamp(asp > 1.9 ? .84 : bk ? 1.18 : 1.02, .5, 1.25) + .10 * shake, dn = (bk ? -.44 : clamp(V.low + fov * .46, -.34, -.115)) + O.b, ya = O.a; C.fov = zoomed(fov, O.zoom);
    C.t.set(C.p.x + Math.cos(dn) * Math.cos(ya) * 10, C.p.y + Math.sin(dn) * 10, C.p.z + Math.cos(dn) * Math.sin(ya) * 10);
  },
  /* the ear is the driver's: it stays where it is and turns with the head */
  ears(C, k, E) { const a = C.orbit.a; E.p.set(0, 1.1, 0); E.t.set(Math.cos(a), 1.1, Math.sin(a)); },
  /* what the finger has hold of stays under it; pix = how many pixels one radian is */
  turn(C, k, dx, dy, pix) { const O = C.orbit; O.a = clamp(O.a - dx / pix, -2.6, 2.6); O.b = clamp(O.b + dy / pix, -.7, .6); }
};
