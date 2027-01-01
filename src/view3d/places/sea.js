/* Two suspension bridges in a row, high over a strait, with a block of concrete between them that holds their cables. An expressway with a hard shoulder lies on them.  The light comes from skies.js, the water from render/moving/water.js: near by on a disc and further out as part of the sky (dome.js, shore). */
import * as T from '../../../three.js';
import { abs, positionWorld, screenCoordinate, smoothstep } from '../../../three.js';
import { dome } from '../dome.js';
import { Mood } from '../kit/mood.js';
import { LOOP } from '../math.js';
import { Sky } from '../render/inputs/sky.js';
import { dither } from '../render/tools/nodes.js';
import { airs, outdoors } from '../skies.js';
import { cables } from './sea/cables.js';
import { deck } from './sea/deck.js';
import { isles } from './sea/isles.js';
import { parapets } from './sea/parapets.js';
import { L, LAMP, MID, MORE, R, SEA, other } from './sea/plan.js';
import { road } from './sea/road.js';
import { afloat } from './sea/ships.js';
import { sparks } from './sea/sparks.js';
import { stuff } from './sea/stuff.js';
import { towers } from './sea/towers.js';
import { openSea, shore } from './sea/water.js';

export default {
  id: 'sea',
  name: '跨海大橋',
  loop: LOOP,
  outline: {
    solid: [1.9, -5.4],
    dashed: [-1.75],
    centre: [],
    rails: [
      [L - 0.1, 1.2],
      [R + 0.1, 1.2]
    ],
    lamps: { every: LAMP.every, first: LAMP.first, at: MID, high: LAMP.high, arm: LAMP.side }
  },
  sound: { dry: 1, wet: 0.1, tail: 0.5, echo: [], sides: [] },
  settings: airs({}),
  light: outdoors({
    lamps: { every: LAMP.every, first: LAMP.first, color: [1, 0.86, 0.66], high: LAMP.high, side: LAMP.side, middle: MID, long: 0.7, strong: 1.7 },
    water: { high: SEA, strong: 2, reach: 16, wide: 5 },
    more: MORE,
    misty: 0
  }),
  camera: { lane: [-5.6, 4.9], far: 4.7, height: () => 1.55, ground: () => 0, top: 6.2 },
  build
};
/* for what lies lower than the horizon: it dissolves, point by point */
export const gone = () => dither(screenCoordinate.xy).lessThan(smoothstep(1240, 1470, abs(positionWorld.x)));
/* how much of the bridge's own light one sees: little of it as long as the sky is bright */
export const own = () => Mood.town.mul(smoothstep(0.75, 0.06, Sky.above.r).mul(0.9).add(0.1));
/* light that is added to what is behind it */
export const GLOWS = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor
};

function build() {
  const G = new T.Group(),
    size = { G, X: 1500, HALF: other(L) };
  road(size);
  deck(size);
  const kit = { ...size, ...stuff() }; // what the other parts build with
  parapets(kit);
  cables(kit);
  towers(kit);
  openSea(kit);
  G.add(...afloat(), ...isles(), sparks(), dome({ shore }));
  return G;
}
