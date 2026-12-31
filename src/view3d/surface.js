/* What the places are made of: one light model for all surroundings, and the shapes. A place describes its light in figures (see src/README.md) and never in here. */
import * as T from '../../three.js';
import { Fn, If, abs, atan, attribute, cameraPosition, cameraViewMatrix, clamp, cos, dot, exp, float, floor, fract, frontFacing, inverseSqrt, length, log2, max, min, mix, mod, normalGeometry, normalize, positionGeometry, positionWorld, pow, reflect, screenCoordinate, screenUV, select, sin, smoothstep, sqrt, step, texture, uv, varying, vec2, vec3, vec4 } from '../../three.js';
import * as Veh from './veh.js';
import { LOOP, NEAR } from './math.js';
import { band, chance, dither, drawn, own, shared, sq } from './nodes.js';
import { ROAD, S, surface } from './screen.js';
import { TREES } from './textures.js';

const V3 = (...a) => new T.Vector3(...a), c3 = (...a) => shared(new T.Color(...a)), pic = () => texture(new T.DataTexture(new Uint8Array(4), 1, 1));
/* nz, tree, sign: the pictures in textures.js.  cloud: from which figure of the noise on there are clouds, from which they are thick, how much they cover, how blotchy an overcast sky is; clouds: their colours away from the sun and towards it.  street: how strong the street lamps are, 0 off; lampX: where the first one stands.  town: lights far away.  wet: 1 rain. hot: 1 the road is hot.  mirT, mirZ: the mirror image of what stands on the floor and its depth, mirS: size of a pixel, how much of the picture's height one unit at one unit's distance takes, and its shape; mirN: nearest and farthest depth.  blob: 1 the shade of the vehicle lies on the ground, 0 it does not: always as the vehicle itself. foot, footS: that shade in the light from all around, and where on the ground the picture lies (x, z, one by its length, one by its width); slices: the shape of the vehicle; castT, castS: its shade in the light of the lamps, cast: whether there are lamps: all from shade.js */
export const U = { uS: shared(0), uV: shared(0), uTime: shared(0), nz: pic(), tree: pic(), sign: pic(), uSun: shared(V3(0, 1, 0)), sunC: c3(), skyC: c3(), horC: c3(), groC: c3(), sky1: c3(), sky2: c3(), sky3: c3(), glow1: c3(), glow2: c3(), brX: shared(0), cloud: shared(new T.Vector4()), cloud1: c3(), cloud2: c3(), street: shared(0), lampX: shared(0), town: shared(0), wet: shared(0), hot: shared(0), hazeC: c3(), lampA: shared(new T.Vector4()), lampO: shared(0), lampK: shared(1), fogD: shared(.0016), lampC: c3(1, .82, .58), lampI: shared(1), head: shared(0), headP: shared(V3(2, .65, .62)), tail: shared(0), tailP: shared(V3(-2, .8, .6)), car: shared(V3(2.2, .95, .9)), blob: shared(1), foot: pic(), footS: shared(new T.Vector4()), slices: [pic(), pic()], castT: drawn(), castS: shared(new T.Vector4()), cast: shared(0), mirT: drawn(), mirZ: texture(new T.DepthTexture(1, 1)), mirS: shared(new T.Vector4()), mirN: shared(new T.Vector2(.06, 3000)), flash: Veh.env.flash, flashP: Veh.env.flashP, flashC: Veh.env.flashC };
/* 0 around the vehicle and 1 far behind it, for a point so far from the camera, with the vehicle at the distance car. Hot air and mirages belong there: closer by, the vehicle would seem to stand on ground that moves */
export const beyond = (far, car) => smoothstep(car.mul(1.6).add(30), car.mul(3).add(80), far);
/* the pictures, and the lettering, whose colours are stored as they look. sign: k is the number of a sign, from cell() in textures.js; from: another picture divided in the same way.
   spots: the noise for something that goes along the road, w: metres along and across. The road closes on itself after LOOP metres, so the noise has to fit into that */
export const noise = p => U.nz.sample(p).toConst(), spots = (w, x, y = x, off = 0) => noise(w.mul(vec2(Math.round(x * LOOP) / LOOP, y)).add(off)), leaves = (uv, k) => U.tree.sample(vec2(uv.x.add(k).div(TREES), uv.y)).toConst();
export const sign = (k, uv, from = U.sign) => { const n = floor(k.add(.5)).toVar(), x = mod(n, 32), y = mod(floor(n.div(32)), 16), w = mod(floor(n.div(512)), 32), h = floor(n.div(16384)); return sq(from.sample(vec2(x.add(uv.x.mul(w)).div(32), y.add(uv.y.oneMinus().mul(h)).div(16).oneMinus())).rgb).toConst(); };
/* the bridge across the road */
export const shadeAt = wx => { const x = wx.sub(U.brX); return smoothstep(-6, -4.6, x).mul(smoothstep(6, 4.6, x)).oneMinus(); };
export const skyAt = Fn(([d]) => { const h = max(d.y, 0).toVar(), g = max(0, dot(d, U.uSun)).toVar(), c = mix(U.horC, U.sky1, smoothstep(0, .14, h)).toVar(); c.assign(mix(c, U.sky2, smoothstep(.08, .55, h))); c.assign(mix(c, U.sky3, smoothstep(.5, 1, h))); return c.add(U.glow1.mul(pow(g, 14)).mul(.55)).add(U.glow2.mul(pow(g, 220)).mul(1.2)); }, { d: 'vec3', return: 'vec3' });
/* lamps in two rows above the road; far ones melt into a steady glow.  gl: 0 dull .. 1 mirror-like. open: how much of what the walls throw back arrives, seen: how much of what the lamps throw themselves */
const LAMP = 17, BACK = .32, lampLight = Fn(([P, N, V, gl, open, seen]) => {
  const { lampA: L, lampO: O, lampC: c } = U, high = L.x, side = L.y, gap = L.z, long = L.w, k = floor(P.x.add(U.uS).div(gap)).toVar(), e = float(0).toVar();
  for (const r of [-1, 1]) for (const i of [-1, 0, 1]) { const D = vec3(k.add(i + .5).mul(gap).sub(U.uS).sub(P.x), high.sub(P.y), O.add(side.mul(r)).sub(P.z)).toVar(), d2 = dot(D, D).add(.7).toVar(); D.mulAssign(inverseSqrt(d2)); e.addAssign(max(0, dot(D, N)).mul(max(0, D.y).mul(.75).add(.25)).div(d2)); }
  const o = c.mul(e.mul(LAMP).mul(seen).add(max(0, N.y).mul(.14).add(BACK).mul(open))), dull = gl.oneMinus().toVar();
  const R = reflect(V.negate(), N).toVar(), t = max(0, high.sub(P.y)).div(max(.03, R.y)).toVar(), hx = P.x.add(R.x.mul(t)), hz = P.z.add(R.z.mul(t)), w = t.mul(dull.mul(.30).add(.02)).add(.06).toVar(), px = abs(fract(hx.add(U.uS).div(gap)).sub(.5)).mul(gap), far = smoothstep(gap.mul(.5), gap.mul(2), w.mul(2));
  const on = mix(smoothstep(long.mul(.5).add(w), long.mul(.5).sub(w), px), long.div(gap), far).mul(smoothstep(w.add(.15), float(.15).sub(w.mul(.6)), abs(abs(hz.sub(O)).sub(side)))).mul(step(.02, R.y)), fr = pow(max(0, dot(N, V)).oneMinus(), 5).mul(.96).add(.04);
  return o.add(c.mul(on).mul(fr).mul(gl).mul(26).mul(open).div(w.mul(9).mul(dull).add(1)));
}, { P: 'vec3', N: 'vec3', V: 'vec3', gl: 'float', open: 'float', seen: 'float', return: 'vec3' });
const beams = Fn(([P, N]) => {
  const o = vec3(0).toVar(); If(U.head.greaterThan(0), () => { const e = float(0).toVar(); for (const i of [-1, 1]) { const D = P.sub(vec3(U.headP.xy, U.headP.z.mul(i))).toVar(), d2 = dot(D, D).toVar(); D.divAssign(sqrt(d2)); const a = atan(D.z, D.x).toVar(), v = D.y; e.addAssign(step(0, D.x).mul(exp(a.mul(a).mul(-9))).mul(smoothstep(.02, -.02, v)).mul(smoothstep(-.35, -.03, v).mul(.65).add(.35)).mul(max(0, dot(D, N).negate()).add(.12)).div(d2.mul(.028).add(.6))); } o.assign(vec3(1, .97, .9).mul(e).mul(U.head).mul(smoothstep(75, 20, P.x))); }); return o;
}, { P: 'vec3', N: 'vec3', return: 'vec3' });
const sparks = Fn(([P, N]) => {
  const o = vec3(0).toVar(); If(U.flash.greaterThan(0), () => { const D = U.flashP.sub(P).toVar(), d2 = dot(D, D).add(.03).toVar(); o.addAssign(U.flashC.mul(U.flash).mul(max(0, dot(D, N)).mul(inverseSqrt(d2)).mul(.8).add(.2)).div(d2).mul(.32)); });
  If(U.tail.greaterThan(0), () => { for (const i of [-1, 1]) { const D = vec3(U.tailP.xy, U.tailP.z.mul(i)).sub(P).toVar(), d2 = dot(D, D).add(.05).toVar(); o.addAssign(vec3(1, .03, .015).mul(U.tail).mul(step(P.x, U.tailP.x.add(.3))).mul(max(0, dot(D, N)).mul(inverseSqrt(d2)).add(.1)).div(d2).mul(.10)); } }); return o;
}, { P: 'vec3', N: 'vec3', return: 'vec3' });
/* the shade of the vehicle on the ground (shade.js).  x: how much light from all around arrives at P, y: how much from the lamps */
export const under = P => { const a = U.foot.sample(P.xz.sub(U.footS.xy).mul(U.footS.zw)).r, b = U.castT.sample(P.xz.sub(U.castS.xy).mul(U.castS.zw)).r; return mix(vec2(1), vec2(a, mix(1, b, U.cast)), U.blob.mul(step(P.y, .3))); };
/* street lamps, high up and far apart, in two rows.  toLamp: from P to the i-th one after the nearest, in row r.  x: how much light arrives, y: what a surface as smooth as gl mirrors of it */
export const nearest = P => floor(P.x.add(U.uS).sub(U.lampX).div(U.lampA.z).add(.5)).toVar();
export const toLamp = (P, k, r) => vec3(k.mul(U.lampA.z).add(U.lampX).sub(U.uS).sub(P.x), U.lampA.x.sub(P.y), U.lampO.add(U.lampA.y.mul(r)).sub(P.z)).toVar();
const streets = Fn(([P, N, V, gl]) => {
  const k = nearest(P), o = vec2(0).toVar(), p = mix(8, 90, gl).toVar();
  for (const r of [-1, 1]) for (const i of [-1, 0, 1]) { const D = toLamp(P, k.add(i), r), d2 = dot(D, D).toVar(); D.mulAssign(inverseSqrt(d2)); /* the bridge, 7 m up, keeps the light of this lamp from here? */ const past = shadeAt(P.x.add(U.uS).add(D.x.div(max(.05, D.y)).mul(max(0, P.y.oneMinus().add(6))))), e = max(0, dot(N, D)).mul(max(0, D.y)).mul(past).div(d2).toVar(), H = normalize(D.add(V)).toVar(); o.addAssign(vec2(e, e.mul(pow(max(0, dot(N, H)), p)).mul(p.add(8).div(24)).mul(pow(max(0, dot(V, H)).oneMinus(), 5).mul(.96).add(.04)))); }
  return o.mul(U.street);
}, { P: 'vec3', N: 'vec3', V: 'vec3', gl: 'float', return: 'vec2' });
/* the light that a drop in the air catches at P: from the sky, the street lamps, and the lamps of the vehicle */
export const inAir = Fn(([P]) => {
  const o = mix(U.horC, U.skyC, .5).toVar();
  If(U.street.greaterThan(0), () => { const k = nearest(P), e = float(0).toVar(); for (const r of [-1, 1]) for (const i of [-1, 0, 1]) { const D = toLamp(P, k.add(i), r), d2 = dot(D, D).toVar(); e.addAssign(max(0, D.y).mul(inverseSqrt(d2)).div(d2.add(1))); } o.addAssign(U.lampC.mul(e).mul(U.street)); });
  If(U.head.greaterThan(0), () => { const e = float(0).toVar(); for (const i of [-1, 1]) { const D = P.sub(vec3(U.headP.xy, U.headP.z.mul(i))).toVar(), d2 = dot(D, D).toVar(); D.divAssign(sqrt(d2)); const a = atan(D.z, D.x).toVar(); e.addAssign(step(0, D.x).mul(exp(a.mul(a).mul(-9))).mul(smoothstep(.05, -.02, D.y)).mul(smoothstep(-.6, -.03, D.y)).div(d2.mul(.028).add(.6))); } o.addAssign(vec3(1, .97, .9).mul(e).mul(U.head).mul(.8)); });
  If(U.tail.greaterThan(0), () => { for (const i of [-1, 1]) { const D = P.sub(vec3(U.tailP.xy, U.tailP.z.mul(i))).toVar(); o.addAssign(vec3(1, .03, .015).mul(U.tail).mul(step(D.x, .2)).div(dot(D, D).add(.25)).mul(.09)); } });
  return o;
}, { P: 'vec3', return: 'vec3' });
/* the light of the sun and the sky, or of lamps under a roof: which of the two is known when a material is made, so that no shader carries both along */
let day = true;
const sunLit = Fn(([al, N, P, V, gl, occ, seen]) => {
  const fr = pow(max(0, dot(N, V)).oneMinus(), 5), sh = shadeAt(P.x.add(U.uS)).toVar(), E = U.sunC.mul(max(0, dot(N, U.uSun))).mul(sh).add(mix(U.groC, U.skyC, N.y.mul(.5).add(.5)).mul(occ).mul(mix(.35, 1, sh))), H = normalize(U.uSun.add(V)), p = mix(10, 90, gl).toVar(), R = reflect(V.negate(), N).toVar(); R.y.assign(abs(R.y).add(.02));
  const s = U.sunC.mul(sh).mul(pow(max(0, dot(N, H)), p)).mul(p.add(8).div(48)).mul(pow(max(0, dot(V, H)).oneMinus(), 5).mul(.96).add(.04)).mul(step(0, dot(N, U.uSun))).add(skyAt(normalize(R)).mul(gl.mul(.75).add(.25).mul(fr).mul(.55).add(.02)).mul(occ).mul(mix(.3, 1, sh))).toVar();
  const o = al.mul(mix(1, .74, U.wet)).toVar(), l = E.add(beams(P, N)).add(sparks(P, N)).toVar(); If(U.street.greaterThan(0), () => { const e = streets(P, N, V, gl).mul(seen).toVar(); l.addAssign(U.lampC.mul(e.x)); s.addAssign(U.lampC.mul(e.y)); });
  return o.mul(l).add(s);
}, { al: 'vec3', N: 'vec3', P: 'vec3', V: 'vec3', gl: 'float', occ: 'float', seen: 'float', return: 'vec3' });
/* al: colour. gl: 0 dull .. 1 mirror-like. occ: how open it lies.  ground(): the same for what the vehicle stands on, u: from under() */
const all = (al, N, P, V, gl, open, seen) => day ? sunLit(vec3(al), N, P, V, float(gl), open, seen) : vec3(al).mul(lampLight(P, N, V, float(gl), open, seen).mul(U.lampI).mul(U.lampK).add(beams(P, N)).add(sparks(P, N)));
export const lit = (al, N, P, V, gl, occ) => { const o = float(occ).mul(S.occ(.85)).toVar(); return all(al, N, P, V, gl, o, o); };
export const ground = (al, N, P, V, gl, u) => { const o = S.occ(.85).toVar(); return all(al, N, P, V, gl, min(u.x, o), u.y.mul(mix(1, o, .35))); };
export const haze = (c, P) => { const d = P.sub(cameraPosition).toVar(); return mix(c, day ? skyAt(normalize(vec3(d.x, max(d.y, 0).mul(.3), d.z))).mul(.82) : U.hazeC, exp(length(d).mul(U.fogD).negate()).oneMinus()); };

/* things that stand again and again along the road: iP place and turn, iS size and kind. They go round with the road, or face the camera (boards: trees). turnsAt: after how many metres a set comes again (LOOP, or less for small things that are only seen nearby); from: nearer than that they are left out, because something finer stands there.  shut: 1 for doors that hang down: they are open where the vehicle is, where the camera is, and everywhere between the two */
const turnsAt = own(LOOP, ({ object }) => object.userData.loop || LOOP), from = own(0, ({ object }) => object.userData.from || 0), shut = own(0, ({ object }) => object.userData.shut || 0);
const iP = attribute('iP', 'vec4'), iS = attribute('iS', 'vec4'), stands = x => vec3(mod(x.sub(U.uS).add(turnsAt.mul(.5)), turnsAt).sub(turnsAt.mul(.5)), iP.yz), base = stands(iP.x), twist = q => { const c = cos(iP.w), s = sin(iP.w); return vec3(c.mul(q.x).add(s.mul(q.z)), q.y, c.mul(q.z).sub(s.mul(q.x))); };
/* above: seen from below the road, as in a puddle (scene.js, below), nothing hangs down under it: it would hide what stands on the road */
const facing = normalize(cameraPosition.xz.sub(base.xz)), size = positionGeometry.mul(iS.xyz).mul(step(from, abs(base.x))).mul(vec3(1, mix(1, smoothstep(45, 100, max(base.x.sub(max(cameraPosition.x, 0)), min(cameraPosition.x, 0).sub(base.x))).mul(.985).add(.015), shut), 1));
const SOLID = [null, varying(normalGeometry)], above = q => vec3(q.x, select(cameraPosition.y.lessThan(0), max(q.y, 0), q.y), q.z), turnedN = varying(twist(normalGeometry)), BLOCK = [above(twist(size).add(base)), turnedN], BOARD = [vec3(size.x.negate().mul(facing.y), size.y, size.x.mul(facing.x)).add(base), varying(normalize(vec3(facing.x, .6, facing.y)))], kind = varying(iS.w);
/* a material. f gets { P place, N normal, V towards the camera, wx metres along the road, k kind, uv, front: seen from the front } and gives the colour.
   sail: metres per second, for things in many() that go along the road by themselves, straight ahead as they are turned (ships): forwards at 0, back at pi.  bend: f({ x, base }) = by how much a point of a thing in many() is moved, x: metres along the road, base: where that thing stands (a cable that hangs)
   inst: for many(). tall: boards that face the camera. side, nohaze. cut: what is left out, as f. far: scenery behind everything: it hides nothing.  set: other properties of the material */
export function mat(f, o = {}) {
  const mine = day, [place, turned] = !o.inst ? SOLID : o.tall ? BOARD : o.sail ? [above(twist(size).add(stands(iP.x.add(U.uTime.mul(o.sail).mul(cos(iP.w)))))), turnedN] : o.bend ? [above(twist(size).add(base).add(o.bend({ x: iP.x.add(size.x), base }))), turnedN] : BLOCK, m = new T.NodeMaterial(), at = () => ({ k: o.inst ? kind : float(0), uv: uv(), front: frontFacing }); m.side = o.side ?? T.FrontSide; if (place) m.positionNode = place; Object.assign(m, o.set);
  m.fragmentNode = Fn(() => { day = mine; const q = at(); if (o.cut) o.cut(q).discard(); const P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), N = normalize(turned).toVar(), c = f({ ...q, P, V, N, wx: P.x.add(U.uS).toVar() }); return vec4(o.nohaze ? c : haze(c, P), 0); })();
  m.userData.surface = o.far ? null : surface(Fn(() => { if (o.cut) o.cut(at()).discard(); const n = normalize(cameraViewMatrix.mul(vec4(turned, 0)).xyz); return o.side === T.DoubleSide ? select(frontFacing, n, n.negate()) : n; })(), ROAD, m.side, place); return m;
}

export const boxG = (x, y, z, cx = 0, cy = 0, cz = 0) => new T.BoxGeometry(x, y, z).translate(cx, cy, cz);
export function join(gs) {   // several simple shapes into one; colour index in uv is not needed
  let nv = 0, ni = 0; for (const g of gs) { nv += g.attributes.position.count; ni += g.index.count; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Q = new Float32Array(nv * 2), I = new Uint16Array(ni); let v = 0, i = 0;
  for (const g of gs) { P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); Q.set(g.attributes.uv.array, v * 2); for (const k of g.index.array) I[i++] = k + v; v += g.attributes.position.count; }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('uv', new T.BufferAttribute(Q, 2)); o.setIndex(new T.BufferAttribute(I, 1)); return o;
}
/* a cross-section (z, y) drawn out along the road */
/* cut across every so often: one triangle a few centimetres high and hundreds of metres long gets a depth so rough that it shines through the vehicle */
export function extrude(prof, x0, x1, closed) {
  const xs = [x0, ...[-900, -400, -150, -70, -34, -16, -7, 0, 7, 16, 34, 70, 150, 400, 900].filter(x => x > x0 && x < x1), x1], P = [], N = [], Q = [], I = [], n = prof.length - (closed ? 0 : 1); for (let i = 0; i < n; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[(i + 1) % prof.length], l = Math.hypot(z1 - z0, y1 - y0) || 1, nz = -(y1 - y0) / l, ny = (z1 - z0) / l, b = P.length / 3; xs.forEach((x, j) => { P.push(x, y0, z0, x, y1, z1); N.push(0, ny, nz, 0, ny, nz); Q.push(x, 0, x, 1); const k = b + 2 * j; if (j) I.push(k - 2, k - 1, k, k, k - 1, k + 1); }); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); o.setIndex(I); return o;
}
/* pipes along the road: at z and y, r thick. And several at once, at(i) = [z, y, r] */
const ring = (z, y, r, n) => Array.from({ length: n + 1 }, (_, i) => { const a = -i / n * 6.2832; return [z + r * Math.cos(a), y + r * Math.sin(a)]; });
export const rod = (z, y, r, X, n = 8) => extrude(ring(z, y, r, n), -X, X), rods = (n, at, X) => join(Array.from({ length: n }, (_, i) => rod(...at(i), X, 6)));
/* list = [x, y, z, turn, sx, sy, sz, kind].  o: { loop, from }, see turnsAt */
export function many(g, m, list, o_) { const o = new T.InstancedBufferGeometry(); o.index = g.index; for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4); list.forEach((q, i) => { a.set([q[0], q[1], q[2], q[3] || 0], i * 4); b.set([q[4] || 1, q[5] || 1, q[6] || 1, q[7] || 0], i * 4); }); o.setAttribute('iP', new T.InstancedBufferAttribute(a, 4)); o.setAttribute('iS', new T.InstancedBufferAttribute(b, 4)); o.instanceCount = list.length; const s = new T.Mesh(o, m); Object.assign(s.userData, o_); s.frustumCulled = false; return s; }
/* every d metres, from off on, f(which one, where). near(): the same for a set that only stands nearby, to be drawn with { loop: NEAR } */
export const near = (d, f, off = 0) => every(d, f, off, NEAR), every = (d, f, off = 0, loop = LOOP) => { const o = []; for (let i = 0; i < loop / d; i++) { const r = f(i, i * d + off); if (r) Array.isArray(r[0]) ? o.push(...r) : o.push(r); } return o; };
export const solid = (g, m) => { const s = new T.Mesh(g, m); s.frustumCulled = false; return s; };
/* the light of a place, handed to the surroundings and to the bodywork of the vehicle. The materials made after this are for that kind of light: open sky, or lamps under a roof */
export function light(p) {
  const s = p.sun, l = { ...NO_LAMPS, ...p.lamps }, E = Veh.env, b = l.body; day = !!s; U.fogD.value = p.fog; if (p.haze) U.hazeC.value.setRGB(...p.haze); U.street.value = l.street; U.lampX.value = l.first ?? l.every / 2; U.town.value = p.town || 0; U.wet.value = p.wet || 0; U.hot.value = p.hot || 0;
  E.lampW.value = !p.lamps ? 0 : l.street ? l.street * .8 : LAMP * l.share; E.lampX.value = U.lampX.value; { const [a, z] = p.clouds || NO_CLOUDS; U.cloud.value.set(...p.cloud || [0, 1, 0, 0]); U.cloud1.value.setRGB(...a); U.cloud2.value.setRGB(...z); }
  E.lampC.value.setRGB(...l.color); U.lampC.value.copy(E.lampC.value); U.lampA.value.set(l.high, l.side, l.every, l.long); U.lampO.value = l.middle; U.lampK.value = l.share;
  E.lamps.value = b.strong; E.lampH.value = b.high; E.lampZ.value = l.side; E.lampO.value = l.middle; E.lampP.value = l.every; E.lampL.value = b.long;
  if (s) { U.uSun.value.set(...s.at).normalize(); U.brX.value = s.bridge ? s.bridge[0] : 1e5; [[U.sunC, s.light], [U.skyC, s.sky], [U.horC, s.horizon], [U.groC, s.ground], [U.sky1, s.above[0]], [U.sky2, s.above[1]], [U.sky3, s.above[2]], [U.glow1, s.glow[0]], [U.glow2, s.glow[1]]].forEach(([u, c]) => u.value.setRGB(...c)); }
}
const NO_CLOUDS = [[0, 0, 0], [0, 0, 0]], NO_LAMPS = { color: [1, .96, .88], high: 2.6, side: 1.9, every: 5, long: 1.2, middle: 0, share: 1, street: 0, body: { strong: 0, high: 2.6, long: 1.2 } };

/* asphalt: stones, wear, polished wheel tracks, oil, skid marks, cracks filled with tar, pieces that were laid anew. Gives colour and gloss; lane: metres from the middle of the lane, row: which lane */
export function asphalt(w, lane, row = float(0)) {
  const a = noise(w.mul(1.7)), s = spots(w, .43, .43), b = spots(w, .043, .19, .3), c = spots(w, .011, .06), d = spots(w, .37, .37), side = abs(lane).toVar(), tr = exp(sq(side.sub(.82).mul(3.2)).negate()).toVar(), oil = exp(sq(lane.mul(2.6)).negate());
  const al = vec3(.092, .089, .085).mul(a.r.mul(.62).add(s.r.mul(s.r).mul(.62)).add(.52)).mul(b.g.mul(.44).add(.78)).mul(c.b.mul(.28).add(.86)).toVar(), g = tr.mul(.16).add(.10).add(d.g.mul(.06)).toVar(); al.mulAssign(tr.mul(.16).add(oil.mul(.20).mul(b.b.mul(.5).add(.5))).oneMinus()); al.mulAssign(mix(1, .72, smoothstep(.62, .68, c.g).mul(.8)));
  /* a piece laid anew in every third stretch of 40 m: darker, finer, with tar around it */
  { const i = vec2(mod(floor(w.x.div(40)), LOOP / 40), row).toVar(), r = chance(i).toVar(), e = chance(i.add(1.3)).toVar(), q = abs(vec2(mod(w.x, 40).sub(e.mul(20).add(10)), lane.sub(e.sub(.5).mul(.5)))).sub(vec2(r.mul(7).sub(1), 1.25)).toVar(), n = max(q.x, q.y).add(d.b.sub(.5).mul(.03)).toVar(), on = step(.66, r).toVar(), k = smoothstep(.02, -.02, n).mul(on); al.assign(mix(al, vec3(.058, .057, .056).mul(a.r.mul(.7).add(.65)), k.mul(.75))); const tar = band(n, 0, .07).mul(on); al.mulAssign(tar.mul(.62).oneMinus()); g.addAssign(tar.mul(.16)); }
  /* cracks, across and along: only where one is close enough to see them */
  If(length(vec3(w.x.sub(U.uS), 0, w.y).sub(cameraPosition)).lessThan(110), () => { const i = mod(floor(w.x.div(25)), LOOP / 25), r = chance(vec2(i, 5.1)).toVar(), x = mod(w.x, 25).sub(r.mul(14).add(5)).sub(noise(vec2(i.mul(.37), w.y.mul(.045))).g.sub(.5).mul(2.6)).sub(noise(vec2(i.mul(.11), w.y.mul(.37))).b.sub(.5).mul(.28)), y = w.y.sub(row.mul(3.65)).sub(spots(vec2(w.x, .31), .023, 1).g.sub(.5).mul(3)).sub(spots(vec2(w.x, .77), .31, 1).b.sub(.5).mul(.16)), tar = band(x, 0, .05).mul(step(.42, r)).add(band(y, 0, .045).mul(smoothstep(.52, .60, spots(vec2(w.x, row.mul(.13)), .009, 1).b))).min(1); al.mulAssign(tar.mul(.58).oneMinus()); g.addAssign(tar.mul(.15)); });
  /* somebody braked: two black tracks that grow darker and end at once */
  { const i = vec2(mod(floor(w.x.div(75)), LOOP / 75), row.add(9.2)), r = chance(i).toVar(), t = mod(w.x, 75).sub(r.mul(30).add(5)).div(r.mul(18).add(9)).toVar(), k = smoothstep(.13, .06, abs(side.sub(.74))).mul(smoothstep(0, .7, t)).mul(step(t, 1)).mul(step(.45, r)).mul(fract(lane.mul(26)).sub(.5).abs().mul(.7).add(.5)).mul(a.r.mul(.5).add(.6)); al.mulAssign(k.min(1).mul(.55).oneMinus()); }
  return { al, g };
}
/* paint on it: m how much of the point is paint, col its colour. It is as thick as a coin and lies on the stones: worn through where they stand out, with dirt at its edges */
export function paintLine({ al, g }, m, col, w) { const s = spots(w, .43, .43).r, worn = spots(w, .047, .31, .17).g.mul(.75).add(noise(w.mul(1.9)).r.mul(.38)).toVar(), k = m.mul(smoothstep(.22, .52, worn).mul(.45).add(.55)).mul(smoothstep(.42, .16, s.mul(smoothstep(.75, .35, worn))).mul(.55).add(.45)).toVar(); al.mulAssign(m.mul(m.oneMinus()).mul(1.4).oneMinus()); al.assign(mix(al, col.mul(worn.mul(.4).add(.72)), k)); g.assign(mix(g, .22, k)); }

/* Rain on the road. How much water stands at w, 0 a wet film .. 1 a puddle: in hollows, and in the ruts that wheels have pressed */
export const water = (w, lane) => { const a = spots(w, .013, .06).g, b = spots(w, .07, .29, .21).b, tr = exp(sq(abs(lane).sub(.82).mul(3.2)).negate()); return smoothstep(.50, .69, a.mul(.62).add(b.mul(.38)).add(tr.mul(.08))); };
/* What a wet road mirrors: everything that stands on it, from a picture taken as if from below the road (scene.js, below), and the street lamps, worked out here because they are too small and bright for a picture. A thing is clear where it touches the road and gets softer the further it is away: much more so up and down than sideways, because one looks along the road. deep: from water() */
export const soaked = (P, V, deep) => {
  const rough = mix(.085, .014, deep).toVar(), fr = pow(max(V.y, 0).add(rough.mul(.55)).min(1).oneMinus(), 5).mul(.98).add(.02).toVar(), o = vec3(0).toVar(), gone = float(0).toVar();
  If(U.mirS.z.greaterThan(0), () => {
    const z = cameraViewMatrix.mul(vec4(P, 1)).z.negate().toVar(), q = vec2(screenUV.x, screenUV.y.oneMinus()).toVar(), n = U.mirN.x, f = U.mirN.y, off = max(n.mul(f).div(f.sub(f.sub(n).mul(U.mirZ.sample(q).r))).sub(z), 0).toVar(), r = rough.mul(2).mul(off.div(z.add(off))).mul(U.mirS.z).toVar(), wide = vec2(r.mul(U.mirS.w).mul(max(V.y, .07)), r).toVar(), l = max(0, log2(r.div(U.mirS.y).div(14))).toVar(), turn = dither(screenCoordinate.xy).mul(6.2832).toVar(), s = vec4(0).toVar();
    for (let i = 0; i < 14; i++) { const a = turn.add(i * 2.39996); s.addAssign(U.mirT.sample(q.add(vec2(cos(a), sin(a)).mul(wide).mul(Math.sqrt((i + .5) / 14)))).level(l).min(vec4(12))); } s.divAssign(14); o.assign(s.rgb); gone.assign(clamp(s.a, 0, 1));
  }).Else(() => { o.assign(skyAt(normalize(vec3(V.x.negate(), max(V.y, .02), V.z.negate())))); });
  If(U.street.greaterThan(0).and(U.mirS.z.greaterThan(0)), () => {
    const k = nearest(P), on = select(V.x.lessThan(0), float(1), float(-1)).toVar(), a2 = sq(rough.mul(.8).add(.012)).toVar(), nv = max(V.y, .02).toVar(), e = float(0).toVar();
    for (const r of [-1, 1]) for (const i of [-1, 0, 1, 2, 3, 4]) { const D = toLamp(P, k.add(on.mul(i)), r), d2 = dot(D, D).toVar(); D.mulAssign(inverseSqrt(d2)); const H = normalize(D.add(V)).toVar(), nl = D.y, d = sq(H.y).mul(a2.sub(1)).add(1), g = nl.mul(sqrt(sq(nv).mul(a2.oneMinus()).add(a2))).add(nv.mul(sqrt(sq(nl).mul(a2.oneMinus()).add(a2)))); e.addAssign(a2.div(d.mul(d)).mul(.5).div(g).mul(nl).mul(nl).div(d2).mul(pow(max(0, dot(V, H)).oneMinus(), 5).mul(.98).add(.02))); }
    o.addAssign(U.lampC.mul(e).mul(U.street).mul(gone.oneMinus()).div(fr));
  });
  return o.mul(fr);
};
