/* Road tunnel. */
import * as T from '../../../three.js';
import { If, abs, float, fract, max, mix, mod, normalize, select, smoothstep, step, vec2, vec3 } from '../../../three.js';
import { band } from '../nodes.js';
import { U, asphalt, boxG, every, extrude, lit, many, mat, noise, paintLine, sign, solid, under } from '../surface.js';

export default {
  id: 'tunnel', name: '隧道',
  sound: { dry: .75, wet: .9, tail: 3.2, echo: [[19, .7], [41, .6], [73, .5], [118, .35]] },
  lamps: { color: [1, .82, .58], high: 5.35, side: 2.7, every: 10, long: 1.4, middle: -1.65, body: { strong: 2.2, high: 5.35, long: 1.4 } },
  fog: .0034, haze: [.26, .82 * .26, .58 * .26], back: [.26, .213, .15], exposure: 1.35, dark: true, beam: 1.15, cabin: [.8, 1.2],
  camera: { lane: [-6.1, 2.75], far: 3.3, height: z => z > 2.7 ? 1.95 : 1.5, ground: z => z > 2.9 ? .9 : 0, top: 4.4, side: [-6.6, 3.4] },
  build
};
function build() {
  const G = new T.Group(), X = 420, C = -1.65, H = 5.55, arch = [], c3 = (...a) => vec3(...a), both = (N, front) => select(front, N, N.negate()).toVar(); for (let i = 0; i <= 28; i++) { const a = Math.PI * (i / 28); arch.push([C + H * Math.cos(a), 3.1 + 3.75 * Math.sin(a)]); }
  /* tiles up to 3.1 m, bare concrete above */
  const wall = mat(({ P, N, V, wx }) => {
    const w = vec2(wx, P.y).toVar(), a = noise(w.mul(vec2(.021, .05))), b = noise(w.mul(vec2(.31, .07))), f = noise(vec2(wx, P.z.add(P.y)).mul(1.1)), al = vec3(0).toVar(), g = float(0).toVar(), seams = max(band(mod(wx, 2).sub(1), 0, .014), band(P.y, 2.0, .012)).toVar(), joint = band(mod(wx, 12).sub(6), 0, .05).toVar(), edge = band(P.y, 2.98, .16).toVar();
    If(P.y.lessThan(3.1).and(abs(P.z.sub(C)).greaterThan(H - .1)), () => { al.assign(c3(.52, .52, .48).mul(a.g.mul(.18).add(.86))); al.mulAssign(mix(.42, 1, smoothstep(.7, 2.3, P.y.add(a.b.mul(.9)))).mul(smoothstep(.55, .9, b.g).mul(smoothstep(3.1, .9, P.y)).mul(.28).oneMinus())); al.mulAssign(seams.mul(.55).oneMinus()); g.assign(.62); al.assign(mix(al, c3(.02, .16, .10), edge)); })
      .Else(() => { al.assign(c3(.150, .145, .135).mul(f.r.mul(.55).add(.55)).mul(a.g.mul(.6).add(.7))); al.mulAssign(joint.mul(.5).oneMinus()); al.assign(mix(al, al.mul(.45), smoothstep(.6, .8, b.b).mul(.6))); g.assign(.04); }); return lit(al, N, P, V, g, 1);
  });
  G.add(solid(extrude([[C + H, .9], ...arch, [C - H, .9]], -X, X), wall));
  G.add(solid(extrude([[-6.35, 0], [2.95, 0]], -X, X), mat(({ P, V, wx }) => {
    const w = vec2(wx, P.z).toVar(), z = P.z, top = asphalt(w, select(z.greaterThan(-1.825), z, z.add(3.65)).toVar()), wh = c3(.6, .6, .6), ye = c3(.62, .38, .05); top.al.mulAssign(.92); paintLine(top, band(z, 1.93, .15), wh, w); paintLine(top, band(z, -1.825, .13).add(band(z, -2.08, .13)), ye, w); paintLine(top, band(z, -5.55, .15), wh, w);
    const N = normalize(vec3(noise(w.mul(1.7)).r.sub(.4).mul(.06), 1, noise(w.mul(1.7).add(.5)).r.sub(.4).mul(.06))); return lit(top.al.mul(band(mod(wx, 12).sub(6), 0, .03).mul(.4).oneMinus()), N, P, V, top.g.add(.12), under(P));
  })));
  const kerb = mat(({ P, N, V, wx }) => { const a = noise(vec2(wx.mul(.2), P.y.add(P.z).mul(.6))), face = step(.5, abs(N.z)), al = c3(.24, .235, .22).mul(a.g.mul(.6).add(.6)).mul(mix(1, smoothstep(0, .4, P.y).mul(.2).add(.8), face)), s = step(.5, fract(wx.div(2))); return lit(mix(al, mix(vec3(.55), vec3(.03), s), band(P.y, .78, .2).mul(.75).mul(face)), N, P, V, .15, 1); });
  G.add(solid(extrude([[2.95, 0], [2.95, .9], [3.95, .9]], -X, X), kerb), solid(extrude([[-7.25, .9], [-6.35, .9], [-6.35, 0]], -X, X), kerb));
  const pipe = (z, y, r) => { const p = []; for (let i = 0; i <= 8; i++) { const a = -i / 8 * 6.2832; p.push([z + r * Math.cos(a), y + r * Math.sin(a)]); } return extrude(p, -X, X); }, dull = mat(({ P, N, V, wx }) => lit(c3(.30, .30, .29).mul(noise(vec2(wx.mul(.1), P.y)).g.mul(.4).add(.7)), N, P, V, .35, 1), { side: T.DoubleSide });
  G.add(solid(pipe(3.80, 1.85, .025), dull), solid(pipe(3.80, 1.45, .02), dull), solid(extrude([[3.45, 4.62], [3.0, 5.0], [3.05, 5.07], [3.5, 4.69]], -X, X), dull), solid(extrude([[-6.75, 4.62], [-6.3, 5.0], [-6.35, 5.07], [-6.8, 4.69]], -X, X), dull));
  /* lamps (kind 0), cat's eyes (2 amber, 3 white), jet fans, signs */
  const cube = boxG(1, 1, 1), glow = mat(({ N, k }) => select(k.lessThan(.5), U.lampC.mul(26).mul(U.lampI).mul(step(N.y, -.5)).add(vec3(.02)), select(k.lessThan(2.5), c3(1.7, .85, .1), c3(1.6, 1.6, 1.5))), { inst: 1 });
  G.add(many(cube, glow, [...every(10, (i, x) => [[x, 5.40, C - 2.7, 0, 1.4, .13, .30, 0], [x, 5.40, C + 2.7, 0, 1.4, .13, .30, 0]], 5), ...every(10, (i, x) => [[x, .012, 2.15, 0, .10, .03, .09, 2], [x, .012, -5.78, 0, .10, .03, .09, 3]])]));
  const fan = new T.CylinderGeometry(.52, .52, 3.4, 20, 1, true).rotateZ(Math.PI / 2), fm = mat(({ P, N, V, wx, front }) => lit(c3(.36, .37, .37).mul(noise(vec2(wx.mul(.2), P.y)).g.mul(.4).add(.7)).mul(select(front, float(1), float(.25))).mul(band(abs(mod(wx, 150).sub(75)), 1.1, .04).mul(.5).oneMinus()), both(N, front), P, V, .4, 1), { inst: 1, side: T.DoubleSide });
  G.add(many(fan, fm, every(150, (i, x) => [[x, 5.95, C - .72, 0], [x, 5.95, C + .72, 0]], 75)));
  const pl = new T.PlaneGeometry(1, 1), lit2 = mat(({ P, N, V, k, uv }) => { const out = k.lessThan(.5), t = sign(select(out, vec2(0, .25), vec2(.25, .25)).add(uv.mul(select(out, vec2(.25, .25), vec2(.125, .25))))); return t.mul(1.5).add(lit(t, N, P, V, .3, 1)); }, { inst: 1 });
  G.add(many(pl, lit2, [...every(50, (i, x) => [[x, 2.55, 3.86, Math.PI, 1.0, .5, 1, 0], [x, 2.55, -7.16, 0, 1.0, .5, 1, 0]], 25), ...every(100, (i, x) => [[x, 1.75, 3.84, Math.PI, .7, .7, 1, 1], [x, 1.75, -7.14, 0, .7, .7, 1, 1]], 32)]));
  return G;
}
