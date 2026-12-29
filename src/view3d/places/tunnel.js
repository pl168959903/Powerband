/* Road tunnel. */
import { ASPHALT, boxG, every, extrude, many, mat, solid } from '../surface.js';

const T = THREE;
export default {
  id: 'tunnel', name: '隧道',
  sound: { dry: .75, wet: .9, tail: 3.2, echo: [[19, .7], [41, .6], [73, .5], [118, .35]] },
  lamps: { color: [1, .82, .58], high: 5.35, side: 2.7, every: 10, long: 1.4, middle: -1.65, body: { strong: 2.2, high: 5.35, long: 1.4 } },
  fog: .0034, haze: [.26, .82 * .26, .58 * .26], back: [.26, .213, .15], exposure: 1.35,
  camera: { lane: [-6.1, 2.75], far: 3.3, height: z => z > 2.7 ? 1.95 : 1.5, ground: z => z > 2.9 ? .9 : 0, top: 4.4, side: [-6.6, 3.4] },
  build
};
function build() {
  const G = new T.Group(), X = 420, C = -1.65, H = 5.55, arch = []; for (let i = 0; i <= 28; i++) { const a = Math.PI * (i / 28); arch.push([C + H * Math.cos(a), 3.1 + 3.75 * Math.sin(a)]); }
  const wall = mat(`vec2 w = vec2(wx, P.y); vec4 a = texture2D(nz, w * vec2(.021, .05)), b = texture2D(nz, w * vec2(.31, .07)), f = texture2D(nz, vec2(wx, P.z + P.y) * 1.1); vec3 al; float g; if (P.y < 3.1 && abs(P.z - ${C.toFixed(2)}) > ${(H - .1).toFixed(2)}) { al = vec3(.52, .52, .48) * (.86 + .18 * a.g); al *= mix(.42, 1., smoothstep(.7, 2.3, P.y + .9 * a.b)) * (1. - .28 * smoothstep(.55, .9, b.g) * smoothstep(3.1, .9, P.y)); al *= 1. - .55 * max(band(mod(wx, 2.) - 1., 0., .014), band(P.y, 2.0, .012)); g = .62; al = mix(al, vec3(.02, .16, .10), band(P.y, 2.98, .16)); } else { al = vec3(.150, .145, .135) * (.55 + .55 * f.r) * (.7 + .6 * a.g); al *= 1. - .5 * band(mod(wx, 12.) - 6., 0., .05); al = mix(al, al * .45, smoothstep(.6, .8, b.b) * .6); g = .04; }
    c = lit(al, N, P, V, g, 1.);`, {});
  G.add(solid(extrude([[C + H, .9], ...arch, [C - H, .9]], -X, X), wall));
  G.add(solid(extrude([[-6.35, 0], [2.95, 0]], -X, X), mat(`vec2 w = vec2(wx, P.z); float g, lz = P.z > -1.825 ? P.z : P.z + 3.65; vec3 al = asphalt(w, lz, g) * .92; vec3 wh = vec3(.6), ye = vec3(.62, .38, .05); paintLine(al, g, band(P.z, 1.93, .15), wh, w); paintLine(al, g, band(P.z, -1.825, .13) + band(P.z, -2.08, .13), ye, w); paintLine(al, g, band(P.z, -5.55, .15), wh, w); al *= 1. - .4 * band(mod(wx, 12.) - 6., 0., .03); N = normalize(vec3((texture2D(nz, w * 1.7).r - .4) * .06, 1., (texture2D(nz, w * 1.7 + .5).r - .4) * .06)); g += .12; c = lit(al, N, P, V, g, under(P));`, { head: ASPHALT })));
  const kerb = mat(`vec4 a = texture2D(nz, vec2(wx * .2, (P.y + P.z) * .6)); vec3 al = vec3(.24, .235, .22) * (.6 + .6 * a.g); if (abs(N.z) > .5) { al *= .8 + .2 * smoothstep(0., .4, P.y); float s = step(.5, fract(wx / 2.)); al = mix(al, mix(vec3(.55), vec3(.03), s), band(P.y, .78, .2) * .75); } c = lit(al, N, P, V, .15, 1.);`);
  G.add(solid(extrude([[2.95, 0], [2.95, .9], [3.95, .9]], -X, X), kerb), solid(extrude([[-7.25, .9], [-6.35, .9], [-6.35, 0]], -X, X), kerb));
  const pipe = (z, y, r) => { const p = []; for (let i = 0; i <= 8; i++) { const a = -i / 8 * 6.2832; p.push([z + r * Math.cos(a), y + r * Math.sin(a)]); } return extrude(p, -X, X); }, dull = mat(`vec4 a = texture2D(nz, vec2(wx * .1, P.y)); c = lit(vec3(.30, .30, .29) * (.7 + .4 * a.g), N, P, V, .35, 1.);`, { side: T.DoubleSide });
  G.add(solid(pipe(3.80, 1.85, .025), dull), solid(pipe(3.80, 1.45, .02), dull), solid(extrude([[3.45, 4.62], [3.0, 5.0], [3.05, 5.07], [3.5, 4.69]], -X, X), dull), solid(extrude([[-6.75, 4.62], [-6.3, 5.0], [-6.35, 5.07], [-6.8, 4.69]], -X, X), dull));
  /* lamps, jet fans, signs, cat's eyes */
  const cube = boxG(1, 1, 1), glow = mat(`c = vK < .5 ? lampC * 26. * lampI * step(N.y, -.5) + vec3(.02) : vK < 1.5 ? vec3(.0, 1.7, .55) : vK < 2.5 ? vec3(1.7, .85, .1) : vec3(1.6, 1.6, 1.5);`, { inst: 1 });
  G.add(many(cube, glow, [...every(10, (i, x) => [[x, 5.40, C - 2.7, 0, 1.4, .13, .30, 0], [x, 5.40, C + 2.7, 0, 1.4, .13, .30, 0]], 5), ...every(10, (i, x) => [[x, .012, 2.15, 0, .10, .03, .09, 2], [x, .012, -5.78, 0, .10, .03, .09, 3]])]));
  const fan = new T.CylinderGeometry(.52, .52, 3.4, 20, 1, true).rotateZ(Math.PI / 2), fm = mat(`N = gl_FrontFacing ? N : -N; vec4 a = texture2D(nz, vec2(wx * .2, P.y)); c = lit(vec3(.36, .37, .37) * (.7 + .4 * a.g) * (gl_FrontFacing ? 1. : .25) * (1. - .5 * band(abs(mod(wx, 150.) - 75.), 1.1, .04)), N, P, V, .4, 1.);`, { inst: 1, side: T.DoubleSide });
  G.add(many(fan, fm, every(150, (i, x) => [[x, 5.95, C - .72, 0], [x, 5.95, C + .72, 0]], 75)));
  const pl = new T.PlaneGeometry(1, 1), lit2 = mat(`vec2 o = vK < .5 ? vec2(0., .25) : vec2(.25, .25), z = vK < .5 ? vec2(.25, .25) : vec2(.125, .25); vec3 t = hexSign(o + vU * z); c = t * 1.5 + lit(t, N, P, V, .3, 1.);`, { inst: 1 });
  G.add(many(pl, lit2, [...every(50, (i, x) => [[x, 2.55, 3.86, Math.PI, 1.0, .5, 1, 0], [x, 2.55, -7.16, 0, 1.0, .5, 1, 0]], 25), ...every(100, (i, x) => [[x, 1.75, 3.84, Math.PI, .7, .7, 1, 1], [x, 1.75, -7.14, 0, .7, .7, 1, 1]], 32)]));
  return G;
}
