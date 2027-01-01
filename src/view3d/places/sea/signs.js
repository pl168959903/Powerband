/* The signs of the bridge */
import { every } from '../../kit/placing.js';
import { board } from '../../signs.js';
import { cell } from '../../textures.js';
import { L, R, TWICE } from './plan.js';

export const mod1 = x => ((x % TWICE) + TWICE) % TWICE;

/* signs: on frames that stand on the block, on arms from the middle of the bridge, and one of lamps */
const FRAMES = [
    [1352, 'bridge', 'air'],
    [2852, 'mid', 'down']
  ],
  ARM = [2250, 'far'],
  NOTE = 450;
export const signs = () => {
  const arm = (x, y) => [[x, -0.3, L - 0.9, 0, 0.26, y + 1.4, 0.26, 0], ...[y - 0.55, y + 0.45].map(h => [x, h, (L - 0.9 - 0.2) / 2, 0, 0.13, 0.13, 6.6, 0])],
    round1 = [210, 1710, 960, 2460];
  return {
    steel: [
      ...FRAMES.flatMap(([x]) => [
        ...[R + 1.0, L - 0.95].map(z => [x, -0.3, z, 0, 0.32, 8.0, 0.32, 0]),
        ...[5.6, 7.4].flatMap(y => [-0.3, 0.3].map(d => [x + d, y, (R + L) / 2, 0, 0.1, 0.1, R - L + 2, 0])),
        ...Array.from({ length: 11 }, (_, i) => [x, 5.6, L - 0.8 + i * 1.31, 0, 0.06, 1.9, 0.06, 0])
      ]),
      ...arm(ARM[0], 6.4),
      ...arm(NOTE, 6.9),
      [NOTE, 6.2, -1.8, 0, 0.4, 1.4, 4.7, 6],
      ...round1.map(x => [x, -0.3, L - 0.75, 0, 0.09, 3.3, 0.09, 0])
    ],
    plates: [
      ...FRAMES.flatMap(([x, a, b]) => [board(x - 0.5, 6.5, 0.1, 3.4, a), board(x - 0.5, 6.5, -3.5, 3.4, b)]),
      board(ARM[0] - 0.14, 6.4, -1.7, 3.6, ARM[1]),
      ...round1.map(x => [x - 0.06, 2.55, L - 0.75, -Math.PI / 2, 0.95, 0.95, 1, cell('speed')]),
      ...every(600, (i, x) => [x + 36, 1.36, R + 0.53, Math.PI, 0.46, 0.46, 1, cell('sos')])
    ],
    lamps: [[NOTE - 0.22, 6.9, -1.8, -Math.PI / 2, 4.5, 1.12, 1, cell('slow')]]
  };
};
