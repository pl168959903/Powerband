/* Where the wheels are that run through the water on the road, for the spray they throw up (render/inputs/wades.js). How deep that water is: kit/standing.js; how the spray looks is up to the engine. */
import * as T from '../../three.js';

const at = new T.Vector3(),
  way = new T.Vector3();
/* Under a car most of it stays in the wheel arch; behind a motorcycle there is only a narrow mudguard.  high: how high a wheel flings it, inner: how much gets out under the car */
const CAR = { high: 0.3, inner: 0.25 },
  BIKE = { high: 0.95, inner: 1 };
/* How far each vehicle has come lately, by the clock of the picture: [time, metres], the newest one last.  KEPT: seconds */
const logs = new WeakMap(),
  KEPT = 2;
function history(V, time) {
  const { speed } = V.mover;
  let log = logs.get(V);
  const last = log?.at(-1);
  if (!last || time < last[0] || time - last[0] > 0.5) logs.set(V, (log = [[time, 0, speed]]));
  else if (time > last[0]) {
    log.push([time, last[1] + ((speed + last[2]) / 2) * (time - last[0]), speed]);
    while (log[0][0] < time - KEPT) log.shift();
  }
  const now = log.at(-1)[1];
  return t => {
    const then = time - t;
    for (let i = log.length - 1; i > 0; i--) {
      const [a, b] = [log[i - 1], log[i]];
      if (a[0] <= then) return now - a[1] - ((b[1] - a[1]) * (then - a[0])) / (b[0] - a[0]);
    }
    return now - log[0][1] + log[0][2] * (log[0][0] - then); // before that it went as fast as at first
  };
}
/* list: vehicles (veh.js), time: seconds, by the clock that the spray is drawn with */
export function wheels(list, time) {
  const o = [];
  for (const V of list) {
    const { mover } = V,
      { half, wheels, between, track } = mover.size;
    if (!mover.there) continue;
    const past = history(V, time);
    if (past(1.6) < 0.5) continue;
    const bike = V.meta.bike,
      kind = bike ? BIKE : CAR,
      wide = bike ? 0.06 : (between[1] - between[0]) / 4;
    way.set(1, 0, 0).transformDirection(mover.place);
    for (const [i, { x, r }] of wheels.entries())
      for (const side of bike ? [0] : [-1, 1]) {
        at.set(x, 0, side * track).applyMatrix4(mover.place);
        o.push({
          at: at.toArray(),
          way: way.toArray(),
          speed: mover.speed,
          past,
          wide,
          behind: r * 0.7,
          high: kind.high,
          left: side > 0 ? kind.inner : 1,
          right: side < 0 ? kind.inner : 1,
          trail: [half[2] * (bike ? 1.3 : 1), half[1] * (bike ? 0.65 : 0.75)],
          cloud: (i ? 1 : 0.4) * (bike ? 1.6 : 1) // the rear wheels stand in the way of what the front ones throw up
        });
      }
  }
  return o;
}
