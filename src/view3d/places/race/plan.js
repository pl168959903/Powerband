/* Where things stand at the circuit, and what it looks like at night. Used by all its parts */
import { abs, mod, smoothstep, step } from '../../../../three.js';
import { Mood } from '../../kit/mood.js';
import { LOOP } from '../../math.js';

/* metres. Across: the track from L to R, the pit wall and the wall below the stands. Along: LINE the start line, GATE the lights above the track; the pits lie around 0 (HOUSE: from where to where a pit building stands, and its first garage), LANE: how far their lane goes, straight and until it is back on the track; LINK: here the road of a shorter lap leaves to the left and comes back.
   MAIN, SAILS, FRAMES: from where to where there is a stand with two tiers and a roof, one below white sails, one of scaffolding; BANKS: meadows to sit on.  LAMP: the flood lights, in two rows; BRIDGES: footbridges, GATES: more frames across the road */
export const R = 4,
  L = -10,
  WALL = 9,
  PITWALL = -12,
  LINE = 11,
  GATE = 42,
  HOUSE = [
    [-336, 192, 0],
    [-128, 240, 12]
  ],
  LANE = [430, 600],
  LINK = 1660,
  MAIN = [-250, 170],
  SAILS = [
    [230, 398],
    [1420, 1576]
  ],
  FRAMES = [
    [880, 1080],
    [2240, 2400]
  ],
  BANKS = [
    [430, 720],
    [1640, 1960]
  ],
  LAMP = { every: 40, first: 20, high: 20, side: 20, middle: -3 },
  BRIDGES = [830, 2130],
  GATES = [1290, 2480],
  POSTS = [150, 450, 750, 1050, 1350, 1610, 1990, 2210, 2600, 2700];
/* A night race: as bright as television wants it. The sun stands more along the straight than elsewhere, the low one almost at its end, or the roofs of the stands would throw their shadow on road and vehicle */
export const LIT = { sky: [0.04, 0.046, 0.062], horizon: [0.105, 0.1, 0.105], ground: [0.04, 0.038, 0.035] },
  MORE = {
    day: { clear: { sun: { at: [0.62, 0.74, 0.26] } } },
    dusk: { clear: { sun: { at: [0.93, 0.27, 0.13] } } },
    night: {
      clear: { sun: LIT, town: 0.8, exposure: 1.9 },
      cloudy: { sun: { ...LIT, horizon: [0.12, 0.108, 0.106] }, exposure: 1.9 },
      rain: { sun: LIT, town: 0.3, lamps: 170, exposure: 1.9, dust: 0.003 }
    }
  };
/* how high the land is beside the road */
export const up = z => (z < -80 ? (-80 - z) * 0.06 : z > 46 ? (z - 46) * 0.07 : 0);
/* 1 from a to b, metres along the world */
export const span = (wx, a, b, soft = 0.1) =>
    smoothstep((b - a) / 2 + soft, (b - a) / 2 - soft, abs(mod(wx.sub((a + b) / 2).add(LOOP / 2), LOOP).sub(LOOP / 2))),
  some = (wx, list, soft) => list.map(([a, b]) => span(wx, a, b, soft)).reduce((a, b) => a.add(b));
export const night = () => smoothstep(0, 600, Mood.street);
/* ROOFS: from, to, the front edge, how high that is, the back, how much the roof falls with every metre towards the back. Below them hang lamps that light nothing else, and by day the sunny ground in front throws light in. Sails hang through, what is below them begins a little lower.  A garage has its own lamps, and little else gets in */
export const ROOFS = [[...MAIN, 14.4, 21.4, 37, 0.062], ...SAILS.map(q => [...q, 14.6, 19.4, 30, 0.42])],
  below = (W, z0, y, fall) => W.z.sub(z0).max(0).mul(-fall).add(y),
  inside = W =>
    smoothstep(-26.9, -27.6, W.z)
      .mul(step(-39.3, W.z))
      .mul(step(W.y, 3.9))
      .mul(
        some(
          W.x,
          HOUSE.map(([a, l]) => [a, a + l])
        )
      );

/* The teams and the brands, all of them made up */
export const TEAMS = [
  [0.6, 0.035, 0.025],
  [0.03, 0.1, 0.42],
  [0.62, 0.6, 0.56],
  [0.02, 0.3, 0.27],
  [0.7, 0.22, 0.02],
  [0.045, 0.05, 0.06],
  [0.05, 0.3, 0.62],
  [0.6, 0.44, 0.04]
];
export const BRANDS = ['varnolex', 'korvant', 'zolpha', 'heliqor', 'mirendo', 'ostreva', 'tulvara', 'pyxenda'];
