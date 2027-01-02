/* How a vehicle stands on its springs: what acceleration, brakes, the road and the rider's weight do to the front and to the rear, each by itself.
   When a vehicle speeds up, part of its weight goes from the front wheel to the rear one, and back again when it brakes: as much as acceleration x height of the centre of gravity : wheelbase. Each end gives way by that load over the stiffness of its springs, and swings there and back with its own damping.
   The front of a motorcycle comes up as far as the fork is pressed together at rest, and no further. When the engine pulls as hard as it can be used at all, the front wheel carries almost nothing any more, and then it leaves the road for a little.
   V.ride() is told two things: how far the springs are pressed together and how high the road is under each wheel. Given only the first, the body would jump and the wheels stand still.
   Where the road is not even (bumps, of the place: { every: metres after which they come again, list: as physics/spring.js wants them, or height(x) instead: metres }) the wheels follow it and the body comes after; what the body feels of that goes on to the rider.
   The heights and stiffnesses are the usual ones for their kind, not measured on each vehicle.  A motorcycle whose fork and mudguard are part of its body (no parts with arm, veh.js) moves only as far as that does not show */
import { clamp } from '../util.js';
import { wander } from './lens.js';
import { Spring, road, stand, wheel } from '../physics/spring.js';
import { smooth } from './math.js';

const G = 9.81,
  EVEN = [0, 0],
  MOST = 15; // m/s² that the seat hands on
/* per kind: h: height of the centre of gravity, as a share of the wheelbase (motorcycle) or of the vehicle's height; front, rear: metres an end moves when all the weight went there; low, high: how far it can go, metres, + is pressed together, and the closer to that the stiffer, both ways, so that a vehicle that slows down for long does not lie against the end (above the mudguard of a motorcycle there is no more room than this); pull: how much of the squat is left under power, because the chain holds against it; hz, good: how the ends swing (physics/spring.js); road: how much of an uneven road gets through to them: where there is little room, all of it would only strike the ends */
const KIND = {
  bike: { h: 0.45, front: 0.155, rear: 0.14, low: [-0.034, -0.036], high: [0.045, 0.045], pull: 0.4, hz: [2.3, 2.6], good: [0.42, 0.45], road: 1 },
  stiff: { h: 0.45, front: 0.05, rear: 0.05, low: [-0.016, -0.014], high: [0.014, 0.016], pull: 1, hz: [2.1, 2.1], good: [0.55, 0.55], road: 0.35 },
  car: { h: 0.4, front: 0.14, rear: 0.14, low: [-0.035, -0.035], high: [0.035, 0.035], pull: 1, hz: [1.8, 1.9], good: [0.45, 0.45], road: 0.8 }
};
const WHEEL = 0.3, // metres, half a wheel
  /* the tyre gives way before the wheel moves: on that it swings, times a second, and how well that is damped */
  TYRE = [13, 0.6],
  STEP = 0.15; // metres between two looks at the road: one picture at speed goes over a whole joint
/* how high a wheel stands all along an uneven road, looked at every POINT metres once and for all: a road can have hundreds of holes. bumps: see above; the same ones always give the same table */
const POINT = 0.05,
  LONG = 1.5,
  tables = new WeakMap();
function table(bumps) {
  const { every, height = road(bumps.list) } = bumps;
  let at = tables.get(bumps);
  if (!at) {
    const n = Math.round(every / POINT),
      round = i => ((i % n) + n) % n,
      plain = Float32Array.from({ length: n }, (_, i) => height(i * POINT)),
      over = wheel(x => plain[round(Math.round(x / POINT))], WHEEL, WHEEL / POINT),
      high = Float32Array.from({ length: n }, (_, i) => over(i * POINT)),
      between = l => x => {
        const q = x / POINT,
          i = Math.floor(q),
          a = l[round(i)];
        return a + (l[round(i + 1)] - a) * (q - i);
      },
      /* the long waves of the road: the mean of what lies LONG metres before and behind */
      m = Math.round(LONG / POINT),
      long = new Float32Array(n);
    let sum = 0;
    for (let i = -m; i <= m; i++) sum += high[round(i)];
    for (let i = 0; i < n; i++) {
      long[i] = sum / (2 * m + 1);
      sum += high[round(i + m + 1)] - high[round(i - m)];
    }
    at = between(high);
    at.long = between(long);
    tables.set(bumps, at);
  }
  return at;
}
const mod = (x, d) => ((x % d) + d) % d,
  soft = (x, end) => end * Math.tanh(x / end);
export function chassis() {
  let V = null,
    K,
    L = 1,
    h = 0,
    ends,
    up,
    was = 0,
    t = 0;
  function of(v) {
    V = v;
    const m = V.meta;
    K = KIND[m.bike ? (V.arms ? 'bike' : 'stiff') : 'car'];
    L = m.ax[0] - m.ax[1];
    h = K.h * (m.bike ? L : V.top);
    ends = stand([0, 1].map(i => ({ hz: K.hz[i], good: K.good[i], low: K.low[i], high: K.high[i] })));
    up = new Spring(1.1, 0.8);
    was = 0;
  }
  /* the road of a place as a wheel takes it; nothing where it is even */
  let over = null,
    ground = null,
    passed = 0;
  const tyres = [0, 1].map(() => new Spring(...TYRE));
  const at = [0, 0],
    rise = [0, 0]; // of each wheel: how high it stood, and how fast it went up
  function paved(bumps) {
    if (bumps === over) return;
    over = bumps;
    ground = bumps && table(bumps);
  }
  return {
    /* it has not come to rest yet */
    moves: false,
    /* what the rider feels of the road through the springs: m/s², upwards */
    felt: 0,
    /* for the sound of the tyres, where the place says what its ground is made of (bumps.loose): loose: how much of it is loose stones, hit: how hard the front and the rear wheel struck something in this picture, m/s */
    way: { loose: 0, hit: [0, 0] },
    /* ax: acceleration, m/s², already smoothed. fresh: at once, without swinging there. bumps: of the road, if it has any; o.at: where on it */
    go(v, o, dt, ax, fresh, bumps) {
      if (v !== V) {
        of(v);
        fresh = true;
      }
      t += dt;
      const s = ((ax / G) * h) / L,
        rough = Math.min(1, o.v / 50),
        w = V.rider ? V.rider.weight * 0.025 : 0,
        free = V.arms;
      const to = [-s * K.front + w, s * K.rear * (s > 0 ? K.pull : 1) - w].map(
        (x, i) => soft(x, x > 0 ? K.high[i] : K.low[i]) + wander(t * 11, 4 + i * 5) * rough * (free ? 0.004 : 0.002)
      );
      paved(bumps);
      this.felt = 0;
      const { way: told } = this,
        heard = bumps?.loose;
      told.loose = heard ? heard(mod(o.at[0], bumps.every)) : 0;
      told.hit[0] = told.hit[1] = 0;
      if (ground) {
        const x = o.at[0],
          way = fresh || Math.abs(x - passed) > 20 ? 0 : x - passed,
          n = Math.max(1, Math.ceil(Math.abs(way) / STEP));
        for (let i = 1; i <= n; i++) {
          const here = x - way * (1 - i / n);
          const high = V.meta.ax.map(a => ground(here + a));
          if (heard)
            high.forEach((y, k) => {
              /* by the distance, not by the time: a picture that comes late would make a hole harder than it is */
              const up = way ? (((y - at[k]) * n) / way) * o.v : 0;
              if (way) told.hit[k] = Math.max(told.hit[k], Math.abs(up - rise[k]));
              at[k] = y;
              rise[k] = up;
            });
          ends.go(
            dt / n,
            to,
            tyres.map((q, k) => {
              if (fresh) q.at(high[k] * K.road);
              return fresh ? q.x : q.go(dt / n, high[k] * K.road);
            }),
            fresh
          );
          this.felt += (ends.felt[0] + ends.felt[1]) / 2 / n;
        }
        this.felt = clamp(this.felt, -MOST, MOST);
        passed = x;
      } else ends.go(dt, to, EVEN, fresh);
      const [f, r] = ends.pressed;
      /* the front wheel off the road: radians. What pulls it up is the last bit of the pull, so it goes up and down with the smallest change of that */
      let a = 0;
      if (free) {
        const want = smooth(0.29, 0.37, s) * (0.045 + 0.022 * wander(t * 1.7, 11));
        if (fresh) up.at(0);
        else up.go(dt, want);
        if (up.x < 0) {
          if (was > 0) ends.springs[0].hit(-up.v * L * 0.7);
          up.at(0);
        }
        a = was = up.x;
      }
      this.moves = Math.abs(f - V.stand[0]) + Math.abs(r - V.stand[1]) + Math.abs(a - V.stand[2]) > 2e-5;
      /* The picture shows the road level, without its long waves: they shake the springs, but the wheels would float above the picture or sink into it by some centimetres */
      V.ride(f, r, a, ground ? V.meta.ax.map((a, i) => ends.high[i] + ends.pressed[i] - ground.long(o.at[0] + a) * K.road) : EVEN);
    }
  };
}
