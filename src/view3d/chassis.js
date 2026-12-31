/* How a vehicle stands on its springs: what acceleration, brakes, the road and the rider's weight do to the front and to the rear, each by itself.
   When a vehicle speeds up, part of its weight goes from the front wheel to the rear one, and back again when it brakes: as much as acceleration x height of the centre of gravity : wheelbase. Each end gives way by that load over the stiffness of its springs, and swings there and back with its own damping.
   The front of a motorcycle comes up as far as the fork is pressed together at rest, and no further. When the engine pulls as hard as it can be used at all, the front wheel carries almost nothing any more, and then it leaves the road for a little.
   The heights and stiffnesses are the usual ones for their kind, not measured on each vehicle.  A motorcycle whose fork and mudguard are part of its body (no parts with arm, veh.js) moves only as far as that does not show */
import { clamp } from '../util.js';
import { wander } from './lens.js';
import { Spring, smooth } from './math.js';

const G = 9.81;
/* per kind: h: height of the centre of gravity, as a share of the wheelbase (motorcycle) or of the vehicle's height; front, rear: metres an end moves when all the weight went there; low, high: how far it can go, metres, + is pressed together, and the closer to that the stiffer (above the mudguard of a motorcycle there is no more room than this); pull: how much of the squat is left under power, because the chain holds against it; hz, good: how the ends swing (math.js) */
const KIND = {
  bike: { h: .45, front: .155, rear: .14, low: [-.034, -.036], high: [.045, .045], pull: .4, hz: [2.3, 2.6], good: [.42, .45] },
  stiff: { h: .45, front: .05, rear: .05, low: [-.016, -.014], high: [.014, .016], pull: 1, hz: [2.1, 2.1], good: [.55, .55] },
  car: { h: .4, front: .14, rear: .14, low: [-.035, -.035], high: [.035, .035], pull: 1, hz: [1.8, 1.9], good: [.45, .45] }
};
export function chassis() {
  let V = null, K, L = 1, h = 0, ends, up, was = 0, t = 0;
  function of(v) { V = v; const m = V.meta; K = KIND[m.bike ? V.arms ? 'bike' : 'stiff' : 'car']; L = m.ax[0] - m.ax[1]; h = K.h * (m.bike ? L : V.top); ends = [0, 1].map(i => new Spring(K.hz[i], K.good[i])); up = new Spring(1.1, .8); was = 0; }
  return {
    /* it has not come to rest yet */
    moves: false,
    /* ax: acceleration, m/s², already smoothed. fresh: at once, without swinging there */
    go(v, o, dt, ax, fresh) {
      if (v !== V) { of(v); fresh = true; } t += dt; const s = ax / G * h / L, rough = Math.min(1, o.v / 50), w = V.rider ? V.rider.weight * .025 : 0, free = V.arms;
      const to = [-s * K.front + w, s * K.rear * (s > 0 ? K.pull : 1) - w].map((x, i) => (x > 0 ? K.high[i] * Math.tanh(x / K.high[i]) : Math.max(x, K.low[i])) + wander(t * 11, 4 + i * 5) * rough * (free ? .004 : .002)), [f, r] = ends.map((e, i) => { if (fresh) e.at(to[i]); else e.go(dt, to[i]); if (e.x < K.low[i] || e.x > K.high[i]) { e.x = clamp(e.x, K.low[i], K.high[i]); e.v *= -.1; } return e.x; });
      /* the front wheel off the road: radians. What pulls it up is the last bit of the pull, so it goes up and down with the smallest change of that */
      let a = 0; if (free) { const want = smooth(.29, .37, s) * (.045 + .022 * wander(t * 1.7, 11)); if (fresh) up.at(0); else up.go(dt, want); if (up.x < 0) { if (was > 0) ends[0].v += -up.v * L * .7; up.at(0); } a = was = up.x; }
      this.moves = Math.abs(f - V.stand[0]) + Math.abs(r - V.stand[1]) + Math.abs(a - V.stand[2]) > 2e-5; V.ride(f, r, a);
    }
  };
}
