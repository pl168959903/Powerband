/* What smooth surfaces mirror of the picture itself: a ray from each of their points through the picture, until it goes behind something. The colours are those of the picture before. */
import * as T from '../../../../three.js';
import {
  Break,
  If,
  Loop,
  abs,
  clamp,
  dot,
  float,
  fract,
  max,
  min,
  normalize,
  reflect,
  screenCoordinate,
  screenUV,
  select,
  smoothstep,
  step,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { dither, drawn, luma, shared, sheet, spot, sq, unfold } from '../tools/nodes.js';
import { LOST } from './first.js';
import { SOFT } from './space.js';

/* MOST: metres; the nearer, the surer.  MARCH: steps at the most.  THIN: how far behind a thing a ray may be to have met it, metres.
   Lamps are left out: thin and bright, they come out as white specks, and their reflections are worked out by themselves (lights/rows.js) */
const MOST = 7,
  MARCH = 56,
  THIN = 0.12;
const shown = drawn(),
  on = shared(0);
/* what the point of the picture that is being drawn reflects of it, a: how sure that is */
export const refl = () => shown.sample(screenUV).mul(on);

export function reflections({ gpu, px, turn, proj, past, deep, look, place, normal }) {
  const target = new T.RenderTarget(2, 2, SOFT);
  const march = sheet(() => {
    const u = screenUV.toVar(),
      z = deep(u).toVar(),
      f = look(u).toVar(),
      out = vec4(0).toVar();
    If(z.lessThan(1).and(f.x.lessThan(2)), () => {
      const P = place(u, z).toVar(),
        N = unfold(f.xy).toVar(),
        D = normalize(reflect(normalize(P), N)).toVar(),
        l = min(float(MOST), select(D.z.greaterThan(0), P.z.add(0.08).negate().div(max(D.z, 1e-4)), float(MOST))).toVar(),
        E = proj.mul(vec4(P.add(D.mul(l)), 1)).toVar(),
        e = vec3(spot(E), gpu ? E.z.div(E.w) : E.z.div(E.w).mul(0.5).add(0.5)).toVar(),
        a = vec3(u, z).toVar();
      /* no further than to the edge of the picture */
      const w = e.xy.sub(a.xy).toVar(),
        out1 = select(w.x.greaterThan(0), u.x.oneMinus(), u.x).div(max(abs(w.x), 1e-6)),
        out2 = select(w.y.greaterThan(0), u.y.oneMinus(), u.y).div(max(abs(w.y), 1e-6)),
        g = e
          .sub(a)
          .mul(min(1, min(out1, out2)))
          .toVar(),
        long = max(abs(g.x).div(px.x), abs(g.y).div(px.y)).toVar(),
        num = clamp(long.mul(0.5), 1, MARCH).floor().toVar(),
        j = fract(dither(screenCoordinate.xy).add(turn)).toVar(),
        hit = float(-1).toVar(),
        t0 = float(0).toVar();
      Loop({ start: 0, end: MARCH, type: 'int', condition: '<' }, ({ i }) => {
        If(float(i).greaterThanEqual(num), () => {
          Break();
        });
        const t = float(i)
            .add(j.mul(0.9).add(0.1))
            .add(select(long.lessThan(2), float(0.9), float(0)))
            .div(num)
            .min(1)
            .toVar(),
          q = a.add(g.mul(t)).toVar(),
          d = deep(q.xy).toVar();
        If(d.lessThan(q.z).and(d.lessThan(1)), () => {
          const s = place(q.xy, d).toVar(),
            r = place(q.xy, q.z).toVar(),
            b = place(a.xy.add(g.xy.mul(t0)), a.z.add(g.z.mul(t0))).toVar();
          If(
            s.z
              .sub(r.z)
              .lessThan(max(THIN, abs(r.z.sub(b.z)).mul(1.5)))
              .and(dot(D, normal(q.xy)).lessThan(0)),
            () => {
              hit.assign(t);
              Break();
            }
          );
        });
        t0.assign(t);
      });
      If(hit.greaterThan(0), () => {
        const lo = t0.toVar(),
          hi = hit.toVar();
        Loop(4, () => {
          const m = lo.add(hi).mul(0.5).toVar(),
            q = a.add(g.mul(m)).toVar();
          If(deep(q.xy).lessThan(q.z), () => {
            hi.assign(m);
          }).Else(() => {
            lo.assign(m);
          });
        });
        const q = a.add(g.mul(hi)).toVar(),
          s = place(q.xy, deep(q.xy)).toVar(),
          way = dot(s.sub(P), N).toVar(),
          v = look(q.xy).zw.toVar(),
          h = q.xy.sub(select(v.x.greaterThan(LOST / 2), vec2(0), v)).toVar(),
          c = past.sample(h).toVar();
        const sure = sq(clamp(way.div(MOST).oneMinus(), 0, 1))
          .mul(step(0.004, way))
          .mul(smoothstep(1.4, 0.8, luma(c.rgb)))
          .mul(step(abs(h.x.sub(0.5)), 0.5))
          .mul(step(abs(h.y.sub(0.5)), 0.5))
          .mul(smoothstep(0, 0.06, min(min(q.x, q.x.oneMinus()), min(q.y, q.y.oneMinus()))));
        out.assign(vec4(c.rgb.mul(sure), sure));
      });
    });
    return out;
  });
  return {
    target,
    size(x, y) {
      target.setSize(x, y);
    },
    /* there are none until the next draw() */
    none() {
      on.value = 0;
    },
    draw(run) {
      run(march, target);
      shown.value = target.texture;
    },
    use() {
      on.value = 1;
    }
  };
}
