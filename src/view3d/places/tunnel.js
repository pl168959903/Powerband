/* Road tunnel: a bored tube, enamelled panels up to 3.1 m, bare rings of concrete above. */
import * as T from '../../../three.js';
import { If, abs, atan, exp, float, floor, fract, length, max, min, mix, mod, normalize, select, smoothstep, step, vec2, vec3 } from '../../../three.js';
import { sign } from '../kit/patterns.js';
import { every, near } from '../kit/placing.js';
import { boxG, extrude, rod, rods } from '../kit/shapes.js';
import { LOOP, NEAR } from '../math.js';
import { Lamps } from '../render/inputs/lamps.js';
import { mover } from '../render/inputs/movers.js';
import { paved } from '../render/matter/asphalt.js';
import { mat } from '../render/matter/index.js';
import { paintLine, spots } from '../render/matter/patterns.js';
import { many, solid } from '../render/matter/placing.js';
import { under } from '../render/shadows/ground.js';
import { band, chance, sq } from '../render/tools/nodes.js';
import { noise } from '../render/tools/noise.js';
import { cell } from '../textures.js';

export default {
  id: 'tunnel', name: '隧道', loop: LOOP,
  sound: { dry: .75, wet: .9, tail: 3.2, echo: [[19, .7], [41, .6], [73, .5], [118, .35]] },
  lamps: { color: [1, .82, .58], high: 5.35, side: 2.7, every: 10, long: 1.4, middle: -1.65 },
  fog: .0034, dust: .018, back: [.26, .213, .15], exposure: 1.5, dark: true, beam: 1.15,
  camera: { lane: [-6.1, 2.75], far: 3.3, height: z => z > 2.7 ? 1.95 : 1.5, ground: z => z > 2.9 ? .9 : 0, top: 4.4, side: [-6.6, 3.4] },
  build
};
/* C: the middle, H: half as wide as the tube.  DOOR: where the ways out are (every so many metres, the first one), CALL: the same for the emergency telephones */
const C = -1.65, H = 5.55, DOOR = [200, 60], CALL = [100, 32], c3 = (...a) => vec3(...a), away = (wx, [d, x]) => mod(wx.sub(x).add(d / 2), d).sub(d / 2);
function build() {
  const G = new T.Group(), X = 1500, arch = [], both = (N, front) => select(front, N, N.negate()).toVar(); for (let i = 0; i <= 28; i++) { const a = Math.PI * (i / 28); arch.push([C + H * Math.cos(a), 3.1 + 3.75 * Math.sin(a)]); }
  const wall = mat(({ W, N, wx }) => {
    const w = vec2(wx, W.y).toVar(), a = spots(w, .021, .05).toVar(), al = vec3(0).toVar(), g = float(0).toVar(), oc = float(1).toVar(), shine = vec3(0).toVar();
    If(W.y.lessThan(3.1).and(abs(W.z.sub(C)).greaterThan(H - .1)), () => {
      /* panels of 2 by 1.1 m, each hung a little differently, so that the lamps break up in them. Water runs down from the joints, spray stands at the bottom, soot at the top */
      const row = step(2, W.y), q = vec2(mod(wx, 2), select(W.y.lessThan(2), W.y.sub(.9), W.y.sub(2))).toVar(), i = vec2(floor(wx.div(2)), row.add(step(W.z, C).mul(7))), r = chance(i).toVar(), r2 = chance(i.add(3.7)).toVar(), edge = min(min(q.x, float(2).sub(q.x)), min(q.y, float(1.1).sub(q.y))).toVar(), run = spots(w, .9, .05, .3).toVar();
      al.assign(c3(.56, .56, .52).mul(r.mul(.10).add(.86)).mul(a.g.mul(.18).add(.86))); N.assign(normalize(N.add(vec3(r.sub(.5).mul(.05), r2.sub(.5).mul(.05), 0))));
      al.mulAssign(mix(.50, 1, smoothstep(.9, 1.9, W.y.add(a.b.mul(.8)).add(run.g.mul(.25)).sub(.35)))); al.mulAssign(smoothstep(.50, .85, run.b).mul(smoothstep(3.1, 1.2, W.y)).mul(.20).oneMinus()); al.mulAssign(smoothstep(2.3, 3.2, W.y.add(run.g.mul(.5))).mul(.35).oneMinus());
      al.mulAssign(smoothstep(.0, .22, q.x.sub(.0).min(float(2).sub(q.x))).mul(.14).add(.86));      // dirt keeps to the joints
      const bolt = length(vec2(min(q.x, float(2).sub(q.x)).sub(.09), min(q.y, float(1.1).sub(q.y)).sub(.09))); al.mulAssign(smoothstep(.016, .011, bolt).mul(.45).oneMinus());
      al.mulAssign(smoothstep(.004, .013, edge).mul(.8).add(.2)); al.addAssign(smoothstep(.012, .017, edge).mul(smoothstep(.028, .019, edge)).mul(.05)); g.assign(mix(.30, .66, smoothstep(.9, 1.9, W.y.add(run.g.mul(.4)))));
      al.assign(mix(al, c3(.02, .16, .10).mul(run.g.mul(.4).add(.8)), band(W.y, 2.98, .16)));
      /* around a way out the wall is green, with white stripes, and lit by its sign */
      const d = away(wx, DOOR).toVar(), at = abs(d).toVar(), mark = step(at, 2.6).toVar(), st = step(.5, fract(d.add(W.y).mul(1.1))); al.assign(mix(al, mix(c3(.02, .22, .11), al, step(1.7, at).mul(st)).mul(run.g.mul(.3).add(.8)), mark.mul(step(W.y, 2.88)).mul(.95))); shine.assign(c3(.03, .55, .22).mul(exp(sq(length(vec2(d, W.y.sub(3.0)))).mul(-.55))).mul(al).mul(4)); oc.assign(smoothstep(.62, 1.0, at).mul(.35).add(.65).mul(smoothstep(.9, 1.25, W.y).mul(.35).add(.65)));
    }).Else(() => {
      /* rings of 2 m, each of seven stones, put together out of step, with pockets for the bolts. Black from the exhaust above the lamps, white where water has come through a joint */
      const u = atan(W.y.sub(3.1).mul(H / 3.75), W.z.sub(C)).mul(4.65).toVar(), n = floor(wx.div(2)).toVar(), v = u.add(mod(n, 3).mul(.7)).toVar(), q = vec2(mod(wx, 2), mod(v, 2.09)).toVar(), i = vec2(n, floor(v.div(2.09))), f = noise(vec2(wx, u).mul(.9)).toVar(), run = noise(vec2(wx.mul(.55), u.mul(.06))).toVar(), edge = min(min(q.x, float(2).sub(q.x)), min(q.y, float(2.09).sub(q.y))).toVar();
      al.assign(c3(.170, .163, .150).mul(f.r.mul(.40).add(.66)).mul(f.g.mul(.35).add(.8)).mul(chance(i).mul(.22).add(.86)));
      const p = abs(vec2(abs(q.x.sub(1)).sub(.62), abs(q.y.sub(1.045)).sub(.74))).toVar(), pocket = smoothstep(.012, -.012, max(p.x.sub(.13), p.y.sub(.085))); al.mulAssign(pocket.mul(.62).oneMinus()); al.mulAssign(smoothstep(.010, .022, edge).mul(.72).add(.28));
      al.assign(mix(al, c3(.30, .29, .27), smoothstep(.74, .92, run.b).mul(smoothstep(.35, .02, edge)).mul(.5))); al.assign(mix(al, al.mul(.35), smoothstep(.55, .85, run.g).mul(.6)));
      al.mulAssign(mix(1, .42, smoothstep(5.2, 6.7, W.y.add(run.g.mul(.5)))).mul(smoothstep(3.1, 3.5, W.y).mul(.4).add(.6))); g.assign(.05);
    }); return { color: al, normal: N, gloss: g, open: oc, seen: oc, glow: shine };
  });
  G.add(solid(extrude([[C + H, .9], ...arch, [C - H, .9]], -X, X), wall));
  /* the road, and at both sides a gutter of concrete with a slot, and a grating every 20 m */
  G.add(solid(extrude([[-6.35, 0], [2.95, 0]], -X, X), mat(({ P, W, V, wx: wx0 }) => {
    const z0 = W.z, side0 = select(z0.greaterThan(-1.7), float(2.95).sub(z0), z0.add(6.35)).toVar(), right = select(z0.greaterThan(-1.7), float(-1), float(1)), grateAt = (wx, side) => step(abs(mod(wx, 20).sub(10)), .32).mul(step(abs(side.sub(.22)), .16)), slots = wx => step(fract(wx.mul(22)), .45);      // right: side0 grows that way
    const top = paved(vec2(wx0, z0), P, V, { lane: select(z0.greaterThan(-1.825), z0, z0.add(3.65)), much: smoothstep(.42, .44, side0), holes: { deep: o => { const side = side0.add(o.y.mul(right)).toVar(), grate = grateAt(wx0.add(o.x), side); return mix(step(abs(side.sub(.22)), .025), slots(wx0.add(o.x)), grate).mul(.035); }, most: .035 } }), { w, lane } = top, wx = w.x, z = w.y, wh = c3(.6, .6, .6), ye = c3(.62, .38, .05), a = spots(w, .31, .9).toVar(); top.al.mulAssign(.92); paintLine(top, band(z, 1.93, .15), wh, w); paintLine(top, band(z, -1.825, .13).add(band(z, -2.08, .13)), ye, w); paintLine(top, band(z, -5.55, .15), wh, w);
    const side = select(z.greaterThan(-1.7), float(2.95).sub(z), z.add(6.35)).toVar(), gut = smoothstep(.44, .425, side).toVar(), grate = grateAt(wx, side).toVar();
    const stone = c3(.20, .195, .18).mul(a.g.mul(.5).add(.6)).mul(smoothstep(0, .25, side).mul(.55).add(.45)).mul(band(side, .22, .05).mul(.9).oneMinus()).mul(band(mod(wx, 3), 1.5, .012).mul(.6).oneMinus()).toVar(); stone.assign(mix(stone, mix(c3(.12, .115, .11), c3(.012, .012, .012), slots(wx)), grate)); top.al.assign(mix(top.al, stone, gut)); top.g.assign(mix(top.g, .10, gut)); top.al.mulAssign(band(side, .435, .02).mul(.6).oneMinus());
    /* grime where nobody drives, and what cars have lost */
    top.al.mulAssign(smoothstep(1.3, .3, side).mul(a.b.mul(.5).add(.2)).mul(gut.oneMinus()).oneMinus()); const leak = smoothstep(.66, .80, spots(w, .17, .42, .6).g).mul(exp(sq(lane.mul(1.9)).negate())).toVar(); top.al.mulAssign(leak.mul(.45).oneMinus()); top.g.addAssign(leak.mul(.14));
    const { normal, open } = top.look(), u = under(P).toVar(); return { color: top.al.mul(exp(top.down.mul(-45))).mul(band(mod(wx, 12).sub(6), 0, .03).mul(.4).oneMinus()), normal, gloss: top.g.add(.12), open: u.x.mul(open), seen: u.y };
  })));
  /* the raised walks. On their face the marks of tyres and of what else has touched it */
  const kerb = mat(({ W, N, wx }) => {
    const face = step(.5, abs(N.z)).toVar(), w = vec2(wx, W.y.add(W.z)).toVar(), a = spots(w, .2, .6).toVar(), rub = spots(vec2(wx, W.y), .06, 1.9, .4).toVar(), al = c3(.27, .262, .245).mul(a.g.mul(.5).add(.62)).toVar(), s = step(.5, fract(wx.div(2)));
    al.assign(mix(al, mix(c3(.50, .50, .47), c3(.025, .025, .025), s).mul(a.b.mul(.35).add(.72)), band(W.y, .78, .2).mul(face).mul(smoothstep(.72, .5, spots(w, .9, 1.3).b).mul(.45).add(.5)))); al.mulAssign(smoothstep(.56, .74, rub.g).mul(smoothstep(.75, .25, W.y)).mul(face).mul(.72).oneMinus());
    al.mulAssign(mix(mix(1, .5, smoothstep(3.55, 3.9, abs(W.z.sub(C)).sub(1.65))), smoothstep(0, .5, W.y.add(a.b.mul(.2))).mul(.55).add(.45), face)).mulAssign(band(mod(wx, 6), 3, .014).mul(.7).oneMinus()); al.addAssign(band(W.y, .892, .016).mul(face).mul(.10)); return { color: al, gloss: .15 };
  });
  G.add(solid(extrude([[2.95, 0], [2.95, .88], [2.97, .9], [3.95, .9]], -X, X), kerb), solid(extrude([[-7.25, .9], [-6.37, .9], [-6.35, .88], [-6.35, 0]], -X, X), kerb));
  /* what runs along: hand rails, the trays under the vault with their cables, and the rails that the lamps hang from */
  const dull = mat(({ W, wx }) => ({ color: c3(.30, .30, .29).mul(noise(vec2(wx.mul(.1), W.y)).g.mul(.4).add(.7)).mul(band(mod(wx, 3), 1.5, .02).mul(.5).oneMinus()), gloss: .35 }), { side: T.DoubleSide }), black = mat(({ N }) => ({ color: c3(.022, .022, .024), gloss: .35, open: smoothstep(.2, -.6, N.y).mul(-.5).add(1) }));
  const tray = (z, s, y) => [[-.16, .09], [-.16, 0], [.16, 0], [.16, .09]].map(([a, b]) => [z + a * s, y + b]);
  for (const s of [1, -1]) {
    G.add(solid(rod(C + s * 5.45, 1.85, .025, X), dull), solid(rod(C + s * 5.45, 1.45, .02, X), dull)); for (const [y, n] of [[4.05, 3], [4.45, 2]]) { G.add(solid(extrude(tray(C + s * (y > 4.2 ? 4.92 : 5.12), s, y), -X, X), dull)); G.add(solid(rods(n, i => [C + s * (y > 4.2 ? 4.92 : 5.12) + (i - (n - 1) / 2) * .085, y + .045, .03], X), black)); }
    G.add(solid(extrude([[-.07, .06], [-.07, 0], [.07, 0], [.07, .06]].map(([a, b]) => [C + s * 2.7 + a, 5.52 + b]), -X, X), dull)); }
  const cube = boxG(1, 1, 1), iron = mat(({ W, wx, k }) => ({ color: select(k.lessThan(.5), c3(.26, .26, .25), select(k.lessThan(1.5), c3(.42, .42, .40), c3(.05, .05, .055))).mul(noise(vec2(wx.mul(.3), W.y)).g.mul(.4).add(.72)), gloss: .35 }), { inst: 1 }), hold = [];
  /* kind 0 brackets and hangers, 1 the housings of the lamps, 2 black */
  for (const s of [1, -1]) hold.push(...near(5, (i, x) => [x, 6.0, C + s * 2.7, 0, .03, .96, .03, 0], 2.5), ...near(10, (i, x) => [[x, 5.45, C + s * 2.7, 0, 1.52, .10, .36, 1], [x - .62, 5.50, C + s * 2.7, 0, .05, .06, .40, 0], [x + .62, 5.50, C + s * 2.7, 0, .05, .06, .40, 0]], 5));
  G.add(many(cube, iron, hold, { loop: NEAR }), many(cube, iron, every(2, (i, x) => [1, -1].flatMap(s => [[x, 1.65, C + s * 5.5, 0, .03, .46, .09, 0], [x, 4.02, C + s * 5.27, 0, .035, .035, .62, 0], [x, 4.42, C + s * 5.08, 0, .035, .035, .66, 0]]), 0, 200), { loop: 200 }));      // the smallest ones are a pixel wide 100 m away
  /* lamps, 0, and cat's eyes, which send the light of the headlamps back (2 amber, 3 white) */
  const glow = mat(({ P, N, k }) => ({ color: c3(.3, .3, .3).mul(step(.5, k)).mul(step(.5, N.y)), gloss: .3, glow: select(k.lessThan(.5), Lamps.colour.mul(Lamps.most).mul(step(N.y, -.5).add(step(abs(N.y), .5).mul(.10))).add(vec3(.02)), select(k.lessThan(2.5), c3(1.5, .72, .08), c3(1.4, 1.4, 1.3)).mul(step(N.x, -.5).mul(smoothstep(110, 10, mover(0).to(P).x)).mul(mover(0).head).mul(1.2).add(.22))) }), { inst: 1 });
  { const glass = many(cube, glow, every(10, (i, x) => [[x, 5.385, C - 2.7, 0, 1.4, .05, .30, 0], [x, 5.385, C + 2.7, 0, 1.4, .05, .30, 0]], 5)); glass.userData.lamp = true; G.add(glass); }
  G.add(many(cube, glow, near(10, (i, x) => [[x, .008, 2.15, 0, .10, .028, .10, 2], [x, .008, -5.78, 0, .10, .028, .10, 3], [x + 5, .60, 2.94, 0, .03, .09, .05, 2], [x + 5, .60, -6.34, 0, .03, .09, .05, 3]]), { loop: NEAR }));
  /* jet fans: a tube with grilles at its ends, and what holds it */
  const fan = new T.CylinderGeometry(.52, .52, 3.4, 24, 1, true).rotateZ(Math.PI / 2), fm = mat(({ W, N, wx, front }) => ({ color: c3(.36, .37, .37).mul(noise(vec2(wx.mul(.2), W.y)).g.mul(.4).add(.7)).mul(select(front, float(1), float(.2))).mul(band(abs(mod(wx, 150).sub(75)), 1.1, .04).add(band(abs(mod(wx, 150).sub(75)), 1.62, .05)).mul(.5).oneMinus()), normal: both(N, front), gloss: .4 }), { inst: 1, side: T.DoubleSide });
  const fans = [C - .72, C + .72], grille = mat(({ N, uv, front }) => { const q = uv.sub(.5).mul(2).toVar(), r = length(q).toVar(), a = atan(q.y, q.x), blade = smoothstep(.35, .65, abs(fract(a.mul(8 / 6.2832).add(r.mul(.55))).sub(.5)).mul(2)), hub = step(r, .30), al = mix(c3(.02, .02, .02), c3(.20, .205, .21), blade).toVar(); al.assign(mix(al, c3(.24, .24, .24), hub)); al.assign(mix(al, c3(.38, .38, .37), max(band(fract(r.mul(6)), .5, .14), band(abs(fract(a.mul(4 / 6.2832)).sub(.5)), .5, .03)).mul(.85))); return { color: al, normal: both(N, front), gloss: .3, open: smoothstep(1, .7, r).mul(.4).add(.6) }; }, { inst: 1, side: T.DoubleSide });
  G.add(many(fan, fm, every(150, (i, x) => fans.map(z => [x, 5.95, z, 0]), 75)), many(new T.CircleGeometry(.515, 24).rotateY(Math.PI / 2), grille, every(150, (i, x) => fans.flatMap(z => [[x - 1.66, 5.95, z, 0], [x + 1.66, 5.95, z, 0]]), 75)));
  G.add(many(cube, iron, every(150, (i, x) => fans.flatMap(z => [-1, 1].flatMap(d => [[x + d, 6.62, z - .3, 0, .06, .5, .05, 0], [x + d, 6.62, z + .3, 0, .06, .5, .05, 0], [x + d, 6.44, z, 0, .09, .05, .8, 0]])), 75)));
  /* the ways out: a frame, a door with its bar, two lamps. On both sides, because the vehicle may be seen from either */
  const steel = mat(({ k, uv }) => { const door = k.greaterThan(.5), a = noise(uv.mul(vec2(.3, .7))), bar = band(uv.y, .47, .035).mul(band(uv.x, .5, .8)), pane = step(abs(uv.x.sub(.5)), .16).mul(step(abs(uv.y.sub(.74)), .10)), al = select(door, mix(mix(c3(.05, .20, .12), c3(.50, .50, .48), bar), c3(.02, .03, .03), pane).mul(band(uv.x, .5, .008).mul(.7).oneMinus()), c3(.34, .34, .33)).mul(a.g.mul(.35).add(.75)); return { color: al, gloss: select(door, float(.35), float(.3)), glow: select(door, c3(.02, .10, .05), c3(0, 0, 0)).mul(uv.y) }; }, { inst: 1 });
  const wallZ = s => C + s * (H - .02); G.add(many(cube, steel, every(DOOR[0], (i, x) => [1, -1].flatMap(s => [[x, 1.93, wallZ(s), 0, 1.24, 2.06, .10, 1], [x - .68, 1.96, wallZ(s), 0, .12, 2.12, .24, 0], [x + .68, 1.96, wallZ(s), 0, .12, 2.12, .24, 0], [x, 3.04, wallZ(s), 0, 1.48, .10, .24, 0]]), DOOR[1])));
  /* lit signs, and the cabinets: what they show is in textures.js. The arrows point to the nearest way out */
  const lamp = mat(({ k, uv }) => { const t = sign(k, uv).toVar(); return { color: t.mul(.4), gloss: .3, glow: t.mul(1.35) }; }, { inst: 1 }), plate = mat(({ k, uv }) => { const t = sign(k, uv).toVar(); return { color: t, gloss: .35, glow: t.mul(.16) }; }, { inst: 1 }), pl = new T.PlaneGeometry(1, 1), face = (s, x, y, a, b, n, out = .14) => [x, y, C + s * (H - out), s > 0 ? Math.PI : 0, a, b, 1, cell(n)];
  G.add(many(pl, lamp, [...every(50, (i, x) => (x - DOOR[1]) % DOOR[0] ? [1, -1].map(s => face(s, x, 2.58, 1.2, .30, ((DOOR[1] - x) % DOOR[0] + 1.5 * DOOR[0]) % DOOR[0] - DOOR[0] / 2 > 0 === s > 0 ? 'exitL' : 'exitR')) : null, 10), ...every(DOOR[0], (i, x) => [face(1, x, 3.36, 2.0, .5, 'exitR', .32), face(-1, x, 3.36, 2.0, .5, 'exitL', .32)], DOOR[1]), ...every(300, (i, x) => [[x, 5.34, .1, -Math.PI / 2, .72, .72, 1, cell('go')], [x, 5.34, -3.55, -Math.PI / 2, .72, .72, 1, cell('shut')]], 145)]));
  G.add(many(pl, plate, every(CALL[0], (i, x) => [1, -1].flatMap(s => [face(s, x, 1.9, .62, .62, 'sos', .26), face(s, x + .95, 1.9, .62, .62, 'fire', .26)]), CALL[1])));
  const box = mat(({ k }) => ({ color: select(k.lessThan(.5), c3(.55, .20, .02), select(k.lessThan(1.5), c3(.40, .03, .02), c3(.03, .03, .032))), gloss: .35 }), { inst: 1 });
  G.add(many(cube, box, [...every(CALL[0], (i, x) => [1, -1].flatMap(s => [[x, 1.72, C + s * (H - .12), 0, .72, 1.1, .26, 0], [x + .95, 1.72, C + s * (H - .12), 0, .72, 1.1, .26, 1]]), CALL[1]), ...every(DOOR[0], (i, x) => [1, -1].map(s => [x, 3.36, C + s * (H - .16), 0, 2.08, .56, .30, 2]), DOOR[1]), ...every(300, (i, x) => [[x + .08, 5.34, .1, 0, .14, .80, .80, 2], [x + .08, 5.34, -3.55, 0, .14, .80, .80, 2], [x + .08, 6.1, .1, 0, .04, .8, .04, 2], [x + .08, 6.1, -3.55, 0, .04, .8, .04, 2]], 145)]));
  return G;
}
