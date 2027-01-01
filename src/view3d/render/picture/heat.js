/* Hot air bends the view: above a road in the sun, and behind the pipes. It only moves where the picture is looked at. */
import * as T from '../../../../three.js';
import { If, abs, clamp, dot, exp, float, length, max, min, mix, normalize, smoothstep, sqrt, step, uniform, uniformArray, vec2 } from '../../../../three.js';
import { beyond } from '../air/hot.js';
import { Q } from '../quality.js';
import { smooth } from '../tools/math.js';
import { noise } from '../tools/noise.js';
import { see } from './view.js';

/* metres a second: what a standing vehicle shows does not move at all, and from the second figure on all of it does */
const ROLLS = [0.5, 14];

export function heat(view) {
  const { pixel } = view,
    /* road: how strong, how fine, how high the camera is, how far from what the picture is about.  plume: how strong, from: where it leaves the pipes and where it ends, one for each side (all in the picture), size: how wide at both ends, and how far away */
    road = uniform(new T.Vector4()),
    plume = uniform(0),
    from = uniformArray([new T.Vector4(), new T.Vector4()]),
    size = uniform(new T.Vector3()),
    time = uniform(0),
    at = new T.Vector3();
  /* The plume rises at a standstill and is drawn out behind when moving. For a camera right beside the pipe there is none: so large, it would fray the edges of the vehicle */
  function blow({ cam, pipes, warm, speed, inside, calm }, fine) {
    plume.value = 0;
    if (!(warm > 0.05 && pipes.length && !inside && !calm)) return;
    const long = 0.6 + Math.min(0.5, speed * 0.02),
      up = 0.3 / (1 + speed * 0.25),
      ends = [pipes[0], pipes[pipes.length - 1]];
    let far = 0;
    for (const [i, { at: p, way }] of ends.entries()) {
      far = at.copy(p).distanceTo(cam.position);
      at.project(cam);
      if (at.z > 1) return;
      const x = at.x * 0.5 + 0.5,
        y = at.y * 0.5 + 0.5;
      at.copy(p).addScaledVector(way, long);
      at.y += up;
      at.project(cam);
      if (at.z > 1) return;
      from.array[i].set(x, y, at.x * 0.5 + 0.5, at.y * 0.5 + 0.5);
    }
    size.value.set((0.04 / far) * fine, (0.15 / far) * fine, far);
    plume.value = ((0.006 + 0.016 * warm) / far) * fine * smooth(1.6, 3.4, far);
  }
  const boil = (p, w) => noise(p.sub(w.mul(time))).rg.sub(noise(p.mul(1.31).add(vec2(0.37, 0.19)).sub(w.mul(time).mul(1.45))).rg);
  return {
    set(shot) {
      const { cam, tall, calm, speed } = shot,
        fine = tall / 2 / Math.tan((cam.fov * Math.PI) / 360), // how much of the picture one metre takes, one metre away
        on = Q.heat.value;
      time.value = shot.time % 10;
      road.value.set(
        !on || !shot.hot || calm ? 0 : Math.min(0.02, 1.5e-3 * fine) * smooth(...ROLLS, speed),
        26 / fine,
        cam.position.y,
        cam.position.distanceTo(shot.about)
      );
      if (on) blow(shot, fine);
      else plume.value = 0;
    },
    /* where the picture is to be looked at instead of u */
    bend(u) {
      const q = u.toVar(),
        shape = pixel.y.div(pixel.x),
        square = vec2(1, 1).div(vec2(shape, 1)),
        v = vec2(u.x.mul(shape), u.y).toVar();
      If(road.x.add(plume).greaterThan(0), () => {
        const w = view.world(u, see(view.depth, u).r).toVar(),
          far = float(1).div(w.w).toVar(),
          o = vec2(0).toVar();
        /* only the half metre right above the road, and only as strong as the way through it is long. Neither the vehicle nor the road it stands on is ever bent: see beyond() */
        If(road.x.greaterThan(0), () => {
          const y = max(0, w.y.div(w.w)).toVar(),
            way = far.mul(
              clamp(
                float(0.5)
                  .sub(min(road.z, y))
                  .div(max(abs(road.z.sub(y)), 1e-3)),
                0,
                1
              )
            );
          o.addAssign(
            boil(v.mul(road.y).mul(vec2(0.35, 1)), vec2(0.12, 0.42))
              .mul(vec2(0.35, 1))
              .mul(road.x)
              .mul(smoothstep(6, 70, way))
              .mul(beyond(far, road.w))
              .mul(step(see(view.scene, u).a, 0.5))
          );
          If(see(view.scene, u.add(o.mul(square))).a.greaterThan(0.5), () => {
            o.assign(vec2(0));
          });
        });
        If(plume.greaterThan(0).and(far.greaterThan(size.z.sub(0.3))), () => {
          for (const i of [0, 1]) {
            const l = from.element(i),
              a = vec2(l.x.mul(shape), l.y).toVar(),
              b = vec2(l.z.mul(shape), l.w).sub(a).toVar(),
              t = clamp(dot(v.sub(a), b).div(max(dot(b, b), 1e-7)), 0, 1).toVar(),
              e = length(v.sub(a).sub(b.mul(t)))
                .div(mix(size.x, size.y, sqrt(t)))
                .toVar();
            o.addAssign(
              boil(v.mul(0.26).div(size.y), normalize(b.add(1e-5)).mul(1.1))
                .mul(plume)
                .mul(exp(e.mul(e).negate()))
                .mul(t.oneMinus())
                .mul(smoothstep(0, 0.08, t))
            );
          }
        });
        q.addAssign(o.mul(square));
      });
      return q;
    }
  };
}
