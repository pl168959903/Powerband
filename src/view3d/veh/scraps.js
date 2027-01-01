/* For the start screen: two vehicles that are nothing but materials */
import { make } from '../veh.js';
import { materials } from './materials.js';
import { shape } from './model.js';

/* Two vehicles, a car and a motorcycle, that are nothing but a scrap of every material in every place it can have. Whoever has the shaders for these two has them for all vehicles: show/ready.js makes them ready at the start (stock).
   dev/turns.mjs all tells when a vehicle needs one that is missing here */
export function scraps() {
  const at = (x, y, z) => ({
    pos: new Float32Array([x, y, z, x + 0.3, y + 0.2, z, x, y + 0.3, z + 0.3]),
    nor: new Int16Array([0, 0, 32767, 0, 0, 0, 32767, 0, 0, 0, 32767, 0]),
    ao: new Float32Array(3).fill(1),
    ix: new Uint16Array([0, 1, 2]),
    box: [
      [x, y, z],
      [x + 0.3, y + 0.3, z + 0.3]
    ],
    ball: [x + 0.15, y + 0.15, z + 0.15, 0.3]
  });
  return [false, true].map(bike => {
    const kinds = Object.keys(materials()),
      parts = [];
    for (const m of kinds) {
      if (m === 'dash' && !bike) continue;
      parts.push({ n: m === 'dash' || m === 'plate' ? 'full' : 'half', m, ...at(0.4, 0.5, 0.1) });
    }
    for (const n of ['pop', 'wing', 'wf', 'wr']) for (const m of ['paint', 'black', 'tyre', 'rim']) parts.push({ n, m, ...at(0, 0.1, 0) });
    const face = [0.3, 0.9, 0],
      meta = {
        L: 3,
        ax: [1, -1],
        z: bike ? undefined : [0.7, 0.7],
        R: [0.3, 0.3],
        nose: 1.5,
        tail: -1.5,
        eye: [-0.3, 1, -0.2],
        exh: [[-1.4, 0.3, 0.1, 0.04]],
        pop: [0.4, 0.5, 40],
        wing: [0.4, 0.5, 10, 0.05, 20],
        ...(bike
          ? {
              bike: 1,
              clk: [
                [...face, 0.04, 38, 'n', 0, -130, 130, 0.004, 0, 1, 1],
                [...face, 0.04, 38, 'l', 200, -130, 130, 0.004, 0, 1, 3]
              ]
            }
          : { panels: [{ at: face, tilt: 24, size: [200, 100], light: 0.5, draw: [] }] })
      };
    return make({ meta, parts: parts.map(p => ({ ...p, g: shape(p) })) }, { plate: ['A', '#fff', '#000'], finish: 'metal' }); // metal: the one paint with a pattern of its own
  });
}
