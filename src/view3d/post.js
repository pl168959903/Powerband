/* The last passes: streaks of what moves, depth of field, glow, hot air, film curve. */
import * as T from '../../three.js';
import { Break, Fn, If, Loop, abs, clamp, cos, dot, exp, float, fract, length, max, min, mix, normalize, screenCoordinate, screenUV, select, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4 } from '../../three.js';
import { chance, dither, drawn, film, sheet, shown } from './nodes.js';
import { noise } from './kit/patterns.js';
import { beyond } from './kit/state.js';

/* how much out of focus, 0 to 1, at the distance d. foc: z sharp up to this distance, w complete so many metres further on */
const softAt = (d, foc) => smoothstep(foc.z, foc.z.add(foc.w), d);
/* each pass has its values in .v, by name. Pictures are given as textures (v.a.value = texture) */
export function posts(gpu) {
  const m4 = () => uniform(new T.Matrix4()), v2 = () => uniform(new T.Vector2()), v4 = () => uniform(new T.Vector4()), num = x => uniform(x), deep = () => texture(new T.DepthTexture(1, 1)), pass = (v, f) => Object.assign(sheet(f), { v }), four = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  /* inv: from the picture back into the scene */
  const world = (inv, u, z) => inv.mul(vec4(u.x.mul(2).sub(1), u.y.mul(-2).add(1), gpu ? z : z.mul(2).sub(1), 1));
  const down = (v => pass(v, () => { const c = vec3(0).toVar(); for (const [x, y] of four) { const s = min(vec3(40), v.a.sample(screenUV.add(v.px.mul(vec2(x, y)))).rgb).toVar(), l = max(s.r, max(s.g, s.b)).toVar(); c.addAssign(s.mul(max(0, l.sub(v.cut))).div(max(l, 1e-4))); } return vec4(c.mul(.25), 1); }))({ a: drawn(), px: v2(), cut: num(1.6) });
  /* a quarter of the size and without the vehicle, for wide out-of-focus discs that are smooth.  a: the weight. What is sharp hardly counts, so that it leaves no glow in what is soft */
  const rest = (v => pass(v, () => { const c = vec4(0).toVar(); for (const [x, y] of four) { const q = screenUV.add(v.px.mul(vec2(x, y))).toVar(), s = v.a.sample(q).toVar(); c.addAssign(vec4(min(s.rgb, vec3(24)), 1).mul(step(s.a, .02)).mul(max(.004, softAt(float(1).div(world(v.inv, q, v.z.sample(q).r).w), v.foc)))); } return c.mul(.25); }))({ a: drawn(), z: deep(), px: v2(), foc: v4(), inv: m4() });
  const blur = (v => pass(v, () => { const at = k => v.a.sample(screenUV.add(v.d.mul(k))); return at(0).mul(.204).add(at(1.41).add(at(-1.41)).mul(.304)).add(at(3.29).add(at(-3.29)).mul(.094)); }))({ a: drawn(), d: v2() });
  const v = { a: drawn(), z: deep(), g1: drawn(), g2: drawn(), far: drawn(), rain: drawn(), wet: num(0), inv: m4(), now: m4(), was: m4(), px: v2(), haz: v4(), pl: uniformArray([new T.Vector4(), new T.Vector4()]), pr: uniform(new T.Vector3()), wheel: v4(), wz: uniform(new T.Vector3()), foc: v4(), dx: num(0), turn: num(0), expo: num(1), time: num(0), taps: num(10), heat: num(0), grain: num(.012), vig: num(.5), maxB: num(80) };
  /* in here pictures are measured from the bottom left corner, as directions in the scene are: up is up */
  const turned = p => vec2(p.x, p.y.oneMinus()), see = (t, p) => t.sample(turned(p)), at = (m, p) => { const q = m.mul(vec4(p, 1)); return q.xy.div(q.w).mul(.5).add(.5); };
  const last = pass(v, () => {
    const { px } = v, wide1 = px.y.div(px.x), u = turned(screenUV).toVar(), q = u.toVar(), uu = vec2(u.x.mul(wide1), u.y).toVar(), boil = (p, w) => noise(p.sub(w.mul(v.time))).rg.sub(noise(p.mul(1.31).add(vec2(.37, .19)).sub(w.mul(v.time).mul(1.45))).rg);
    If(v.haz.x.add(v.heat).greaterThan(0), () => {
      const w0 = world(v.inv, turned(u), see(v.z, u).r).toVar(), D = float(1).div(w0.w).toVar(), o = vec2(0).toVar();
      /* hot air: only the half metre right above the road, and only as strong as the way through it is long.  haz: strength, how fine, height of the camera, distance of the vehicle.  Neither the vehicle nor the road it stands on is ever bent: see beyond() in surface.js */
      If(v.haz.x.greaterThan(0), () => {
        const y = max(0, w0.y.div(w0.w)).toVar(), way = D.mul(clamp(float(.5).sub(min(v.haz.z, y)).div(max(abs(v.haz.z.sub(y)), 1e-3)), 0, 1)); o.addAssign(boil(uu.mul(v.haz.y).mul(vec2(.35, 1)), vec2(.12, .42)).mul(vec2(.35, 1)).mul(v.haz.x).mul(smoothstep(6, 70, way)).mul(beyond(D, v.haz.w)).mul(step(see(v.a, u).a, .5)));
        If(see(v.a, u.add(o.mul(vec2(px.x.div(px.y), 1)))).a.greaterThan(.5), () => { o.assign(vec2(0)); });
      });
      /* what the pipes blow out */
      If(v.heat.greaterThan(0).and(D.greaterThan(v.pr.z.sub(.3))), () => { for (const i of [0, 1]) { const l = v.pl.element(i), A = vec2(l.x.mul(wide1), l.y).toVar(), b = vec2(l.z.mul(wide1), l.w).sub(A).toVar(), t = clamp(dot(uu.sub(A), b).div(max(dot(b, b), 1e-7)), 0, 1).toVar(), e = length(uu.sub(A).sub(b.mul(t))).div(mix(v.pr.x, v.pr.y, sqrt(t))).toVar(); o.addAssign(boil(uu.mul(.26).div(v.pr.y), normalize(b.add(1e-5)).mul(1.1)).mul(v.heat).mul(exp(e.mul(e).negate())).mul(t.oneMinus()).mul(smoothstep(0, .08, t))); } });
      q.addAssign(o.mul(vec2(px.x.div(px.y), 1)));
    });
    /* coc: so many pixels out of focus. foc: x all over, y at the horizon. The vehicle always is sharp */
    const c0 = see(v.a, q).toVar(), d = see(v.z, q).r, bg = step(c0.a, .5).toVar(), w = world(v.inv, turned(q), d).toVar(), P = w.xyz.div(w.w).toVar(), cen = vec2(0).toVar(), spin = float(0).toVar(), coc = min(v.foc.x.add(v.foc.y.mul(bg).mul(softAt(float(1).div(w.w), v.foc))), v.maxB.mul(.16)).toVar(), wide = smoothstep(2, 5, coc).toVar(), m = select(wide.greaterThan(0), v.taps.mul(2), v.taps).toVar();
    If(bg.lessThan(.5).and(v.turn.greaterThan(.02)), () => { const az = abs(P.z); If(az.greaterThan(v.wz.x).and(az.lessThan(v.wz.y)), () => { If(length(P.xy.sub(v.wheel.xy)).lessThan(v.wheel.y.mul(1.01)), () => { cen.assign(v.wheel.xy); spin.assign(1); }).ElseIf(length(P.xy.sub(v.wheel.zw)).lessThan(v.wheel.w.mul(1.01)), () => { cen.assign(v.wheel.zw); spin.assign(1); }); }); });
    const o = c0.rgb.toVar(), n = float(1).toVar(), j = dither(screenCoordinate.xy).toVar(), DISC = i => { const a = i.mul(2.39996).add(j.mul(6.2832)).toVar(); return px.mul(coc).mul(sqrt(i.add(.5).div(m))).mul(vec2(cos(a), sin(a))); };
    const ve = q.sub(at(v.was, P.add(vec3(v.dx.mul(bg), 0, 0)))).toVar(), l = length(ve.div(px)).toVar(); ve.mulAssign(select(l.greaterThan(1), min(1, v.maxB.div(l)), float(0)));
    /* a wheel turns, and goes along with the vehicle: go is that way in metres, as far as it lies in the plane of the wheel; seen edge on, all of it is left to the picture */
    If(spin.greaterThan(.5), () => {
      const r = P.xy.sub(cen).toVar(), ex = at(v.now, P.add(vec3(.1, 0, 0))).sub(q).toVar(), ey = at(v.now, P.add(vec3(0, .1, 0))).sub(q).toVar(), go = vec2(0).toVar(), det = ex.x.mul(ey.y).sub(ex.y.mul(ey.x)).toVar(); If(abs(det).greaterThan(dot(ey, ey).mul(.12)), () => { go.assign(vec2(ve.x.mul(ey.y).sub(ve.y.mul(ey.x)), ex.x.mul(ve.y).sub(ex.y.mul(ve.x))).div(det).mul(.1)); ve.assign(vec2(0)); });
      Loop(14, ({ i }) => { const f = float(i).toVar(); If(f.greaterThanEqual(v.taps), () => { Break(); }); const k = f.add(j).div(v.taps).sub(.5).toVar(), an = v.turn.mul(k).toVar(), s = sin(an).toVar(), co = cos(an).toVar(), e = r.sub(go.mul(k)).toVar(), uv = at(v.now, vec3(cen.add(vec2(co.mul(e.x).sub(s.mul(e.y)), s.mul(e.x).add(co.mul(e.y)))), P.z)).sub(ve.mul(k)).add(DISC(f)), t = see(v.a, uv).toVar(); o.addAssign(t.rgb.mul(t.a)); n.addAssign(t.a); });
    }).ElseIf(l.greaterThan(1).or(coc.greaterThan(.5)), () => {
      If(coc.greaterThan(1), () => { n.assign(mix(.3, .01, wide)); o.mulAssign(n); });
      Loop(28, ({ i }) => { const f = float(i).toVar(); If(f.greaterThanEqual(m), () => { Break(); }); const k = f.add(j).div(m).sub(.5), uv = clamp(q.add(ve.mul(k)).add(DISC(f)), px, px.oneMinus()).toVar();
        If(wide.lessThan(1), () => { const t = see(v.a, uv).toVar(), ok = select(bg.greaterThan(.5), step(t.a, .5), float(1)).mul(wide.oneMinus()).toVar(); o.addAssign(min(t.rgb, vec3(24)).mul(ok)); n.addAssign(ok); }); If(wide.greaterThan(0), () => { const t = see(v.far, uv).mul(wide).toVar(); o.addAssign(t.rgb); n.addAssign(t.a); }); });
    });
    o.divAssign(n); If(v.wet.greaterThan(0), () => { const r = see(v.rain, u).toVar(); o.assign(o.mul(r.a.oneMinus()).add(r.rgb)); }); o.addAssign(see(v.g1, u).rgb.mul(.10).add(see(v.g2, u).rgb.mul(.11))); const e = u.sub(.5).toVar(); o.mulAssign(v.vig.mul(dot(e, e)).oneMinus()); o.assign(shown(film(o.mul(v.expo))));
    return vec4(o.add(chance(screenCoordinate.xy.add(v.time.mul(61))).sub(.5).mul(v.grain)), 1);
  });
  return { down, rest, blur, last };
}
