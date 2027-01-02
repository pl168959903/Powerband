/* The headlamps of the movers: of each, two flat fans of light on what lies ahead of it. */
import { Fn, If, atan, dot, exp, float, max, smoothstep, sqrt, step, vec3 } from '../../../three.js';
import { eachOnThis, twofold } from '../inputs/movers.js';
import { seenAt } from '../tools/drop.js';
import { lamp } from './lamp.js';

const COLOUR = vec3(1, 0.97, 0.9);
/* from one of the lamps of m to p, a point as m sees it: how far that is, squared, and how much of the fan goes there */
const fan = (m, p, side) => {
  const D = p.sub(vec3(m.headAt.xy, m.headAt.z.mul(side))).toVar(),
    d2 = dot(D, D).toVar();
  D.divAssign(sqrt(d2));
  const a = atan(D.z, D.x).toVar();
  return {
    D,
    d2,
    k: step(0, D.x)
      .mul(exp(a.mul(a).mul(-9)))
      .div(d2.mul(0.028).add(0.6))
  };
};
/* how bright a surface at P gets that faces N.  but: the number of the mover that it belongs to, which does not light itself, or -1 */
export const beamsAt = twofold(() =>
  Fn(
    ([P, N, but]) => {
      const o = vec3(0).toVar();
      eachOnThis((m, i) => {
        If(m.head.greaterThan(0).and(i.notEqual(but)), () => {
          const p = m.to(P).toVar(),
            n = m.turned(N).toVar(),
            e = float(0).toVar();
          for (const side of [-1, 1]) {
            const { D, k } = fan(m, p, side),
              v = D.y;
            e.addAssign(
              k
                .mul(smoothstep(0.02, -0.02, v))
                .mul(smoothstep(-0.35, -0.03, v).mul(0.65).add(0.35))
                .mul(smoothstep(-0.85, -0.3, v)) // nothing right below the lamp: the light meets the road a little way ahead
                .mul(max(0, dot(D, n).negate()).add(0.12))
            );
          }
          o.addAssign(
            COLOUR.mul(e)
              .mul(m.head)
              .mul(smoothstep(75, 20, p.x))
          );
        });
      });
      return o;
    },
    { P: 'vec3', N: 'vec3', but: 'int', return: 'vec3' }
  )
);
/* how much light of m goes past p, a point as m sees it: for what floats in the air.  eye: the way from there to the camera, as m sees it, and turns: as in seenAt() (tools/drop.js); left out: it looks the same from everywhere */
export const beamsPast = (m, p, eye, turns) => {
  const e = float(0).toVar();
  for (const side of [-1, 1]) {
    const { D, k } = fan(m, p, side);
    const gets = k.mul(smoothstep(0.05, -0.02, D.y)).mul(smoothstep(-0.6, -0.03, D.y));
    e.addAssign(eye ? gets.mul(seenAt(D, eye, turns)) : gets);
  }
  return COLOUR.mul(e).mul(m.head);
};

export const beams = lamp('Beams', s => {
  if (!s.itself) s.diffuse(beamsAt(s.P, s.N, s.mover));
});
