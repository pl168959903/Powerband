/* Signs beside and above a road. What they say is painted in textures.js; cell() gives the number of a sign. */
import * as T from '../../three.js';
import { float, fract, select, smoothstep, step, vec3 } from '../../three.js';
import { Mood } from './kit/mood.js';
import { sign } from './kit/patterns.js';
import { mover } from './render/inputs/movers.js';
import { mat } from './render/matter/index.js';
import { cell } from './textures.js';

/* the normal of a sheet that is seen from both sides */
export const both = (N, front) => select(front, N, N.negate()).toVar();
/* reflectors and signs send the light of the headlamps back to where it came from */
export const back = P => {
  const m = mover(0),
    x = m.to(P).x.toVar();
  return m.head
    .mul(smoothstep(160, 30, x))
    .mul(step(2, x))
    .mul(1.6);
};
/* one that faces whoever comes along the road, w wide: for many() with a sheet of 1 by 1 */
export const board = (x, y, z, w, n) => [x, y, z, -Math.PI / 2, w, w / 2, 1, cell(n)];
/* what a sign is made of: painted in front, ribbed metal behind. And one made of lamps */
export const plates = () =>
  mat(
    ({ P, N, k, uv, front }) => {
      const t = sign(k, uv).toVar(),
        n = both(N, front),
        rib = step(0.5, fract(uv.y.mul(4))).mul(0.05);
      return {
        color: select(front, t.mul(0.8), vec3(0.28, 0.285, 0.28).add(rib)),
        normal: n,
        gloss: 0.3,
        glow: select(
          front,
          t.mul(
            back(P)
              .mul(0.3)
              .add(0.05)
              .add(smoothstep(0, 90, Mood.street).mul(0.22))
          ),
          vec3(0)
        )
      };
    },
    { inst: 1, side: T.DoubleSide, casts: 1 }
  );
export const screens = () => mat(({ k, uv }) => ({ glow: sign(k, uv).mul(1.9).add(float(0.004)) }), { inst: 1, kind: 'light' });
