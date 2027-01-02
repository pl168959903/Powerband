/* Springs, what stands on them, and the uneven ground below. A door of its own: one file that uses no other, needs no world and does not load the library, so that an app can take it alone (take.mjs, light). */
/* One number that follows another and swings.
   hz: swings a second; good: 1 comes to rest without swinging over, less swings on.  low, high: as far as it can go, and back: how much of its speed it keeps when it strikes there.
   go(dt, to, push): push is an acceleration from outside; hit(v): a blow, which changes the speed at once */
export class Spring {
  constructor(hz, good, { low = -Infinity, high = Infinity, back = 0.1 } = {}) {
    this.k = (hz * 2 * Math.PI) ** 2;
    this.c = 2 * good * Math.sqrt(this.k);
    this.x = this.v = 0;
    Object.assign(this, { low, high, back });
  }
  go(dt, to, push = 0) {
    for (let n = Math.ceil(dt / 0.008), h = dt / n; n--; ) {
      this.v += ((to - this.x) * this.k - this.v * this.c + push) * h;
      this.x += this.v * h;
    }
    if (Math.abs(to - this.x) < 1e-5 && Math.abs(this.v) < 1e-4 && !push) this.at(to);
    if (this.x < this.low || this.x > this.high) {
      this.x = Math.min(this.high, Math.max(this.low, this.x));
      this.v *= -this.back;
    }
    return this.x;
  }
  hit(v) {
    this.v += v;
  }
  /* there at once, and still; not further than it can go */
  at(x) {
    this.x = Math.min(this.high, Math.max(this.low, x));
    this.v = 0;
  }
}
/* Several by name, from a table { name: [hz, good, limits] }: what a figure or a thing is made of is data of the game.  of: the springs; keep(): gives what puts all of them back as they are now, for a picture in between that is not to disturb them */
export function springs(table) {
  const of = Object.fromEntries(Object.entries(table).map(([name, how]) => [name, new Spring(...how)])),
    all = Object.values(of);
  return {
    of,
    keep() {
      const was = all.map(s => [s.x, s.v]);
      return () => all.forEach((s, i) => ([s.x, s.v] = was[i]));
    }
  };
}
/* What stands on springs, each end by itself: a vehicle on its front and its rear, a cart on four wheels, a platform.
   ends: for each { hz, good, low, high, back } (spring.js), in metres of how far it is pressed together, 0 at rest.
   Pressed together it strikes its end at high. At low nothing strikes: the spring is as long as it gets, the wheel hangs in the air for a moment, and the body goes on as it did.
   go(dt, load, road, fresh): load: how far each end would be pressed together by the weight on it alone; road: how high the ground is under each, metres; fresh: at once, without swinging there.
   Gives itself: pressed: how far each end is pressed together; high: how high the body is above its rest there; felt: the acceleration that the body has there, upwards, m/s²: what sits on it or hangs from it gets that as its push, the other way round */
export function stand(ends) {
  const S = ends.map(({ hz, good, low, ...more }) => new Spring(hz, good, more)),
    least = ends.map(e => e.low ?? -Infinity),
    was = ends.map(() => ({ road: 0, up: 0 })), // the ground there, and how fast it went up
    O = {
      springs: S,
      pressed: ends.map(() => 0),
      high: ends.map(() => 0),
      felt: ends.map(() => 0),
      go(dt, load = [], road = [], fresh = false) {
        S.forEach((s, i) => {
          const r = road[i] ?? 0,
            to = Math.max(least[i], load[i] ?? 0),
            q = was[i];
          if (fresh || !(dt > 0)) {
            if (fresh) s.at(to);
            q.up = O.felt[i] = 0;
          } else {
            /* the wheel goes up with the ground at once, the body does not: that presses the spring together */
            const up = (r - q.road) / dt,
              body = q.up - s.v;
            s.hit(up - q.up);
            s.go(dt, to);
            O.felt[i] = (up - s.v - body) / dt;
            q.up = up;
          }
          q.road = r;
          O.pressed[i] = Math.max(least[i], s.x);
          O.high[i] = r - s.x;
        });
        return O;
      }
    };
  return O;
}
/* Ground that is not even, along one line: holes and bumps as a table, and the way a wheel takes over them.
   list: { at, long, high }: a bump as long as that with its middle there, high: metres, below 0 for a hole; flat: how much of it is level, 0 .. 1.   Gives height(x) */
export const road = list => x => {
  let y = 0;
  for (const { at, long, high, flat = 0 } of list) {
    const d = Math.abs(x - at) / (long / 2);
    if (d < 1) y += high * (d <= flat ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (d - flat)) / (1 - flat)));
  }
  return y;
};
/* how high the middle of a wheel of radius r goes above its place on even ground: it does not fit into a hole that is shorter than itself, and it is lifted before it is over a bump */
export const wheel = (height, r, steps = 8) => x => {
  let y = -Infinity;
  for (let i = -steps; i <= steps; i++) {
    const u = (i / steps) * r;
    y = Math.max(y, height(x + u) + Math.sqrt(r * r - u * u) - r);
  }
  return y;
};
