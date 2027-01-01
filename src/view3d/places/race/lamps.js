/* The flood lights */
import * as T from '../../../../three.js';
import { dot, max, smoothstep, vec3 } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { every } from '../../kit/placing.js';
import { boxG, join } from '../../kit/shapes.js';
import { LOOP, round } from '../../math.js';
import { Lamps } from '../../render/inputs/lamps.js';
import { mat } from '../../render/matter/index.js';
import { many } from '../../render/matter/placing.js';
import { HOUSE, LAMP, LINK, ROOFS } from './plan.js';
import { K } from './stuff.js';

export function floodlights({ G, post, box, C }) {
  /* flood lights: on masts, on the roof of the pits, below the front edge of the roofs */
  const masts = [],
    heads = every(
      LAMP.every,
      (i, x) =>
        [
          [x, LAMP.middle + LAMP.side, 1],
          [x, LAMP.middle - LAMP.side, -1]
        ]
          .filter(([x, z, s]) => !(s < 0 && Math.abs(Math.abs(x - LINK) - 40) < 1))
          .map(([x, z, s]) => {
            const at = round(LOOP)(x),
              roof = s > 0 ? ROOFS.some(([a, b]) => [x, at].some(q => q > a && q < b)) : HOUSE.some(([a, l]) => at > a - 1 && at < a + l + 1);
            if (!roof) masts.push([x, 0, z, 0, 1, 1, 1, K.steel]);
            else if (s < 0) C.push(...[-1, 1].map(d => box(x + d, 14.4, z, 0.12, 5.6, 0.12, K.steel)));
            return [x, LAMP.high, z, s > 0 ? 0 : Math.PI, 1, 1, 1, K.dark];
          }),
      LAMP.first
    );
  const spots8 = Array.from({ length: 8 }, (_, i) => [((i % 4) - 1.5) * 0.74, i < 4 ? 0.32 : -0.32]),
    tilt = g => g.rotateX(0.62),
    lampBox = join([
      ...[-0.32, 0.32].map(y => tilt(boxG(2.86, 0.5, 0.22)).translate(0, y, y * 0.3)),
      boxG(0.1, 0.95, 0.14, -1.0, 0, 0.22),
      boxG(0.1, 0.95, 0.14, 1.0, 0, 0.22)
    ]),
    pane = join(spots8.map(([x, y]) => tilt(new T.PlaneGeometry(0.54, 0.42).rotateY(Math.PI).translate(0, 0, -0.115)).translate(x, y, y * 0.3)));
  G.add(
    many(join([new T.CylinderGeometry(0.13, 0.3, 19.8, 10, 1, true).translate(0, 9.9, 0.35), boxG(1.0, 0.5, 1.0, 0, 0.1, 0.35)]), post, masts),
    many(lampBox, post, heads)
  );
  {
    const glass = many(
      pane,
      mat(
        ({ N, V }) => ({
          color: vec3(0.42, 0.43, 0.44),
          gloss: 0.6,
          glow: Lamps.colour.mul(smoothstep(0, 60, Mood.street)).mul(max(dot(N, V), 0).mul(16).add(6))
        }),
        { inst: 1 }
      ),
      heads
    );
    glass.userData.lamp = true;
    G.add(glass);
  }
}
