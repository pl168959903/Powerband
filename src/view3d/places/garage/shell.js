/* The walls and the ceiling */
import { abs, exp, float, floor, length, min, mix, mod, select, smoothstep, vec2, vec3 } from '../../../../three.js';
import { extrude } from '../../kit/shapes.js';
import { mat } from '../../render/matter/index.js';
import { spots } from '../../render/matter/patterns.js';
import { band, chance, sq } from '../../render/tools/nodes.js';

export function shell({ X, both }) {
  /* cast concrete, painted: green and rubbed below, white above. Behind each bay the exhausts have left their mark. Water has run down at the joints. Both get darker into the corners */
  const wall = mat(({ W, wx }) => {
    const w = vec2(wx, W.y).toVar(),
      a = spots(w, 0.03, 0.11).toVar(),
      b = spots(w, 0.6, 0.6).toVar(),
      run = spots(w, 0.75, 0.035, 0.2).toVar(),
      low = W.y.lessThan(1.05),
      worn = smoothstep(0.6, 0.78, b.g.mul(0.6).add(a.b.mul(0.4))).toVar();
    const al = select(low, mix(vec3(0.045, 0.16, 0.13), vec3(0.2, 0.21, 0.2), worn.mul(0.55)), vec3(0.6, 0.6, 0.57))
      .mul(a.g.mul(0.26).add(0.82))
      .mul(b.r.mul(0.1).add(0.92))
      .toVar();
    al.assign(mix(al, vec3(0.62, 0.45, 0.05).mul(b.g.mul(0.4).add(0.75)), band(W.y, 1.08, 0.07)));
    const bay = mod(wx, 8).toVar(),
      pipe = min(min(abs(bay.sub(1.05)), abs(bay.sub(4.55))), min(abs(bay.sub(6.95)), abs(bay.sub(3.45))));
    al.mulAssign(
      exp(sq(length(vec2(pipe, W.y.sub(0.36).mul(0.8))).mul(4.2)).negate())
        .mul(a.b.mul(0.8).add(0.15))
        .mul(0.75)
        .oneMinus()
    );
    const rub = spots(w, 0.08, 2.3, 0.6);
    al.assign(
      mix(
        al,
        vec3(0.02, 0.02, 0.02),
        smoothstep(0.63, 0.72, rub.g)
          .mul(band(W.y, 0.52, 0.5))
          .mul(0.5)
      )
    );
    al.mulAssign(
      band(mod(wx, 4), 2, 0.016)
        .mul(0.6)
        .add(
          smoothstep(0.62, 0.88, run.g)
            .mul(smoothstep(1.2, 2.9, W.y))
            .mul(0.38)
        )
        .oneMinus()
    );
    al.mulAssign(smoothstep(0.3, 0, W.y).mul(0.6).mul(a.b.mul(0.5).add(0.6)).oneMinus());
    const oc = smoothstep(0, 0.7, W.y)
      .mul(0.35)
      .add(0.65)
      .mul(smoothstep(2.95, 2.45, W.y).mul(0.3).add(0.7));
    return { color: al, gloss: select(low, float(0.4), float(0.12)), open: oc, seen: oc };
  });
  both(
    extrude(
      [
        [8.8, 0],
        [8.8, 2.95]
      ],
      -X,
      X
    ),
    wall
  );
  both(
    extrude(
      [
        [-8.8, 2.95],
        [-8.8, 0]
      ],
      -X,
      X
    ),
    wall
  );
  /* the ceiling still shows the boards it was cast on, their holes, and the rings of old water */
  both(
    extrude(
      [
        [8.8, 2.95],
        [-8.8, 2.95]
      ],
      -X,
      X
    ),
    mat(({ W, wx }) => {
      const w = vec2(wx, W.z).toVar(),
        a = spots(w, 0.07, 0.07).toVar(),
        f = spots(w, 1.3, 1.3),
        q = vec2(mod(wx, 2.4), mod(W.z.add(9.6), 1.2)).toVar(),
        i = vec2(floor(wx.div(2.4)), floor(W.z.add(9.6).div(1.2))),
        edge = min(min(q.x, float(2.4).sub(q.x)), min(q.y, float(1.2).sub(q.y))),
        grain = spots(w, 0.11, 9),
        hole = length(vec2(abs(q.x.sub(1.2)).sub(0.8), abs(q.y.sub(0.6)).sub(0.35)));
      const al = vec3(0.34, 0.335, 0.32)
        .mul(chance(i).mul(0.2).add(0.7))
        .mul(a.g.mul(0.35).add(0.78))
        .mul(f.r.mul(0.18).add(0.84))
        .mul(grain.g.mul(0.14).add(0.92))
        .toVar();
      al.mulAssign(smoothstep(0.003, 0.014, edge).mul(0.55).add(0.45));
      al.mulAssign(smoothstep(0.022, 0.014, hole).mul(0.65).oneMinus());
      const ring = a.b;
      al.assign(
        mix(
          al,
          al.mul(vec3(0.62, 0.52, 0.4)),
          band(ring, 0.74, 0.035)
            .mul(0.7)
            .add(smoothstep(0.74, 0.8, ring).mul(0.25))
        )
      );
      const bx = abs(abs(mod(wx, 8).sub(4))).toVar(),
        oc = smoothstep(0.15, 0.9, bx)
          .mul(0.45)
          .add(0.55)
          .mul(
            smoothstep(0.2, 0.9, abs(abs(W.z).sub(3.75)))
              .mul(0.35)
              .add(0.65)
          )
          .mul(smoothstep(8.8, 7.8, abs(W.z)).mul(0.4).add(0.6));
      return { color: al, gloss: 0.02, open: oc, seen: oc };
    })
  );
}
