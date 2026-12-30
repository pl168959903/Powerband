/* Buildings: towers that stand along the road, and the city on the horizon, which is part of the sky. By day glass and stone, in the evening lit windows, at night also the red lamps on the roofs. */
import { abs, exp, float, floor, fract, fwidth, max, min, mix, mod, normalize, select, smoothstep, step, vec2, vec3 } from '../../three.js';
import { chance, sq } from './nodes.js';
import { U, boxG, lit, many, mat, noise, skyAt } from './surface.js';

const c3 = (...a) => vec3(...a);
/* how many of the windows are lit: from the lamps along the road and the lights of the town */
const evening = () => max(U.town, smoothstep(0, 90, U.street).mul(.55));
/* what is seen behind the windows: warm or cold light, or nothing.  i: which window, much: how many are lit, 0 .. 1 */
export const inside = (i, much) => { const r = chance(i).toVar(), s = chance(i.add(.37)).toVar(); return mix(c3(1, .66, .34), c3(.74, .88, 1), step(.72, s)).mul(step(r, much)).mul(s.mul(.9).add(.35)); };
/* list: [x, y, z, 0, deep, high, wide, kind]. kind: any number, it says how the front is made: bands of glass, single windows, or balconies */
export function towers(list, o) {
  return many(boxG(1, 1, 1, 0, .5, 0), mat(({ P, N, V, wx, k }) => {
    const top = step(.5, N.y).toVar(), r = fract(k.mul(.381)).toVar(), kind = mod(k, 3).toVar(), across = select(abs(N.x).greaterThan(.5), P.z, wx).toVar(), bay = r.mul(1.6).add(2.4).toVar(), floorH = r.mul(.5).add(3.1).toVar(), q = vec2(across.div(bay), P.y.div(floorH)).toVar(), i = floor(q).add(vec2(k.mul(7), k)).toVar(), f = fract(q).toVar(), blur = max(fwidth(q.x), fwidth(q.y)).toVar();
    /* a window is what lies inside the frame; far away, where one takes less than a pixel, its share */
    const m = select(kind.lessThan(1), vec2(.02, .30), select(kind.lessThan(2), vec2(.20, .24), vec2(.08, .16))).toVar(), soft = blur.mul(.7).add(.01).toVar(), e = min(f, f.oneMinus()).toVar(), pane = smoothstep(m.x.sub(soft), m.x.add(soft), e.x).mul(smoothstep(m.y.sub(soft), m.y.add(soft), e.y)).toVar(); pane.assign(mix(pane, m.x.mul(-2).add(1).mul(m.y.mul(-2).add(1)), smoothstep(.35, .9, blur)));
    const a = noise(vec2(across.mul(.013), P.y.mul(.021))), wall = mix(mix(c3(.34, .33, .31), c3(.20, .21, .23), step(.4, r)), c3(.42, .36, .30), step(.8, r)).mul(a.g.mul(.35).add(.75)).toVar(); wall.mulAssign(smoothstep(.04, .0, e.y).mul(.35).mul(smoothstep(.5, .1, blur)).oneMinus()); wall.assign(mix(wall, c3(.12, .12, .12), top));
    const low = smoothstep(0, 14, P.y).mul(.45).add(.55), glass = pane.mul(top.oneMinus()).toVar(), R = normalize(vec3(V.x.negate(), abs(V.y).add(.08), V.z.negate()).add(N.mul(1.2))), c = mix(lit(wall, N, P, V, .05, low), skyAt(R).mul(.34).add(.004), glass).toVar();
    const some = evening().toVar(), much = r.mul(.25).add(.22).mul(smoothstep(0, .6, some)), on = inside(i, much); c.addAssign(mix(on, c3(.86, .76, .62).mul(much.mul(.75)), smoothstep(.35, .9, blur)).mul(glass).mul(some).mul(.85));
    /* shops at the foot, and the lamps on the roof: slowly on and off */
    c.addAssign(mix(c3(.9, .55, .3), c3(.4, .6, .9), step(.5, fract(r.mul(9)))).mul(smoothstep(5, 3.5, P.y)).mul(some).mul(.32).mul(chance(vec2(floor(across.div(6)), k)).mul(.8).add(.2)).mul(top.oneMinus())); return c;
  }, { inst: 1 }), list, o);
}
/* the red lamps on the roofs of the high ones */
export const beacons = (list, o) => many(boxG(1, 1, 1), mat(({ k }) => c3(2.6, .10, .05).mul(smoothstep(.2, .9, abs(fract(U.uTime.mul(.33).add(k.mul(.17))).sub(.5)).mul(2))).mul(evening().mul(2.2)).add(c3(.05, .01, .01)), { inst: 1 }), list.filter(q => q[5] > 48).flatMap(([x, y, z, , a, h, b, k]) => [[x - a * .42, y + h + .8, z - b * .42, 0, .7, .7, .7, k], [x + a * .42, y + h + .8, z + b * .42, 0, .7, .7, .7, k]]), o);
/* the city on the horizon, in two rows. c: the colour of the sky at d (a direction), az: its angle along the horizon, hz: the colour of the air down there */
export function skyline(c, d, az, hz, clear) {
  for (const [n, high, seed, tint] of [[88, .058, 3.1, .74], [54, .040, 8.7, .52]]) {
    const q = az.mul(n).toVar(), i = floor(q).toVar(), r = chance(vec2(i, seed)).toVar(), s = chance(vec2(i, seed + 2.2)).toVar(), town = exp(sq(az.sub(.12)).mul(-2.2)).add(exp(sq(az.add(2.5)).mul(-7)).mul(.5)).toVar(), h = r.mul(r).mul(.8).add(.2).mul(high).mul(town).toVar(), x = abs(fract(q).sub(.5)), e = max(fwidth(d.y), 2e-4), body = step(x, s.mul(.16).add(.34)).mul(smoothstep(h.add(e), h.sub(e), d.y)).mul(step(.10, town)).mul(step(-.004, d.y)).toVar();
    const w = vec2(q.mul(7), d.y.mul(900)).toVar(), on = inside(floor(w), .30).mul(step(.25, fract(w.x))).mul(step(.3, fract(w.y))); c.assign(mix(c, hz.mul(c3(.80, .90, 1.04)).mul(tint).add(on.mul(evening()).mul(.55)), body.mul(clear)));
  }
}
