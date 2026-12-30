/* What makes the moves along the way lively: the camera walks from one place to the next (tour), and it feels what the driver does (feel). While the vehicle stands there is nothing of it: the first place, and no movement at all. */
import { clamp } from '../../../../../util.js';
import { mix, smooth } from '../../../../../view3d/math.js';

/* how much of all this there is at v metres a second. Between 22 and a standstill the camera finds its way back to the first place: any later and it would have to run */
export const going = v => smooth(.5, 22, v);
export const soft = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
/* the unit in which these moves measure how far away they are, in metres: grows with the vehicle, but a motorcycle is not looked at from half as far */
export const unit = V => .55 * V.meta.L + 1.9;
/* a place around the vehicle: degrees from the nose (0) over the side (90) to the tail (180), on the right (side 1) or left (-1); d in units; y in metres. Towards the walls it goes slower and slower, and never through them; where they are near it stands further ahead or behind instead.  wide: for a camera that goes all the way round: how far to both sides of the middle the change from one wall to the other is spread, as the sine of the angle */
export function around({ V, here, asp }, side, a, d, y, wide = 0) {
  if (asp < 1.256) d *= 1.18;      // an upright picture: further back, or the lens would have to be too wide
  const r = a * Math.PI / 180, [lo, hi] = here.camera.lane, sin = side * Math.sin(r), z = sin * d * unit(V), room = z > 0 ? hi : -lo, off = room => clamp(4.4 / room, 1, 1.4); return { x: Math.cos(r) * d * unit(V) * (wide ? mix(off(-lo), off(hi), smooth(-wide, wide, sin)) : off(room)), y, z: z / (1 + Math.abs(z / room) ** 6) ** (1 / 6) };
}
/* the side with more room; to the right, the side of the sun, if both are wide enough */
export const roomy = ({ here, set }) => { const [a, b] = here.camera.lane; return set.side || (b > 4.5 || b >= -a ? 1 : -1); };
/* places = [{ hold, move, ...numbers }]: each is kept for `hold` seconds, then the camera needs `move` seconds to the next one. Gives the numbers for now, and bank: 0 while it is kept, 1 or -1 in the middle of the way (to the front or back). The clock runs only while the vehicle does, and each time from the first place on; set.play: how much of it, in percent. k.start (0 to 1, from auto.js): begin at one of the places, just before the camera sets off.
   k.fresh means nothing here: it also comes every 600 metres, where the road closes on itself, and with every change of the resolution, and the camera must not jump then */
export function tour(C, k, places) {
  const Q = C.own, go = going(k.o.v), by = k.o.calm ? 0 : go * (k.set.play ?? 100) / 100; if (!go) Q.n = Q.at = 0; else if (Q.n === undefined) { Q.n = k.start ? k.start * places.length | 0 : 0; Q.at = k.start ? places[Q.n].hold - .5 : 0; } Q.at += k.dt * go; const at = i => places[(Q.n + i) % places.length];
  while (Q.at > at(0).hold + at(0).move) { Q.at -= at(0).hold + at(0).move; Q.n++; } const a = at(0), b = at(1), e = soft((Q.at - a.hold) / a.move), out = {}; for (const i in a) out[i] = mix(places[0][i], mix(a[i], b[i], e), by);
  out.bank = 4 * e * (1 - e) * by * Math.sign((b.x || 0) - (a.x || 0)); return out;
}
/* pull: the vehicle gathers speed (1) or brakes (-1). rev: near the red line. kick: a higher gear has just gone in. jolt: it has just backfired. All 0 to 1, soft, and nothing while it stands */
export function feel(C, { o, dt, set }) {
  const Q = C.own, go = o.calm ? 0 : going(o.v) * (set.play ?? 100) / 100, lag = t => 1 - Math.exp(-dt / t); if (Q.pull === undefined) Object.assign(Q, { pull: 0, rev: 0, kick: 0, jolt: 0, up: 0, hit: 0, gear: o.gear });
  Q.pull += (clamp((C.ax || 0) / 6, -1, 1) - Q.pull) * lag(.7); Q.rev += (smooth(.62, .98, (o.rpm || 0) / (o.red || 1e9)) - Q.rev) * lag(.35); Q.up *= Math.exp(-dt / .22); if (o.gear !== Q.gear) { if (!o.cvt && o.gear > Q.gear && o.thr > .3) Q.up = 1; Q.gear = o.gear; } Q.hit = Math.max(Math.min(1, o.bangs || 0), Q.hit * Math.exp(-dt / .16)); Q.kick += (Q.up - Q.kick) * lag(.04); Q.jolt += (Q.hit - Q.jolt) * lag(.04);      // not at once: a row of bangs would make the picture shiver
  return { pull: Q.pull * go, rev: Q.rev * go, kick: Q.kick * go, jolt: Q.jolt * go };
}
/* what kick and jolt do to every one of them: the lens closes in a little and comes back */
export const punch = (C, f) => { C.fov *= 1 - .05 * f.kick - .035 * f.jolt; C.roll += .008 * f.jolt; };
