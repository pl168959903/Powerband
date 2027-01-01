/* A painted floor: under the paint it is dull, and the paint mirrors what stands on it, faintly and blurred (mirrors/road.js). Given to a material as its film, as the water on a road is (wet.js). */
import { float, max, pow, screenUV, step, vec2 } from '../../../../three.js';
import { U } from '../../kit/state.js';
import { inPaint } from '../mirrors/road.js';

/* BEND: how fast it gets stronger the flatter one looks.  STEEP: how much is left looking straight down.  DIM: dust and fine scratches scatter light, which takes most from what is small and bright: so much is left of a lamp, and it is blurred more than the picture (ROUGH) */
const BEND = 4.5,
  STEEP = 0.02,
  DIM = 0.3,
  ROUGH = 0.4;
/* most: how strongly it mirrors at the most.  worn: 1 good paint .. 0 none left.  For the rest see pool() */
export function coat(V, most, worn = float(1)) {
  const s = inPaint(vec2(screenUV.x, screenUV.y.oneMinus())).toVar(),
    open = s.a.clamp(0, 1).oneMinus(),
    share = pow(max(0, V.y).oneMinus(), BEND).mul(most).add(STEEP).mul(worn).mul(step(1e-6, U.mirS.z)).toVar();
  return { light: s.rgb.mul(share), rough: float(ROUGH), share: share.mul(open).mul(DIM), open };
}
