/* Street race: low and wide, once right round the vehicle at speed, then back the other way. It lingers where the vehicle looks best and whips through what lies between. As the chase through Shibuya in Tokyo Drift, where the camera goes all the way round the cars. */
import { clamp } from '../../../../../util.js';
import { mix } from '../../../../../view3d/math.js';
import { drift, mount } from './mount.js';
import { around, feel, going, punch, roomy, soft, unit } from './play.js';
import { far, high, play, side, under, zoom } from './settings.js';

const FAST = 7.4, FROM = 38, WAY = [[0, 1.3, 4.3], [142, .9, 6.6]], LAP = WAY.reduce((a, [, h, m]) => a + h + m, 0);      // degrees gone round, seconds it stays there, seconds to the next one
export default {
  id: 'street', name: '街頭環繞', rig: 'car', edge: .7, settings: [{ ...side }, far(), high(.25, under(2), .5), play(), zoom()],
  aim(C, k) {
    const { V, set, o } = k, Q = C.own, m = V.top * .44, s = roomy(k), full = set.play / 100, go = o.calm ? 0 : going(o.v), q = feel(C, k); if (!go) Q.t = Q.n = 0; else Q.t = (Q.t ?? (k.start || 0) * LAP) + k.dt * go;
    /* there and back: the second lap is the first one, backwards */
    let t = Q.t % (2 * LAP), a = 0, w = 0; const home = t > LAP; if (home) t = 2 * LAP - t; for (const [i, [deg, hold, move]] of WAY.entries()) { if (t > 0) { const e = soft((t - hold) / move); a = mix(deg, WAY[i + 1]?.[0] ?? 360, e); w = 4 * e * (1 - e); } t -= hold + move; }
    /* when the vehicle slows down the camera goes back to where it began, the shorter way round. A hard brake would hurry it, so there is a limit to how fast it goes: metres a second */
    a *= full; if (go > .999 && full > .99) Q.n = a > 180 ? 1 : 0; a = (a - 360 * (Q.n || 0)) * go; w *= go * full;
    /* where a wall keeps it near, it goes higher instead */
    const d = 1.06 * set.far / 100, place = a => { const c = around(k, s, FROM + a, d, set.h + w * .55, .7); c.y += .6 * Math.max(0, Math.abs(Math.sin((FROM + a) * Math.PI / 180)) * d * unit(V) - Math.abs(c.z)); return c; };
    if (Q.a === undefined || k.fresh && !go) Q.a = a; const step = ((a - Q.a) % 360 + 540) % 360 - 180, p = place(Q.a), to = place(Q.a + clamp(step, -9, 9)), far = Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z); Q.a += clamp(step, -9, 9) * Math.min(1, FAST * k.dt / (far || 1)); const c = place(Q.a);
    mount(C, k, [c.x - .7 * q.pull + drift(k, 1) * .2, c.y + drift(k, 2) * .05, c.z + drift(k, 3) * .15], [.04 * V.meta.L, m, 0], .72, false, { air: 1.05, roll: .09 * w * s * (home ? -1 : 1) }); punch(C, q);
  }
};
