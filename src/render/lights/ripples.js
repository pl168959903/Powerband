/* Light that water throws up at what stands in it or beside it: the sun, mirrored by a thousand small waves, which bundle it into a moving net of bright lines on piers, walls and the sides of ships.
   three.js has an example of such a net below a glass (webgpu_caustics): a picture of its relief is looked up where the bent ray ends. Here nobody knows the relief so finely; but where two patterns that move across each other are equal there are lines too, which open, close and join as the true ones do. */
import { If, abs, exp, max, mix, pow, smoothstep, step, vec2, vec3 } from '../../../three.js';
import { Clock } from '../inputs/clock.js';
import { Sky } from '../inputs/sky.js';
import { Water } from '../inputs/water.js';
import { Origin, lap, world } from '../inputs/origin.js';
import { Q } from '../quality.js';
import { sunPastWorld } from '../shadows/world.js';
import { noise } from '../tools/noise.js';
import { lamp } from './lamp.js';

/* THIN: how thin the lines are, close to the water and as far up as it goes.  MUCH: how much brighter than an even light the lines are.  BACK: water throws the more light back the lower the sun stands. AROUND: so much of it also arrives at what does not face that way */
const THIN = [4.5, 1.8],
  MUCH = 3,
  BACK = s => pow(s.oneMinus(), 5).mul(0.98).add(0.02),
  AROUND = 0.4;
const { x: LEVEL, y: STRONG, z: REACH, w: WIDE } = Water.net;
export const ripples = lamp('Ripples', ({ P, N, seen, vehicle, diffuse }) => {
  if (vehicle) return;
  const W = world(P).toVar(),
    up = W.y.sub(LEVEL).toVar();
  If(STRONG.mul(Q.ripples).greaterThan(0).and(up.greaterThan(0)).and(up.lessThan(REACH)), () => {
    /* the spot on the water that the light comes from; lines of a net as wide as WIDE metres */
    const sun = Sky.sun,
      back = up.div(max(sun.y, 0.12)).toVar(),
      from = vec3(W.x.add(sun.x.mul(back)), LEVEL.add(0.1), W.z.add(sun.z.mul(back))).toVar(),
      q = from.xz.div(WIDE).toVar(),
      t = Clock.now.mul(0.05),
      a = noise(q.mul(0.13).add(vec2(t, t.mul(0.4)))).g,
      b = noise(q.yx.mul(0.17).sub(vec2(t.mul(0.7), t))).b,
      high = up.div(REACH).toVar(),
      along = lap(from.x).toVar(),
      there = step(Water.along.x, along).mul(step(along, Water.along.y)).mul(step(Water.along.z, from.z)).mul(step(from.z, Water.along.w)),
      net = pow(
        max(
          0,
          abs(a.sub(b))
            .mul(mix(THIN[0], THIN[1], high))
            .oneMinus()
        ),
        3
      ).mul(MUCH),
      faces = max(0, N.x.mul(sun.x).sub(N.y.mul(sun.y)).add(N.z.mul(sun.z)))
        .mul(1 - AROUND)
        .add(AROUND)
        .mul(smoothstep(0.9, 0.3, N.y));
    diffuse(
      Sky.sunlight
        .mul(BACK(sun.y))
        .mul(
          net
            .mul(faces)
            .mul(exp(high.mul(-2.5)))
            .mul(smoothstep(1, 0.7, high))
        )
        .mul(STRONG)
        .mul(there)
        .mul(sunPastWorld(from.sub(Origin.at)))
        .mul(seen)
    );
  });
});
