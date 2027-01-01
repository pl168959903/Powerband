/* What the cameras share: getting the whole vehicle in, what is in focus, and the shake of a hand-held camera. */
import * as T from '../../three.js';
import { clamp } from '../util.js';
import { smooth } from './math.js';

/* shake: smooth wandering, and a quick tremble. None at all when the device is set to less motion */
let still = 1;
export const steady = on => {
  still = on ? 0 : 1;
};
export const wander = (t, k) => still * (Math.sin(t * 1.7 + k) * 0.5 + Math.sin(t * 3.1 + k * 2.3) * 0.3 + Math.sin(t * 6.7 + k * 4.1) * 0.2);
export const tremor = (t, k) => still * (Math.sin(t * 43 + k * 1.7) * 0.45 + Math.sin(t * 27 + k * 3.1) * 0.35 + Math.sin(t * 59 + k * 5.3) * 0.2);
/* 0 while the vehicle stands: whatever shakes must be multiplied by this, so that a parked vehicle is sharp and calm. Only the slow sway of a hand-held camera (HAND in moves/stand.js) may stay */
export const rolling = v => smooth(0.5, 14, v);

const f = new T.Vector3(),
  r = new T.Vector3(),
  u = new T.Vector3(),
  d = new T.Vector3(),
  UP = new T.Vector3(0, 1, 0);
/* where the point q appears for a camera at p that looks at t: right, up (both over the distance) and the distance along the view */
export function seen(p, t, q) {
  f.subVectors(t, p).normalize();
  r.crossVectors(f, UP).normalize();
  u.crossVectors(r, f);
  d.subVectors(q, p);
  const z = d.dot(f);
  return [d.dot(r) / z, d.dot(u) / z, z];
}
/* the outline of the vehicle: lower and narrower at both ends than in the middle.  [share of the length, of the height, of the width] */
const HULL = [-1, 1].flatMap(x =>
  [-1, 1].flatMap(z => [
    [x, 0, z * 0.68],
    [x, 0.72, z * 0.68],
    [x * 0.72, 0, z],
    [x * 0.72, 0.84, z],
    [x * 0.3, 1, z * 0.75]
  ])
);
/* the vehicle (moved ahead by x), seen from p looking at t: the angle that brings all of it into the window, when it may take the share w of the width and h of the height; and its nearest and furthest point */
const c = new T.Vector3();
export function whole(p, t, box, asp, w, h, x = 0) {
  let k = 0,
    near = 1e9,
    far = 0;
  for (const [i, j, l] of HULL) {
    c.set((i > 0 ? box.max.x : -box.min.x) * i + x, j * box.max.y, (l > 0 ? box.max.z : -box.min.z) * l);
    const [a, b, z] = seen(p, t, c);
    if (z < 0.05) {
      k = 9;
      near = 0.05;
      continue;
    }
    k = Math.max(k, Math.abs(a) / asp / w, Math.abs(b) / h);
    near = Math.min(near, z);
    far = Math.max(far, z);
  }
  return { fov: 2 * Math.atan(k), near, far };
}
/* depth of field, by the distance in space, for the camera moves: the vehicle (n: what whole() says) and all that is nearer is sharp. Behind it things get softer little by little: what is a few metres behind is still clear, the trees are soft, the hills most of all.  A real lens blurs the foreground too, but that looks wrong here.
   OPEN: how wide the lens is open, in metres. As with a real lens it only shows when the vehicle fills the picture */
const OPEN = 0.028;
export function focus(C, n) {
  C.blur = OPEN / 2 / Math.tan(C.fov / 2) / n.far;
  C.clear = n.far;
  C.fade = Math.max(40, n.far * 1.3);
}
/* the lens turned to a closer (above 1) or wider picture */
export const zoomed = (fov, by) => clamp(2 * Math.atan(Math.tan(fov / 2) / by), 0.01, 2.2);
