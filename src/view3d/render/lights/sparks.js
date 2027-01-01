/* The small lights of the movers themselves: a flame from the exhaust, and the red lamps at the rear. */
import { Fn, If, dot, inverseSqrt, max, pow, reflect, step, vec3 } from '../../../../three.js';
import { eachOnThis, mover, twofold } from '../inputs/movers.js';
import { lamp } from './lamp.js';

export const RED = vec3(1, 0.03, 0.015);
/* p, n: a point and which way the surface faces there, as m sees it */
const flame = (m, p, n) => {
  const D = m.flashAt.xyz.sub(p).toVar(),
    d2 = dot(D, D).add(0.03).toVar();
  D.mulAssign(inverseSqrt(d2));
  return { D, light: m.flashColour.rgb.mul(m.flash).div(d2).toVar(), falls: max(0, dot(D, n)).mul(0.8).add(0.2) };
};
/* how bright a surface at P gets that faces N.  but: the number of the mover that it belongs to, or -1: its own lights are not in this */
export const sparksAt = twofold(() =>
  Fn(
    ([P, N, but]) => {
      const o = vec3(0).toVar();
      eachOnThis((m, i) => {
        If(m.flash.add(m.tail).greaterThan(0).and(i.notEqual(but)), () => {
          const p = m.to(P).toVar(),
            n = m.turned(N).toVar();
          If(m.flash.greaterThan(0), () => {
            const { light, falls } = flame(m, p, n);
            o.addAssign(light.mul(falls).mul(0.32));
          });
          If(m.tail.greaterThan(0), () => {
            for (const side of [-1, 1]) {
              const D = vec3(m.tailAt.xy, m.tailAt.z.mul(side)).sub(p).toVar(),
                d2 = dot(D, D).add(0.05).toVar();
              o.addAssign(
                RED.mul(m.tail)
                  .mul(step(p.x, m.tailAt.x.add(0.3)))
                  .mul(max(0, dot(D, n)).mul(inverseSqrt(d2)).add(0.1))
                  .div(d2)
                  .mul(0.1)
              );
            }
          });
        });
      });
      return o;
    },
    { P: 'vec3', N: 'vec3', but: 'int', return: 'vec3' }
  )
);

export const sparks = lamp('Sparks', s => {
  const { P, N, V } = s;
  if (!s.itself) s.diffuse(sparksAt(P, N, s.mover));
  if (!s.moves) return;
  /* its own flame, right beside the bodywork: less, or the rear would go white */
  const m = mover(s.mover);
  If(s.mover.greaterThanEqual(0).and(m.flash.greaterThan(0)), () => {
    const { D, light, falls } = flame(m, m.to(P).toVar(), m.turned(N).toVar());
    s.diffuse(light.mul(falls).mul(0.1));
    s.mirrors.at(-1).add(light.mul(pow(max(0, dot(m.turned(reflect(V.negate(), N)), D)), 24)).mul(0.3));
  });
});
