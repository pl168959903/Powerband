/* The old light. Four places still have it: car park, elevated road, bay and race track. The others take theirs from render/ (src/README.md, 光線怎麼算); when the last one has moved, this file goes.
   A place that has it works out its light by itself, with lit() and ground(), and its materials give the finished colour. What places share (signs.js, city.js, dome.js) only says what it looks like, as in render/matter/matter.js: here that is lit in the old way */
import * as T from '../../three.js';
import { Fn, If, abs, cameraPosition, dot, exp, float, floor, fract, frontFacing, inverseSqrt, length, max, min, mix, normalize, positionWorld, pow, reflect, select, smoothstep, sqrt, step, uv, vec2, vec3, vec4 } from '../../three.js';
import { shadeAt } from './kit/bridge.js';
import { kind, placed } from './kit/placing.js';
import { U } from './kit/state.js';
import { sq } from './nodes.js';
import { beamsAt } from './render/lights/beams.js';
import { nearest, toLamp } from './render/lights/rows.js';
import { skyAt } from './render/lights/sky.js';
import { sparksAt } from './render/lights/sparks.js';
import { mat } from './render/matter/index.js';
import { pool } from './render/matter/wet.js';
import { sunOnVehicle } from './render/shadows/vehicle.js';
import { S } from './screen.js';

export { mat, shadeAt, skyAt, U };
export { asphalt, leaves, noise, paintLine, sign, spots, water } from './kit/patterns.js';
export { every, many, near, solid } from './kit/placing.js';
export { boxG, extrude, join, rod, rods } from './kit/shapes.js';
export { beyond } from './kit/state.js';
export { under } from './render/shadows/ground.js';

/* lamps in two rows above the road; far ones melt into a steady glow.  gl: 0 dull .. 1 mirror-like. open: how much of what the walls throw back arrives, seen: how much of what the lamps throw themselves */
const LAMP = 17, BACK = .32, lampLight = Fn(([P, N, V, gl, open, seen]) => {
  const { lampA: L, lampO: O, lampC: c } = U, high = L.x, side = L.y, gap = L.z, long = L.w, k = floor(P.x.add(U.uS).div(gap)).toVar(), e = float(0).toVar();
  for (const r of [-1, 1]) for (const i of [-1, 0, 1]) { const D = vec3(k.add(i + .5).mul(gap).sub(U.uS).sub(P.x), high.sub(P.y), O.add(side.mul(r)).sub(P.z)).toVar(), d2 = dot(D, D).add(.7).toVar(); D.mulAssign(inverseSqrt(d2)); e.addAssign(max(0, dot(D, N)).mul(max(0, D.y).mul(.75).add(.25)).div(d2)); }
  const o = c.mul(e.mul(LAMP).mul(seen).add(max(0, N.y).mul(.14).add(BACK).mul(open))), dull = gl.oneMinus().toVar();
  const R = reflect(V.negate(), N).toVar(), t = max(0, high.sub(P.y)).div(max(.03, R.y)).toVar(), hx = P.x.add(R.x.mul(t)), hz = P.z.add(R.z.mul(t)), w = t.mul(dull.mul(.30).add(.02)).add(.06).toVar(), px = abs(fract(hx.add(U.uS).div(gap)).sub(.5)).mul(gap), far = smoothstep(gap.mul(.5), gap.mul(2), w.mul(2));
  const on = mix(smoothstep(long.mul(.5).add(w), long.mul(.5).sub(w), px), long.div(gap), far).mul(smoothstep(w.add(.15), float(.15).sub(w.mul(.6)), abs(abs(hz.sub(O)).sub(side)))).mul(step(.02, R.y)), fr = pow(max(0, dot(N, V)).oneMinus(), 5).mul(.96).add(.04);
  return o.add(c.mul(on).mul(fr).mul(gl).mul(26).mul(open).div(w.mul(9).mul(dull).add(1)));
}, { P: 'vec3', N: 'vec3', V: 'vec3', gl: 'float', open: 'float', seen: 'float', return: 'vec3' });
/* street lamps, high up and far apart, in two rows.  x: how much light arrives, y: what a surface as smooth as gl mirrors of it */
const streets = Fn(([P, N, V, gl]) => {
  const k = nearest(P), o = vec2(0).toVar(), p = mix(8, 90, gl).toVar();
  for (const r of [-1, 1]) for (const i of [-1, 0, 1]) { const D = toLamp(P, k.add(i), r), d2 = dot(D, D).toVar(); D.mulAssign(inverseSqrt(d2)); /* the bridge, 7 m up, keeps the light of this lamp from here? */ const past = shadeAt(P.x.add(U.uS).add(D.x.div(max(.05, D.y)).mul(max(0, P.y.oneMinus().add(6))))), e = max(0, dot(N, D)).mul(max(0, D.y)).mul(past).div(d2).toVar(), H = normalize(D.add(V)).toVar(); o.addAssign(vec2(e, e.mul(pow(max(0, dot(N, H)), p)).mul(p.add(8).div(24)).mul(pow(max(0, dot(V, H)).oneMinus(), 5).mul(.96).add(.04)))); }
  return o.mul(U.street);
}, { P: 'vec3', N: 'vec3', V: 'vec3', gl: 'float', return: 'vec2' });
/* the light of the sun and the sky, or of lamps under a roof: which of the two is known when a material is made, so that no shader carries both along */
let day = true; export const oldLight = p => { day = !!p.sun; };
const sunLit = Fn(([al, N, P, V, gl, occ, seen, on]) => {
  const fr = pow(max(0, dot(N, V)).oneMinus(), 5), sh = shadeAt(P.x.add(U.uS)).toVar(), E = U.sunC.mul(max(0, dot(N, U.uSun))).mul(sh).mul(on).add(mix(U.groC, U.skyC, N.y.mul(.5).add(.5)).mul(occ).mul(mix(.35, 1, sh))), H = normalize(U.uSun.add(V)), p = mix(10, 90, gl).toVar(), R = reflect(V.negate(), N).toVar(); R.y.assign(abs(R.y).add(.02));
  const s = U.sunC.mul(sh).mul(on).mul(pow(max(0, dot(N, H)), p)).mul(p.add(8).div(48)).mul(pow(max(0, dot(V, H)).oneMinus(), 5).mul(.96).add(.04)).mul(step(0, dot(N, U.uSun))).add(skyAt(normalize(R)).mul(gl.mul(.75).add(.25).mul(fr).mul(.55).add(.02)).mul(occ).mul(mix(.3, 1, sh))).toVar();
  const o = al.mul(mix(1, .74, U.wet)).toVar(), l = E.add(beamsAt(P, N)).add(sparksAt(P, N)).toVar(); If(U.street.greaterThan(0), () => { const e = streets(P, N, V, gl).mul(seen).toVar(); l.addAssign(U.lampC.mul(e.x)); s.addAssign(U.lampC.mul(e.y)); });
  return o.mul(l).add(s);
}, { al: 'vec3', N: 'vec3', P: 'vec3', V: 'vec3', gl: 'float', occ: 'float', seen: 'float', on: 'float', return: 'vec3' });
/* al: colour. gl: 0 dull .. 1 mirror-like. occ: how open it lies.  ground(): the same for what the vehicle stands on, u: from under() */
const all = (al, N, P, V, gl, open, seen, on = float(1)) => day ? sunLit(vec3(al), N, P, V, float(gl), open, seen, on) : vec3(al).mul(lampLight(P, N, V, float(gl), open, seen).mul(U.lampI).mul(U.lampK).add(beamsAt(P, N)).add(sparksAt(P, N)));
export const lit = (al, N, P, V, gl, occ) => { const o = float(occ).mul(S.occ(.85)).toVar(); return all(al, N, P, V, gl, o, o); };
export const ground = (al, N, P, V, gl, u) => { const o = S.occ(.85).toVar(); return all(al, N, P, V, gl, min(u.x, o), u.y.mul(mix(1, o, .35)), sunOnVehicle(P, N)); };
export const haze = (c, P) => { const d = P.sub(cameraPosition).toVar(); return mix(c, day ? skyAt(normalize(vec3(d.x, max(d.y, 0).mul(.3), d.z))).mul(.82) : U.hazeC, exp(length(d).mul(U.fogD).negate()).oneMinus()); };
/* the material of such a place. The look gives a colour that is lit already, or says what the surface is like */
export function oldMat(look, o) {
  const mine = day, [place, turned] = placed(o), m = new T.NodeMaterial(); m.side = o.side ?? T.FrontSide; if (place) m.positionNode = place; Object.assign(m, o.set);
  m.fragmentNode = Fn(() => {
    day = mine; const q = { k: o.inst ? kind : float(0), uv: uv(), front: frontFacing }; if (o.cut) o.cut(q).discard();
    const P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), N = normalize(turned).toVar(), s = look({ ...q, P, V, N, wx: P.x.add(U.uS).toVar() });
    const c = s.isNode ? s : s.color === undefined ? s.glow : lit(s.color, s.normal || N, P, V, s.gloss ?? 0, s.open ?? 1).add(s.glow ?? 0); return vec4(o.nohaze ? c : haze(c, P), 0);
  })(); return m;
}
/* what a wet road mirrors, and the street lamps in it, worked out here because they are too small and bright for a picture. deep: from water() */
export const soaked = (P, V, deep) => {
  const { light, open, rough } = pool(P, V, deep, float(1)), o = light.toVar();
  If(U.street.greaterThan(0).and(U.mirS.z.greaterThan(0)), () => {
    const k = nearest(P), on = select(V.x.lessThan(0), float(1), float(-1)).toVar(), a2 = sq(sq(rough)).toVar(), nv = max(V.y, .02).toVar(), e = float(0).toVar();
    for (const r of [-1, 1]) for (const i of [-1, 0, 1, 2, 3, 4]) { const D = toLamp(P, k.add(on.mul(i)), r), d2 = dot(D, D).toVar(); D.mulAssign(inverseSqrt(d2)); const H = normalize(D.add(V)).toVar(), nl = D.y, d = sq(H.y).mul(a2.sub(1)).add(1), g = nl.mul(sqrt(sq(nv).mul(a2.oneMinus()).add(a2))).add(nv.mul(sqrt(sq(nl).mul(a2.oneMinus()).add(a2)))); e.addAssign(a2.div(d.mul(d)).mul(.5).div(g).mul(nl).mul(nl).div(d2).mul(pow(max(0, dot(V, H)).oneMinus(), 5).mul(.98).add(.02))); }
    o.addAssign(U.lampC.mul(e).mul(U.street).mul(open));
  });
  return o;
};
