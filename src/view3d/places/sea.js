/* Two suspension bridges in a row, high over a strait, with a block of concrete between them that holds their cables. An expressway with a hard shoulder lies on them.  The light comes from skies.js; the sea is worked out here (sea), near by on a disc and further out as part of the sky (dome.js, shore). */
import * as T from '../../../three.js';
import { If, abs, attribute, cameraPosition, cameraProjectionMatrix, clamp, cross, dot, exp, float, floor, fract, fwidth, length, max, min, mix, mod, normalGeometry, normalize, positionGeometry, positionWorld, pow, reflect, screenCoordinate, select, sin, smoothstep, step, varying, vec2, vec3 } from '../../../three.js';
import { aglow, inside, skyline } from '../city.js';
import { dome } from '../dome.js';
import { LOOP, NEAR, hash } from '../math.js';
import { band, chance, dither, sq } from '../nodes.js';
import { back, board, plates, screens } from '../signs.js';
import { airs, outdoors } from '../skies.js';
import { U, asphalt, boxG, every, extrude, ground as onto, haze, join, lit, many, mat, near as nearby, noise, paintLine, rod, shadeAt, skyAt, soaked, solid, spots, under, water } from '../surface.js';
import { cell } from '../textures.js';

/* metres.  R, L: the edges of our half of the road; MID: the middle of the bridge, the other half is ours turned round it.  PLANE: where the cables hang, RIM: the edge of the deck.  SEA: how high the water lies.
   Along the road all comes again after 1500 m: a tower at FIRST and one SPAN further on, from both a shorter span down to the block at HOLD.  So every tower stands 150 m from the places where the listener may be (0, 600, 1200 ..). LOWEST, TOP: the cable above the road in the middle of the span and on the towers, END: so far from a tower, and so high, it goes into the block. STEP: from hanger to hanger */
const R = 5.35, L = -6.05, MID = -7.4, PLANE = 8.2, RIM = 8.9, SEA = -62, TWICE = 1500, FIRST = 150, SPAN = 900, HOLD = 1350, LOWEST = 3, TOP = 93, END = [270, 3], DIP = 8.1, STEP = 15, LAMP = { every: 40, first: 20, high: 11.4, side: 2.75 };
const twice = l => [...l, ...l.map(x => x + TWICE)], TOWERS = twice([FIRST, FIRST + SPAN]), BLOCKS = twice([HOLD]), other = z => 2 * MID - z;
/* a bridge out at sea is brighter at night than the open road: its cables and towers are lit, from dusk on (town).  The moon stands where the sun was. bridge: the shade of a tower, which the low sun throws a little to one side */
const SHADE = { bridge: TOWERS.map(x => x - 8.5) }, MORE = {
  day: { clear: { fog: .0006, sun: SHADE } },
  dusk: { clear: { town: .8, sun: SHADE }, cloudy: { town: .9 }, rain: { town: .9 } },
  night: { clear: { sun: { at: [.72, .27, .64], light: [.030, .036, .050], glow: [[.012, .015, .022], [.05, .06, .085]] } }, cloudy: { town: 1 }, rain: { town: .8 } }
};

export default {
  id: 'sea', name: '跨海大橋',
  outline: { solid: [1.9, -5.4], dashed: [-1.75], centre: [], rails: [[L - .1, 1.2], [R + .1, 1.2]], lamps: { every: LAMP.every, first: LAMP.first, at: MID, high: LAMP.high, arm: LAMP.side } },
  sound: { dry: 1, wet: .1, tail: .5, echo: [], sides: [] },
  settings: airs({}), light: outdoors({ lamps: { every: LAMP.every, first: LAMP.first, color: [1, .86, .66], high: LAMP.high, side: LAMP.side, middle: MID, long: .7, strong: 1.7, body: { strong: 3, high: LAMP.high, long: .7 } }, more: MORE }),
  camera: { lane: [-5.6, 4.9], far: 4.7, height: () => 1.55, ground: () => 0, top: 6.2 },
  build
};
const c3 = (...a) => vec3(...a), iS = varying(attribute('iS', 'vec4')), mid0 = (x, d, at = 0) => mod(x.add(d / 2 - at), d).sub(d / 2);      // mid0: metres from the nearest of the places that come every d metres, one of them at `at`
/* how high the middle of a main cable hangs above the road, x metres along: a parabola in every span, as under an even load. For plain figures and for shaders */
const hang = (x, n) => { const u = n.mod(x - FIRST, TWICE), w = u - SPAN, d = Math.min(w, TWICE - SPAN - w) / END[0]; return u < SPAN ? LOWEST + (TOP - LOWEST) * (u / SPAN * 2 - 1) ** 2 : TOP - (TOP - END[1]) * d - 4 * DIP * d * (1 - d); }, cable = x => hang(x, { mod: (a, b) => ((a % b) + b) % b });
const cableAt = x => { const u = mod(x.sub(FIRST), TWICE).toVar(), w = u.sub(SPAN), d = min(w, w.negate().add(TWICE - SPAN)).div(END[0]).toVar(); return select(u.lessThan(SPAN), sq(u.div(SPAN / 2).sub(1)).mul(TOP - LOWEST).add(LOWEST), d.mul(END[1] - TOP).add(TOP).sub(d.mul(d.oneMinus()).mul(4 * DIP))); };
/* what stands far along the road melts into the air before the world begins again there */
const away = P => smoothstep(1000, 1440, abs(P.x)), veil = (c, P) => mix(haze(c, P), skyAt(normalize(P.sub(cameraPosition))), away(P));
/* for what lies lower than the horizon: it dissolves, point by point */
const gone = () => dither(screenCoordinate.xy).lessThan(smoothstep(1240, 1470, abs(positionWorld.x)));
/* how much of the bridge's own light one sees: little of it as long as the sky is bright */
const own = () => U.town.mul(smoothstep(.75, .06, U.skyC.r).mul(.9).add(.1));
/* light that is added to what is behind it */
const GLOWS = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor };
/* the shade on the road (surface.js) is a stripe right across the world.  What stands high above it is asked for one lamp further on: the light of the lamps is the same there, and no shade */
const aloft = P => vec3(P.x.add(LAMP.every), P.yz);
/* shapes from flat pieces: [four corners, the way they face] */
function facets(list) {
  const P = [], N = [], Q = [], I = []; for (const [a, b, c, d, [fx, fy, fz]] of list) { const u = [0, 1, 2].map(i => c[i] - a[i]), v = [0, 1, 2].map(i => d[i] - b[i]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1, s = n[0] * fx + n[1] * fy + n[2] * fz < 0 ? -1 : 1, k = P.length / 3; n = n.map(q => q * s / l); P.push(...a, ...b, ...c, ...d); N.push(...n, ...n, ...n, ...n); Q.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(...s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); o.setIndex(I); return o;
}

/* The sea at (wx, z), seen from far metres away; V: towards the eye.  Waves are read from the noise as slopes, three sizes of them, longer across the wind than along it, each on its way with the speed that belongs to its length. Where they are too small for a pixel the water counts as rough instead: it then mirrors the sky from higher up, and that is why the sea is darker than the sky at the horizon */
const sea = (wx, z, V, far) => {
  /* at(..): one size of waves, from one square of the noise. k / LOOP and a: along x and z towards where they go, j / LOOP and b: along the crests. The squares are pushed about (warp), or one would see them side by side from up here */
  const t = U.uTime, wide = noise(vec2(wx.mul(2 / LOOP).add(z.mul(.0011)).add(t.mul(.0004)), z.mul(.0006).sub(wx.mul(1 / LOOP)))).toVar(), warp = noise(vec2(wx.mul(4 / LOOP).sub(z.mul(.0017)), z.mul(.0014).add(wx.mul(3 / LOOP)))).gb.sub(.5).toVar();
  const at = (k, a, j, b, u, v, w) => noise(vec2(wx.mul(k / LOOP).add(z.mul(a)).add(t.mul(u)), z.mul(b).sub(wx.mul(j / LOOP)).add(t.mul(v))).add(warp.mul(w))).toVar(), big = at(21, .0094, 20, .0050, -.065, .005, .7), mid = at(69, .0172, 40, .0178, -.100, -.011, 1.0), small = at(205, .0215, 41, .0435, -.157, .016, 1.5), slope = (q, c, s, a, b) => { const u = q.g.sub(.5).mul(a), v = q.b.sub(.5).mul(b); return vec2(u.mul(c).sub(v.mul(s)), u.mul(s).add(v.mul(c))); };
  const gust = wide.g.mul(1.1).add(.38).toVar(), close = smoothstep(1500, 250, far).toVar(), s = slope(big, .6, .8, .13, .07).add(slope(mid, .8, .6, .21, .12)).add(slope(small, .954, .30, .28, .22).mul(close)).mul(gust).toVar(), rough = mix(.040, .125, smoothstep(80, 1500, far)).mul(gust.mul(.5).add(.55)).toVar();
  const N = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(), nv = max(dot(N, V), 0).add(rough.mul(.9)).toVar(), fr = pow(max(0, nv.oneMinus()), 5).mul(.98).add(.02).toVar(), M = reflect(V.negate(), N).toVar(), light = U.skyC.add(U.sunC.mul(max(U.uSun.y, 0))).toVar(); M.y.assign(abs(M.y).add(rough.mul(1.3)));
  const c = skyAt(normalize(M)).mul(fr).add(c3(.006, .027, .033).mul(light).mul(big.b.mul(.5).add(.75))).toVar();
  /* foam on some crests, little of it as long as the wind is weak */
  c.addAssign(light.mul(.16).mul(smoothstep(.70, .86, mid.g.mul(.55).add(small.b.mul(.45)).add(wide.g.sub(.5).mul(.25)))).mul(close));
  /* the sun, or the moon, on all those slopes (after Cox and Munk): a glittering road towards it */
  { const H = normalize(U.uSun.add(V)).toVar(), q = H.xz.div(max(H.y, .05)).negate().sub(s).toVar(), w = sq(rough).mul(1.1).add(.0016).toVar(), p = exp(dot(q, q).div(w.mul(2)).negate()).div(w.mul(6.2832)), f = pow(max(0, dot(V, H)).oneMinus(), 5).mul(.98).add(.02), spark = mix(1, smoothstep(.30, .85, mid.r.add(small.r.mul(.8))).mul(2.6).add(.15), smoothstep(1700, 300, far)); c.addAssign(U.sunC.mul(p.mul(f).div(nv.add(.05).mul(4)).mul(spark).min(9))); }
  /* the lights of the coast (coast), drawn out towards whoever looks, broken by the waves */
  If(U.town.greaterThan(0), () => { const e = V.xz.negate().div(max(length(V.xz), .01)).toVar(), lamps = pow(noise(e.mul(3.7).add(.21)).b, 2).add(noise(e.mul(11)).b.mul(.35)), warm = noise(e.mul(6).add(.6)).g; c.addAssign(mix(c3(1, .58, .28), c3(.75, .86, 1), smoothstep(.45, .7, warm)).mul(lamps).mul(coast(e)).mul(U.town).mul(exp(V.y.mul(-16))).mul(mid.g.mul(1.1).add(small.b.mul(.6)).add(.1)).mul(.10)); });
  /* the air in between. On a clear day the horizon stays a line */
  return mix(c, skyAt(vec3(V.x.negate(), 0, V.z.negate())).mul(.92), exp(far.mul(U.fogD).mul(-.42)).oneMinus().mul(mix(.66, 1, smoothstep(.0011, .0034, U.fogD))));
};
/* towards e (flat, one long): how much there is of the city on the coast, 0 .. 1 */
const TOWN = -1.25, coast = e => smoothstep(.30, .93, dot(e, vec2(Math.cos(TOWN), Math.sin(TOWN))));
/* what stands on the horizon, a few kilometres away: mountains, the city at their foot, islands before them. The foot of all this lies lower than the horizon, because one looks down on it.  ISLES: [towards, half as wide, how high], as angles */
const ISLES = [[.42, .13, .020], [.60, .06, .011], [1.02, .10, .014], [-.42, .09, .012], [-2.2, .16, .022], [2.25, .20, .026], [2.62, .08, .012]];
const shore = ({ c, d, az, hz, clear }) => {
  const down = cameraPosition.y.sub(SEA).toVar(); If(d.y.lessThan(.002).and(d.y.greaterThan(down.div(-2400))), () => { const far = down.div(max(d.y.negate(), .0018)).toVar(), p = cameraPosition.add(d.mul(far)).toVar(), e = max(fwidth(d.y), 1e-4); c.assign(mix(c, sea(p.x.add(U.uS), p.z, d.negate(), far), smoothstep(e, e.negate(), d.y))); });
  /* the disc of the moon, or of the sun when it is low */
  { const g = max(0, dot(d, U.uSun)).oneMinus().mul(2).sqrt(), moon = smoothstep(.2, .06, U.sunC.r).mul(step(.02, U.glow2.r)), low = smoothstep(.45, .35, U.uSun.y).mul(step(1, U.sunC.r)); c.addAssign(c3(1.15, 1.12, 1.02).mul(noise(d.xy.mul(22)).g.mul(.5).add(.65)).mul(smoothstep(.0062, .0052, g)).mul(moon)); c.addAssign(U.sunC.mul(smoothstep(.0085, .0065, g)).mul(low).mul(3)); }
  If(abs(d.y.sub(.030)).lessThan(.047), () => {
    const e = d.xz.div(max(length(d.xz), .01)).toVar(), y = d.y, soft = max(fwidth(y), 2e-4).mul(1.2).toVar(), land = (foot, high, col, k) => c.assign(mix(c, col, smoothstep(high.add(soft), high.sub(soft), y).mul(smoothstep(foot - .0003, foot + .0003, y)).mul(smoothstep(foot, foot + .001, high)).mul(k)));
    const town = coast(e).toVar(), wide = smoothstep(-.55, .75, dot(e, vec2(Math.cos(TOWN - .25), Math.sin(TOWN - .25)))).toVar(), fine = noise(e.mul(2.9).add(.37)).b.toVar();
    land(-.005, noise(e.mul(.46).add(.11)).g.mul(.052).add(fine.mul(.012)).mul(wide).sub(.006), hz.mul(c3(.64, .70, .82)), clear.mul(.85)); land(-.006, noise(e.mul(.71).add(.63)).b.mul(.034).add(noise(e.mul(5.1)).g.mul(.005)).mul(wide).sub(.008), hz.mul(c3(.46, .53, .64)), clear.mul(.9));
    skyline(c, vec3(d.x, y.add(.004).mul(1.45), d.z), az.add(.12 - TOWN), hz, clear.mul(.9).add(.1)); land(-.0075, fine.mul(.004).add(.0015).mul(smoothstep(.02, .3, wide)).sub(.0076), hz.mul(c3(.30, .35, .38)), clear);
    /* its lamps: along the harbour, and up the slopes behind */
    If(U.town.greaterThan(0), () => { const q = vec2(az.mul(260), y.mul(620)).toVar(), i = floor(q).toVar(), r = chance(i).toVar(), s = chance(i.add(.37)); c.addAssign(mix(c3(1, .60, .27), c3(.8, .9, 1), step(.72, s)).mul(step(mix(.93, .70, smoothstep(.003, -.006, y)), r)).mul(smoothstep(.36, .08, length(fract(q).sub(.5)))).mul(smoothstep(.010, -.004, y)).mul(smoothstep(-.0075, -.0065, y)).mul(town.add(wide.mul(.12))).mul(U.town).mul(s.mul(.8).add(.4)).mul(clear.mul(.9).add(.1))); });
    for (const [a, w, h] of ISLES) { const q = abs(az.sub(a)).div(w).toVar(); land(-.0125, sq(q).oneMinus().max(0).mul(noise(e.mul(3.1).add(a)).g.mul(.9).add(.45)).mul(h).add(noise(e.mul(27).add(a)).b.mul(.0016)).sub(.0135), hz.mul(c3(.27, .34, .37)), clear.mul(step(q, 1))); }
  });
};

function build() {
  const G = new T.Group(), X = 1500, HALF = other(L);
  /* Both halves of the road at once, z counted as in our half: two lanes, a hard shoulder, a narrow strip along the median. Asphalt on a deck of steel; long joints of steel beams and rubber at the towers and at the block, where the bridge moves */
  const beams = wx => { const x = wx.sub(FIRST), at = [0, SPAN, HOLD - FIRST - 45, HOLD - FIRST + 45].map(q => mid0(x, TWICE, q)); return at.reduce((a, b) => select(abs(b).lessThan(abs(a)), b, a)); };
  /* what keeps the sun from the road: rails and posts beside it, further up the hangers and the cable. All of it stands in planes along the road; h: how high the way to the sun goes through such a plane, x: where.  A shade gets softer the further away the thing is that throws it */
  const shades = (P, wx, edge) => {
    const go = max(U.uSun.z, .05), t1 = edge.sub(P.z).div(go).toVar(), h1 = t1.mul(U.uSun.y).toVar(), x1 = wx.add(t1.mul(U.uSun.x)).toVar(), b1 = t1.mul(.006).add(fwidth(P.z).mul(.4)).add(.004).toVar(), bar = (x, w, b) => smoothstep(w.add(b), max(w.sub(b), -.02), abs(x)).mul(min(1, w.div(b).mul(1.3)));
    const t2 = float(PLANE).sub(P.z).div(go).toVar(), h2 = t2.mul(U.uSun.y).toVar(), x2 = wx.add(t2.mul(U.uSun.x)).toVar(), b2 = t2.mul(.0055).add(fwidth(wx).mul(.35)).add(.004).toVar(), up = cableAt(x2).toVar(), rope = abs(mid0(x2, STEP)).sub(.24);
    const fence = [.56, .86, 1.16].map(y => bar(h1.sub(y), float(.058), b1)).concat(bar(mid0(x1, 2), float(.065), b1).mul(step(h1, 1.2)), smoothstep(.25, .20, h1)).reduce((a, b) => max(a, b)).mul(step(0, t1));
    return max(fence, max(bar(rope, float(.048), b2).mul(step(h2, up)), bar(h2.sub(up), float(.40), b2.add(.03))).mul(step(PLANE - 40, P.z))).mul(.94);
  };
  G.add(solid(join([extrude([L, -4.2, -1.7, 1.7, R].map(z => [z, 0]), -X, X), extrude([other(R), -16.5, -13, -10.5, HALF].map(z => [z, 0]), -X, X)]), mat(({ P, N, V, wx }) => {
    const ours = step(MID, P.z).toVar(), z = mix(P.z.negate().add(2 * MID), P.z, ours).toVar(), w = vec2(wx, P.z).toVar(), far = length(P.sub(cameraPosition)).toVar(), shoulder = step(1.9, z).toVar(), lz = mix(mod(z.add(1.75), 3.5).sub(1.75), 1.72, shoulder).toVar(), t = asphalt(w, lz, floor(z.add(1.75).div(3.5)).add(ours.oneMinus().mul(5))), { al, g } = t, wh = c3(.64, .64, .63);
    paintLine(t, band(z, 1.9, .20).add(band(z, -5.4, .20)), wh, w); paintLine(t, band(z, -1.75, .15).mul(clamp(float(4).sub(abs(mid0(wx, 20))).div(max(fwidth(wx), .01)).add(.5), 0, 1)), wh, w);
    /* grit and salt where nobody drives, a gutter with slots along the kerb */
    const side = min(float(R).sub(z), z.sub(L)).toVar(), a = spots(w, .3, .7).toVar(), grit = noise(w.mul(.71)).r, dust = shoulder.mul(smoothstep(1.9, 2.6, z)).mul(.35).add(smoothstep(.9, .1, side)).min(1).toVar(); al.assign(mix(al, c3(.135, .128, .115).mul(noise(w.mul(.5)).g.mul(.6).add(.6)), dust.mul(grit.mul(.45).add(.22))));
    const slot = smoothstep(.24, .23, side).mul(step(.05, side)).mul(step(abs(mid0(wx, 10)), .42)), bars = step(.42, fract(wx.mul(14))); al.assign(mix(al, mix(c3(.006, .006, .007), c3(.10, .10, .098), bars), slot)); al.mulAssign(smoothstep(.05, .0, side).mul(.55).oneMinus()); al.mulAssign(band(side, .30, .015).mul(.45).oneMinus());
    /* studs that throw the light of the headlamps back, beside the outer line */
    const stud = smoothstep(.062, .050, max(abs(mid0(wx, 20, 10)), abs(z.sub(2.13)))).toVar(); al.assign(mix(al, c3(.30, .29, .26), stud));
    /* the long joints */
    const j = beams(wx).toVar(), on = smoothstep(.80, .79, abs(j)).toVar(), q = fract(j.div(.17)), fine = smoothstep(.10, .03, fwidth(j)), steel = mix(.62, smoothstep(.30, .36, q).mul(smoothstep(.98, .92, q)), fine), worn = c3(.20, .195, .185).mul(a.g.mul(.5).add(.65)); al.assign(mix(al, c3(.20, .195, .18).mul(a.g.mul(.5).add(.6)).mul(grit.mul(.4).add(.7)), smoothstep(1.35, 1.33, abs(j)))); al.assign(mix(al, mix(c3(.008, .008, .008), worn, steel), on)); g.assign(mix(g, .6, on.mul(steel))); al.mulAssign(band(abs(j), 1.34, .03).add(band(abs(j), .80, .03)).mul(.6).oneMinus());
    const n = noise(w.mul(1.7)), nn = smoothstep(40, 4, far).mul(.10); N.assign(normalize(vec3(n.r.sub(.4).mul(nn), 1, noise(w.mul(1.7).add(.5)).r.sub(.4).mul(nn)))); const oc = under(P).toVar(); oc.x.mulAssign(smoothstep(0, .5, side).mul(.28).add(.72));
    const deep = float(0).toVar(), wet = float(0).toVar(); If(U.wet.greaterThan(0), () => { deep.assign(water(w, lz)); al.mulAssign(mix(.62, .42, deep)); g.mulAssign(.5); wet.assign(1); });
    const c = onto(al, N, P, V, g, oc).toVar(); If(U.sunC.r.greaterThan(.2), () => { c.subAssign(al.mul(U.sunC).mul(max(0, dot(N, U.uSun))).mul(shadeAt(wx)).mul(shades(P, wx, mix(HALF, R, ours).add(.12)))); }); c.addAssign(al.mul(back(P)).mul(stud).mul(2));
    If(wet.greaterThan(0), () => { c.addAssign(soaked(P, V, deep)); }); return c;
  })));

  /* the deck beside the road: kerbs of painted steel, ways for those who look after the bridge, partly a grating, and the open gap in the middle */
  const plate = mat(({ P, N, V, wx }) => {
    const z = mix(P.z.negate().add(2 * MID), P.z, step(MID, P.z)).toVar(), w = vec2(wx, P.z).toVar(), far = length(P.sub(cameraPosition)).toVar(), top = step(.5, N.y).toVar(), a = spots(w, .11, .5).toVar(), b = spots(vec2(wx, P.y.add(P.z)), .7, .16, .3).toVar(), kerb = step(.03, P.y).toVar(), gap = step(P.y, -.2).mul(step(z, 0)).toVar(), fine = smoothstep(.02, .006, fwidth(wx)).toVar();
    const al = mix(c3(.150, .158, .156), c3(.36, .37, .355), kerb).mul(a.g.mul(.55).add(.62)).mul(noise(w.mul(.83)).r.mul(.30).add(.80)).toVar(); al.assign(mix(al, c3(.17, .095, .05), smoothstep(.72, .92, b.g).mul(.55).mul(a.b))); al.mulAssign(smoothstep(.035, .02, abs(mid0(wx, 6))).mul(.5).oneMinus());
    const lattice = step(.30, fract(wx.mul(9))).oneMinus().max(step(fract(P.z.mul(26)), .22)), grid = smoothstep(6.95, 6.97, z).mul(smoothstep(8.03, 8.01, z)).mul(kerb.oneMinus()).max(gap).mul(top).toVar(); al.assign(mix(al, c3(.17, .175, .17).mul(mix(.30, lattice, fine)).mul(.8).add(.004), grid)); al.mulAssign(top.oneMinus().mul(kerb).mul(smoothstep(.22, .02, P.y)).mul(.45).oneMinus()); al.mulAssign(mix(1, .5, gap));
    return lit(al, N, P, V, .30, mix(1, .45, gap)).add(aglow(al, P, 0).mul(.25));
  });
  G.add(solid(join([[[R, 0], [R, .22], [R + .42, .22], [R + .42, 0], [RIM, 0], [RIM, -1.6]], [[HALF, 0], [HALF, .22], [HALF + .42, .22], [HALF + .42, -.5], [L - .42, -.5], [L - .42, .22], [L, .22], [L, 0]], [[other(RIM), -1.6], [other(RIM), 0], [other(R) - .42, 0], [other(R) - .42, .22], [other(R), .22], [other(R), 0]]].map(l => extrude(l, -X, X))), plate));

  /* 0 galvanised steel, 1 concrete, 2 the paint of the parapets, 3 lamp posts, 4 reflectors, 5 slats against the wind, 6 black, 7 orange, 8 machines, 9 the paint of the towers */
  const post = mat(({ P, N, V, wx, k }) => {
    const a = noise(vec2(wx.add(P.z.mul(.3)).mul(.7), P.y.mul(.7))).toVar(), b = noise(vec2(wx.add(P.z).mul(.31), P.y.mul(.035).add(P.z.mul(max(0, N.y)).mul(.23)))).toVar(), on = i => k.lessThan(i + .5), dirt = a.g.mul(.36).add(.75).mul(max(0, N.y).mul(step(.5, k)).mul(step(k, 1.5)).mul(.35).oneMinus()), al = select(on(0), c3(.30, .305, .30), select(on(1), c3(.27, .265, .25), select(on(2), c3(.42, .435, .42), select(on(3), c3(.36, .365, .355), select(on(4), c3(.95, .42, .03), select(on(5), c3(.34, .37, .36), select(on(6), c3(.02, .02, .022), select(on(7), c3(.62, .15, .02), select(on(8), c3(.34, .345, .33), c3(.40, .42, .405)))))))))).mul(dirt).toVar();
    al.mulAssign(smoothstep(.50, .85, b.g).mul(step(k, 3.5)).mul(.34).oneMinus()); al.assign(mix(al, c3(.18, .095, .045), smoothstep(.74, .92, a.b).mul(step(k, 2.5)).mul(smoothstep(.55, .1, P.y)).mul(.5))); al.mulAssign(step(.5, fract(P.y.mul(16))).mul(.5).mul(smoothstep(50, 15, length(P.sub(cameraPosition)))).mul(step(7.5, k)).mul(step(k, 8.5)).mul(step(abs(N.y), .5)).oneMinus()); al.mulAssign(band(mod(P.y, 2.6), 1.3, .03).mul(.35).mul(step(abs(N.y), .5)).mul(step(.5, k)).mul(step(k, 1.5)).oneMinus());
    return lit(al, N, P, V, select(k.lessThan(.5), float(.4), float(.2)), 1).add(al.mul(back(P)).mul(step(3.5, k)).mul(step(k, 4.5)).mul(1.4)).add(aglow(al, P, 0).mul(.35)).add(al.mul(U.lampC).mul(U.street).mul(step(2.5, k)).mul(step(k, 3.5)).mul(smoothstep(9.6, 11.2, P.y)).mul(.0010));      // the arms of the lamps, which hang at their own height
  }, { inst: 1 }), cube = boxG(1, 1, 1, 0, .5, 0);
  /* the parapets: three rails of steel on posts, open between them, so that one sees the sea. All four edges of the road have one */
  const box = (z0, z1, y0, y1, c = .02) => [[z0, y1 - c], [z0 + c, y1], [z1 - c, y1], [z1, y1 - c], [z1, y0 + c], [z1 - c, y0], [z0 + c, y0], [z0, y0 + c]], EDGES = [[R, 1], [L, -1], [HALF, 1], [other(R), -1]];
  const pipe = mat(({ P, N, V, wx }) => { const a = spots(vec2(wx, P.y.add(P.z.mul(.7))), .13, 1.9), al = mix(c3(.42, .435, .42), c3(.33, .335, .33), step(R + .6, P.z).add(step(P.z, other(R + .6)))).mul(a.g.mul(.36).add(.74)).mul(smoothstep(.16, .15, abs(mid0(wx, 8, 1))).mul(.16).oneMinus()).mul(smoothstep(.012, .004, abs(abs(mid0(wx, 8, 1)).sub(.155))).mul(.6).oneMinus()); return lit(al, N, P, V, .45, 1).add(aglow(al, P, 0).mul(.35)); });
  G.add(solid(join([...EDGES.flatMap(([z, s]) => [.56, .86, 1.16].map(y => extrude(s > 0 ? box(z + .06, z + .16, y - .06, y + .06) : box(z - .16, z - .06, y - .06, y + .06), -X, X, true))), ...[.42, .78, 1.12].flatMap(y => [RIM - .22, other(RIM - .22)].map(z => rod(z, y, y > 1 ? .026 : .014, X, 5)))]), pipe));
  { const up = (x0, z0, x1, z1, h, way) => [[x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, h, z0], way], lid = (x, z0, z1, y) => [[-x, y, z0], [x, y, z0], [x, y, z1], [-x, y, z1], [0, 1, 0]], beam = (z0, z1, h) => [up(-.06, z0, .06, z0, h, [0, 0, -1]), up(-.06, z1, .06, z1, h, [0, 0, 1]), up(-.06, z0, -.06, z1, h, [-1, 0, 0]), up(.06, z0, .06, z1, h, [1, 0, 0]), lid(.06, z0, z1, h)], stem = facets([...beam(.16, .175, .98), ...beam(.325, .34, .92), up(-.006, .175, -.006, .325, .9, [-1, 0, 0]), up(.006, .175, .006, .325, .9, [1, 0, 0]), lid(.12, .08, .38, .02), up(-.12, .08, .12, .08, .02, [0, 0, -1]), up(-.12, .08, -.12, .38, .02, [-1, 0, 0])]), bolts = join([stem, ...[-1, 1].flatMap(x => [-1, 1].map(z => new T.PlaneGeometry(.036, .036).rotateX(-Math.PI / 2).translate(x * .09, .045, .23 + z * .115)))]);
    G.add(many(bolts, post, nearby(2, (i, x) => [[x, .22, R, 0, 1, 1, 1, 2], [x, .22, L, Math.PI, 1, 1, 1, 2]]), { loop: NEAR })); }
  G.add(many(cube, post, [...nearby(2, (i, x) => [[x, .22, HALF + .25, 0, .12, .97, .18, 2], [x, .22, other(R) - .25, 0, .12, .97, .18, 2]]), ...nearby(2.5, (i, x) => [[x, 0, RIM - .22, 0, .045, 1.12, .045, 0], [x, 0, other(RIM - .22), 0, .045, 1.12, .045, 0]]), ...nearby(20, (i, x) => [[x + 1, 1.24, R + .11, 0, .03, .12, .09, 4], [x + 1, 1.24, L - .11, 0, .03, .12, .09, 4]]),
    /* in the gap: beams across it, and boxes on the way beside the road */
    ...nearby(5, (i, x) => [x + 1.3, -.30, MID, 0, .14, .22, HALF - L - .8, 0]), ...nearby(100, (i, x) => [[x, .02, R + .72, 0, .62, .95, .34, 8], [x + .9, .02, R + .70, 0, .36, .6, .28, 8]], 44), [36, .0, R + .72, 0, .55, 1.72, .36, 7]], { loop: NEAR }));
  /* two pipes and a duct for cables, in the gap */
  G.add(solid(join([rod(MID - .62, -.12, .11, X, 8), rod(MID - .30, -.15, .08, X, 7), extrude(box(MID + .34, MID + .72, -.24, -.06), -X, X, true)]), pipe));

  /* lamps, two to a post, in the middle of the bridge */
  const lampAt = every(LAMP.every, (i, x) => [x, 0, 0], LAMP.first);
  { const arc = [[0, 0], [0, 8.6], [.12, 9.7], [.55, 10.7], [1.25, 11.25], [2.45, 11.45]], tube = (l, r0, r1) => l.slice(1).map(([z1, y1], i) => { const [z0, y0] = l[i], n = Math.hypot(z1 - z0, y1 - y0), r = q => r0 + (r1 - r0) * q / (l.length - 1); return new T.CylinderGeometry(r(i + 1), r(i), n + .02, 6, 1, true).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2); }), arm = tube(arc.slice(1), .075, .045), head = boxG(.34, .09, .80, 0, 11.46, 2.72);
    const one = join([...arm, head]), two = one.clone().rotateY(Math.PI); G.add(many(join([...tube(arc.slice(0, 2), .125, .08), one, two, boxG(.46, .05, .46, 0, .02, 0), boxG(.05, 1.4, .13, .0, 1.2, .12)]), post, lampAt.map(([x]) => [x, -.05, MID, 0, 1, 1, 1, 3])), many(cube, post, lampAt.map(([x]) => [x, -.32, MID, 0, .7, .30, HALF - L - .8, 0]))); }
  { const glass = many(boxG(.28, .07, .66), mat(({ P, N, V }) => lit(c3(.4, .4, .38), N, P, V, .4, 1).add(U.lampC.mul(smoothstep(0, 30, U.street)).mul(step(N.y, .5)).mul(26)), { inst: 1 }), lampAt.flatMap(([x]) => [-1, 1].map(s => [x, LAMP.high - .01, MID + s * 2.72, 0]))); glass.userData.lamp = true; G.add(glass); }

  /* the cables: laid with wire, painted, held every STEP metres by a clamp with bolts from which two ropes hang down to the deck; above them two ropes to hold on to for whoever climbs up there.  thick: ropes further away are drawn as wide as a pixel, and paler instead */
  const lamps = P => exp(sq(mid0(P.x.add(U.uS), STEP / 2, STEP / 4)).mul(-.55)), CABLE = c3(.42, .44, .43), slant = wx => cableAt(wx.add(.5)).sub(cableAt(wx.sub(.5)));
  const wire = mat(({ P, N, V, wx }) => {
    const m = slant(wx).toVar(), n = normalize(vec3(N.x.sub(N.y.mul(m)), N.y, N.z)).toVar(), x = abs(mid0(wx, STEP)).toVar(), clamp1 = smoothstep(.56, .54, x).toVar(), a = spots(vec2(wx, P.z), .23, .9), al = CABLE.mul(a.g.mul(.34).add(.70)).mul(noise(vec2(wx.mul(1.3), N.y.mul(.21))).g.mul(.30).add(.80)).toVar(); al.mulAssign(step(.5, fract(wx.mul(24))).mul(smoothstep(.022, .006, fwidth(wx))).mul(clamp1.oneMinus()).mul(.16).oneMinus()); al.mulAssign(band(mid0(wx, 5, 2.5), 0, .03).mul(clamp1.oneMinus()).mul(.35).oneMinus()); al.mulAssign(clamp1.mul(.22).oneMinus()); al.mulAssign(band(x, .56, .05).mul(.6).oneMinus()); al.mulAssign(step(.55, fract(wx.mul(5))).mul(clamp1).mul(step(abs(N.y), .55)).mul(smoothstep(.10, .03, fwidth(wx))).mul(.45).oneMinus());
    return veil(lit(al, n, aloft(P), V, .35, n.y.mul(.2).add(.8)).add(al.mul(c3(.62, .80, 1)).mul(lamps(P)).mul(own()).mul(.45)), P);
  }, { inst: 1, bend: ({ x }) => vec3(0, cableAt(x), 0), nohaze: 1, cut: () => positionWorld.y.greaterThan(cableAt(positionWorld.x.add(U.uS)).add(.55)).and(dither(screenCoordinate.xy).lessThan(smoothstep(60, 200, length(positionWorld.sub(cameraPosition))))) });
  { const rings = [[-.62, .385], [-.54, .47], [.54, .47], [.62, .385], [14.4, .385]], E = 10, tubeOf = (l, E, y, z) => facets(l.slice(1).flatMap(([x1, r1], i) => Array.from({ length: E }, (_, j) => { const [x0, r0] = l[i], [a, b] = [j, j + 1].map(q => q / E * 2 * Math.PI), p = (x, r, a) => [x, y + r * Math.sin(a), z + r * Math.cos(a)], m = (a + b) / 2; return [p(x0, r0, a), p(x1, r1, a), p(x1, r1, b), p(x0, r0, b), [0, Math.sin(m), Math.cos(m)]]; })));
    const round = g => { const N = g.attributes.normal, P = g.attributes.position; for (let i = 0; i < P.count; i++) { const l = Math.hypot(P.getY(i), P.getZ(i)); N.setXYZ(i, 0, P.getY(i) / l, P.getZ(i) / l); } return g; }, thin = [[0, .018], [15, .018]];
    const cables = twice([...Array(60)].map((_, i) => FIRST + i * STEP).concat([...Array(18)].flatMap((_, i) => [FIRST + SPAN + i * STEP, FIRST + TWICE - (i + 1) * STEP])));
    G.add(many(join([round(tubeOf(rings, E, 0, 0)), ...[-.42, .42].flatMap(z => [tubeOf(thin, 3, 1.28, z), new T.CylinderGeometry(.017, .017, .95, 3, 1, true).translate(0, .86, z)])]), wire, cables.map(x => [x, 0, PLANE, 0])), many(round(tubeOf(rings, 6, 0, 0)), wire, cables.map(x => [x, 0, other(PLANE), 0])));
    const ROPE = .046, ropes = cables.filter(x => mod1(x - FIRST) % SPAN && cable(x) > 1.4 && Math.abs(mod1(x - HOLD + 750) - 750) > 48), thick = d => max(ROPE, d.div(cameraProjectionMatrix.element(1).y.mul(720))), rope = mat(({ P, N, V }) => { const d = length(P.sub(cameraPosition)); return mix(skyAt(normalize(P.sub(cameraPosition))), veil(lit(c3(.36, .375, .37), N, aloft(P), V, .3, 1).add(c3(.20, .25, .31).mul(own()).mul(exp(max(0, cableAt(P.x.add(U.uS)).sub(P.y)).mul(-.25))).mul(.35)), P), pow(float(ROPE).div(thick(d)), .75)); }, { inst: 1, nohaze: 1, bend: ({ base }) => vec3(normalGeometry.x, 0, normalGeometry.z).mul(thick(length(base.add(vec3(0, positionGeometry.y.mul(attribute('iS', 'vec4').y), 0)).sub(cameraPosition))).sub(ROPE)) });
    G.add(many(join([-.24, .24].map(x => new T.CylinderGeometry(.046, .046, 1, 5, 1, true).translate(x, .5, 0))), rope, ropes.flatMap(x => [PLANE, other(PLANE)].map(z => [x, .5, z, 0, 1, cable(x) - .9, 1, 0]))));
    /* where they are fastened: a fork with a bolt on a plate that comes up through the deck */
    G.add(many(join([boxG(.72, .34, .05, 0, .17, 0), ...[-.24, .24].map(x => new T.CylinderGeometry(.055, .085, .46, 6, 1, true).translate(x, .54, 0))]), post, ropes.map(x => [x, 0, PLANE, 0, 1, 1, 1, 2]))); }

  /* the towers: two legs of steel plates, notched at the corners, that lean towards each other, with boxes between them whose undersides are arched. Light falls on them from below, at the deck and on every box */
  const LEAN = 3.1, WIDE = [3.5, 2.3], SLIM = [2.8, 1.9], BASE = -8, HEAD = TOP + 3.2, mid = PLANE - MID, legAt = y => mid + LEAN * (1 - y / TOP), BOXES = [[27, 4.6], [60, 4.2], [TOP - 1.4, 4.6]], lift = own(), tower = mat(({ P, N, V, wx }) => {
    const x = mid0(wx, 150).toVar(), y = P.y, far = length(P.sub(cameraPosition)).toVar(), flat = step(.5, abs(N.y)).toVar(), across = select(abs(N.x).greaterThan(.5), P.z, x).toVar(), a = noise(vec2(across.mul(.06), y.mul(.013))).toVar(), run = noise(vec2(across.mul(.31).add(x.mul(.05)), y.mul(.012))).toVar(), al = c3(.40, .425, .41).mul(a.g.mul(.26).add(.80)).toVar();
    /* plates bolted together every 11 m: a wide strip with rows of bolts; seams of the ribs behind */
    const s = abs(mid0(y, 11, 4)).toVar(), fine = smoothstep(.12, .03, max(fwidth(y), fwidth(across))).toVar(); al.mulAssign(band(s, .62, .05).mul(.45).oneMinus()); al.mulAssign(band(s, 0, .05).mul(.5).oneMinus()); al.mulAssign(smoothstep(.62, .60, s).mul(.07).oneMinus()); al.mulAssign(smoothstep(.62, .60, s).mul(smoothstep(.34, .22, length(vec2(fract(across.mul(5)), fract(y.mul(5))).sub(.5)))).mul(fine).mul(.30).oneMinus()); al.mulAssign(band(mod(across, .62), .31, .02).mul(.13).mul(fine).oneMinus());
    al.mulAssign(smoothstep(.50, .88, run.g).mul(.30).oneMinus()); al.assign(mix(al, c3(.20, .115, .06), smoothstep(.72, .95, run.b).mul(smoothstep(1.6, 0, s)).mul(.45)));
    /* the lamps that light it stand on brackets 1.5 m away: their light grows weaker on the way up */
    const beam = [0, ...BOXES.map(q => q[0])].slice(0, 3).map(b => { const h = max(0, y.sub(b)); return step(b + .02, y).mul(exp(h.mul(-.050))).mul(smoothstep(0, 5, h).mul(.75).add(.25)); }).reduce((p, q) => p.add(q)), soft = noise(vec2(across.mul(.09).add(.3), .2)).g.mul(.5).add(.75);
    return veil(lit(al, N, aloft(P), V, .22, flat.mul(-.2).add(.95)).add(al.mul(c3(.80, .90, 1)).mul(beam).mul(soft).mul(select(abs(N.x).greaterThan(.5), float(1), float(.62))).mul(flat.oneMinus()).mul(lift).mul(.62)).add(al.mul(U.lampC).mul(U.street).mul(exp(abs(y.sub(3)).mul(-.12))).mul(.0010)), P);
  }, { inst: 1, nohaze: 1 });
  { const ring = ([a, b], n = .62) => [[a, b - n], [a - n, b - n], [a - n, b], [n - a, b], [n - a, b - n], [-a, b - n], [-a, n - b], [n - a, n - b], [n - a, -b], [a - n, -b], [a - n, n - b], [a, n - b]], r0 = ring(WIDE), r1 = ring(SLIM), at = (r, i, y) => { const [x, z] = r[(i + 12) % 12]; return [x, y, z + legAt(y)]; }, walls = r0.map((_, i) => { const [xa, za] = r0[i], [xb, zb] = r0[(i + 1) % 12]; return [at(r0, i, BASE), at(r0, i + 1, BASE), at(r1, i + 1, HEAD), at(r1, i, HEAD), [Math.abs(xa - xb) < .01 ? Math.sign(xa) : 0, 0, Math.abs(xa - xb) < .01 ? 0 : Math.sign(za)]]; });
    const z = legAt(HEAD), cap = (a, b, y0, y1, z) => boxG(2 * a, y1 - y0, 2 * b, 0, (y0 + y1) / 2, z);
    /* on top: the saddle over which the cable goes, under a hood; a rail around it, a rod against lightning */
    G.add(many(join([facets(walls), cap(3.3, 2.35, HEAD - .5, HEAD, z), cap(2.6, .85, HEAD, HEAD + 1.3, mid), cap(1.7, .7, HEAD + 1.3, HEAD + 1.9, mid), ...[-1, 1].flatMap(s => [cap(3.25, .03, HEAD + 1.0, HEAD + 1.07, z + s * 2.3), cap(.03, 2.3, HEAD + 1.0, HEAD + 1.07, z)].concat([-3.2, -1.6, 0, 1.6, 3.2].map(x => boxG(.06, 1.05, .06, x, HEAD + .52, z + s * 2.3)))), boxG(.09, 5, .09, 2.4, HEAD + 2.5, z + 1.6),
      /* a walkway round the leg above the road, on brackets */
      ...[-1, 1].flatMap(s => [cap(4.3, .45, 26.7, 26.85, legAt(27) + s * 2.7), cap(4.3, .03, 27.8, 27.86, legAt(27) + s * 3.1), cap(4.3, .03, 27.3, 27.34, legAt(27) + s * 3.1)])]), tower, TOWERS.flatMap(x => [[x, 0, MID, 0], [x, 0, MID, Math.PI]])));
    const n = 18, across = BOXES.flatMap(([y, deep]) => { const w = legAt(y) - 1.6, d = 1.75, low = z => { const e = Math.max(0, (Math.abs(z) - (w - 6.2)) / 6.2); return y - deep - 4.4 * (1 - Math.sqrt(1 - Math.min(.995, e) ** 2)); }; return Array.from({ length: n }, (_, i) => { const f = q => Math.sign(q) * Math.abs(q) ** .62, [z0, z1] = [i, i + 1].map(q => f(q / n * 2 - 1) * w); return [[[d, low(z0), z0], [d, low(z1), z1], [d, y, z1], [d, y, z0], [1, 0, 0]], [[-d, low(z0), z0], [-d, low(z1), z1], [-d, y, z1], [-d, y, z0], [-1, 0, 0]], [[-d, low(z0), z0], [-d, low(z1), z1], [d, low(z1), z1], [d, low(z0), z0], [0, -1, 0]], [[-d, y, z0], [-d, y, z1], [d, y, z1], [d, y, z0], [0, 1, 0]]]; }).flat(); });
    G.add(many(join([facets(across), ...BOXES.flatMap(([y]) => [-1.7, 1.7].flatMap(x => [boxG(.09, .09, 2 * legAt(y) - 4, x, y + 1.05, 0), ...[-9, -6, -3, 0, 3, 6, 9].map(z => boxG(.07, 1.05, .07, x, y + .52, z))]))]), tower, TOWERS.map(x => [x, 0, MID, 0]))); }
  /* beside the towers, where a gust would hit a vehicle that comes out of their lee: slats on tall posts */
  const slats = TOWERS.flatMap(t => Array.from({ length: 21 }, (_, i) => t - 30 + 3 * i).flatMap((x, i) => [R + .52, other(R + .52)].flatMap(z => [[x, .02, z, 0, .10, 3.3, .12, 0], ...i % 4 ? [] : i < 20 ? [1.42, 1.82, 2.22, 2.62, 3.02].map(y => [x + 6, y, z, 0, 11.98, .22, .035, 5]) : []])));

  /* the block between the two bridges: concrete, as wide as a house, with a sloping hood over each end where the cables go in; a hut and a mast stand on it */
  const works = BLOCKS.flatMap(x => [1, -1].flatMap(s => { const z = q => MID + s * q, m = mid; return [[x, -9, z(m + 13), 0, 96, 8.9, 22, 1], [x, -.1, z(m + 23.8), 0, 96, 1.1, .3, 1], [x, 0, z(m + .2), 0, 47, 2.2, 3.4, 1], [x - 9, 0, z(m + 12), 0, 13, 4.2, 8, 1], [x - 9, 4.2, z(m + 12), 0, 13.6, .3, 8.6, 1], [x - 2.4, .6, z(m + 12), 0, .1, 2.2, 1.2, 0], [x - 11, 4.5, z(m + 12), 0, 2.2, 1.3, 1.6, 8], [x + 12, 0, z(m + 10), 0, 3.0, 1.9, 2.0, 8], [x + 17, 0, z(m + 10), 0, 3.0, 1.9, 2.0, 8]]; }));
  G.add(many(cube, post, [...slats, ...works, ...signs().steel]));
  { const f = facets([[[0, 0, -1.7], [15, 0, -1.7], [15, 2.2, -1.7], [0, 5.4, -1.7], [0, 0, -1]], [[0, 0, 1.7], [15, 0, 1.7], [15, 2.2, 1.7], [0, 5.4, 1.7], [0, 0, 1]], [[0, 5.4, -1.7], [0, 5.4, 1.7], [15, 2.2, 1.7], [15, 2.2, -1.7], [0, 1, 0]], [[0, 0, -1.7], [0, 0, 1.7], [0, 5.4, 1.7], [0, 5.4, -1.7], [-1, 0, 0]]]); G.add(many(f, post, BLOCKS.flatMap(x => [PLANE + .2, other(PLANE + .2)].flatMap(z => [[x - 38, 0, z, 0, 1, 1, 1, 1], [x + 38, 0, z, Math.PI, 1, 1, 1, 1]])))); }
  G.add(many(new T.PlaneGeometry(1, 1), plates(), signs().plates), many(new T.PlaneGeometry(1, 1), screens(), signs().lamps));

  /* the sea nearby.  It is drawn after everything that stands before it */
  { const g = new T.RingGeometry(.5, 2560, 40, 5).rotateX(-Math.PI / 2).translate(0, SEA, 0), s = solid(g, mat(({ P, V, wx }) => sea(wx, P.z, V, length(P.sub(cameraPosition))), { nohaze: 1 })); s.renderOrder = 1; G.add(s); }
  G.add(...afloat(), ...isles(), sparks(), dome({ shore })); return G;
}
const mod1 = x => ((x % TWICE) + TWICE) % TWICE;

/* signs: on frames that stand on the block, on arms from the middle of the bridge, and one of lamps */
const FRAMES = [[1352, 'bridge', 'air'], [2852, 'mid', 'down']], ARM = [2250, 'far'], NOTE = 450;
const signs = () => {
  const arm = (x, y) => [[x, -.3, L - .9, 0, .26, y + 1.4, .26, 0], ...[y - .55, y + .45].map(h => [x, h, (L - .9 - .2) / 2, 0, .13, .13, 6.6, 0])], round1 = [210, 1710, 960, 2460];
  return {
    steel: [...FRAMES.flatMap(([x]) => [...[R + 1.0, L - .95].map(z => [x, -.3, z, 0, .32, 8.0, .32, 0]), ...[5.6, 7.4].flatMap(y => [-.3, .3].map(d => [x + d, y, (R + L) / 2, 0, .10, .10, R - L + 2, 0])), ...Array.from({ length: 11 }, (_, i) => [x, 5.6, L - .8 + i * 1.31, 0, .06, 1.9, .06, 0])]), ...arm(ARM[0], 6.4), ...arm(NOTE, 6.9), [NOTE, 6.2, -1.8, 0, .4, 1.4, 4.7, 6], ...round1.map(x => [x, -.3, L - .75, 0, .09, 3.3, .09, 0])],
    plates: [...FRAMES.flatMap(([x, a, b]) => [board(x - .5, 6.5, .1, 3.4, a), board(x - .5, 6.5, -3.5, 3.4, b)]), board(ARM[0] - .14, 6.4, -1.7, 3.6, ARM[1]), ...round1.map(x => [x - .06, 2.55, L - .75, -Math.PI / 2, .95, .95, 1, cell('speed')]), ...every(600, (i, x) => [x + 36, 1.36, R + .53, Math.PI, .46, .46, 1, cell('sos')])],
    lamps: [[NOTE - .22, 6.9, -1.8, -Math.PI / 2, 4.5, 1.12, 1, cell('slow')]]
  };
};

/* What floats down there. A ship is one hull and some boxes on it.  kind: 0 white with windows, 1 containers, 2 dark blue, 3 rust red, 4 grey, 5 a red buoy, 6 a green one, 7 black, 8 pale blue; 100 more: it lies at anchor. SPEED: metres per second of the others: they go along x for ever, so nothing may lie at their z.  [x, z, turn, what, long] */
const SPEED = 6.5, SHIPS = [[520, 1060, .06, 'box', 210], [1720, -500, Math.PI + .05, 'bulk', 160], [2500, 350, Math.PI - .04, 'ferry', 88], [1050, -430, .03, 'ferry', 70], [2050, 1180, .05, 'bulk', 180],
  [260, -640, .9, 'bulk', 150, 1], [900, -1120, .85, 'box', 230, 1], [1290, 540, .8, 'boat', 24, 1], [1560, 930, .95, 'bulk', 140, 1], [2280, -560, .82, 'boat', 30, 1], [2780, -840, .9, 'box', 190, 1], [100, 420, .75, 'boat', 26, 1], [2930, 900, .88, 'bulk', 150, 1]];
const BUOYS = [450, 750, 1950, 2250].flatMap((x, i) => [-560, -260, 300, 620].map(z => [x, z, i % 2 ? 6 : 5]));
function afloat() {
  const hulls = [], boxes = [], wakes = [];
  for (const [n, [x, z, turn, what, l, anchor]] of SHIPS.entries()) {
    const c = Math.cos(turn), s = Math.sin(turn), at = anchor ? 100 : 0, put = (a, y, sx, sy, sz, k, side = 0) => boxes.push([x + a * l * c + side * s, SEA + y, z - a * l * s + side * c, turn, sx * l, sy, sz, k + at]), h = q => hash(n * 7.3 + q);
    if (what === 'boat') { hulls.push([x, SEA, z, turn, l, 2.4, l * .26, 8 + at]); put(-.08, 2, .24, 3.2, l * .17, 0); put(-.06, 5, .10, 1.6, l * .12, 0); put(-.05, 6, .012, 4, .3, 4); continue; }
    if (what === 'ferry') { hulls.push([x, SEA, z, turn, l, 5.4, l * .19, 2 + at]); put(-.03, 5, .84, 3.6, l * .180, 0); put(-.05, 8.5, .74, 3.2, l * .165, 0); put(-.02, 11.6, .56, 2.8, l * .14, 0); put(.20, 14.2, .08, 2.6, l * .15, 0); put(-.22, 14, .06, 4.5, l * .045, 2); put(.17, 16.6, .006, 6, .5, 4); }
    else { const w = l * .152, top = what === 'box' ? 11 : 7.5; hulls.push([x, SEA, z, turn, l, top, w, (what === 'box' ? 2 : 3) + at]); put(-.37, top - .5, .065, what === 'box' ? 22 : 15, w * .86, 0); put(-.37, top + (what === 'box' ? 19 : 12), .05, 2.6, w * 1.02, 0); put(-.425, top, .035, what === 'box' ? 20 : 14, w * .30, what === 'box' ? 3 : 2); put(-.36, top + (what === 'box' ? 22 : 15), .006, 9, .7, 4); put(.44, top, .005, 10, .6, 4);
      if (what === 'box') for (let i = 0; i < 9; i++) { const a = -.30 + i * .077; put(a, top, .070, 2.6 * (2 + Math.floor(4 * h(i))) * (i > 7 ? .5 : 1), w * .96, 1); } else for (let i = 0; i < 5; i++) { const a = -.27 + i * .135; put(a, top - .2, .095, 1.6, w * .62, 4); if (i < 4) { put(a + .067, top, .010, 10, 1.6, 8); put(a + .067, top + 9.4, .012, .9, w * .55, 8, w * .2); } } }
    if (!anchor) wakes.push([x, SEA + 1.2, z, turn, l * 3.4, 1, l * 1.7, 0]);
  }
  for (const [x, z, k] of BUOYS) for (const [y, a, b] of [[-.4, 3.0, 1.7], [1.2, 1.3, 3.4], [4.6, 1.7, 1.0]]) boxes.push([x, SEA + y, z, .6, a, b, a, k + 100]);
  /* the hull, one long, high and wide: narrow at the bow, which leans forward and rises */
  const st = [[-.5, .40, .40, 1], [-.42, .5, .46, 1], [.22, .5, .5, 1], [.36, .40, .36, 1.04], [.44, .22, .14, 1.12], [.5, .02, .01, 1.22]], q = [], low = i => st[i][0] > .4 ? st[i][0] - (st[i][0] - .4) * .45 : st[i][0];
  for (let i = 1; i < st.length; i++) for (const s of [1, -1]) { const [x0, a0, b0, h0] = st[i - 1], [x1, a1, b1, h1] = st[i]; q.push([[low(i - 1), -.2, s * b0], [low(i), -.2, s * b1], [x1, h1, s * a1], [x0, h0, s * a0], [0, 0, s]]); if (s > 0) q.push([[x0, h0 - .06, -a0], [x1, h1 - .06, -a1], [x1, h1 - .06, a1], [x0, h0 - .06, a0], [0, 1, 0]]); }
  q.push([[-.5, -.2, -.4], [-.5, -.2, .4], [-.5, 1, .4], [-.5, 1, -.4], [-1, 0, 0]]);
  const skin = mat(({ P, N, V, k: k0, uv }) => {
    const k = mod(floor(k0.add(.5)), 100).toVar(), on = i => k.lessThan(i + .5), y = P.y.sub(SEA), ship = varying(attribute('iP', 'vec4')).x.toVar(), along = uv.x.mul(select(abs(N.x).greaterThan(abs(N.z)), iS.z, iS.x)).toVar(), a = noise(vec2(along.mul(.021).add(ship.mul(.37)), y.mul(.05))).toVar(), al = select(on(0), c3(.58, .58, .55), select(on(1), c3(.3, .3, .3), select(on(2), c3(.035, .055, .10), select(on(3), c3(.24, .055, .030), select(on(4), c3(.20, .21, .21), select(on(5), c3(.50, .04, .02), select(on(6), c3(.02, .24, .09), select(on(7), c3(.02, .02, .02), c3(.42, .47, .50))))))))).mul(a.g.mul(.3).add(.82)).toVar(), box = step(.5, k).mul(step(k, 1.5)), white = step(k, .5).toVar();
    /* containers, 12 m by 2.6: each of another colour. Below the line the hull is red */
    const i = vec2(floor(along.div(6.2)), floor(y.div(2.6))).add(floor(ship)).toVar(), r = chance(i.add(3.1)).toVar(), s = chance(i.add(7.7)); al.assign(mix(al, mix(mix(c3(.30, .06, .035), c3(.045, .10, .20), step(.36, r)), mix(c3(.42, .40, .36), c3(.30, .15, .04), step(.86, r)), step(.66, r)).mul(s.mul(.5).add(.7)).mul(smoothstep(.98, .86, abs(fract(y.div(2.6)).sub(.5)).mul(2)).mul(.5).add(.5)), box)); al.assign(mix(al, c3(.20, .035, .025), step(1.5, k).mul(step(k, 4.5)).mul(smoothstep(1.7, 1.5, y))));
    /* windows, lit from dusk on */
    const q = vec2(uv.x.mul(iS.x.max(iS.z)).div(2.6), y.div(2.7)).toVar(), f = abs(fract(q).sub(.5)), blur = max(fwidth(q.x), fwidth(q.y)), pane = mix(smoothstep(.36, .30, f.x).mul(smoothstep(.26, .20, f.y)), .32, smoothstep(.3, .9, blur)).mul(white).mul(step(abs(N.y), .5)).toVar(); al.assign(mix(al, c3(.03, .035, .04), pane.mul(.85)));
    return lit(al, N, aloft(P), V, .25, .95).add(mix(inside(floor(q), .7), c3(.62, .50, .36), smoothstep(.3, .9, blur)).mul(pane).mul(U.town).mul(1.5)).add(al.mul(c3(.9, .75, .5)).mul(U.town).mul(.10));
  }, { inst: 1, sail: step(attribute('iS', 'vec4').w, 50).mul(SPEED), cut: gone });
  /* behind those that are under way: the water that the screw has churned up, and two waves that spread */
  const wake = mat(({ P, V, uv }) => { const u = uv.x.oneMinus().toVar(), z = abs(uv.y.sub(.5)).mul(2).toVar(), n = noise(P.xz.mul(.031).add(vec2(U.uS.mul(93 / LOOP), 0))).toVar(), arm = u.mul(.92), foam = smoothstep(u.mul(.10).add(.075), .0, z).mul(smoothstep(.04, .10, u)).mul(n.g.mul(.9).add(.35)).mul(pow(u.oneMinus(), 1.6)).add(smoothstep(.055, .0, abs(z.sub(arm))).mul(n.b.mul(1.2)).mul(pow(u.oneMinus(), 2.2)).mul(.65).mul(smoothstep(0, .05, u))); return U.skyC.add(U.sunC.mul(max(U.uSun.y, 0))).mul(.42).mul(foam).mul(exp(length(P.sub(cameraPosition)).mul(U.fogD).negate())).mul(away(P).oneMinus()); }, { inst: 1, nohaze: 1, far: 1, sail: SPEED, set: GLOWS });
  return [many(facets(q), skin, hulls), many(boxG(1, 1, 1, 0, .5, 0), skin, boxes), many(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(-.5, 0, 0), wake, wakes)];
}

/* islands with woods on them, rocks at the water: [x, z, turn, long, high, wide]. On the first one stands a lighthouse */
const ISLANDS = [[930, 700, .4, 150, 40, 95], [2260, -980, 1.1, 300, 92, 180], [1560, 1500, .2, 330, 78, 200], [2620, 470, 2.1, 46, 13, 30], [420, -1180, .7, 240, 66, 170]], BEACON = [930, SEA + 40, 700];
function isles() {
  const n = 40, rings = [0, .16, .32, .48, .62, .74, .84, .92, .97, 1.0, 1.02], wave = (a, r, s) => .5 + .5 * Math.sin(a * 2 + s + r * 3) * Math.cos(a * 3 - s * 1.7 + r * 4), P = [], Q = [], I = [];
  rings.forEach((r, i) => { for (let j = 0; j <= n; j++) { const a = j / n * 2 * Math.PI, out = 1 + .16 * Math.sin(3 * a + 1) + .09 * Math.sin(5 * a + 2) + .05 * Math.sin(11 * a), h = i > 9 ? -.12 : i === 9 ? .02 : (1 - r ** 2.1) ** .85 * (.55 + .55 * wave(a, r, 1.3) * (.4 + r)) + .05 + .075 * (hash(i * 41 + j % n) - .5) * (i ? 1 : 0); P.push(Math.cos(a) * r * out, h, Math.sin(a) * r * out); Q.push(r, a); if (i && j) { const k = i * (n + 1) + j; I.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1); } } });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); g.setIndex(I); g.computeVertexNormals();
  const land = mat(({ P, N, V, wx }) => {
    const y = P.y.sub(SEA).toVar(), w = vec2(wx, P.z), a = noise(vec2(w.x.mul(63 / LOOP), w.y.mul(.021))).toVar(), b = noise(vec2(w.x.mul(207 / LOOP).add(y.mul(.05)), w.y.mul(.071))).toVar(), n = normalize(vec3(N.x.div(iS.x), N.y.div(iS.y), N.z.div(iS.z)).mul(iS.y).add(vec3(b.g.sub(.5), 0, b.b.sub(.5)).mul(1.0))).toVar(), leaf = noise(vec2(w.x.mul(.19), w.y.mul(.17).add(y.mul(.11)))).toVar(), rock = smoothstep(5.5, 3, y.add(a.b.mul(5)).add(b.g.mul(3)).sub(3)).toVar();
    const wood = mix(c3(.016, .036, .012), c3(.052, .082, .022), a.g.mul(.6).add(b.g.mul(.4))).mul(b.b.mul(.9).add(.45)).mul(leaf.g.mul(1.1).add(.45)), al = mix(wood, c3(.17, .155, .13).mul(b.b.mul(.8).add(.45)), rock).toVar(); al.mulAssign(smoothstep(2.6, .6, y).mul(.6).oneMinus()); return lit(al, n, aloft(P), V, .05, b.g.mul(.5).add(.55));
  }, { inst: 1, cut: gone });
  const tower = mat(({ P, N, V }) => lit(c3(.62, .62, .59), N, aloft(P), V, .2, 1).add(c3(.9, .8, .6).mul(U.town).mul(.06)), { inst: 1, cut: gone }), [x, y, z] = BEACON;
  return [many(g, land, ISLANDS.map(([x, z, a, l, h, w]) => [x, SEA - .5, z, a, l, h, w, 0])), many(new T.CylinderGeometry(.36, .5, 1, 12).translate(0, .5, 0), tower, [[x, y - 6, z, 0, 5.4, 19, 5.4, 0], [x, y + 13, z, 0, 6.2, .5, 6.2, 0], [x, y + 13.5, z, 0, 3.4, 3.2, 3.4, 0], [x + 9, y - 6, z + 2, 0, 9, 8, 9, 0]])];
}

/* Points of light: never smaller than a pixel, but weaker instead, so that they do not flicker far away.  kind: 0 along the cables, 1 red, on the towers, for aeroplanes, 2 the lamps of ships, 3 the lighthouse, 4 and 5 red and green, on buoys, one after the other, 6 the street lamps, which a wet road mirrors by itself.  CORE: how large the light itself is. Its board turns to the camera and is just as wide as the light needs at its distance (wide; for a picture 300 pixels high, on higher ones the rest is cut), so that nearby it costs next to nothing */
const CORE = .07, TINY = .01;
function sparks() {
  const list = [], out = (x, y, z, k) => list.push([x, y, z, 0, TINY, TINY, TINY, k]);
  for (let x = FIRST + STEP / 4; x < FIRST + LOOP; x += STEP / 2) { const u = mod1(x - FIRST), d = Math.min(Math.abs(mod1(x - HOLD + 750) - 750)); if (d < 42 || u < 5 || Math.abs(u - SPAN) < 5 || u > TWICE - 5) continue; for (const s of [1, -1]) out(x % LOOP, cable(x) + .26, MID + s * (PLANE - MID - .52), 0); }
  for (const x of TOWERS) for (const s of [1, -1]) { const z = y => MID + s * (PLANE - MID + 3.1 * (1 - y / TOP)); out(x + 2.4, TOP + 4.4, z(TOP + 3), 1); out(x - 2.4, TOP + 4.4, z(TOP + 3), 1); out(x - 3.6, 48, z(48) + s * 1.2, 1); out(x + 3.6, 48, z(48) + s * 1.2, 1); }
  for (const [x, z, turn, what, l, anchor] of SHIPS) if (anchor) { const c = Math.cos(turn), s = Math.sin(turn), at = (a, y) => out(x + a * l * c, SEA + y, z - a * l * s, 2); if (what === 'boat') at(-.05, 10.5); else { at(.44, 21); at(-.36, what === 'box' ? 43 : 32); for (const a of [-.2, 0, .2]) at(a, 17); } }
  for (const [x, z, k] of BUOYS) out(x, SEA + 6.4, z, k - 1); out(BEACON[0], BEACON[1] + 15, BEACON[2], 3); for (let x = LAMP.first; x < LOOP; x += LAMP.every) for (const s of [1, -1]) out(x, LAMP.high - .06, MID + s * 2.72, 6);
  const wide = base => max(CORE, length(base.sub(cameraPosition)).div(cameraProjectionMatrix.element(1).y.mul(150)).mul(.85)).mul(3.6);
  let w; const px = uv => max(fwidth(uv.x), fwidth(uv.y)).mul(w), core = uv => max(CORE, px(uv).mul(.85)), off = uv => length(uv.sub(.5)).mul(w);
  /* from the middle of the board to its corners, square to the line of sight */
  const bend = ({ base }) => { w = varying(wide(base)); const to = normalize(cameraPosition.sub(base)), side = normalize(vec3(to.z, 0, to.x.negate())), up = cross(to, side), q = positionGeometry; return side.mul(q.x).add(up.mul(q.y)).mul(wide(base)); };
  const m = mat(({ P, uv, k: k0 }) => {
    const k = floor(k0.add(.5)), e = core(uv).toVar(), r = off(uv).div(e).toVar(), on = i => k.lessThan(i + .5), t = U.uTime, blink = smoothstep(.12, .75, sin(t.mul(2.1).add(1)).mul(.5).add(.5)), flash = every1 => smoothstep(.93, .96, fract(t.div(every1).add(P.z.mul(.0013))));
    const col = select(on(0), c3(.66, .86, 1).mul(4), select(on(1), c3(2.8, .10, .05).mul(blink), select(on(2), c3(4.2, 3.6, 2.6), select(on(3), c3(6, 5.6, 4.6).mul(flash(5)), select(on(4), c3(4, .12, .06).mul(flash(4)), select(on(5), c3(.10, 3.4, .9).mul(flash(4)), U.lampC.mul(7).mul(smoothstep(0, 30, U.street)).mul(step(0, cameraPosition.y))))))));
    return col.mul(exp(r.mul(r).mul(-1.6))).mul(pow(float(CORE).div(e), .5)).mul(select(on(5), U.town, float(1))).mul(exp(length(P.sub(cameraPosition)).mul(U.fogD).mul(-.8))).mul(away(P).oneMinus());
  }, { inst: 1, bend, nohaze: 1, side: T.DoubleSide, cut: ({ uv }) => off(uv).greaterThan(core(uv).mul(1.7)), set: { ...GLOWS, forceSinglePass: true } }); return many(new T.PlaneGeometry(1, 1), m, list);
}
