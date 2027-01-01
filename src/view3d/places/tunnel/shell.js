/* The vault, the road and the raised walks */
import { If, abs, atan, exp, float, floor, fract, length, max, min, mix, mod, normalize, select, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { extrude } from '../../kit/shapes.js';
import { paved } from '../../render/matter/asphalt.js';
import { mat } from '../../render/matter/index.js';
import { paintLine, spots } from '../../render/matter/patterns.js';
import { solid } from '../../render/matter/placing.js';
import { under } from '../../render/shadows/ground.js';
import { band, chance, sq } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { C, DOOR, H, away } from './plan.js';

export function shell({ G, X }) {
  const arch = [];
  for (let i = 0; i <= 28; i++) {
    const a = Math.PI * (i / 28);
    arch.push([C + H * Math.cos(a), 3.1 + 3.75 * Math.sin(a)]);
  }
  const wall = mat(({ W, N, wx }) => {
    const w = vec2(wx, W.y).toVar(),
      a = spots(w, 0.021, 0.05).toVar(),
      al = vec3(0).toVar(),
      g = float(0).toVar(),
      oc = float(1).toVar(),
      shine = vec3(0).toVar();
    If(W.y.lessThan(3.1).and(abs(W.z.sub(C)).greaterThan(H - 0.1)), () => {
      /* panels of 2 by 1.1 m, each hung a little differently, so that the lamps break up in them. Water runs down from the joints, spray stands at the bottom, soot at the top */
      const row = step(2, W.y),
        q = vec2(mod(wx, 2), select(W.y.lessThan(2), W.y.sub(0.9), W.y.sub(2))).toVar(),
        i = vec2(floor(wx.div(2)), row.add(step(W.z, C).mul(7))),
        r = chance(i).toVar(),
        r2 = chance(i.add(3.7)).toVar(),
        edge = min(min(q.x, float(2).sub(q.x)), min(q.y, float(1.1).sub(q.y))).toVar(),
        run = spots(w, 0.9, 0.05, 0.3).toVar();
      al.assign(vec3(0.56, 0.56, 0.52).mul(r.mul(0.1).add(0.86)).mul(a.g.mul(0.18).add(0.86)));
      N.assign(normalize(N.add(vec3(r.sub(0.5).mul(0.05), r2.sub(0.5).mul(0.05), 0))));
      al.mulAssign(mix(0.5, 1, smoothstep(0.9, 1.9, W.y.add(a.b.mul(0.8)).add(run.g.mul(0.25)).sub(0.35))));
      al.mulAssign(
        smoothstep(0.5, 0.85, run.b)
          .mul(smoothstep(3.1, 1.2, W.y))
          .mul(0.2)
          .oneMinus()
      );
      al.mulAssign(
        smoothstep(2.3, 3.2, W.y.add(run.g.mul(0.5)))
          .mul(0.35)
          .oneMinus()
      );
      al.mulAssign(
        smoothstep(0.0, 0.22, q.x.sub(0.0).min(float(2).sub(q.x)))
          .mul(0.14)
          .add(0.86)
      ); // dirt keeps to the joints
      const bolt = length(vec2(min(q.x, float(2).sub(q.x)).sub(0.09), min(q.y, float(1.1).sub(q.y)).sub(0.09)));
      al.mulAssign(smoothstep(0.016, 0.011, bolt).mul(0.45).oneMinus());
      al.mulAssign(smoothstep(0.004, 0.013, edge).mul(0.8).add(0.2));
      al.addAssign(
        smoothstep(0.012, 0.017, edge)
          .mul(smoothstep(0.028, 0.019, edge))
          .mul(0.05)
      );
      g.assign(mix(0.3, 0.66, smoothstep(0.9, 1.9, W.y.add(run.g.mul(0.4)))));
      al.assign(mix(al, vec3(0.02, 0.16, 0.1).mul(run.g.mul(0.4).add(0.8)), band(W.y, 2.98, 0.16)));
      /* around a way out the wall is green, with white stripes, and lit by its sign */
      const d = away(wx, DOOR).toVar(),
        at = abs(d).toVar(),
        mark = step(at, 2.6).toVar(),
        st = step(0.5, fract(d.add(W.y).mul(1.1)));
      al.assign(mix(al, mix(vec3(0.02, 0.22, 0.11), al, step(1.7, at).mul(st)).mul(run.g.mul(0.3).add(0.8)), mark.mul(step(W.y, 2.88)).mul(0.95)));
      shine.assign(
        vec3(0.03, 0.55, 0.22)
          .mul(exp(sq(length(vec2(d, W.y.sub(3.0)))).mul(-0.55)))
          .mul(al)
          .mul(4)
      );
      oc.assign(
        smoothstep(0.62, 1.0, at)
          .mul(0.35)
          .add(0.65)
          .mul(smoothstep(0.9, 1.25, W.y).mul(0.35).add(0.65))
      );
    }).Else(() => {
      /* rings of 2 m, each of seven stones, put together out of step, with pockets for the bolts. Black from the exhaust above the lamps, white where water has come through a joint */
      const u = atan(W.y.sub(3.1).mul(H / 3.75), W.z.sub(C))
          .mul(4.65)
          .toVar(),
        n = floor(wx.div(2)).toVar(),
        v = u.add(mod(n, 3).mul(0.7)).toVar(),
        q = vec2(mod(wx, 2), mod(v, 2.09)).toVar(),
        i = vec2(n, floor(v.div(2.09))),
        f = noise(vec2(wx, u).mul(0.9)).toVar(),
        run = noise(vec2(wx.mul(0.55), u.mul(0.06))).toVar(),
        edge = min(min(q.x, float(2).sub(q.x)), min(q.y, float(2.09).sub(q.y))).toVar();
      al.assign(vec3(0.17, 0.163, 0.15).mul(f.r.mul(0.4).add(0.66)).mul(f.g.mul(0.35).add(0.8)).mul(chance(i).mul(0.22).add(0.86)));
      const p = abs(vec2(abs(q.x.sub(1)).sub(0.62), abs(q.y.sub(1.045)).sub(0.74))).toVar(),
        pocket = smoothstep(0.012, -0.012, max(p.x.sub(0.13), p.y.sub(0.085)));
      al.mulAssign(pocket.mul(0.62).oneMinus());
      al.mulAssign(smoothstep(0.01, 0.022, edge).mul(0.72).add(0.28));
      al.assign(
        mix(
          al,
          vec3(0.3, 0.29, 0.27),
          smoothstep(0.74, 0.92, run.b)
            .mul(smoothstep(0.35, 0.02, edge))
            .mul(0.5)
        )
      );
      al.assign(mix(al, al.mul(0.35), smoothstep(0.55, 0.85, run.g).mul(0.6)));
      al.mulAssign(mix(1, 0.42, smoothstep(5.2, 6.7, W.y.add(run.g.mul(0.5)))).mul(smoothstep(3.1, 3.5, W.y).mul(0.4).add(0.6)));
      g.assign(0.05);
    });
    return { color: al, normal: N, gloss: g, open: oc, seen: oc, glow: shine };
  });
  G.add(solid(extrude([[C + H, 0.9], ...arch, [C - H, 0.9]], -X, X), wall));
  /* the road, and at both sides a gutter of concrete with a slot, and a grating every 20 m */
  G.add(
    solid(
      extrude(
        [
          [-6.35, 0],
          [2.95, 0]
        ],
        -X,
        X
      ),
      mat(({ P, W, V, wx: wx0 }) => {
        const z0 = W.z,
          side0 = select(z0.greaterThan(-1.7), float(2.95).sub(z0), z0.add(6.35)).toVar(),
          right = select(z0.greaterThan(-1.7), float(-1), float(1)),
          grateAt = (wx, side) => step(abs(mod(wx, 20).sub(10)), 0.32).mul(step(abs(side.sub(0.22)), 0.16)),
          slots = wx => step(fract(wx.mul(22)), 0.45); // right: side0 grows that way
        const top = paved(vec2(wx0, z0), P, V, {
            lane: select(z0.greaterThan(-1.825), z0, z0.add(3.65)),
            much: smoothstep(0.42, 0.44, side0),
            holes: {
              deep: o => {
                const side = side0.add(o.y.mul(right)).toVar(),
                  grate = grateAt(wx0.add(o.x), side);
                return mix(step(abs(side.sub(0.22)), 0.025), slots(wx0.add(o.x)), grate).mul(0.035);
              },
              most: 0.035
            }
          }),
          { w, lane } = top,
          wx = w.x,
          z = w.y,
          wh = vec3(0.6, 0.6, 0.6),
          ye = vec3(0.62, 0.38, 0.05),
          a = spots(w, 0.31, 0.9).toVar();
        top.al.mulAssign(0.92);
        paintLine(top, band(z, 1.93, 0.15), wh, w);
        paintLine(top, band(z, -1.825, 0.13).add(band(z, -2.08, 0.13)), ye, w);
        paintLine(top, band(z, -5.55, 0.15), wh, w);
        const side = select(z.greaterThan(-1.7), float(2.95).sub(z), z.add(6.35)).toVar(),
          gut = smoothstep(0.44, 0.425, side).toVar(),
          grate = grateAt(wx, side).toVar();
        const stone = vec3(0.2, 0.195, 0.18)
          .mul(a.g.mul(0.5).add(0.6))
          .mul(smoothstep(0, 0.25, side).mul(0.55).add(0.45))
          .mul(band(side, 0.22, 0.05).mul(0.9).oneMinus())
          .mul(band(mod(wx, 3), 1.5, 0.012).mul(0.6).oneMinus())
          .toVar();
        stone.assign(mix(stone, mix(vec3(0.12, 0.115, 0.11), vec3(0.012, 0.012, 0.012), slots(wx)), grate));
        top.al.assign(mix(top.al, stone, gut));
        top.g.assign(mix(top.g, 0.1, gut));
        top.al.mulAssign(band(side, 0.435, 0.02).mul(0.6).oneMinus());
        /* grime where nobody drives, and what cars have lost */
        top.al.mulAssign(smoothstep(1.3, 0.3, side).mul(a.b.mul(0.5).add(0.2)).mul(gut.oneMinus()).oneMinus());
        const leak = smoothstep(0.66, 0.8, spots(w, 0.17, 0.42, 0.6).g)
          .mul(exp(sq(lane.mul(1.9)).negate()))
          .toVar();
        top.al.mulAssign(leak.mul(0.45).oneMinus());
        top.g.addAssign(leak.mul(0.14));
        const { normal, open } = top.look(),
          u = under(P).toVar();
        return {
          color: top.al.mul(exp(top.down.mul(-45))).mul(band(mod(wx, 12).sub(6), 0, 0.03).mul(0.4).oneMinus()),
          normal,
          gloss: top.g.add(0.12),
          open: u.x.mul(open),
          seen: u.y
        };
      })
    )
  );
  /* the raised walks. On their face the marks of tyres and of what else has touched it */
  const kerb = mat(({ W, N, wx }) => {
    const face = step(0.5, abs(N.z)).toVar(),
      w = vec2(wx, W.y.add(W.z)).toVar(),
      a = spots(w, 0.2, 0.6).toVar(),
      rub = spots(vec2(wx, W.y), 0.06, 1.9, 0.4).toVar(),
      al = vec3(0.27, 0.262, 0.245).mul(a.g.mul(0.5).add(0.62)).toVar(),
      s = step(0.5, fract(wx.div(2)));
    al.assign(
      mix(
        al,
        mix(vec3(0.5, 0.5, 0.47), vec3(0.025, 0.025, 0.025), s).mul(a.b.mul(0.35).add(0.72)),
        band(W.y, 0.78, 0.2)
          .mul(face)
          .mul(
            smoothstep(0.72, 0.5, spots(w, 0.9, 1.3).b)
              .mul(0.45)
              .add(0.5)
          )
      )
    );
    al.mulAssign(
      smoothstep(0.56, 0.74, rub.g)
        .mul(smoothstep(0.75, 0.25, W.y))
        .mul(face)
        .mul(0.72)
        .oneMinus()
    );
    al.mulAssign(
      mix(
        mix(1, 0.5, smoothstep(3.55, 3.9, abs(W.z.sub(C)).sub(1.65))),
        smoothstep(0, 0.5, W.y.add(a.b.mul(0.2)))
          .mul(0.55)
          .add(0.45),
        face
      )
    ).mulAssign(band(mod(wx, 6), 3, 0.014).mul(0.7).oneMinus());
    al.addAssign(band(W.y, 0.892, 0.016).mul(face).mul(0.1));
    return { color: al, gloss: 0.15 };
  });
  G.add(
    solid(
      extrude(
        [
          [2.95, 0],
          [2.95, 0.88],
          [2.97, 0.9],
          [3.95, 0.9]
        ],
        -X,
        X
      ),
      kerb
    ),
    solid(
      extrude(
        [
          [-7.25, 0.9],
          [-6.37, 0.9],
          [-6.35, 0.88],
          [-6.35, 0]
        ],
        -X,
        X
      ),
      kerb
    )
  );
}
