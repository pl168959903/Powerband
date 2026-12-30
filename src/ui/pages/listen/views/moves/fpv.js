/* A racing drone: it hunts the vehicle from behind, skims along the side, swings round ahead of the nose, climbs, and lets the vehicle shoot through below while it turns over and dives after it. It leans into every bend. As in films of cars chased by FPV drones: there the dive over the car as it passes below is the signature. */
import { drift, mount } from './mount.js';
import { around, feel, punch, roomy, tour } from './play.js';
import { far, high, play, side, under, zoom } from './settings.js';

const H = 1;
export default {
  id: 'fpv', name: '穿越機', rig: 'car', part: true, edge: .6, settings: [{ ...side }, far(), high(.3, under(2.4), H), play(), zoom()],      // part: while it passes over the roof it is too near for all of it
  aim(C, k) {
    const { V, here, set } = k, L = V.meta.L, s = roomy(k), f = set.far / 100, m = V.top * .42, h = set.h - H, q = feel(C, k), roof = Math.min(V.top + 1.7, (here.camera.ceiling || 9) - .4), at = (side, a, d, y, hold, move, more) => ({ ...around(k, side, a, d * f, Math.max(.3, y + h)), hold, move, tx: .06 * L, ty: m, base: .75, air: 1.02, lean: .16, ...more }), pass = s * (V.half + .75);
    const p = tour(C, k, [
      at(s, 146, 1.12, H, 1.3, 2.2),                                                             // on its tail, off to one side
      at(s, 92, 1.02, .55, .2, 2.0, { tx: .16 * L, lean: .12 }),                                 // low along the flank
      at(s, 24, 1.10, .62, .7, 2.0, { tx: .2 * L, lean: .2 }),                                   // round ahead of the nose, looking back
      { x: .62 * L, y: Math.max(.3, roof + h), z: pass * .8, tx: -.12 * L, ty: m * .7, base: 1.05, air: 1, lean: .34, hold: .05, move: 1.9 },      // up; the vehicle comes through below
      { x: -.95 * L * f, y: Math.max(.3, roof * .82 + h), z: pass * .5, tx: .3 * L, ty: m, base: .8, air: 1.02, lean: .2, hold: .3, move: 2.3 }      // turned over, and down after it
    ]);
    mount(C, k, [p.x - .9 * q.pull + drift(k, 1) * .35, p.y + drift(k, 2) * .12, p.z + drift(k, 3) * .3], [p.tx, p.ty, 0], p.base, false, { air: p.air, roll: p.lean * p.bank * s + drift(k, 4) * .03 }); punch(C, q);
  }
};
