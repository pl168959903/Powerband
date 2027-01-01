/* Shade in corners and below things (ambient occlusion), worked out from the picture.
   After Jimenez and others, "Practical Realtime Strategies for Accurate Indirect Occlusion" (GTAO): how far up the horizon stands, looking along three lines both ways. */
import * as T from '../../../../three.js';
import {
  If,
  Loop,
  abs,
  acos,
  clamp,
  cos,
  cross,
  dot,
  float,
  fract,
  length,
  max,
  min,
  mix,
  normalize,
  screenCoordinate,
  screenUV,
  select,
  sin,
  smoothstep,
  step,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { dither, drawn, shared, sheet, spot } from '../tools/nodes.js';
import { AROUND, EXACT, SOFT } from './space.js';

/* REACH: metres, less close to the camera (NEARBY: so much of the distance), where it would span half of the picture and get blotchy.  THICK: things further in front hide nothing */
const REACH = 0.55,
  NEARBY = 0.24,
  THICK = 0.9,
  WAYS = 3,
  STEPS = 6;
const shade = drawn(),
  on = shared(0);
/* how open the point of the picture is that is being drawn, 0 to 1. k: how much of the shade is wanted */
export const occ = k => mix(1, shade.sample(screenUV).r, on.mul(k));

export function corners({ px, turn, proj, deep, place, normal }) {
  const rough = new T.RenderTarget(2, 2, EXACT),
    fine = new T.RenderTarget(2, 2, SOFT),
    raw = drawn();
  const first = sheet(() => {
    const u = screenUV.sub(px.mul(0.5)).toVar(),
      z = deep(u).toVar(),
      out = float(1).toVar();
    If(z.lessThan(1), () => {
      const P = place(u, z).toVar(),
        V = normalize(P.negate()).toVar(),
        N = normal(u).toVar(),
        P0 = P.add(V.mul(abs(P.z).mul(0.0008))).toVar(),
        reach = min(REACH, abs(P.z).mul(NEARBY)).toVar(),
        sum = float(0).toVar(),
        j = fract(dither(screenCoordinate.xy).add(turn)).toVar(),
        jj = fract(dither(screenCoordinate.yx.add(37)).add(turn.mul(1.618))).toVar();
      for (let i = 0; i < WAYS; i++) {
        const a = j.add(i).mul(Math.PI / WAYS),
          d = vec3(cos(a), sin(a), 0).toVar(),
          B = normalize(cross(d, V)).toVar(),
          Tn = cross(B, V),
          Np = N.sub(B.mul(dot(N, B))).toVar(),
          l = length(Np).toVar(),
          Nn = Np.div(max(l, 1e-4)).toVar(),
          nS = dot(Nn, Tn).toVar(),
          nC = clamp(dot(Nn, V), 0, 1).toVar(),
          g = select(nS.greaterThanEqual(0), float(1), float(-1)).mul(acos(nC)).toVar(),
          c0 = dot(V, cross(Nn, B)).toVar(),
          /* the horizon on both sides, as cosines */
          h = vec2(c0, c0.negate()).toVar();
        Loop(STEPS, ({ i: s }) => {
          const t = float(s).add(jj).div(STEPS),
            o = d.mul(t.mul(t).mul(reach)).toVar();
          for (const [e, w] of [
            ['x', 1],
            ['y', -1]
          ]) {
            const q = spot(proj.mul(vec4(P.add(o.mul(w)), 1))).toVar(),
              D = place(q, deep(q)).sub(P0).toVar(),
              m = length(D).toVar(),
              f = min(m.div(reach), 1),
              ok = step(
                1,
                abs(q.sub(u))
                  .div(px)
                  .x.max(abs(q.sub(u)).div(px).y)
              )
                .mul(step(abs(D.z), THICK))
                .mul(step(abs(q.x.sub(0.5)), 0.5))
                .mul(step(abs(q.y.sub(0.5)), 0.5));
            h[e].assign(mix(h[e], mix(max(h[e], dot(V, D).div(max(m, 1e-4))), h[e], f.mul(f)), ok));
          }
        });
        const hp = acos(clamp(h.y, -1, 1)).toVar(),
          hn = acos(clamp(h.x, -1, 1))
            .negate()
            .toVar(),
          arc = x => cos(x.mul(2).sub(g)).negate().add(nC).add(x.mul(2).mul(nS));
        sum.addAssign(l.mul(arc(hp).add(arc(hn)).mul(0.25)));
      }
      out.assign(clamp(sum.div(WAYS), 0, 1).pow(1.15));
    });
    return vec4(out, out, out, 1);
  });
  /* the figures above are scattered so that nine neighbours have evenly spread ones: together they give the smooth shade. Only neighbours that lie on the same surface count */
  const even = sheet(() => {
    const u = screenUV.toVar(),
      o = px.mul(0.5).toVar(),
      z = deep(u.sub(o)).toVar(),
      P = place(u.sub(o), z).toVar(),
      N = normal(u.sub(o)).toVar(),
      sum = raw.sample(u).r.toVar(),
      n = float(1).toVar();
    If(z.lessThan(1), () => {
      for (const [x, y] of AROUND) {
        const d = px.mul(vec2(2 * x, 2 * y)).toVar(),
          q = u.sub(o).add(d).toVar(),
          w = smoothstep(0.012, 0.004, abs(dot(place(q, deep(q)).sub(P), N)).div(abs(P.z))).toVar();
        sum.addAssign(raw.sample(u.add(d)).r.mul(w));
        n.addAssign(w);
      }
    });
    const c = sum.div(n);
    return vec4(c, c, c, 1);
  });
  return {
    target: fine,
    size(x, y) {
      for (const t of [rough, fine]) t.setSize(Math.max(2, x >> 1), Math.max(2, y >> 1));
    },
    /* there is none until the next draw() */
    none() {
      on.value = 0;
    },
    draw(run) {
      run(first, rough);
      raw.value = rough.texture;
      run(even, fine);
      shade.value = fine.texture;
    },
    use() {
      on.value = 1;
    }
  };
}
