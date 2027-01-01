/* Streaks of what moves while the shutter is open: half of a sixtieth of a second, however long the picture took. The road and all that stands on it slide past the vehicle, the camera moves, and the wheels turn. */
import * as T from '../../../../three.js';
import { If, abs, clamp, cos, dot, float, length, min, select, sin, uniform, vec2, vec3 } from '../../../../three.js';
import { Q } from '../quality.js';
import { mix } from '../tools/math.js';

/* OPEN: how much of the time the shutter is open, SHUTTER: seconds between two pictures of a camera. LONGEST: a streak, as a share of the picture */
const OPEN = 0.5,
  SHUTTER = 1 / 60,
  LONGEST = 0.22;

export function streaks(view) {
  const { now, place, pixel } = view,
    /* before: where the camera stood when the shutter opened. road: how far the vehicle has come since, metres along x, y and z. longest: pixels. turn: how far the wheels have turned since.
       wheels: where the front one is and how large, then the rear one. between: how far to the side they begin and end */
    before = uniform(new T.Matrix4()),
    road = uniform(new T.Vector3()),
    longest = uniform(80),
    turn = uniform(0),
    wheels = uniform(new T.Vector4()),
    between = uniform(new T.Vector2());
  return {
    set({ now, was, first, dt, speed, way, vehicle: v, width, height }) {
      const on = Q.streaks.value,
        open = on ? (OPEN * Math.min(SHUTTER, dt)) / dt : 0,
        m = before.value.elements;
      for (let i = 0; i < 16; i++) m[i] = mix(now.elements[i], was.elements[i], open);
      road.value.copy(way).multiplyScalar(first ? 0 : dt * open);
      turn.value = on ? speed * (v.wheels[0].r || 0.33) ** -1 * OPEN * SHUTTER : 0;
      wheels.value.set(v.wheels[0].x, v.wheels[0].r, v.wheels[1].x, v.wheels[1].r);
      between.value.set(...v.between);
      longest.value = Math.min(width, height) * LONGEST;
    },
    /* For the point p (view.look). way: how far it goes in the picture. long: that in pixels. turns: it is on a wheel. around: called where that is so, gives where the point is at the time k of the turn, -.5 to .5 */
    at(p) {
      const { q, at, behind } = p,
        middle = vec2(0).toVar(),
        spins = float(0).toVar();
      If(behind.lessThan(0.5).and(turn.greaterThan(0.02)), () => {
        const side = abs(at.z);
        If(side.greaterThan(between.x).and(side.lessThan(between.y)), () => {
          const on = (x, r) => length(at.xy.sub(vec2(x, r))).lessThan(r.mul(1.01)),
            it = (x, r) => () => {
              middle.assign(vec2(x, r));
              spins.assign(1);
            };
          If(on(wheels.x, wheels.y), it(wheels.x, wheels.y)).ElseIf(on(wheels.z, wheels.w), it(wheels.z, wheels.w));
        });
      });
      const way = q.sub(place(before, at.add(road.mul(behind)))).toVar(),
        long = length(way.div(pixel)).toVar();
      way.mulAssign(select(long.greaterThan(1), min(1, longest.div(long)), float(0)));
      /* A wheel turns, and goes along with the vehicle. go: that way in metres, as far as it lies in the plane of the wheel; seen edge on, all of it is left to the picture */
      const around = () => {
        const r = at.xy.sub(middle).toVar(),
          ex = place(now, at.add(vec3(0.1, 0, 0)))
            .sub(q)
            .toVar(),
          ey = place(now, at.add(vec3(0, 0.1, 0)))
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
          return place(now, vec3(to, at.z)).sub(way.mul(k));
        };
      };
      return { way, long, turns: spins.greaterThan(0.5), around };
    },
    /* no point outside of the picture */
    inside: q => clamp(q, pixel, pixel.oneMinus())
  };
}
