/* What is worked out from the picture itself: shade in corners (ambient occlusion), reflections in the bodywork, and smooth edges by putting several pictures together (temporal anti-aliasing).
   For this everything solid is drawn twice. The first time only what the surfaces are like: which way they face, how they moved since the last picture, and how far away they are. */
import * as T from '../../three.js';
import { Break, Fn, If, Loop, abs, acos, clamp, cos, cross, dot, float, fract, length, max, min, mix, modelWorldMatrix, normalView, normalize, positionGeometry, positionWorld, reflect, screenCoordinate, screenUV, select, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from '../../three.js';
import { dither, drawn, fold, luma, own, shared, sheet, spot, sq, unfold } from './nodes.js';

/* now, was: what the camera shows and showed the time before (without the small shift that smooths the edges). dx: metres the road moved since, dt: seconds since.  ao, ssr: 1 while the picture of that name can be used */
const occT = drawn(), reflT = drawn();
export const S = {
  now: shared(new T.Matrix4()), was: shared(new T.Matrix4()), dx: shared(0), dt: shared(0), ao: shared(0), ssr: shared(0),
  /* how open the point is, k: how much of the shade is wanted. And what the surface reflects of the picture, a: how sure that is */
  occ: k => mix(1, occT.sample(screenUV).r, S.ao.mul(k)), refl: () => reflT.sample(screenUV).mul(S.ssr)
};
/* The first drawing, in four figures: normal (2) and movement in the picture (2).  Where reflections are not wanted the normal is moved by APART, and by twice as much for what moves by itself (shine -1); a movement of LOST says that the picture before is of no use, as on a wheel that turns fast */
const APART = 4, LOST = 9, model0 = own(new T.Matrix4(), ({ object }) => object.userData.was || object.matrixWorld), shine = own(0, ({ object }) => object.userData.shine ?? 0), trust = own(1, ({ object }) => object.parent?.userData.blurs ? 0 : 1);
/* what belongs to the place. by: how much further on than the road each point has come since, for what moves by itself */
export const road = by => ({ shine: by ? -1 : 0, move: () => spot(S.now.mul(vec4(positionWorld, 1))).sub(spot(S.was.mul(vec4(positionWorld.add(vec3(S.dx, 0, 0)).sub(by || 0), 1)))) });
const at = varying(positionGeometry), BODY = { shine, move: () => mix(vec2(LOST, 0), spot(S.now.mul(modelWorldMatrix.mul(vec4(at, 1)))).sub(spot(S.was.mul(model0.mul(vec4(at, 1))))), trust) };
export function surface(normal, { shine, move }, side, place) { const m = new T.NodeMaterial(); m.side = side; if (place) m.positionNode = place; m.fragmentNode = Fn(() => vec4(fold(normal).add(vec2(float(shine).oneMinus().mul(APART), 0)), move()))(); return m; }
/* for what belongs to the vehicle, by the side that is seen */
export const BODIES = [T.FrontSide, T.BackSide, T.DoubleSide].map(side => surface(normalView, BODY, side));

const HALF = { type: T.HalfFloatType, depthBuffer: false }, NEAR = { ...HALF, minFilter: T.NearestFilter, magFilter: T.NearestFilter };
const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]], halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }, SHIFTS = [...Array(16)].map((_, i) => [halton(i + 1, 2) - .5, halton(i + 1, 3) - .5]);
export function screen(R) {
  const gpu = R.coordinateSystem === T.WebGPUCoordinateSystem, first = new T.RenderTarget(2, 2, NEAR), occ = new T.RenderTarget(2, 2, HALF), rough = new T.RenderTarget(2, 2, NEAR), refl = new T.RenderTarget(2, 2, HALF), past = [0, 1].map(() => new T.RenderTarget(2, 2, HALF)); first.depthBuffer = true; first.depthTexture = new T.DepthTexture(2, 2);
  const Z = texture(first.depthTexture), F = texture(first.texture), old = texture(past[0].texture), proj = shared(new T.Matrix4()), back = shared(new T.Matrix4()), far = shared(new T.Matrix4()), px = shared(new T.Vector2()), turn = shared(0), fresh = shared(1), steady = shared(1), whole = shared(1), least = shared(.07), shift = new T.Matrix4(), plain = new T.Matrix4(); let n = 0, k = 0, held = '', shows = 0, calm = 0, lays = true, last = past[0].texture;      // last: the finished picture before
  /* a point of the picture and its depth: where that is, seen from the camera */
  const clip = (u, z) => vec4(u.x.mul(2).sub(1), u.y.mul(-2).add(1), gpu ? z : z.mul(2).sub(1), 1), place = (u, z) => { const q = back.mul(clip(u, z)); return q.xyz.div(q.w); }, normal = u => { const q = F.sample(u).xy; return unfold(vec2(q.x.sub(step(2, q.x).add(step(6, q.x)).mul(APART)), q.y)); }, deep = u => Z.sample(u).r;

  /* occlusion after Jimenez and others, "Practical Realtime Strategies for Accurate Indirect Occlusion" (GTAO): how far up the horizon stands, looking along three lines both ways.  REACH: metres, less close to the camera, where it would span half of the picture and get blotchy; THICK: things further in front hide nothing */
  const REACH = .55, THICK = .9, WAYS = 3, STEPS = 6;
  const shade = sheet(() => {
    const u = screenUV.sub(px.mul(.5)).toVar(), z = deep(u).toVar(), out = float(1).toVar();
    If(z.lessThan(1), () => {
      const P = place(u, z).toVar(), V = normalize(P.negate()).toVar(), N = normal(u).toVar(), P0 = P.add(V.mul(abs(P.z).mul(.0008))).toVar(), reach = min(REACH, abs(P.z).mul(.24)).toVar(), sum = float(0).toVar(), j = fract(dither(screenCoordinate.xy).add(turn)).toVar(), jj = fract(dither(screenCoordinate.yx.add(37)).add(turn.mul(1.618))).toVar();
      for (let i = 0; i < WAYS; i++) {
        const a = j.add(i).mul(Math.PI / WAYS), d = vec3(cos(a), sin(a), 0).toVar(), B = normalize(cross(d, V)).toVar(), Tn = cross(B, V), Np = N.sub(B.mul(dot(N, B))).toVar(), l = length(Np).toVar(), Nn = Np.div(max(l, 1e-4)).toVar(), nS = dot(Nn, Tn).toVar(), nC = clamp(dot(Nn, V), 0, 1).toVar(), g = select(nS.greaterThanEqual(0), float(1), float(-1)).mul(acos(nC)).toVar(), c0 = dot(V, cross(Nn, B)).toVar(), h = vec2(c0, c0.negate()).toVar();
        Loop(STEPS, ({ i: s }) => { const t = float(s).add(jj).div(STEPS), o = d.mul(t.mul(t).mul(reach)).toVar(); for (const [e, w] of [['x', 1], ['y', -1]]) {
          const q = spot(proj.mul(vec4(P.add(o.mul(w)), 1))).toVar(), D = place(q, deep(q)).sub(P0).toVar(), m = length(D).toVar(), f = min(m.div(reach), 1), ok = step(1, abs(q.sub(u)).div(px).x.max(abs(q.sub(u)).div(px).y)).mul(step(abs(D.z), THICK)).mul(step(abs(q.x.sub(.5)), .5)).mul(step(abs(q.y.sub(.5)), .5));
          h[e].assign(mix(h[e], mix(max(h[e], dot(V, D).div(max(m, 1e-4))), h[e], f.mul(f)), ok));
        } });
        const hp = acos(clamp(h.y, -1, 1)).toVar(), hn = acos(clamp(h.x, -1, 1)).negate().toVar(), arc = x => cos(x.mul(2).sub(g)).negate().add(nC).add(x.mul(2).mul(nS)); sum.addAssign(l.mul(arc(hp).add(arc(hn)).mul(.25)));
      }
      out.assign(clamp(sum.div(WAYS), 0, 1).pow(1.15));
    }); return vec4(out, out, out, 1);
  });

  /* the figures above are scattered so that nine neighbours have evenly spread ones: together they give the smooth shade. Only neighbours that lie on the same surface count */
  const raw = drawn(), even = sheet(() => {
    const u = screenUV.toVar(), o = px.mul(.5).toVar(), z = deep(u.sub(o)).toVar(), P = place(u.sub(o), z).toVar(), N = normal(u.sub(o)).toVar(), sum = raw.sample(u).r.toVar(), n = float(1).toVar();
    If(z.lessThan(1), () => { for (const [x, y] of AROUND) { const d = px.mul(vec2(2 * x, 2 * y)).toVar(), q = u.sub(o).add(d).toVar(), w = smoothstep(.012, .004, abs(dot(place(q, deep(q)).sub(P), N)).div(abs(P.z))).toVar(); sum.addAssign(raw.sample(u.add(d)).r.mul(w)); n.addAssign(w); } }); const c = sum.div(n); return vec4(c, c, c, 1);
  });

  /* reflections: a ray from each smooth point through the picture, until it goes behind something. The colours are those of the picture before.  MOST: metres; the nearer, the surer.  Lamps are left out: thin and bright, they come out as white specks, and veh.js draws their reflections by itself */
  const MOST = 7, MARCH = 56, THIN = .12;
  const bounce = sheet(() => {
    const u = screenUV.toVar(), z = deep(u).toVar(), f = F.sample(u).toVar(), out = vec4(0).toVar();
    If(z.lessThan(1).and(f.x.lessThan(2)), () => {
      const P = place(u, z).toVar(), N = unfold(f.xy).toVar(), D = normalize(reflect(normalize(P), N)).toVar(), l = min(float(MOST), select(D.z.greaterThan(0), P.z.add(.08).negate().div(max(D.z, 1e-4)), float(MOST))).toVar(), E = proj.mul(vec4(P.add(D.mul(l)), 1)).toVar(), e = vec3(spot(E), gpu ? E.z.div(E.w) : E.z.div(E.w).mul(.5).add(.5)).toVar(), a = vec3(u, z).toVar();
      /* no further than to the edge of the picture */
      const w = e.xy.sub(a.xy).toVar(), out1 = select(w.x.greaterThan(0), u.x.oneMinus(), u.x).div(max(abs(w.x), 1e-6)), out2 = select(w.y.greaterThan(0), u.y.oneMinus(), u.y).div(max(abs(w.y), 1e-6)), g = e.sub(a).mul(min(1, min(out1, out2))).toVar(), long = max(abs(g.x).div(px.x), abs(g.y).div(px.y)).toVar(), num = clamp(long.mul(.5), 1, MARCH).floor().toVar(), j = fract(dither(screenCoordinate.xy).add(turn)).toVar(), hit = float(-1).toVar(), t0 = float(0).toVar();
      Loop({ start: 0, end: MARCH, type: 'int', condition: '<' }, ({ i }) => {
        If(float(i).greaterThanEqual(num), () => { Break(); }); const t = float(i).add(j.mul(.9).add(.1)).add(select(long.lessThan(2), float(.9), float(0))).div(num).min(1).toVar(), q = a.add(g.mul(t)).toVar(), d = deep(q.xy).toVar();
        If(d.lessThan(q.z).and(d.lessThan(1)), () => {
          const s = place(q.xy, d).toVar(), r = place(q.xy, q.z).toVar(), b = place(a.xy.add(g.xy.mul(t0)), a.z.add(g.z.mul(t0))).toVar();
          If(s.z.sub(r.z).lessThan(max(THIN, abs(r.z.sub(b.z)).mul(1.5))).and(dot(D, normal(q.xy)).lessThan(0)), () => { hit.assign(t); Break(); });
        }); t0.assign(t);
      });
      If(hit.greaterThan(0), () => {
        const lo = t0.toVar(), hi = hit.toVar(); Loop(4, () => { const m = lo.add(hi).mul(.5).toVar(), q = a.add(g.mul(m)).toVar(); If(deep(q.xy).lessThan(q.z), () => { hi.assign(m); }).Else(() => { lo.assign(m); }); });
        const q = a.add(g.mul(hi)).toVar(), s = place(q.xy, deep(q.xy)).toVar(), way = dot(s.sub(P), N).toVar(), v = F.sample(q.xy).zw.toVar(), h = q.xy.sub(select(v.x.greaterThan(LOST / 2), vec2(0), v)).toVar(), c = old.sample(h).toVar();
        const sure = sq(clamp(way.div(MOST).oneMinus(), 0, 1)).mul(step(.004, way)).mul(smoothstep(1.4, .8, luma(c.rgb))).mul(step(abs(h.x.sub(.5)), .5)).mul(step(abs(h.y.sub(.5)), .5)).mul(smoothstep(0, .06, min(min(q.x, q.x.oneMinus()), min(q.y, q.y.oneMinus())))); out.assign(vec4(c.rgb.mul(sure), sure));
      });
    }); return out;
  });

  /* smooth edges: every picture is shifted by a part of a pixel, and mixed into what came before, which is fetched from where each point was then. What no longer fits the neighbours of a point is brought back to their range, or it would trail behind; not while the vehicle stands and the light is steady, because then a lamp post far away, thinner than a pixel, is missing from most pictures. (While it drives, the sky stands still and the posts before it do not: they would stay behind on it. Nor do the hands of the instruments.) The longer all is at rest, the less one picture counts: it then stands quite still
     What moves by itself beside the road, such as a flag, leaves a mark (MARK, as the alpha) where it was, and what comes to light there begins anew
     GLARE: figures well above this count less, or the edge of a lamp would stay jagged; too low, and lamps far away go out */
  const GLARE = 8, MARK = -1;
  const src = texture(past[0].texture), soft = c => vec4(c.rgb.div(luma(c.rgb).div(GLARE).add(1)), c.a), loud = c => vec4(c.rgb.div(max(luma(c.rgb).div(GLARE).oneMinus(), .1)), c.a), pick = u => soft(src.sample(u).min(vec4(60)).max(vec4(0)));
  /* the past picture, resampled without losing sharpness (Catmull-Rom in five samples) */
  const recall = u => { const p = u.div(px).toVar(), c = p.sub(.5).floor().add(.5).toVar(), f = p.sub(c).toVar(), w0 = f.mul(f.mul(f.mul(-.5).add(1)).sub(.5)).toVar(), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar(), w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(.5)).toVar(), w3 = f.mul(f).mul(f.mul(.5).sub(.5)).toVar(), m = w1.add(w2).toVar(), a = c.sub(1).mul(px).toVar(), b = c.add(w2.div(m)).mul(px).toVar(), d = c.add(2).mul(px).toVar();
    const L = [[b.x, a.y, m.x.mul(w0.y)], [a.x, b.y, w0.x.mul(m.y)], [b.x, b.y, m.x.mul(m.y)], [d.x, b.y, w3.x.mul(m.y)], [b.x, d.y, m.x.mul(w3.y)]].map(([x, y, w]) => ({ c: soft(old.sample(vec2(x, y))).mul(w.toVar()).toVar(), w })); return L.map(q => q.c).reduce((x, y) => x.add(y)).div(L.map(q => q.w).reduce((x, y) => x.add(y))); };
  const settle = sheet(() => {
    const u = screenUV.toVar(), c = pick(u).toVar(), m1 = c.toVar(), m2 = c.mul(c).toVar(), lo = c.a.toVar(), hi = c.toVar(), z = deep(u).toVar(), near = u.toVar();
    for (const [x, y] of AROUND) { const q = u.add(vec2(x, y).mul(px)).toVar(), s = pick(q).toVar(); m1.addAssign(s); m2.addAssign(s.mul(s)); lo.assign(min(lo, s.a)); hi.assign(max(hi, s)); if (x * y) { const d = deep(q).toVar(); If(d.lessThan(z), () => { z.assign(d); near.assign(q); }); } }
    /* the sky was not in the first drawing: it moves only as the camera turns */
    const was = F.sample(near).toVar(), v = was.zw.toVar(), waves = step(6, was.x).toVar(); If(z.greaterThanEqual(1), () => { const q = far.mul(clip(u, float(1))).toVar(); v.assign(u.sub(spot(S.was.mul(vec4(q.xyz.div(q.w), 1))))); });
    const h = u.sub(v).toVar(), mean = m1.div(9).toVar(), wide = m2.div(9).sub(mean.mul(mean)).max(0).sqrt().toVar(), fast = length(v.div(px)).toVar(), use = step(abs(h.x.sub(.5)), .5).mul(step(abs(h.y.sub(.5)), .5)).mul(step(v.x, LOST / 2)).mul(fresh.oneMinus()).toVar(), p = vec4(0).toVar();
    If(use.greaterThan(0), () => { p.assign(recall(h)); use.mulAssign(max(waves, step(MARK / 3, p.a))); p.assign(p.max(vec4(0))); use.mulAssign(step(lo.sub(.5), p.a)).mulAssign(step(p.a, hi.a.add(.5))); const still = smoothstep(.6, .05, fast).mul(max(step(hi.a, .5), whole)).mul(steady).toVar(), e = wide.mul(mix(1.1, .6, clamp(fast.div(40), 0, 1)).add(smoothstep(.6, .05, fast).mul(steady).mul(1.4))).add(1e-4).toVar(), o = p.sub(mean).toVar(), r = abs(o.rgb).div(e.rgb).toVar(), over = max(1, max(r.x, max(r.y, r.z))); p.assign(vec4(mix(min(mean.rgb.add(o.rgb.div(over)), hi.rgb), p.rgb, still), clamp(p.a, lo, hi.a))); });
    const w = mix(1, mix(least, .2, clamp(fast.div(60), 0, 1)), use); const out = loud(mix(p, c, w)).toVar(); return vec4(out.rgb, mix(out.a, MARK, waves));
  });

  const draw = (q, to) => { R.setRenderTarget(to); q.render(R); };
  const only = (object, scene, camera, geometry, material, ...rest) => { const s = material.userData.surface, m = s !== undefined ? s : material.transparent ? null : BODIES[[T.FrontSide, T.BackSide, T.DoubleSide].indexOf(material.side)]; if (m) R.renderObject(object, scene, camera, geometry, m, ...rest); };
  return {
    size(x, y) { for (const t of [first, refl, ...past]) t.setSize(x, y); for (const t of [occ, rough]) t.setSize(Math.max(2, x >> 1), Math.max(2, y >> 1)); px.value.set(1 / x, 1 / y); last = past[0].texture; },
    /* before the scene is drawn. The camera is shifted from here on until after().  start: there is no picture before. on: { ao, ssr, taa }: which of the three are wanted; without any of them nothing is drawn here at all. state: something that changes when the vehicle drives and when lamps, brake lamps or flames do. hands: something that changes when the instruments right in front of the eye do */
    before(scene, cam, start, on, state, hands) {
      const { x, y } = px.value, [a, b] = on.taa ? SHIFTS[n++ % SHIFTS.length] : [0, 0]; lays = on.taa; S.ao.value = S.ssr.value = 0; fresh.value = start ? 1 : 0; steady.value = state === held ? 1 : 0; whole.value = hands === shows ? 1 : 0; calm = steady.value && whole.value && S.now.value.equals(S.was.value) ? calm + 1 : 0; least.value = 1 / (14 + Math.min(calm, 34)); held = state; shows = hands; turn.value = n % 64 * .618034 % 1; plain.copy(cam.projectionMatrix); cam.projectionMatrix.premultiply(shift.makeTranslation(2 * a * x, 2 * b * y, 0)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); proj.value.copy(cam.projectionMatrix); back.value.copy(cam.projectionMatrixInverse); far.value.copy(S.now.value).invert(); if (!on.ao && !on.ssr && !on.taa) return;
      R.setRenderTarget(first); R.setClearColor(0, 0); R.clear(); R.setRenderObjectFunction(only); R.render(scene, cam); R.setRenderObjectFunction(null); old.value = last;
      if (on.ao) { draw(shade, rough); raw.value = rough.texture; draw(even, occ); } if (on.ssr && !start) draw(bounce, refl); occT.value = occ.texture; reflT.value = refl.texture; S.ao.value = on.ao ? 1 : 0; S.ssr.value = on.ssr && !start ? 1 : 0;
    },
    /* the scene drawn on the target A, put together with the pictures before it: gives a texture */
    after(A, cam) { S.ao.value = S.ssr.value = 0; cam.projectionMatrix.copy(plain); cam.projectionMatrixInverse.copy(plain).invert(); if (!lays) return last = A.texture; src.value = A.texture; old.value = last; k = 1 - k; draw(settle, past[k]); return last = past[k].texture; },
    /* the same steps for nothing, so that ahead.js sees what they need */
    rehearse(scene, cam) { R.setRenderTarget(first); R.setRenderObjectFunction(only); R.render(scene, cam); R.setRenderObjectFunction(null); draw(shade, rough); draw(even, occ); draw(bounce, refl); draw(settle, past[k]); },
    debug: { first, occ, refl, past }
  };
}
