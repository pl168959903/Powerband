/* Where things stand on and around the viaduct, metres */
import * as T from '../../../../three.js';
import { abs, attribute, clamp, float, mod, varying } from '../../../../three.js';

/* metres.  R, L: the foot of the barriers.  A lay-by lies around every place where the listener may stand (0, 600, 1200 ..): BAY wide there, straight for so far to both sides, and back to R after so far; for 230 m nothing stands on the barrier on that side, so that the vehicle is seen all the way (RAILS: from where to where a pipe does).
   ABOVE: from where to where the other deck runs beside the road (across 0); there it swings away between the houses.  CROSS: decks across the road, and how much higher than that one they lie.  RIVER: where the road crosses it. STREET: how high the streets lie. FRAMES, ARMS, BOARD: signs, WALLS: against the noise, on the left */
export const R = 3.05,
  L = -6.1,
  BAY = [5.9, 110, 140],
  ABOVE = [2240, 760],
  BESIDE = -9.1,
  CROSS = [
    [915, 0],
    [2085, 0],
    [315, 7.4]
  ],
  RIVER = [1095, 1305],
  STREET = -13,
  LAMP = { every: 30, first: 0, high: 8.3, at: -4.2 },
  FRAMES = [[1485, 'down', 'air']],
  ARMS = [
    [270, 'mid', 1],
    [2715, 'far', 1],
    [1062, 'loop', -1],
    [1965, 'bridge', -1]
  ],
  BOARD = 2505,
  WALLS = [
    [960, 1060],
    [1400, 1720],
    [1980, 2060]
  ],
  RAILS = [230, 370],
  MAST = [1335, -610];
/* A city is never quite dark: at night there is more light from all around than on the open road, and the windows are lit from dusk on. The lamps hang low here: in the rain they glare on the road, so they are weaker then */
export const GLOW = { sky: [0.052, 0.049, 0.056], horizon: [0.125, 0.098, 0.082], ground: [0.04, 0.033, 0.027] },
  MORE = {
    dusk: { clear: { town: 0.75 }, cloudy: { town: 0.75 }, rain: { town: 0.75, lamps: 70 } },
    night: { clear: { sun: GLOW }, cloudy: { sun: GLOW, town: 1 }, rain: { sun: GLOW, town: 0.8, lamps: 160 } }
  };
/* tilt: how far the barrier turns away where a lay-by begins and ends, BEND: how wide a bend the deck beside the road swings away in, metres */
export const tilt = Math.atan((BAY[0] - R) / (BAY[2] - BAY[1])),
  BEND = 55;
export const covered = x => x > ABOVE[0] || x < ABOVE[1],
  iS = varying(attribute('iS', 'vec4')),
  iP = varying(attribute('iP', 'vec4'));
/* where the barrier on the right stands, x metres from the middle of the lay-by; and the same for a shader */
export const edge = x => R + (BAY[0] - R) * Math.min(1, Math.max(0, (BAY[2] - Math.abs(x)) / (BAY[2] - BAY[1]))),
  edgeAt = wx =>
    clamp(
      float(BAY[2])
        .sub(abs(mod(wx.add(300), 600).sub(300)))
        .div(BAY[2] - BAY[1]),
      0,
      1
    )
      .mul(BAY[0] - R)
      .add(R);
/* a cross-section (z, y) led along a path of [x, z, angle], angle 0 = along the road and growing to the left */
export function sweep(prof, path) {
  const P = [],
    N = [],
    Q = [],
    I = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const [z0, y0] = prof[i],
      [z1, y1] = prof[i + 1],
      l = Math.hypot(z1 - z0, y1 - y0),
      nz = -(y1 - y0) / l,
      ny = (z1 - z0) / l,
      b = P.length / 3;
    let s = 0;
    path.forEach(([x, z, a], j) => {
      const c = Math.cos(a),
        n = Math.sin(a),
        put = (d, y) => P.push(x + d * n, y, z + d * c);
      if (j) s += Math.hypot(x - path[j - 1][0], z - path[j - 1][1]);
      put(z0, y0);
      put(z1, y1);
      N.push(nz * n, ny, nz * c, nz * n, ny, nz * c);
      Q.push(s, 0, s, 1);
      const k = b + 2 * j;
      if (j) I.push(k - 2, k - 1, k, k, k - 1, k + 1);
    });
  }
  const o = new T.BufferGeometry();
  o.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  o.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2));
  o.setIndex(I);
  return o;
}
