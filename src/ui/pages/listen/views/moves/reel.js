/* The kind of film that is made of a car in the street at night: short pieces, each a slow glide close along one thing (the headlamp, the flank, the tail), which begins quickly and then lingers, and between them the whole vehicle. It cuts from one to the next, or keeps the one that is set: then the camera glides there and back without a cut. */
import { mix } from '../../../../../view3d/math.js';
import { drift, mount } from './mount.js';
import { around, feel, going, punch, roomy, unit } from './play.js';
import { far, high, side, zoom } from './settings.js';

const LONG = [4.2, 2.8, 3.2, 2.8, 3.8], H = .6, ease = x => 1 - (1 - x) ** 2.6;      // ease: quick, then slower and slower
export default {
  id: 'reel', name: '街頭美拍', rig: 'car', part: true, edge: .8, settings: [{ id: 'at', name: '拍哪一段', kind: 'pick', options: [[0, '自動'], [1, '前方'], [2, '車燈'], [3, '車側'], [4, '車尾'], [5, '後方']], value: 0 }, { ...side }, far(), high(.3, 1.4, H), { id: 'pace', name: '剪接快慢', kind: 'slide', unit: '%', min: 50, max: 200, step: 10, value: 100 }, zoom()],
  aim(C, k) {
    const { V, set, o, dt, busy } = k, Q = C.own, { meta: g, half, top } = V, L = g.L, bk = !!g.bike, s = roomy(k), f = set.far / 100, h = set.h - H, q = feel(C, k), lamp = V.lamp || { x: .44 * L, y: top * (bk ? .6 : .45), z: bk ? 0 : half * .7 }, lz = s * Math.abs(lamp.z), near = half + (bk ? .85 : .95) * f, y = v => Math.max(.28, v + h);
    if (Q.n === undefined) Q.n = Q.t = 0; const keep = set.at - 1, go = o.calm ? 0 : going(o.v), stands = o.v < .5 || o.calm; Q.t = stands && !Q.n ? 0 : Q.t + dt * go; const len = LONG[keep < 0 ? Q.n : keep] * 100 / set.pace; if (keep >= 0) Q.n = 0; else if (!busy && (stands ? Q.n : Q.t > len)) { Q.n = stands ? 0 : (Q.n + 1) % LONG.length; Q.t = 0; C.cut = 1; }
    const n = keep < 0 ? Q.n : keep, e = keep < 0 ? ease(Math.min(1, Q.t / (LONG[n] * 100 / set.pace))) * (n ? 1 : go) : (.5 - .5 * Math.cos(Math.PI * Q.t / len / 1.4)) * go, glide = (a, b) => a.map((v, i) => mix(v, b[i], e)), all = (a, d, y0) => { const c = around(k, s, a, d * f, y(y0)); return [c.x, c.y, c.z]; };
    /* where the camera is, what it looks at, how wide the lens is; last: the whole vehicle has to fit in */
    const [p, t, fov, whole] = [
      () => [glide(all(34, 1.24, H), all(48, 1.02, H * .8)), [.05 * L, top * .42, 0], .3, 1],
      () => [glide([lamp.x + 1.5 * f, y(lamp.y + .1), lz + s * .95 * f], [lamp.x + .35, y(lamp.y + .02), lz + s * (bk ? .95 : .85) * f]), glide([lamp.x - .1, lamp.y, lz * .8], [lamp.x - .35, lamp.y - .04, lz]), .62],
      () => [glide([.62 * L, y(.5), s * (near + .1)], [.02 * L, y(.56), s * (near + .25)]), glide([.05 * L, top * .42, s * half * .6], [-.36 * L, top * .4, s * half * .6]), .86],
      () => [glide([-.5 * L - .5 * f, y(.62), s * (half + .55 * f)], [-.5 * L - 1.25 * f, y(.7), -s * half * .35]), [-.44 * L, top * .46, 0], .8],
      () => [glide(all(150, 1.0, H * .75), all(138, 1.26, H * 1.1)), [0, top * .42, 0], .3, 1]
    ][n]();
    mount(C, k, [p[0] + drift(k, 1) * .06, p[1] + drift(k, 2) * .03, p[2] + drift(k, 3) * .06], t, fov * (k.asp < 1 ? 1.1 : 1), !whole, { air: 1.03, sharp: !whole }); punch(C, q);
  }
};
