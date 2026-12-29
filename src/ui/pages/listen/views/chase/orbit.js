/* Three metres behind the tail, or wherever it has been turned to: the vehicle is the middle of a ball, and the camera slides over it. */
import { clamp } from '../../../../../util.js';
import { seen, wander, whole, zoomed } from '../../../../../view3d/lens.js';

const T = THREE, A = { p: new T.Vector3(), t: new T.Vector3() }, UPWARD = .17, NEARER = .62;      // UPWARD: how far above the tail it starts. NEARER: under a low ceiling it may come this much closer to look down from higher up
const base = V => (V.meta.bike ? 2.75 : 3.0) + V.meta.L / 2, middle = V => V.top * .46;
/* how far up and down it can be turned: the lens stays above the road and below the ceiling. Dragging stops exactly there */
const range = ({ V, here }) => { const d = base(V), y = middle(V), c = here.camera.ceiling; return [-Math.asin(clamp((y - .25) / d, 0, 1)), c ? Math.asin(clamp((c - y) / (NEARER * d), 0, 1)) : 1.45]; };
/* the camera at the angles a (sideways) and b (up), more metres further away than usual */
function pose(k, a, b, more, zoom, S = A) {
  const { V, here, asp } = k, bk = !!V.meta.bike, L = V.meta.L, hw = V.half, top = V.top, lim = here.camera, cy = middle(V), sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b); let dist = base(V) + more;
  if (lim.side) dist = Math.min(dist, (sa > 0 ? lim.side[1] : -lim.side[0]) / Math.max(1e-3, Math.abs(sa) * cb)); if (lim.ceiling && sb > 0) dist = Math.min(dist, (lim.ceiling - cy) / sb);
  S.t.set(bk ? -.05 : -.1, cy, 0); S.p.set(S.t.x - ca * cb * dist, cy + sb * dist, sa * cb * dist);
  const ds = dist, aw = (L * Math.abs(sa) + 2 * hw * Math.abs(ca)) / (ds - L * .42 * Math.abs(ca)), av = top / (ds - L * .40 * Math.abs(ca)), fov = Math.max(2 * Math.atan(aw / 2 / .74) / Math.max(asp, .4), 2 * Math.atan(av / 2 / (asp > 2 ? .74 : .60)));
  S.fov = zoomed(Math.max(clamp(fov, .3, 1.35), Math.min(whole(S.p, S.t, V.box, asp, .96, .96).fov, 2.2)), zoom); return S;
}
export default {
  id: 'out', name: '繞著車看', hear: 'out', edge: .5, zoom: [.7, 5],
  start: ({ V, asp }) => (V.meta.bike ? .42 : .34) * (asp < 1 ? .8 : 1),
  aim(C, k) {
    const { o, time } = k, O = C.orbit, shake = Math.min(1, o.v / 70), ds = pose(k, this.start(k) + O.a, clamp(UPWARD + O.b, ...range(k)), clamp(C.ax * .035, -.25, .35) + shake * .3, O.zoom, C);
    C.fov = ds.fov * (1 + .10 * shake); const q = (shake * .006 + Math.min(1, o.bangs || 0) * .004) * C.p.distanceTo(C.t) / O.zoom; C.t.y += wander(time * 7, 3) * q; C.t.z += wander(time * 6, 8) * q * .7;
  },
  /* the ear is where the camera is and looks the same way. Zooming only changes the lens, and what the picture does by itself when the vehicle speeds up is not heard */
  ears(C, k, E) { pose(k, this.start(k) + C.orbit.a, clamp(UPWARD + C.orbit.b, ...range(k)), 0, 1, E); },
  /* the finger takes hold of a point of the vehicle, and the ball turns so that this point stays under it */
  grab(C, { V }, ray) { const q = new T.Vector3(); if (!ray.intersectBox(V.box, q)) ray.closestPointToPoint(C.t, q).sub(C.t).setLength(V.half).add(C.t); C.held = q; },
  turn(C, k, dx, dy, pix) {
    const O = C.orbit, [lo, hi] = range(k), a = this.start(k) + O.a, b = clamp(UPWARD + O.b, lo, hi), e = .01, held = C.held || C.t, at = (a, b) => { const S = pose(k, a, b, 0, O.zoom), [x, y] = seen(S.p, S.t, held), z = 1 / Math.tan(S.fov / 2); return [x * z, -y * z]; };
    /* how far that point moves in the picture for one radian, in pixels. Close to the outline of the vehicle it hardly moves: then the ball goes on turning at a sensible speed */
    const z = Math.tan(C.fov / 2) * pix, x0 = at(a, b), sx = (x0[0] - at(a + e, b)[0]) / e * z, sy = b + e < hi ? (at(a, b + e)[1] - x0[1]) / e * z : (x0[1] - at(a, b - e)[1]) / e * z;
    O.a -= dx / Math.max(sx, .15 * pix); O.b = clamp(b + dy / Math.max(sy, .15 * pix), lo, hi) - UPWARD;
  }
};
