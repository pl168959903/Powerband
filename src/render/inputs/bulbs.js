/* Lamps that stand anywhere: one in a room, one beside a door. (Long rows of the same lamp above a road are in lamps.js: there can be hundreds of those, and no point has to ask more than a few.)
   There are at most MOST_BULBS in a world. Each: at: where in the world, colour, bright: how bright it makes a white surface one metre away, reach: no light of it gets further than that, metres, wide: its own radius, metres. Places give them in their light table (bulbs) */
import * as T from '../../../three.js';
import { renderGroup, uniformArray } from '../../../three.js';
import { shared } from '../tools/nodes.js';
import { edition } from './editions.js';

export const MOST_BULBS = 6;
const places = Array.from({ length: MOST_BULBS }, () => new T.Vector4()),
  colours = Array.from({ length: MOST_BULBS }, () => new T.Vector4());
/* at: where, and its reach; light: its colour as strong as it shines, and how wide it is; one for each */
export const Bulbs = {
  at: uniformArray(places, 'vec4').setGroup(renderGroup),
  light: uniformArray(colours, 'vec4').setGroup(renderGroup),
  count: shared(0)
};
const NONE = [],
  PLAIN = { color: [1, 0.93, 0.82], bright: 4, reach: 12, wide: 0.08 };
let now = NONE;

export function setBulbs(list = NONE) {
  if (list.length > MOST_BULBS) throw Error(`No more than ${MOST_BULBS} bulbs, not ${list.length}`);
  now = list;
  list.forEach((l, i) => {
    const { at, color, bright, reach, wide } = { ...PLAIN, ...l };
    places[i].set(...at, reach);
    colours[i].set(...color.map(c => c * bright), wide);
  });
  Bulbs.count.value = list.length;
  edition('bulbs', list.length);
}
/* those that there are, as the place gave them; whether there are any: a shader need not ask for them where there are none */
export const bulbs = () => now;
