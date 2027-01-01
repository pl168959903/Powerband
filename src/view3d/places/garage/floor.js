/* The floor: old painted concrete that mirrors a little */
import { abs, clamp, exp, float, fract, length, max, mix, mod, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { coat } from '../../render/matter/coat.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { under } from '../../render/shadows/ground.js';
import { band, sq } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { beside } from './plan.js';

/* painted concrete, dulled by tyres and dust.  GLOSS: how strongly the paint mirrors at the most */
const GLOSS = 0.58;
export const e0 = wx => spots(vec2(wx, 0.3), 0.11, 1).b.sub(0.5),
  floor0 = () =>
    mat(({ P, W, V, wx }) => {
      const w = vec2(wx, W.z).toVar(),
        a = spots(w, 0.06, 0.06),
        b = spots(w, 0.5, 0.43),
        d = noise(w.mul(1.6)),
        az = abs(W.z).toVar(),
        wh = vec3(0.55),
        k = mod(wx, 8).toVar();
      const al = mix(vec3(0.035, 0.135, 0.105), vec3(0.165, 0.17, 0.17), smoothstep(3.32, 3.28, az))
        .mul(a.g.mul(0.3).add(0.8))
        .mul(d.r.mul(0.14).add(0.93))
        .toVar();
      const ln = band(k, 0.4, 0.1)
        .add(band(k, 2.8, 0.1), band(k, 5.2, 0.1), band(k, 7.6, 0.1))
        .mul(step(3.3, az))
        .add(band(az, 3.3, 0.1));
      al.assign(
        mix(
          al,
          wh,
          clamp(ln, 0, 1)
            .mul(b.g.mul(0.2).add(0.75))
            .mul(
              smoothstep(0.8, 0.55, d.g.mul(0.5).add(b.b.mul(0.5)))
                .mul(0.55)
                .add(0.45)
            )
        )
      );
      const q0 = mod(wx, 20).sub(10).toVar(),
        ar = step(abs(q0), 0.9)
          .mul(step(az, 0.07))
          .add(
            step(0.5, q0)
              .mul(step(q0, 1.4))
              .mul(step(az, float(1.4).sub(q0).mul(0.42)))
          );
      al.assign(mix(al, wh, clamp(ar, 0, 1).mul(0.8)));
      const tr = exp(sq(az.sub(0.8).mul(3)).negate()).toVar();
      al.mulAssign(tr.mul(0.28).mul(a.b.mul(0.8).add(0.4)).oneMinus());
      al.mulAssign(smoothstep(0.62, 0.95, b.b).mul(0.15).oneMinus());
      /* where tyres have worn the paint through the concrete looks out; the arcs they leave on the way into a bay, black; oil where cars stand; the cuts that keep a floor from cracking, and a crack that came all the same; a gutter with a grating across the lane */
      const thin = smoothstep(0.58, 0.74, a.b.mul(0.55).add(b.g.mul(0.45)).add(tr.mul(0.1))).toVar(),
        inBay = step(3.4, az).toVar();
      al.assign(mix(al, vec3(0.215, 0.205, 0.185).mul(d.r.mul(0.35).add(0.75)), thin.mul(0.55)));
      const c1 = length(vec2(k.sub(6.3), az.sub(6.9))),
        c2 = length(vec2(k.sub(1.7), az.sub(7.3))),
        lay = a.g.mul(0.9).add(d.b.mul(0.5)).sub(0.25),
        arc = smoothstep(0.13, 0.05, abs(abs(c1.sub(4.6)).sub(0.74)))
          .mul(step(k, 6.3))
          .add(
            smoothstep(0.13, 0.05, abs(abs(c2.sub(5.0)).sub(0.72)))
              .mul(step(1.7, k))
              .mul(0.8)
          );
      al.mulAssign(
        clamp(
          arc
            .mul(smoothstep(8, 6, az))
            .mul(smoothstep(2.4, 4.4, az))
            .mul(lay),
          0,
          1
        )
          .mul(0.38)
          .oneMinus()
      );
      const m = mod(k.sub(0.4), 2.4).sub(1.2),
        drop = smoothstep(0.55, 0.1, length(vec2(m.sub(e0(wx).mul(0.5)), az.sub(7.0).mul(0.8)))).mul(smoothstep(0.4, 0.62, b.b));
      al.mulAssign(drop.mul(inBay).mul(0.62).oneMinus());
      const cut = max(band(mod(wx, 8), 7.98, 0.012), band(az, 3.62, 0.012)).toVar(),
        crack = band(W.z, spots(vec2(wx, 0), 0.06, 1, 0.37).g.sub(0.5).mul(5), 0.007).mul(smoothstep(0.5, 0.7, spots(w, 0.013, 0.02, 0.7).g));
      al.mulAssign(cut.mul(0.65).add(crack.mul(0.5)).oneMinus());
      const gx = beside(wx, [40, 9]).toVar(),
        gutter = step(abs(gx), 0.15).mul(step(az, 3.3)).toVar();
      al.assign(
        mix(
          al,
          mix(vec3(0.012), vec3(0.15, 0.15, 0.145), step(0.42, fract(W.z.mul(26)))).mul(
            step(abs(gx), 0.125)
              .mul(1)
              .add(step(0.125, abs(gx)).mul(0.6))
          ),
          gutter
        )
      );
      al.mulAssign(smoothstep(8.8, 8.2, az).mul(0.5).add(0.5));
      {
        const px = abs(k.sub(4)),
          pz = abs(az.sub(3.75));
        al.mulAssign(
          smoothstep(0.05, 0.4, length(max(vec2(px, pz).sub(0.31), 0)))
            .mul(0.45)
            .add(0.55)
        );
      }
      const worn = gutter
          .mul(0.9)
          .oneMinus()
          .mul(clamp(a.b.sub(0.5).mul(1.3).add(b.r.sub(0.5).mul(0.9)).add(0.62).sub(tr.mul(0.25)).sub(thin.mul(0.25)), 0.22, 1)),
        shade = under(P).toVar();
      return { color: al, open: shade.x, seen: shade.y, film: coat(V, GLOSS, worn) };
    });
