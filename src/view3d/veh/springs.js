/* How a vehicle stands on its springs */
import { clamp } from '../../util.js';

export function springs({ body, M0, R, hub, arms }) {
  /* The springs. front, rear: how far each end is pressed together, in metres, lift: how far the front wheel is off the road, in radians. The front wheel moves along the fork (meta.frontArm, a point and the way up; straight up without it), the rear one round the pivot of the swing arm (meta.rearArm). The rear wheel stays where it is, the front one on the road, and the body goes where that leaves it */
  const set = [0, 0, 0],
    F0 = M0.frontArm?.[0],
    P0 = M0.rearArm?.[0],
    fork = F0 ? [F0[3], F0[4]].map(v => v / Math.hypot(F0[3], F0[4])) : [0, 1],
    [x0, x1] = M0.ax,
    [y0, y1] = [R[0], R[1] ?? R[0]];
  /* ground: how high the road is under the front and the rear wheel, metres: the wheels go up and down with it, and the body only as far as the springs let it */
  function ride(front, rear, lift, ground = [0, 0]) {
    set[0] = front;
    set[1] = rear;
    set[2] = lift;
    let turn = 0,
      X = x1,
      Y = y1 + rear;
    if (P0) {
      const a = x1 - P0[0],
        b = y1 - P0[1],
        l = Math.hypot(a, b),
        g = Math.PI - Math.asin(clamp((b + rear) / l, -1, 1));
      turn = g - Math.PI + Math.asin(b / l);
      X = P0[0] + Math.cos(g) * l;
    }
    const fx = x0 + front * fork[0],
      fy = y0 + front * fork[1],
      dx = fx - X,
      dy = fy - Y,
      a = Math.asin((y0 - y1) / Math.hypot(dx, dy)) - Math.atan2(dy, dx) + lift,
      c = Math.cos(a),
      s = Math.sin(a),
      px = x1 - (c * X - s * Y),
      py = y1 - (s * X + c * Y),
      /* all of it is turned and lifted by what lies under the wheels, round the middle of the rear one */
      tilt = Math.asin(clamp((ground[0] - ground[1]) / (x0 - x1), -1, 1)),
      c1 = Math.cos(tilt),
      s1 = Math.sin(tilt),
      place = (g, x, y) => g.position.set(x1 + c1 * (x - x1) - s1 * (y - y1), y1 + ground[1] + s1 * (x - x1) + c1 * (y - y1), 0),
      put = (g, r, x, y) => {
        g.rotation.z = r + tilt;
        place(g, x, y);
      };
    put(body, a, px, py);
    place(hub[0], px + c * fx - s * fy, py + s * fx + c * fy);
    place(hub[1], x1, y1);
    if (arms) {
      put(arms[0], a, px + (c * fork[0] - s * fork[1]) * front, py + (s * fork[0] + c * fork[1]) * front);
      if (P0) {
        const C = Math.cos(a + turn),
          S = Math.sin(a + turn);
        put(arms[1], a + turn, px + c * P0[0] - s * P0[1] - (C * P0[0] - S * P0[1]), py + s * P0[0] + c * P0[1] - (S * P0[0] + C * P0[1]));
      } else put(arms[1], a, px, py + rear);
    }
  }

  return { set, ride };
}
