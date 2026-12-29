/* The light of the garage, in TSL: the same formulas as COMMON in src/view3d/surface.js (lampLight, tail lamps, haze), without what only the road needs.
   The world stays put here and the group of the garage moves, so that every point has a true velocity: wx (metres along the road) is the place on the group. */
import * as T from 'three/webgpu';
import { Fn, float, vec3, vec4, uniform, attribute, varying, abs, max, min, floor, fract, mix, step, smoothstep, dot, normalize, reflect, exp, pow, clamp, fwidth, length, inverseSqrt, positionWorld, normalWorld, cameraPosition, uv } from 'three/tsl';

export const U = { s: uniform(0), nz: null, sign: null, tail: uniform(0), tailP: uniform(new T.Vector3(-2, .8, .6)), car: uniform(new T.Vector3(2.2, 1, .9)), mirror: uniform(new T.Vector4()), mirrorT: null };
export const LAMP = { c: vec3(1, .96, .88), high: 2.62, side: 1.9, every: 5, long: 1.25, share: .62 }, HAZE = vec3(.13, .14, .145);
export const FOG = .005;
export const sq = x => x.mul(x);
export const band = Fn(([x, c, w]) => { const f = max(fwidth(x), 1e-4).mul(.75).toVar(); return clamp(w.mul(.5).sub(abs(x.sub(c))).div(f).mul(.5).add(.5), 0, 1).mul(min(1, w.div(f).mul(.7))); }, { x: 'float', c: 'float', w: 'float', return: 'float' });
export const nz = p => U.nz.sample(p);
export const hexSign = p => { const c = U.sign.sample(p).rgb; return c.mul(c); };

/* P.x and wx differ by how far the garage has moved */
const lampLight = Fn(([P, wx, N, V, gl, warm]) => {
  const { high, side, every, long, c: C } = LAMP, k = floor(wx.div(every)), e = float(0).toVar();
  for (const r of [-1, 1]) for (const i of [-1, 0, 1]) { const D = vec3(k.add(i + .5).mul(every).sub(wx), float(high).sub(P.y), float(r * side).sub(P.z)).toVar(), d2 = dot(D, D).add(.7).toVar(); D.mulAssign(inverseSqrt(d2)); e.addAssign(max(0, dot(D, N)).mul(max(0, D.y).mul(.75).add(.25)).div(d2)); }
  const o = C.mul(e.mul(13).add(.42).add(max(0, N.y).mul(.16)));
  const R = reflect(V.negate(), N).toVar(), t = float(high).sub(P.y).div(max(.03, R.y)).toVar(), hx = wx.add(R.x.mul(t)), hz = P.z.add(R.z.mul(t)), w = t.mul(gl.oneMinus().mul(.30).add(.02)).add(.06).toVar(), px = abs(fract(hx.div(every)).sub(.5)).mul(every), far = smoothstep(every * .5, every * 2, w.mul(2));
  const on = mix(smoothstep(w.add(long * .5), w.negate().add(long * .5), px), long / every, far).mul(smoothstep(w.add(.15), w.mul(-.6).add(.15), abs(abs(hz).sub(side)))).mul(step(.02, R.y)), fr = pow(max(0, dot(N, V)).oneMinus(), 5).mul(.96).add(.04);
  return o.add(C.mul(on).mul(fr).mul(gl).mul(26).div(w.mul(9).mul(gl.oneMinus()).add(1)).mul(warm));
}, { P: 'vec3', wx: 'float', N: 'vec3', V: 'vec3', gl: 'float', warm: 'float', return: 'vec3' });
const sparks = Fn(([P, N]) => { const o = vec3(0).toVar(); for (const i of [-1, 1]) { const D = vec3(U.tailP.x, U.tailP.y, U.tailP.z.mul(i)).sub(P).toVar(), d2 = dot(D, D).add(.05); o.addAssign(vec3(1, .03, .015).mul(U.tail).mul(step(P.x, U.tailP.x.add(.3))).mul(max(0, dot(D, N)).mul(inverseSqrt(d2)).add(.1)).div(d2).mul(.10)); } return o; }, { P: 'vec3', N: 'vec3', return: 'vec3' });
/* the soft dark patch under the vehicle, painted: what the old picture has instead of a real occlusion. k: how much of it is wanted */
export const under = (P, k = 1) => { const q = max(abs(P.xz).sub(U.car.xz).add(.12), 0); return exp(dot(q, q).mul(-7).div(U.car.z.mul(U.car.z).add(.15))).mul(smoothstep(.6, 0, P.y)).mul(float(k).mul(.82)).oneMinus(); };
export const lit = (al, N, P, wx, V, gl, occ) => al.mul(lampLight(P, wx, N, V, float(gl), float(1)).mul(LAMP.share).mul(occ).add(sparks(P, N)));
export const hazed = (c, P) => mix(c, HAZE, exp(length(P.sub(cameraPosition)).mul(-FOG)).oneMinus());

/* what the view hands in. blob: how much of the painted patch under the vehicle is left. shift: turns the pattern of samples from picture to picture */
export const CAR = { blob: uniform(1), shift: uniform(0) };
/* what a surface of the garage shows. f gets { P, N, V, wx, k: kind, uv, occ } and returns the colour. occ: the occlusion from the picture. Only the pass that hands it in may read it: a material that names the
   texture itself starts the occlusion while the depth is still half drawn (r188). glows, nohaze: it sees to occlusion and haze itself */
export function mat(f, o = {}) {
  const m = new T.MeshBasicNodeMaterial(), kind = varying(attribute('kind', 'float'));
  m.colorNode = Fn(b => { const occ = b.context.ao || float(1), P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), N = normalize(normalWorld).toVar(), wx = P.x.add(U.s).toVar(); let c = f({ P, V, N, wx, k: kind, uv: uv(), occ }); if (!o.glows) c = c.mul(occ); return vec4(o.nohaze ? c : hazed(c, P), 1); })();
  m.userData.occ = .85; return m;
}
