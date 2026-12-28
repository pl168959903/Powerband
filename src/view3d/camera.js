/* The cameras: at the roadside, in the driver's place, and behind the vehicle. */
import { clamp } from '../util.js';
import { mix, smooth } from './math.js';

const T = THREE;
/* smooth wandering of a hand-held camera */
let still = 1; export const steady = on => { still = on ? 0 : 1; };
export const wander = (t, k) => still * (Math.sin(t * 1.7 + k) * .5 + Math.sin(t * 3.1 + k * 2.3) * .3 + Math.sin(t * 6.7 + k * 4.1) * .2);
const tremor = (t, k) => still * (Math.sin(t * 43 + k * 1.7) * .45 + Math.sin(t * 27 + k * 3.1) * .35 + Math.sin(t * 59 + k * 5.3) * .2);
export function camera(cam) {
  /* F = the free part of the picture {x, y, w, h} in page pixels, so that nothing important hides behind the controls */
  const C = { hot: 0, foc: { x: 0, y: 0, z: 9 }, p: new T.Vector3(), t: new T.Vector3(), fov: 40, lag: 0, z: 0, pit: 0, pv: 0, ax: 0, lv: 0, thrust: 0 };
  function aim(o, dt, F, { V, here, orbit, time, fresh, W, H }) {
    const lim = here.camera;
    const m = V.meta, bk = !!m.bike, L = m.L, hw = V.half, top = V.top, asp = F.w / F.h, s = o.s, v = o.v; let fov, near = .06; C.foc.x = C.foc.y = 0; const shake = Math.min(1, v / 70);
    if (o.seat === 'road') {                         // standing at the roadside with a long lens
      let z = o.d; if (lim.far) z = Math.min(z, lim.far); z = Math.max(z, hw + .9); const h = lim.height(z); C.p.set(-s, h, z);
      const ah = s + v * .10, r = Math.hypot(ah, z), si = z / r, co = Math.abs(ah) / r, aw = (L * si + 2 * hw * co) / r, av = (top + L * .10 * co) / r, fill = bk ? .50 : .66; let f = 2 * Math.atan(Math.max(aw / fill / 2 / asp, av / .56 / 2)); f = clamp(f, .024, 1.15 / Math.max(1, asp * .55));
      /* a flyby the way an operator shoots it: look over to the car with a wide lens, punch in, pull back as it comes; past the line stay on it with the wide lens for a moment, punch in again and zoom further the further it gets */
      const go = v > 3 && !o.calm, wide = Math.log(.60 / Math.max(1, asp / 2.2)), tz = Math.log(f), punch = u => u <= 0 ? 0 : 1 - Math.exp(-5.5 * u) * (Math.cos(5.6 * u) + .98 * Math.sin(5.6 * u));
      if (fresh) { C.tp = go ? 0 : 9; C.tx = s > 0 ? (go ? 0 : 9) : -1; C.hz = wide; } C.tp += dt; if (s < 0) C.tx = -1; else if (C.tx < 0) { C.tx = 0; C.hz = Math.max(C.z, wide); } else C.tx += dt;
      const u = s < 0 ? C.tp - 1.0 : C.tx - .60, k = go ? punch(u) : 1, zt = Math.max(tz - .16, mix(s < 0 ? wide : C.hz, tz, k)); C.z = fresh ? zt : C.z + (zt - C.z) * (1 - Math.exp(-dt / (go ? .06 : .4))); fov = Math.exp(C.z);
      const rate = v * z / (s * s + z * z), want = clamp(rate * .022, 0, .10) * fov * asp; C.lag = fresh ? want : C.lag + (want - C.lag) * (1 - Math.exp(-dt / .12)); const blast = Math.min(1.4, v / 42) * Math.exp(-(s - 5) * (s - 5) / (s < 5 ? 60 : 420)), sh = fov * (.0011 + .0016 * Math.min(1, v / 60) + .011 * blast); C.foc.x = go ? .007 * Math.exp(-3.4 * Math.max(0, u)) * Math.abs(Math.cos(6.5 * u)) * smooth(-.12, .05, u) + .0022 * smooth(.9, .3, s < 0 ? C.tp : 9) + .0035 * blast * smooth(0, 6, s) + .0007 * Math.max(0, wander(time * 1.3, 8)) : 0; C.foc.y = .042 / 2 / Math.tan(fov / 2);
      const look = s < 0 && go ? smooth(.05, .85, C.tp) : 1, slip = go && u > 0 ? .10 * fov * asp * Math.exp(-4 * u) * Math.sin(Math.min(3.14, 5 * u)) : 0, yaw = mix(Math.max(Math.atan2(s, z), -.25), Math.atan2(s, z), look) - C.lag - slip + wander(time, 1) * fov * .012 + tremor(time, 1) * sh, dist = Math.hypot(s, z), pit = Math.atan2(top * .47 - h, dist) + wander(time * 1.1, 5) * fov * .012 + tremor(time, 9) * sh; C.foc.z = dist; C.t.set(C.p.x + Math.sin(yaw) * Math.cos(pit) * 10, C.p.y + Math.sin(pit) * 10, C.p.z - Math.cos(yaw) * Math.cos(pit) * 10); near = Math.max(.06, z * .2);
    } else if (o.seat === 'in' && m.eye) {           // the driver's own eyes
      const e = V.eye, vib = shake * .0016 + (o.rough || 0) * .0006; C.p.set(e[0] - C.ax * .006, e[1] + C.pit * .4 + wander(time * 9, 2) * vib, e[2] + C.ax * 0 + wander(time * 8, 7) * vib * .6); fov = clamp(asp > 1.9 ? .84 : bk ? 1.18 : 1.02, .5, 1.25) + .10 * shake; const dn = (bk ? -.44 : clamp(V.low + fov * .46, -.34, -.115)) + orbit.b, ya = orbit.a; C.t.set(C.p.x + Math.cos(dn) * Math.cos(ya) * 10, C.p.y + Math.sin(dn) * 10, C.p.z + Math.cos(dn) * Math.sin(ya) * 10);
    } else {                                         // three metres behind the tail, or wherever it has been turned to
      const a = (bk ? .42 : .34) * (asp < 1 ? .8 : 1) + orbit.a, b = clamp(.17 + orbit.b, -.02, 1.35), dist = (bk ? 2.75 : 3.0) + L / 2 + clamp(C.ax * .035, -.25, .35) + shake * .3, cx = bk ? -.05 : -.1, cy = top * .46; C.p.set(cx - Math.cos(a) * Math.cos(b) * dist, Math.max(.22, cy + Math.sin(b) * dist), Math.sin(a) * Math.cos(b) * dist); if (lim.side) C.p.z = clamp(C.p.z, ...lim.side); if (lim.ceiling) C.p.y = Math.min(C.p.y, lim.ceiling); C.t.set(cx, cy, 0); const ds = C.p.distanceTo(C.t), sa = Math.abs(Math.sin(a)), aw = (L * sa + 2 * hw * Math.abs(Math.cos(a))) / (ds - L * .42 * Math.abs(Math.cos(a))), av = top / (ds - L * .40 * Math.abs(Math.cos(a))); fov = Math.max(2 * Math.atan(aw / 2 / .74) / Math.max(asp, .4), 2 * Math.atan(av / 2 / (asp > 2 ? .74 : .60))); fov = clamp(fov, .3, 1.35) * (1 + .10 * shake); const q = shake * .006 + Math.min(1, o.bangs || 0) * .004; C.t.y += wander(time * 7, 3) * q * ds; C.t.z += wander(time * 6, 8) * q * ds * .7;
    }
    cam.position.copy(C.p); cam.up.set(0, 1, 0); cam.lookAt(C.t); if (o.seat === 'road') cam.rotateZ(wander(time * .7, 3) * .006 + tremor(time, 4) * .0015);
    /* the angle is meant for the free window; the picture itself covers the whole canvas */
    cam.near = near; cam.fov = fov * 180 / Math.PI; cam.aspect = asp; cam.setViewOffset(F.w, F.h, -F.x, -F.y, W, H); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  }
  return { C, aim };
}
