/* From the camera car in front, looking back: from far away with a long lens the vehicle stands flat and large before its road; then the camera drops back until the nose is right before a wide lens. The vehicle stays as large as it was: only what lies behind it falls away (a dolly zoom). It comes up when it gathers speed and falls back when it brakes. */
import { back, drift, mount } from './mount.js';
import { feel, punch, tour } from './play.js';
import { across, far, high, play, under, zoom } from './settings.js';

const H = .7, Z = 1.2;
export default {
  id: 'front', name: '前方回拍', rig: 'car', edge: .5, settings: [far(), across(Z), high(.3, under(3), H), play(), zoom()],
  aim(C, k) {
    const { V, here, set } = k, L = V.meta.L, near = L / 2, m = V.top * .45, s = Math.sign(set.z) || 1, f = set.far / 100, up = set.h - H, dz = set.z - Z * s, q = feel(C, k), max = here.camera.ceiling ? 9.5 : 12;
    const d0 = near + (back(k, near + 2.2, 14, .72, d => [d, set.h, set.z], [0, m, 0]) - near) * f, at = (d, y, z, more) => ({ x: near + d * f, y: Math.max(.3, y + up), z: z * s + dz, ...more });
    const p = tour(C, k, [
      { hold: 2.2, move: 2.6, x: d0, y: set.h, z: set.z, tx: 0, ty: m, base: .25, air: 1 },
      at(1.7, .42, .25, { hold: 1.7, move: 4.0, tx: .10 * L, ty: m * .9, base: .7, air: 1 }),         // the nose, close and low
      at(max, 1.05, -.9, { hold: 2.4, move: 3.4, tx: 0, ty: m, base: .06, air: 1.22 })                 // far ahead, a long lens
    ]);
    mount(C, k, [p.x - Math.min(1.1, (p.x - near) * .16) * q.pull + drift(k, 1) * .3, p.y + drift(k, 2) * .05, p.z + drift(k, 3) * .3], [p.tx, p.ty, 0], p.base, false, { air: p.air }); punch(C, q);
  }
};
