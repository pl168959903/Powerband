/* The underground car park in TSL: the same place, paint and light as src/view3d/places/garage.js. Built out of plain geometry (no instances), so that the velocity of every point is known. */
import * as T from 'three/webgpu';
import { Fn, float, vec2, vec3, vec4, abs, max, min, floor, fract, mod, mix, step, smoothstep, dot, normalize, reflect, exp, pow, sqrt, clamp, length, select, cameraPosition, attribute, varying, screenUV, screenCoordinate, uniform } from 'three/tsl';
import { U, LAMP, FOG, band, nz, hexSign, sq, under, lit, hazed, mat, CAR } from './light.js';

const A = -300, B = 900, LOOP = 600;      // the group moves from 0 to -600 and starts again: so far it has to reach
/* boxes and boards baked into one mesh: list = [x, y, z, turn, sx, sy, sz, kind] */
function many(g, m, list) {
  const n = g.attributes.position.count, P = new Float32Array(n * list.length * 3), N = new Float32Array(P.length), Q = new Float32Array(n * list.length * 2), K = new Float32Array(n * list.length), I = new Uint32Array(g.index.count * list.length), p = g.attributes.position.array, q = g.attributes.normal.array;
  list.forEach(([x, y, z, a = 0, sx = 1, sy = 1, sz = 1, k = 0], j) => { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < n; i++) { const o = (j * n + i) * 3, u = p[i * 3] * sx, w = p[i * 3 + 2] * sz, e = q[i * 3], f = q[i * 3 + 2]; P[o] = c * u + s * w + x; P[o + 1] = p[i * 3 + 1] * sy + y; P[o + 2] = -s * u + c * w + z; N[o] = c * e + s * f; N[o + 1] = q[i * 3 + 1]; N[o + 2] = -s * e + c * f; K[j * n + i] = k; } Q.set(g.attributes.uv.array, j * n * 2); for (let i = 0; i < g.index.count; i++) I[j * g.index.count + i] = g.index.array[i] + j * n; });
  const o = new T.BufferGeometry(); for (const [k, a, s] of [['position', P, 3], ['normal', N, 3], ['uv', Q, 2], ['kind', K, 1]]) o.setAttribute(k, new T.BufferAttribute(a, s)); o.setIndex(new T.BufferAttribute(I, 1)); return solid(o, m);
}
const solid = (g, m) => { const s = new T.Mesh(g, m); s.frustumCulled = false; return s; };
const every = (d, f, off = 0) => { const o = [], n = LOOP / d; for (let i = Math.ceil(A / d); i < B / d; i++) { const r = f((i % n + n) % n, i * d + off); Array.isArray(r[0]) ? o.push(...r) : o.push(r); } return o; };
const box = (x, y, z, cy = 0) => new T.BoxGeometry(x, y, z).translate(0, cy, 0);
/* a cross-section (z, y) drawn out along the lane, cut every ten metres to keep the depth exact */
function extrude(prof, closed) {
  const xs = []; for (let x = A - 120; x <= B + 120; x += 10) xs.push(x); const P = [], N = [], Q = [], I = [], n = prof.length - (closed ? 0 : 1);
  for (let i = 0; i < n; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[(i + 1) % prof.length], l = Math.hypot(z1 - z0, y1 - y0) || 1, nz = -(y1 - y0) / l, ny = (z1 - z0) / l, b = P.length / 3; xs.forEach((x, j) => { P.push(x, y0, z0, x, y1, z1); N.push(0, ny, nz, 0, ny, nz); Q.push(x, 0, x, 1); const k = b + 2 * j; if (j) I.push(k - 2, k - 1, k, k, k - 1, k + 1); }); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); o.setIndex(I); return o;
}
export function build() {
  const G = new T.Group(), put = (g, m) => G.add(solid(g, m)), v = (x, y, z) => vec3(x, y, z);
  const wall = mat(({ P, N, V, wx }) => {
    const w = vec2(wx, P.y), a = nz(w.mul(vec2(.03, .11))), b = nz(w.mul(.6)), low = P.y.lessThan(1.05); let al = select(low, v(.045, .16, .13), v(.60, .60, .57)).mul(a.g.mul(.26).add(.82)).mul(b.r.mul(.12).add(.92)); al = mix(al, v(.62, .45, .05), band(P.y, 1.08, .07));
    al = al.mul(smoothstep(.25, 0, P.y).mul(.5).mul(a.b.add(.5)).oneMinus()); return lit(al, N, P, wx, V, select(low, float(.45), float(.12)), smoothstep(0, .5, P.y).mul(.25).add(.75));
  });
  put(extrude([[8.8, 0], [8.8, 2.95]]), wall); put(extrude([[-8.8, 2.95], [-8.8, 0]]), wall);
  put(extrude([[8.8, 2.95], [-8.8, 2.95]]), mat(({ P, N, V, wx }) => { const w = vec2(wx, P.z), a = nz(w.mul(.07)), f = nz(w.mul(1.3)); return lit(v(.34, .335, .32).mul(a.g.mul(.35).add(.7)).mul(f.r.mul(.3).add(.8)).mul(band(mod(wx, 1.2).sub(.6), 0, .02).mul(.35).oneMinus()), N, P, wx, V, .02, 1).add(v(.012, .012, .011)); }));
  const part = mat(({ P, N, V, wx, k }) => {
    const a = nz(vec2(wx.mul(.4).add(P.z), P.y.mul(.3))), s = step(.5, fract(P.y.add(select(abs(N.x).greaterThan(.5), P.z, wx)).mul(2.2))), low = P.y.lessThan(1.25), dirt = a.g.mul(.3);
    const pillar = select(low, mix(v(.68, .45, .02), v(.02, .02, .02), s), v(.60, .60, .57)).mul(dirt.add(.8)), beam = v(.38, .375, .36).mul(dirt.add(.75)), stop = mix(v(.02, .02, .02), v(.65, .5, .05), step(.5, fract(P.z.mul(3))));
    return lit(select(k.lessThan(.5), pillar, select(k.lessThan(1.5), beam, stop)), N, P, wx, V, select(k.lessThan(.5).and(low), float(.35), float(.15)), smoothstep(0, .4, P.y).mul(.3).add(.7));
  });
  G.add(many(box(1, 1, 1, .5), part, [...every(8, (i, x) => [[x, 0, 3.75, 0, .62, 2.95, .62, 0], [x, 0, -3.75, 0, .62, 2.95, .62, 0], [x, 2.62, 0, 0, .42, .34, 17.6, 1]], 4), ...every(2.5, (i, x) => [[x + .6, 0, 8.0, 0, 1.6, .11, .16, 4], [x + .6, 0, -8.0, 0, 1.6, .11, .16, 4]])]));
  const pipe = (z, y, r) => { const p = []; for (let i = 0; i <= 10; i++) { const a = -i / 10 * 6.2832; p.push([z + r * Math.cos(a), y + r * Math.sin(a)]); } return extrude(p); }, tube = c => mat(({ P, N, V, wx }) => lit(c, N, P, wx, V, .5, 1).mul(band(mod(wx, 4).sub(2), 0, .05).mul(.5).oneMinus()));
  put(pipe(2.95, 2.42, .055), tube(v(.42, .03, .02))); put(pipe(2.72, 2.45, .035), tube(v(.42, .42, .42))); put(pipe(-2.9, 2.44, .045), tube(v(.03, .12, .32))); put(extrude([[-5.6, 2.35], [-5.6, 2.80], [-4.8, 2.80], [-4.8, 2.35]], true), tube(v(.40, .41, .42)));
  const glow = mat(({ N }) => LAMP.c.mul(15).mul(step(N.y, .5)), { glows: 1 }), fit = mat(({ P, N, V, wx }) => lit(v(.5, .5, .5), N, P, wx, V, .3, 1).add(.03));
  G.add(many(box(1, 1, 1), glow, every(5, (i, x) => [[x, 2.60, 1.9, 0, 1.2, .032, .032], [x, 2.60, -1.9, 0, 1.2, .032, .032]], 2.5)), many(box(1, 1, 1), fit, every(5, (i, x) => [[x, 2.655, 1.9, 0, 1.3, .05, .11], [x, 2.655, -1.9, 0, 1.3, .05, .11]], 2.5)));
  const num = mat(({ P, N, V, wx, k, uv }) => { const exit = k.greaterThan(3.5), t = hexSign(select(exit, vec2(0, .25), vec2(k.mul(.125).add(.375), .25)).add(uv.mul(select(exit, vec2(.25, .25), vec2(.125, .25))))); return lit(t, N, P, wx, V, .3, 1).add(t.mul(select(exit, float(1.3), float(.03)))); });
  G.add(many(new T.PlaneGeometry(1, 1), num, [...every(8, (i, x) => [[x - .316, 1.72, 3.75, -Math.PI / 2, .5, .5, 1, i % 4], [x - .316, 1.72, -3.75, -Math.PI / 2, .5, .5, 1, i % 4], [x, 1.72, 3.434, Math.PI, .5, .5, 1, i % 4], [x, 1.72, -3.434, 0, .5, .5, 1, i % 4]], 4), ...every(40, (i, x) => [x, 2.42, -.4, -Math.PI / 2, .9, .42, 1, 4], 20)]));
  put(extrude([[-8.8, 0], [8.8, 0]]), floor0()); return G;
}
/* painted concrete, dulled by tyres and dust, and what little it reflects: the surroundings are worked out here, the vehicle comes from a picture of its mirror image (view.js) */
const GLOSS = .58, ROUGH = .13;
const floor0 = () => mat(({ P, V, wx, occ }) => {
  const w = vec2(wx, P.z), a = nz(w.mul(.06)), b = nz(w.mul(vec2(.5, .43))), d = nz(w.mul(1.6)), az = abs(P.z), N = vec3(0, 1, 0), wh = vec3(.58), k = mod(wx, 8);
  const al = mix(vec3(.035, .135, .105), vec3(.165, .17, .17), smoothstep(3.32, 3.28, az)).mul(a.g.mul(.30).add(.80)).mul(d.r.mul(.14).add(.93)).toVar();
  const ln = band(k, .4, .1).add(band(k, 2.8, .1), band(k, 5.2, .1), band(k, 7.6, .1)).mul(step(3.3, az)).add(band(az, 3.3, .1)); al.assign(mix(al, wh, clamp(ln, 0, 1).mul(b.g.mul(.2).add(.75))));
  const q0 = mod(wx, 20).sub(10), ar = step(abs(q0), .9).mul(step(az, .07)).add(step(.5, q0).mul(step(q0, 1.4)).mul(step(az, float(1.4).sub(q0).mul(.42)))); al.assign(mix(al, wh, clamp(ar, 0, 1).mul(.8)));
  const tr = exp(sq(az.sub(.8).mul(3)).negate()).toVar(); al.mulAssign(tr.mul(.28).mul(a.b.mul(.8).add(.4)).oneMinus()); al.mulAssign(smoothstep(.7, .9, b.b).mul(.25).oneMinus());
  const blob = under(P, CAR.blob).toVar(), c = lit(al, N, P, wx, V, 0, blob).toVar(); c.mulAssign(occ); c.assign(hazed(c, P));
  const e = nz(w.mul(.23)), M = normalize(vec3(d.g.sub(.5).mul(.03).add(e.g.sub(.5).mul(.02)), 1, d.b.sub(.5).mul(.03))), R = reflect(V.negate(), M).toVar(); R.y.assign(max(R.y, .004)); const sg = select(R.z.lessThan(0), float(-1), float(1)), rz = max(abs(R.z), 1e-3), t1 = float(3.44).sub(sg.mul(P.z)).div(rz).toVar(), t2 = float(8.8).sub(sg.mul(P.z)).div(rz).toVar(), tc = float(2.62).sub(P.y).div(R.y).toVar();
  const t = min(t2, tc), y = P.y.add(R.y.mul(t)), b1 = t.mul(.10).add(.05), q = mix(vec3(.05, .15, .12), vec3(.46, .46, .43), smoothstep(float(1.05).sub(b1), float(1.05).add(b1), y)).mul(select(t2.lessThan(tc), float(1), float(.42))).mul(.62).toVar();
  { const hx = wx.add(R.x.mul(tc)), hz = P.z.add(R.z.mul(tc)), b = tc.mul(.05).add(.06), px = abs(fract(hx.div(5)).sub(.5)).mul(5), far = smoothstep(2, 12, b.mul(8)), on = mix(smoothstep(b.add(.6), float(.6).sub(b), px), .24, far).mul(smoothstep(b.add(.03), float(.03).sub(b.mul(.5)), abs(abs(hz).sub(1.9)))).mul(.09).div(b.mul(.5).add(.03)); q.addAssign(LAMP.c.mul(on).mul(7).mul(step(tc, t2))); }
  { const hx = wx.add(R.x.mul(t1)), y = P.y.add(R.y.mul(t1)), b = t1.mul(.11).add(.05), px = abs(fract(hx.div(8)).sub(.5)).mul(8), m = smoothstep(b.add(.31), float(.31).sub(b), px).mul(step(y, 2.95)).mul(step(0, t1)), st = mix(step(.5, fract(y.add(hx).mul(2.2))), .5, smoothstep(.02, .16, b)), k = mix(mix(vec3(.60, .40, .02), vec3(.02), st), vec3(.55, .55, .52), smoothstep(float(1.25).sub(b), float(1.25).add(b), y)).mul(.75); q.assign(mix(q, k, m)); }
  /* the vehicle: clear where it touches the floor, softer the further away.  Each picture turns the pattern of samples a little, and the pictures together make it smooth */
  const far = length(P.sub(cameraPosition)).toVar(), off = length(max(abs(P.xz).sub(U.car.xz.mul(vec2(.86, .9))), 0)), r = off.mul(ROUGH).add(.006).div(far.add(off)).mul(U.mirror.z), turn = fract(fract(dot(screenCoordinate.xy, vec2(.0671, .00584))).mul(52.98).add(CAR.shift)).mul(6.2832), s = vec4(0).toVar();
  for (let i = 0; i < 12; i++) { const an = turn.add(i * 2.39996); s.addAssign(U.mirrorT.sample(screenUV.add(vec2(an.cos().mul(U.mirror.w), an.sin().mul(2.2)).mul(r.mul(Math.sqrt((i + .5) / 12)))))); } s.divAssign(12);
  const worn = clamp(a.b.sub(.5).mul(1.3).add(b.r.sub(.5).mul(.9)).add(.62).sub(tr.mul(.25)), .22, 1), fresnel = pow(max(0, dot(N, V)).oneMinus(), 4.5).mul(GLOSS).add(.02);
  return c.add(q.mul(s.a.oneMinus()).mul(mix(.35, 1, blob)).add(s.rgb).mul(fresnel).mul(worn).mul(exp(far.mul(-FOG))).mul(U.mirror.x));
}, { nohaze: 1, glows: 1 });
