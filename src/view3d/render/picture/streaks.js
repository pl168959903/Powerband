/* Streaks of what moves while the shutter is open: half of a sixtieth of a second, however long the picture took. The road and all that stands on it slide past, movers go their way, the camera moves, and wheels turn. */
import * as T from '../../../../three.js';
import { If, abs, clamp, cos, dot, float, int, length, max, min, select, sin, uniform, vec2, vec3 } from '../../../../three.js';
import { Movers, each, mover } from '../inputs/movers.js';
import { Q } from '../quality.js';
import { mix } from '../tools/math.js';

/* OPEN: how much of the time the shutter is open, SHUTTER: seconds between two pictures of a camera. LONGEST: a streak, as a share of the picture. ROOM: so much further than its size a mover may reach, metres */
const OPEN = 0.5,
  SHUTTER = 1 / 60,
  LONGEST = 0.22,
  ROOM = 0.15;

export function streaks(view) {
  const { now, place, pixel } = view,
    /* before: where the camera stood when the shutter opened. road: how far the origin has come since (inputs/origin.js), metres along x, y and z. open: how much of the way from the picture before that is. longest: pixels. spin: seconds that wheels turn for */
    before = uniform(new T.Matrix4()),
    road = uniform(new T.Vector3()),
    longest = uniform(80),
    part = uniform(0),
    spin = uniform(0);
  return {
    set({ now, was, first, dt, moved, width, height }) {
      const on = Q.streaks.value,
        open = on ? (OPEN * Math.min(SHUTTER, dt)) / dt : 0,
        m = before.value.elements;
      for (let i = 0; i < 16; i++) m[i] = mix(now.elements[i], was.elements[i], open);
      road.value.copy(moved).multiplyScalar(first ? 0 : open);
      part.value = first ? 0 : open;
      spin.value = on ? OPEN * SHUTTER : 0;
      longest.value = Math.min(width, height) * LONGEST;
    },
    /* For the point p (view.look). way: how far it goes in the picture. long: that in pixels. turns: it is on a wheel. around: called where that is so, gives where the point is at the time k of the turn, -.5 to .5 */
    at(p) {
      const { q, at, behind } = p,
        middle = vec2(0).toVar(),
        spins = float(0).toVar(),
        /* which mover the point is on, and where there.  shift: how far that has come in the picture */
        who = int(0).toVar(),
        m = mover(who),
        here = vec3(0).toVar(),
        shift = road.toVar(),
        turn = float(0).toVar();
      If(behind.lessThan(0.5), () => {
        If(Movers.count.greaterThan(1), () => {
          each((one, i) => {
            const d = one.to(at).abs().sub(one.half.xyz).toVar();
            If(max(d.x, max(d.y, d.z)).lessThan(ROOM), () => {
              who.assign(i);
            });
          });
        });
        here.assign(m.to(at));
        shift.assign(m.moved(here).mul(part));
        turn.assign(m.speed.div(m.wheels.y).mul(spin));
      });
      If(turn.greaterThan(0.02), () => {
        const side = abs(here.z),
          { wheels, between } = m;
        If(side.greaterThan(between.x).and(side.lessThan(between.y)), () => {
          const on = (x, r) => length(here.xy.sub(vec2(x, r))).lessThan(r.mul(1.01)),
            it = (x, r) => () => {
              middle.assign(vec2(x, r));
              spins.assign(1);
            };
          If(on(wheels.x, wheels.y), it(wheels.x, wheels.y)).ElseIf(on(wheels.z, wheels.w), it(wheels.z, wheels.w));
        });
      });
      const way = q.sub(place(before, at.add(shift))).toVar(),
        long = length(way.div(pixel)).toVar();
      way.mulAssign(select(long.greaterThan(1), min(1, longest.div(long)), float(0)));
      /* A wheel turns, and goes along with the vehicle. go: that way in metres, as far as it lies in the plane of the wheel; seen edge on, all of it is left to the picture */
      const around = () => {
        const r = here.xy.sub(middle).toVar(),
          ex = place(now, at.add(m.back(vec3(0.1, 0, 0))))
            .sub(q)
            .toVar(),
          ey = place(now, at.add(m.back(vec3(0, 0.1, 0))))
            .sub(q)
            .toVar(),
          go = vec2(0).toVar(),
          det = ex.x.mul(ey.y).sub(ex.y.mul(ey.x)).toVar();
        If(abs(det).greaterThan(dot(ey, ey).mul(0.12)), () => {
          go.assign(
            vec2(way.x.mul(ey.y).sub(way.y.mul(ey.x)), ex.x.mul(way.y).sub(ex.y.mul(way.x)))
              .div(det)
              .mul(0.1)
          );
          way.assign(vec2(0));
        });
        return k => {
          const a = turn.mul(k).toVar(),
            s = sin(a).toVar(),
            c = cos(a).toVar(),
            e = r.sub(go.mul(k)).toVar(),
            to = middle.add(vec2(c.mul(e.x).sub(s.mul(e.y)), s.mul(e.x).add(c.mul(e.y))));
          return place(now, m.from(vec3(to, here.z))).sub(way.mul(k));
        };
      };
      return { way, long, turns: spins.greaterThan(0.5), around };
    },
    /* no point outside of the picture */
    inside: q => clamp(q, pixel, pixel.oneMinus())
  };
}
