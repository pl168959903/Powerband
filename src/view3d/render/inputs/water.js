/* Water that lies below a place and throws the sun up at things (lights/ripples.js). */
import * as T from '../../../../three.js';
import { shared } from '../tools/nodes.js';
import { LOOP } from './way.js';

/* net: how high the water lies (x), how strong the net of light is that it throws (y; 0: there is none), how far up (z), how wide its meshes are (w).  along: from where to where along the road it lies */
export const Water = { net: shared(new T.Vector4()), along: shared(new T.Vector2()) };

const NONE = { high: 0, strong: 0, reach: 1, wide: 1, along: [0, LOOP] };

export function setWater(water) {
  const { high, strong, reach, wide, along } = { ...NONE, ...water };
  Water.net.value.set(high, strong, reach, wide);
  Water.along.value.set(...along);
}
