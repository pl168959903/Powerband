/* Water that lies below a place and throws the sun up at things (lights/ripples.js). */
import * as T from '../../../three.js';
import { shared } from '../tools/nodes.js';

/* net: how high the water lies (x), how strong the net of light is that it throws (y; 0: there is none), how far up (z), how wide its meshes are (w).  along: from where to where it lies, metres along x (x, y) and across (z, w) */
export const Water = { net: shared(new T.Vector4()), along: shared(new T.Vector4()) };

const NONE = { high: 0, strong: 0, reach: 1, wide: 1, along: [-1e9, 1e9], across: [-1e9, 1e9] };

export function setWater(water) {
  const { high, strong, reach, wide, along, across } = { ...NONE, ...water };
  Water.net.value.set(high, strong, reach, wide);
  Water.along.value.set(...along, ...across);
}
