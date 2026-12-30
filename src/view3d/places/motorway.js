/* Motorway. The light, by time of day and weather, comes from skies.js. */
import * as T from '../../../three.js';
import { If, abs, atan, cameraPosition, clamp, dot, exp, float, floor, fract, fwidth, length, max, mix, mod, normalize, pow, select, sin, smoothstep, step, vec2, vec3 } from '../../../three.js';
import { LOOP, hash } from '../math.js';
import { band, chance } from '../nodes.js';
import { AIR, outdoors } from '../skies.js';
import { U, asphalt, beyond, boxG, every, extrude, join, leaves, lit, many, mat, noise, paintLine, shadeAt, sign, skyAt, soaked, solid, under, water } from '../surface.js';

/* the lamp posts stand in the middle, with a lamp on either side: metres */
const POSTS = { every: 50, first: 20 };

export default {
  id: 'open', name: '公路',
  outline: { solid: [1.93], dashed: [-1.825, -5.475], centre: [-9.05], rails: [[-10.6, .9], [5.6, .75]], lamps: { every: 50, first: 20, at: -10.9, high: 12.3, arm: 2.75 } },      // the road as lines, for the start screen (ui/start/neon.js): z of the painted lines, z and height of the rails, the lamps
  sound: { dry: 1, wet: 0, tail: .3, echo: [] },
  settings: AIR, light: outdoors({ sun: { bridge: 150 }, lamps: { ...POSTS, color: [1, .86, .66], high: 12.5, side: 2.75, middle: -10.9, long: .3, body: { strong: 3, high: 12.5, long: .3 } } }),      // bridge: where a bridge throws its shadow across the road
  camera: { lane: [-8, 5.1], height: z => Math.max(1.35, z * .21), ground: z => up(z), top: 9 },
  build
};
/* how high the land is beside the road */
const up = z => z < -27 ? Math.min(5.5, (-27 - z) * .30) + Math.max(0, -48 - z) * .05 : z > 6.4 ? Math.min(3.2, (z - 6.4) * .16) + Math.max(0, z - 40) * .06 : 0;
function build() {
  const G = new T.Group(), X = 900, c3 = (...a) => vec3(...a);
  const zs = [420, 160, 90, 40, 26, 15, 9, 6.4, 5.6, 0, -10, -20, -26.2, -27, -32, -40, -46, -60, -110, -220, -420];
  const ground = solid(extrude(zs.reverse().map(z => [z, up(z) - (z > 5.6 || z < -26.2 ? .04 : 0)]), -X, X), mat(({ P, N, V, wx }) => {
    const z = P.z, w = vec2(wx, z).toVar(), road = step(-26.2, z).mul(step(z, 5.6)).toVar(), al = vec3(0).toVar(), g = float(0).toVar(), oc = float(1).toVar(), far = length(P.sub(cameraPosition)).toVar(), wet = float(0).toVar(), deep = float(0).toVar();
    If(road.greaterThan(.5), () => {
      const lz = select(z.greaterThan(-10.2), mod(z.add(1.825), 3.65).sub(1.825), mod(z.add(12.9 + 1.825), 3.65).sub(1.825)).toVar(), top = asphalt(w, lz), wh = c3(.62, .62, .62), ye = c3(.62, .38, .05), ds = clamp(float(2).sub(abs(mod(wx, 10).sub(5))).div(max(fwidth(wx), .01)).add(.5), 0, 1), line = (...at) => at.map(([c, b]) => band(z, c, b)).reduce((a, b) => a.add(b));
      paintLine(top, line([1.93, .16], [-22.0, .16]), wh, w); paintLine(top, line([-1.825, .13], [-5.475, .13], [-14.7, .13], [-18.35, .13]).mul(ds), wh, w); paintLine(top, line([-9.05, .16], [-12.75, .16]), ye, w); al.assign(top.al); g.assign(top.g);
      const seam = band(z, noise(vec2(wx.mul(.02), .5)).g.mul(.02).add(2.25), .02).add(band(z, -5.62, .018)), jt = band(mod(wx, 100).sub(50), 0, .5); al.mulAssign(seam.mul(.55).add(jt.mul(.45)).oneMinus()); const du = smoothstep(2.2, 5.2, z).add(smoothstep(-22.2, -25.5, z)); al.assign(mix(al, c3(.13, .115, .09).mul(noise(w.mul(.5)).g.mul(.6).add(.6)), du.mul(.45)));
      const near = smoothstep(40, 4, far).mul(.10).toVar(); N.assign(normalize(vec3(noise(w.mul(1.7)).r.sub(.4).mul(near), 1, noise(w.mul(1.7).add(.5)).r.sub(.4).mul(near)))); oc.assign(under(P));
      If(U.wet.greaterThan(0), () => { const dry = shadeAt(wx).mul(.7).add(.3); deep.assign(water(w, lz).mul(dry)); al.mulAssign(mix(1, mix(.62, .42, deep), dry)); g.mulAssign(.5); wet.assign(dry); });
    }).Else(() => { const a = noise(w.mul(.021)), b = noise(w.mul(.17)), d = noise(w.mul(vec2(1.3, 1.1))); al.assign(mix(c3(.060, .078, .020), c3(.125, .115, .038), smoothstep(.35, .75, a.g.mul(.7).add(b.b.mul(.3)))).mul(d.r.mul(.75).add(.45).add(b.g.mul(.35)))); al.assign(mix(al, c3(.12, .09, .06), smoothstep(.72, .85, a.b).mul(.5))); N.assign(normalize(N.add(vec3(b.r.sub(.5), 0, b.b.sub(.5)).mul(.7)))); });
    /* mirage: at a grazing angle the hot road mirrors the sky, but never where the vehicle stands */
    const c = lit(al, N, P, V, g, oc).toVar(); If(wet.greaterThan(0), () => { c.addAssign(soaked(P, V, deep).mul(wet)); }); const hot = beyond(far, length(cameraPosition)).mul(smoothstep(.0125, .0045, V.y.add(noise(vec2(wx.mul(.011), U.uTime.mul(.10))).g.sub(.5).mul(.005)))).mul(.85).mul(road).mul(U.hot); return mix(c, skyAt(normalize(vec3(V.x.negate(), .02, V.z.negate()))).mul(.8), hot);
  })); G.add(ground);
  /* crash barriers: W-beam on posts, both outer edges */
  const both = (N, front) => select(front, N, N.negate()).toVar(), W = [[0, .52], [.055, .56], [.055, .60], [.012, .64], [.012, .67], [.055, .71], [.055, .75], [0, .79]], steel = mat(({ P, N, V, wx, front }) => { const n = both(N, front), a = noise(vec2(wx.mul(.13), P.y.mul(1.9))), al = mix(c3(.34, .345, .34).mul(a.g.mul(.4).add(.72)), c3(.20, .12, .06), smoothstep(.75, .9, a.b).mul(.5)); return lit(al.mul(band(mod(wx, 4).sub(2), 0, .012).mul(.6).oneMinus()), n, P, V, .55, 1); }, { side: T.DoubleSide });
  G.add(solid(extrude(W.map(([z, y]) => [5.55 - z, y]), -X, X), steel), solid(extrude(W.map(([z, y]) => [-26.1 + z, y]), -X, X), steel));
  /* reflectors and signs send the light of the headlamps back to where it came from */
  const back = P => U.head.mul(smoothstep(160, 30, P.x)).mul(step(2, P.x)).mul(1.6);
  /* kind 0 galvanised steel, 1 glare screen, 2 pale paint, 3 lamp posts, 4 reflectors, 5 concrete */
  const post = mat(({ P, N, V, wx, k }) => { const a = noise(vec2(wx.mul(.7), P.y.mul(.7))), al = select(k.lessThan(.5), c3(.30, .305, .30).mul(a.g.mul(.5).add(.7)), select(k.lessThan(1.5), c3(.05, .16, .09).mul(a.g.mul(.4).add(.8)), select(k.lessThan(2.5), c3(.62, .60, .52), select(k.lessThan(3.5), c3(.33, .33, .32).mul(a.g.mul(.3).add(.8)), select(k.lessThan(4.5), c3(.9, .35, .02), c3(.26, .25, .235).mul(a.g.mul(.5).add(.7))))))); return lit(al, N, P, V, select(k.lessThan(1.5), float(.4), float(.15)), 1).add(al.mul(back(P)).mul(step(3.5, k)).mul(step(k, 4.5))); }, { inst: 1 }), cube = boxG(1, 1, 1, 0, .5, 0);
  G.add(many(cube, post, [...every(4, (i, x) => [[x, 0, 5.62, 0, .12, .74, .10, 0], [x, 0, -26.2, 0, .12, .74, .10, 0]]), ...every(8, (i, x) => [[x, .79, 5.58, 0, .02, .10, .08, 4], [x, .79, -26.15, 0, .02, .10, .08, 4]]), ...every(2, (i, x) => [x, .98, -10.9, .5, .02, .62, .24, 1])]));
  /* concrete divider */
  G.add(solid(extrude([[-10.55, 0], [-10.74, .34], [-10.80, .98], [-11.0, .98], [-11.06, .34], [-11.25, 0]], -X, X), mat(({ P, N, V, wx }) => { const a = noise(vec2(wx.mul(.05), P.y.mul(.4))), b = noise(vec2(wx.mul(.9), P.y.mul(.22))), al = c3(.30, .29, .27).mul(a.g.mul(.5).add(.62)).mul(b.b.mul(.3).add(.8)).toVar(); al.mulAssign(mix(.45, 1, smoothstep(0, .5, P.y.add(a.b.mul(.25))))); al.mulAssign(band(mod(wx, 6).sub(3), 0, .02).mul(.6).oneMinus()); al.assign(mix(al, c3(.55, .5, .42), smoothstep(.8, .9, b.g).mul(step(P.y, .7)).mul(.6))); return lit(al, N, P, V, .05, 1); })));
  /* lamp posts */
  const pole = new T.CylinderGeometry(.06, .11, 11.5, 10, 1, true).translate(0, 5.75, 0), armG = z => new T.CylinderGeometry(.035, .05, 2.6, 8, 1, true).rotateX(Math.PI / 2 * .93 * z).translate(0, 11.55, 1.25 * z), headG = z => boxG(.30, .09, .72, 0, 11.68, 2.75 * z);
  G.add(many(join([pole, armG(1), armG(-1), headG(1), headG(-1)]), post, every(POSTS.every, (i, x) => [x, .9, -10.9, 0, 1, 1, 1, 3], POSTS.first)));
  { const glass = many(boxG(.24, .03, .56), mat(({ P, N, V }) => lit(c3(.4, .4, .38), N, P, V, .4, 1).add(U.lampC.mul(U.street).mul(step(N.y, .5)).mul(.2)), { inst: 1 }), every(POSTS.every, (i, x) => [[x, 12.53, -13.65, 0], [x, 12.53, -8.15, 0]], POSTS.first)); glass.userData.lamp = true; G.add(glass); }
  /* bridge across and sign gantry. On the listener's side the bridge rests on the bank, not on columns: they would hide the passing vehicle from someone standing 30 m away */
  G.add(many(cube, post, [[150, 6.1, -2.5, 0, 9.4, 1.5, 78, 5], [150, 7.6, -2.5, 0, 9.0, .06, 78, 5], [145.5, 7.6, -2.5, 0, .18, .95, 78, 5], [154.5, 7.6, -2.5, 0, .18, .95, 78, 5], [150, 2, 33.5, 0, 10.4, 4.1, 3, 5], ...[-10.9, -28.2].flatMap(z => [[147.4, 0, z, 0, 1.0, 6.2, 1.0, 5], [152.6, 0, z, 0, 1.0, 6.2, 1.0, 5]]), [150, 5.4, -10.9, 0, 7.6, .8, 1.2, 5], [150, 5.4, -28.2, 0, 7.6, .8, 1.2, 5],
    [420, 0, 6.6, 0, .34, 7.6, .34, 0], [420, 0, -10.9, 0, .34, 7.6, .34, 0], [420, 6.2, -2.1, 0, .16, .16, 17.6, 0], [420, 7.4, -2.1, 0, .16, .16, 17.6, 0], ...Array.from({ length: 12 }, (_, i) => [420, 6.2, -10.2 + i * 1.48, 0, .07, 1.3, .07, 0])]));
  const plate = mat(({ P, N, V, k, uv, front }) => { const t = sign(vec2(uv.x.add(k).mul(.5), uv.y.mul(.5).add(.5))), n = both(N, front); return lit(select(front, t.mul(.8), c3(.3, .3, .3)), n, P, V, .3, 1).add(select(front, t.mul(back(P).mul(.25).add(.10)), c3(0, 0, 0))); }, { inst: 1, side: T.DoubleSide }); G.add(many(new T.PlaneGeometry(1, 1).rotateY(-Math.PI / 2), plate, [[419.7, 7.1, .2, 0, 1, 2.6, 5.2, 0], [419.7, 7.1, -6.3, 0, 1, 2.6, 5.2, 1]]));
  /* trees and bushes on both banks. On the listener's side no leaf reaches nearer than 31.5 m, or it would hang in front of the camera */
  const L = []; for (let i = 0; i < 420; i++) { const l = i % 5 > 1, x = hash(i) * LOOP, z = l ? -34 - 44 * hash(i + .3) ** 1.5 : 34 + 50 * hash(i + .3) ** 1.4, h = 5.5 + 6.5 * hash(i + .6); L.push([x, up(z) - .9, z, 0, h * (.95 + .35 * hash(i + .8)), h, 1, Math.floor(hash(i + .1) * 4)]); } for (let i = 0; i < 420; i++) { const l = i % 5 > 1, z = l ? -29.5 - 14 * hash(i + 7.3) : 33 + 14 * hash(i + 7.3), h = 1.2 + 2.6 * hash(i + 7.6) ** 1.5; L.push([hash(i + 7) * LOOP, up(z) - .4, z, 0, h * 1.7, h * 1.5, 1, Math.floor(hash(i + 7.1) * 4)]); }
  for (const q of L) if (q[2] > 0) { q[2] = Math.max(q[2], 31.5 + q[4] / 2); q[1] = up(q[2]) - .6; }
  const leaf = ({ uv, k }) => leaves(vec2(uv.x.add(k).mul(.25), uv.y));
  G.add(many(new T.PlaneGeometry(1, 1).translate(0, .5, 0), mat(q => { const { P, N, V, uv, k } = q, t = leaf(q), al = t.rgb.mul(t.rgb).mul(1.5).toVar(), r = fract(sin(k.add(floor(P.z)).mul(12.9898)).mul(43758.5453)); al.mulAssign(mix(vec3(1), c3(1.25, 1.05, .7), r.mul(.6))); return lit(al, normalize(N.add(vec3(uv.x.sub(.5).mul(-1.2), 0, 0))), P, V, 0, uv.y.mul(.6).add(.45)).add(al.mul(U.sunC).mul(.35).mul(pow(max(0, dot(V.negate(), U.uSun)), 3))); }, { inst: 1, tall: 1, side: T.DoubleSide, cut: q => leaf(q).a.lessThan(.45) }), L));
  /* sky with thin clouds, and hills far away */
  const sky = solid(new T.SphereGeometry(1400, 32, 24), mat(({ P }) => {
    const d = normalize(P.sub(cameraPosition)).toVar(), c = skyAt(d).toVar(), q = d.xz.div(max(d.y, 0).add(.16)).toVar(), a = noise(q.mul(.05).add(U.uTime.mul(.0002))), b = noise(q.mul(vec2(.21, .13)).add(.4)), n = a.g.mul(.72).add(b.b.mul(.34)).toVar(), up = smoothstep(.015, .16, d.y).toVar(), cl = mix(U.cloud1, U.cloud2, pow(max(0, dot(d, U.uSun)).mul(.5).add(.5), 3)); c.mulAssign(n.sub(.5).mul(U.cloud.w).mul(up).add(1)); c.assign(mix(c, cl, smoothstep(U.cloud.x, U.cloud.y, n).mul(up).mul(U.cloud.z)));
    const az = atan(d.z, d.x).toVar(), h1 = noise(vec2(az.mul(.32), .13)).g.mul(.030).add(.010).add(noise(vec2(az.mul(2.1), .7)).b.mul(.006)), h2 = noise(vec2(az.mul(.53).add(.4), .43)).b.mul(.018).add(.004).add(noise(vec2(az.mul(3.3), .2)).g.mul(.004)), hz = skyAt(normalize(vec3(d.x, .02, d.z))).toVar(), e = max(fwidth(d.y), 2e-4).toVar(), clear = exp(max(0, U.fogD.sub(.0012)).mul(-1100)).toVar(); c.assign(mix(c, hz.mul(c3(.50, .56, .68)), smoothstep(h1.add(e), h1.sub(e), d.y).mul(clear))); c.assign(mix(c, hz.mul(c3(.27, .31, .33)), smoothstep(h2.add(e), h2.sub(e), d.y).mul(clear)));
    /* the lights of a town at the foot of the hills */
    If(U.town.greaterThan(0).and(d.y.greaterThan(-.002)).and(d.y.lessThan(.03)), () => { const q = vec2(az.mul(230), d.y.mul(420)).toVar(), i = floor(q).toVar(), r = chance(i).toVar(), s = chance(i.add(.37)); c.addAssign(mix(c3(1, .62, .28), c3(.8, .9, 1), step(.7, s)).mul(step(.90, r)).mul(smoothstep(.34, .08, length(fract(q).sub(.5)))).mul(smoothstep(h2.add(.004), h2.mul(.3), d.y)).mul(U.town).mul(s.mul(.5).add(.2))); });
    return c;
  }, { side: T.BackSide, nohaze: 1, far: 1, set: { depthWrite: false } })); sky.renderOrder = -5; G.add(sky); return G;
}
