/* All directions on one square picture (an octahedron, unfolded): up is its middle, the horizon a square that stands on its tip, and straight down lies in the four corners. Around it runs an edge of PAD points that go on as if it were folded together, so that no seam is seen. */
import { abs, select, sign, vec2 } from '../../../../three.js';
import { fold, unfold } from '../tools/nodes.js';

export const PAD = 2;
/* where the direction d lies in a picture of `size` points, edge included: 0 .. 1 */
export const toFold = (d, size) =>
  fold(d.xzy)
    .mul(0.5)
    .add(0.5)
    .mul(size - 2 * PAD)
    .add(PAD)
    .div(size);
/* which direction lies at q */
export const fromFold = (q, size) => {
  const p = q
      .mul(size)
      .sub(PAD)
      .div(size - 2 * PAD)
      .mul(2)
      .sub(1)
      .toVar(),
    past = select(abs(p.x).greaterThan(1), vec2(sign(p.x).mul(2).sub(p.x), p.y.negate()), p).toVar();
  return unfold(select(abs(past.y).greaterThan(1), vec2(past.x.negate(), sign(past.y).mul(2).sub(past.y)), past)).xzy;
};
