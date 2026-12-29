/* Underground car park. */
import * as T from '../../../three.js';
import { abs, cameraPosition, clamp, cos, dot, exp, float, fract, length, max, min, mix, mod, normalize, pow, reflect, screenCoordinate, screenUV, select, sin, smoothstep, step, vec2, vec3, vec4 } from '../../../three.js';
import { band, dither, sq } from '../nodes.js';
import { U, boxG, every, extrude, haze, lit, many, mat, noise, sign, solid, under } from '../surface.js';

export default {
  id: 'garage', name: '車庫',
  sound: { dry: .85, wet: .5, tail: .9, echo: [[7, .8], [13, .6], [23, .45], [31, .3]] },
  lamps: { high: 2.62, long: 1.25, share: .62, body: { strong: 1.3, high: 2.6, long: 1.2 } },
  fog: .005, haze: [.13, .14, .145], back: [.13, .14, .145], exposure: 1.3, dark: true, beam: 1.15, cabin: [.8, 1.2], mirror: true,      // mirror: the floor reflects the vehicle, softly
  camera: { lane: [-3.2, 3.2], far: 3.05, height: () => 1.45, ground: () => 0, top: 2.1, side: [-7.8, 7.8], ceiling: 2.5 },
  build
};
function build() {
  const G = new T.Group(), X = 420, both = (g, m) => G.add(solid(g, m)), c3 = (...a) => vec3(...a);
  const wall = mat(({ P, N, V, wx }) => {
    const w = vec2(wx, P.y), a = noise(w.mul(vec2(.03, .11))), b = noise(w.mul(.6)), low = P.y.lessThan(1.05), al = select(low, c3(.045, .16, .13), c3(.60, .60, .57)).mul(a.g.mul(.26).add(.82)).mul(b.r.mul(.12).add(.92)).toVar(); al.assign(mix(al, c3(.62, .45, .05), band(P.y, 1.08, .07)));
    al.mulAssign(smoothstep(.25, 0, P.y).mul(.5).mul(a.b.add(.5)).oneMinus()); return lit(al, N, P, V, select(low, float(.45), float(.12)), smoothstep(0, .5, P.y).mul(.25).add(.75));
  });
  both(extrude([[8.8, 0], [8.8, 2.95]], -X, X), wall); both(extrude([[-8.8, 2.95], [-8.8, 0]], -X, X), wall);
  both(extrude([[8.8, 2.95], [-8.8, 2.95]], -X, X), mat(({ P, N, V, wx }) => { const w = vec2(wx, P.z), a = noise(w.mul(.07)), f = noise(w.mul(1.3)); return lit(c3(.34, .335, .32).mul(a.g.mul(.35).add(.7)).mul(f.r.mul(.3).add(.8)).mul(band(mod(wx, 1.2).sub(.6), 0, .02).mul(.35).oneMinus()), N, P, V, .02, 1).add(c3(.012, .012, .011)); }));
  /* kind 0 pillars, 1 beams, else wheel stops */
  const part = mat(({ P, N, V, wx, k }) => {
    const a = noise(vec2(wx.mul(.4).add(P.z), P.y.mul(.3))), s = step(.5, fract(P.y.add(select(abs(N.x).greaterThan(.5), P.z, wx)).mul(2.2))), low = P.y.lessThan(1.25), dirt = a.g.mul(.3).toVar();
    const pillar = select(low, mix(c3(.68, .45, .02), c3(.02, .02, .02), s), c3(.60, .60, .57)).mul(dirt.add(.8)), beam = c3(.38, .375, .36).mul(dirt.add(.75)), stop = mix(c3(.02, .02, .02), c3(.65, .5, .05), step(.5, fract(P.z.mul(3))));
    return lit(select(k.lessThan(.5), pillar, select(k.lessThan(1.5), beam, stop)), N, P, V, select(k.lessThan(.5).and(low), float(.35), float(.15)), smoothstep(0, .4, P.y).mul(.3).add(.7));
  }, { inst: 1 });
  G.add(many(boxG(1, 1, 1, 0, .5, 0), part, [...every(8, (i, x) => [[x, 0, 3.75, 0, .62, 2.95, .62, 0], [x, 0, -3.75, 0, .62, 2.95, .62, 0], [x, 2.62, 0, 0, .42, .34, 17.6, 1]], 4), ...every(2.5, (i, x) => [[x + .6, 0, 8.0, 0, 1.6, .11, .16, 4], [x + .6, 0, -8.0, 0, 1.6, .11, .16, 4]])]));
  const cyl = (z, y, r) => { const p = []; for (let i = 0; i <= 10; i++) { const a = -i / 10 * 6.2832; p.push([z + r * Math.cos(a), y + r * Math.sin(a)]); } return extrude(p, -X, X); }, tube = (...c) => mat(({ P, N, V, wx }) => lit(c3(...c), N, P, V, .5, 1).mul(band(mod(wx, 4).sub(2), 0, .05).mul(.5).oneMinus()));
  both(cyl(2.95, 2.42, .055), tube(.42, .03, .02)); both(cyl(2.72, 2.45, .035), tube(.42, .42, .42)); both(cyl(-2.9, 2.44, .045), tube(.03, .12, .32)); both(extrude([[-5.6, 2.35], [-5.6, 2.80], [-4.8, 2.80], [-4.8, 2.35]], -X, X, true), tube(.40, .41, .42));
  const glow = mat(({ N }) => U.lampC.mul(15).mul(U.lampI).mul(step(N.y, .5)), { inst: 1 }), fit = mat(({ P, N, V }) => lit(c3(.5, .5, .5), N, P, V, .3, 1).add(.03), { inst: 1 }), bx = boxG(1, 1, 1);
  G.add(many(bx, glow, [...every(5, (i, x) => [[x, 2.60, 1.9, 0, 1.2, .032, .032, 0], [x, 2.60, -1.9, 0, 1.2, .032, .032, 0]], 2.5)]), many(bx, fit, every(5, (i, x) => [[x, 2.655, 1.9, 0, 1.3, .05, .11], [x, 2.655, -1.9, 0, 1.3, .05, .11]], 2.5)));
  /* kind 0 to 3 numbers of the bays, 4 the lit way out */
  const num = mat(({ P, N, V, k, uv }) => { const out = k.greaterThan(3.5), t = sign(select(out, vec2(0, .25), vec2(k.mul(.125).add(.375), .25)).add(uv.mul(select(out, vec2(.25, .25), vec2(.125, .25))))); return lit(t, N, P, V, .3, 1).add(t.mul(select(out, float(1.3), float(.03)))); }, { inst: 1 });
  G.add(many(new T.PlaneGeometry(1, 1), num, [...every(8, (i, x) => [[x - .316, 1.72, 3.75, -Math.PI / 2, .5, .5, 1, i % 4], [x - .316, 1.72, -3.75, -Math.PI / 2, .5, .5, 1, i % 4], [x, 1.72, 3.434, Math.PI, .5, .5, 1, i % 4], [x, 1.72, -3.434, 0, .5, .5, 1, i % 4]], 4), ...every(40, (i, x) => [x, 2.42, -.4, -Math.PI / 2, .9, .42, 1, 4], 20)]));
  both(extrude([[-8.8, 0], [8.8, 0]], -X, X), floor0()); return G;
}
/* painted concrete, dulled by tyres and dust: the paint, and what little it reflects. The vehicle comes from a picture of its mirror image (scene.js: mirT; mirS: size of a pixel, how much of the picture's height one unit at one unit's distance takes, and its shape), the rest is worked out here.
   Like on any floor that is not polished, a thing is clear where it touches the floor and gets softer the further it is away; softer upwards more than sideways.  GLOSS: how strongly it reflects at the most. ROUGH: how fast it gets soft */
const GLOSS = .58, ROUGH = .13;
const floor0 = () => mat(({ P, V, wx }) => {
  const w = vec2(wx, P.z), a = noise(w.mul(.06)), b = noise(w.mul(vec2(.5, .43))), d = noise(w.mul(1.6)), az = abs(P.z).toVar(), N = vec3(0, 1, 0), wh = vec3(.58), k = mod(wx, 8).toVar();
  const al = mix(vec3(.035, .135, .105), vec3(.165, .17, .17), smoothstep(3.32, 3.28, az)).mul(a.g.mul(.30).add(.80)).mul(d.r.mul(.14).add(.93)).toVar();
  const ln = band(k, .4, .1).add(band(k, 2.8, .1), band(k, 5.2, .1), band(k, 7.6, .1)).mul(step(3.3, az)).add(band(az, 3.3, .1)); al.assign(mix(al, wh, clamp(ln, 0, 1).mul(b.g.mul(.2).add(.75))));
  const q0 = mod(wx, 20).sub(10).toVar(), ar = step(abs(q0), .9).mul(step(az, .07)).add(step(.5, q0).mul(step(q0, 1.4)).mul(step(az, float(1.4).sub(q0).mul(.42)))); al.assign(mix(al, wh, clamp(ar, 0, 1).mul(.8)));
  const tr = exp(sq(az.sub(.8).mul(3)).negate()).toVar(); al.mulAssign(tr.mul(.28).mul(a.b.mul(.8).add(.4)).oneMinus()); al.mulAssign(smoothstep(.7, .9, b.b).mul(.25).oneMinus());
  const blob = under(P).toVar(), c = haze(lit(al, N, P, V, 0, blob), P).toVar(), e = noise(w.mul(.23)), M = normalize(vec3(d.g.sub(.5).mul(.03).add(e.g.sub(.5).mul(.02)), 1, d.b.sub(.5).mul(.03))), R = reflect(V.negate(), M).toVar(); R.y.assign(max(R.y, .004));
  const sg = select(R.z.lessThan(0), float(-1), float(1)).toVar(), rz = max(abs(R.z), 1e-3).toVar(), t1 = float(3.44).sub(sg.mul(P.z)).div(rz).toVar(), t2 = float(8.8).sub(sg.mul(P.z)).div(rz).toVar(), tc = float(2.62).sub(P.y).div(R.y).toVar();
  const t = min(t2, tc).toVar(), y = P.y.add(R.y.mul(t)), b1 = t.mul(.10).add(.05).toVar(), q = mix(vec3(.05, .15, .12), vec3(.46, .46, .43), smoothstep(float(1.05).sub(b1), b1.add(1.05), y)).mul(select(t2.lessThan(tc), float(1), float(.42))).mul(.62).toVar();
  { const hx = wx.add(R.x.mul(tc)), hz = P.z.add(R.z.mul(tc)), b = tc.mul(.05).add(.06).toVar(), px = abs(fract(hx.div(5)).sub(.5)).mul(5), far = smoothstep(2, 12, b.mul(8)), on = mix(smoothstep(b.add(.6), float(.6).sub(b), px), .24, far).mul(smoothstep(b.add(.03), float(.03).sub(b.mul(.5)), abs(abs(hz).sub(1.9)))).mul(.09).div(b.mul(.5).add(.03)); q.addAssign(U.lampC.mul(on).mul(7).mul(step(tc, t2))); }
  { const hx = wx.add(R.x.mul(t1)).toVar(), y = P.y.add(R.y.mul(t1)).toVar(), b = t1.mul(.11).add(.05).toVar(), px = abs(fract(hx.div(8)).sub(.5)).mul(8), m = smoothstep(b.add(.31), float(.31).sub(b), px).mul(step(y, 2.95)).mul(step(0, t1)), st = mix(step(.5, fract(y.add(hx).mul(2.2))), .5, smoothstep(.02, .16, b)), k = mix(mix(vec3(.60, .40, .02), vec3(.02), st), vec3(.55, .55, .52), smoothstep(float(1.25).sub(b), b.add(1.25), y)).mul(.75); q.assign(mix(q, k, m)); }
  const far = length(P.sub(cameraPosition)).toVar(), off = length(max(abs(P.xz).sub(U.car.xz.mul(vec2(.86, .9))), 0)).toVar(), r = off.mul(ROUGH).add(.006).div(far.add(off)).mul(U.mirS.z).toVar(), turn = dither(screenCoordinate.xy).mul(6.2832).toVar(), s = vec4(0).toVar();
  for (let i = 0; i < 16; i++) { const an = turn.add(i * 2.39996); s.addAssign(U.mirT.sample(screenUV.add(vec2(cos(an).mul(U.mirS.w), sin(an).mul(2.2)).mul(r.mul(Math.sqrt((i + .5) / 16)))))); } s.divAssign(16);
  const worn = clamp(a.b.sub(.5).mul(1.3).add(b.r.sub(.5).mul(.9)).add(.62).sub(tr.mul(.25)), .22, 1), much = pow(max(0, dot(N, V)).oneMinus(), 4.5).mul(GLOSS).add(.02);
  return c.add(q.mul(s.a.oneMinus()).mul(mix(.35, 1, blob)).add(s.rgb).mul(much).mul(worn).mul(exp(far.mul(U.fogD).negate())).mul(step(1e-6, U.mirS.z)));
}, { nohaze: 1 });
