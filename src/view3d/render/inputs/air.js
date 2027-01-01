/* What is in the air: haze, dust, mist, rain. */
import * as T from '../../../../three.js';
import { shared } from '../tools/nodes.js';

/* haze: how thick the air is.  dust: how much of the light that falls through it a metre of it sends on.  mist: on the ground, how much light a metre of it takes (x), how high it lies (y), how patchy it is, 0 to 1 (z).  wet: 1 it rains */
export const Air = { haze: shared(0.0016), dust: shared(0), mist: shared(new T.Vector4()), wet: shared(0) };

const CLEAR = [0, 1, 0];

export function setAir({ fog, dust, mist, wet }) {
  Air.haze.value = fog;
  Air.dust.value = dust || 0;
  Air.mist.value.set(...(mist || CLEAR), 0);
  Air.wet.value = wet || 0;
}
