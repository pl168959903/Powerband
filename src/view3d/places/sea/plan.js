/* Where things stand on and around the bridge, metres */
import * as T from '../../../../three.js';
import { abs, attribute, min, mod, select, smoothstep, varying } from '../../../../three.js';
import { sq } from '../../render/tools/nodes.js';

/* metres.  R, L: the edges of our half of the road; MID: the middle of the bridge, the other half is ours turned round it.  PLANE: where the cables hang, RIM: the edge of the deck.  SEA: how high the water lies.
   Along the road all comes again after 1500 m: a tower at FIRST and one SPAN further on, from both a shorter span down to the block at HOLD.  So every tower stands 150 m from the places where the listener may be (0, 600, 1200 ..). LOWEST, TOP: the cable above the road in the middle of the span and on the towers, END: so far from a tower, and so high, it goes into the block. STEP: from hanger to hanger */
export const R = 5.35,
  L = -6.05,
  MID = -7.4,
  PLANE = 8.2,
  RIM = 8.9,
  SEA = -62,
  TWICE = 1500,
  FIRST = 150,
  SPAN = 900,
  HOLD = 1350,
  LOWEST = 3,
  TOP = 93,
  END = [270, 3],
  DIP = 8.1,
  STEP = 15,
  LAMP = { every: 40, first: 20, high: 11.4, side: 2.75 };
export const twice = l => [...l, ...l.map(x => x + TWICE)],
  TOWERS = twice([FIRST, FIRST + SPAN]),
  BLOCKS = twice([HOLD]),
  other = z => 2 * MID - z;
/* a bridge out at sea is brighter at night than the open road: its cables and towers are lit, from dusk on (town).  The moon stands where the sun was */
export const MORE = {
  day: { clear: { fog: 0.0006 } },
  dusk: { clear: { town: 0.8, dust: 0.0012 }, cloudy: { town: 0.9 }, rain: { town: 0.9, dust: 0.003 } },
  night: {
    clear: {
      sun: {
        at: [0.72, 0.27, 0.64],
        light: [0.03, 0.036, 0.05],
        glow: [
          [0.012, 0.015, 0.022],
          [0.05, 0.06, 0.085]
        ]
      }
    },
    cloudy: { town: 1 },
    rain: { town: 0.8, dust: 0.002 }
  }
};
export const iS = varying(attribute('iS', 'vec4')),
  mid0 = (x, d, at = 0) => mod(x.add(d / 2 - at), d).sub(d / 2); // mid0: metres from the nearest of the places that come every d metres, one of them at `at`
/* how high the middle of a main cable hangs above the road, x metres along: a parabola in every span, as under an even load. For plain figures and for shaders */
export const hang = (x, n) => {
    const u = n.mod(x - FIRST, TWICE),
      w = u - SPAN,
      d = Math.min(w, TWICE - SPAN - w) / END[0];
    return u < SPAN ? LOWEST + (TOP - LOWEST) * ((u / SPAN) * 2 - 1) ** 2 : TOP - (TOP - END[1]) * d - 4 * DIP * d * (1 - d);
  },
  cable = x => hang(x, { mod: (a, b) => ((a % b) + b) % b });
export const cableAt = x => {
  const u = mod(x.sub(FIRST), TWICE).toVar(),
    w = u.sub(SPAN),
    d = min(w, w.negate().add(TWICE - SPAN))
      .div(END[0])
      .toVar();
  return select(
    u.lessThan(SPAN),
    sq(u.div(SPAN / 2).sub(1))
      .mul(TOP - LOWEST)
      .add(LOWEST),
    d
      .mul(END[1] - TOP)
      .add(TOP)
      .sub(d.mul(d.oneMinus()).mul(4 * DIP))
  );
};
/* what stands far along the road melts into the air before the world begins again there */
export const away = P => smoothstep(1000, 1440, abs(P.x)),
  MELTS = { clear: ({ P }) => away(P) };
/* shapes from flat pieces: [four corners, the way they face] */
export function facets(list) {
  const P = [],
    N = [],
    Q = [],
    I = [];
  for (const [a, b, c, d, [fx, fy, fz]] of list) {
    const u = [0, 1, 2].map(i => c[i] - a[i]),
      v = [0, 1, 2].map(i => d[i] - b[i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1,
      s = n[0] * fx + n[1] * fy + n[2] * fz < 0 ? -1 : 1,
      k = P.length / 3;
    n = n.map(q => (q * s) / l);
    P.push(...a, ...b, ...c, ...d);
    N.push(...n, ...n, ...n, ...n);
    Q.push(0, 0, 1, 0, 1, 1, 0, 1);
    I.push(...(s > 0 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  return o;
}
