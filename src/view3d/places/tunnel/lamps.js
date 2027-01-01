/* Lamps and cat's eyes */
import { abs, select, smoothstep, step, vec3 } from '../../../../three.js';
import { every, near } from '../../kit/placing.js';
import { NEAR } from '../../math.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mover } from '../../render/inputs/movers.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { C } from './plan.js';

export function lamps({ G, cube }) {
  /* lamps, 0, and cat's eyes, which send the light of the headlamps back (2 amber, 3 white) */
  const glow = mat(
    ({ P, N, k }) => ({
      color: vec3(0.3, 0.3, 0.3).mul(step(0.5, k)).mul(step(0.5, N.y)),
      gloss: 0.3,
      glow: select(
        k.lessThan(0.5),
        Lamps.colour
          .mul(Lamps.most)
          .mul(step(N.y, -0.5).add(step(abs(N.y), 0.5).mul(0.1)))
          .add(vec3(0.02)),
        select(k.lessThan(2.5), vec3(1.5, 0.72, 0.08), vec3(1.4, 1.4, 1.3)).mul(
          step(N.x, -0.5)
            .mul(smoothstep(110, 10, mover(0).to(P).x))
            .mul(mover(0).head)
            .mul(1.2)
            .add(0.22)
        )
      )
    }),
    { inst: 1 }
  );
  {
    const glass = many(
      cube,
      glow,
      every(
        10,
        (i, x) => [
          [x, 5.385, C - 2.7, 0, 1.4, 0.05, 0.3, 0],
          [x, 5.385, C + 2.7, 0, 1.4, 0.05, 0.3, 0]
        ],
        5
      )
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
  G.add(
    many(
      cube,
      glow,
      near(10, (i, x) => [
        [x, 0.008, 2.15, 0, 0.1, 0.028, 0.1, 2],
        [x, 0.008, -5.78, 0, 0.1, 0.028, 0.1, 3],
        [x + 5, 0.6, 2.94, 0, 0.03, 0.09, 0.05, 2],
        [x + 5, 0.6, -6.34, 0, 0.03, 0.09, 0.05, 3]
      ]),
      { loop: NEAR }
    )
  );
}
