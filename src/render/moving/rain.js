/* What is in the air when it rains: falling drops, and their splashes on the road. Two entries for drops.js; what wheels and feet throw up is in spray.js, the wet road itself is a part of its surface (matter/wet.js).
   Drops and splashes keep their place on the road while the camera goes through them */
import { clamp, floor, fract, length, mix, mod, sin, smoothstep, step, vec2, vec3, vec4 } from '../../../three.js';
import { Origin } from '../inputs/origin.js';
import { noise } from '../tools/noise.js';
import { AGAIN, along, flat, streak, upright } from './drops.js';

const within = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

/* Falling. They fill a box around a point in front of the camera; its length goes into the metres after which the world comes again.  WIND: metres a second, across the road.  THIN: metres, half as wide as a drop */
const BOX = [24, 10, 18],
  LOW = 3.4,
  WIND = 1.35,
  THIN = 0.0026;
const falling = {
  count: 2600,
  much: () => 1,
  put({ seed, clock, past, ahead, open, outside, rained }) {
    const box = vec3(...BOX),
      mid = vec3(ahead.x, ahead.y.add(1).max(LOW), ahead.z).toVar(),
      fall = floor(seed.w.mul(10))
        .add(28)
        .mul(BOX[1] / AGAIN)
        .toVar(), // the box is gone through a whole number of times until the clock begins anew
      p = mod(
        vec3(seed.x.mul(BOX[0]), seed.y.mul(BOX[1]).sub(fall.mul(clock)), seed.z.mul(BOX[2]).add(clock.mul(WIND)))
          .sub(Origin.at)
          .sub(mid)
          .add(box.mul(0.5)),
        box
      )
        .sub(box.mul(0.5))
        .add(mid)
        .toVar(),
      { clip, near, thin } = streak(p, vec3(0, fall.negate(), WIND).sub(past).mul(open), THIN),
      edge = length(p.sub(mid).div(box.mul(0.5)).xz);
    return {
      at: p,
      clip,
      near,
      cover: thin
        .mul(0.8)
        .add(0.2)
        .mul(smoothstep(0.8, 1.7, near))
        .mul(smoothstep(1, 0.7, edge))
        .mul(step(0.05, p.y))
        .mul(outside(p))
        .mul(rained(p))
    };
  },
  look: ({ corner }) =>
    smoothstep(1, 0.2, corner.x.abs())
      .mul(smoothstep(1, 0.6, corner.y.abs()))
      .mul(0.32),
  light: 1.15,
  hides: 0.22,
  sky: 0.22,
  turns: 1,
  soft: 0
};

/* Where a drop hits the road: half of them leave a ring in the water, half a small crown. On a road that rushes past they are not seen.  LIFE: seconds.  FIELD: metres of road on which they fall, along and across, and where that begins */
const LIFE = 0.2,
  FIELD = [15, 15.4, -10];
const splashes = {
  count: 900,
  much: ({ speed, rides }) => (rides ? 1 - within(speed, 3, 14) : 1),
  put({ seed, clock, ahead, much, outside, rained }) {
    const t = clock.div(LIFE).add(seed.w).toVar(),
      k = floor(t).toVar(),
      old = fract(t).toVar(),
      /* each time at another spot */
      x = mod(
        fract(seed.x.add(k.mul(0.381966)))
          .mul(FIELD[0])
          .sub(Origin.at.x)
          .sub(ahead.x)
          .add(FIELD[0] / 2),
        FIELD[0]
      )
        .sub(FIELD[0] / 2)
        .add(ahead.x),
      z = fract(seed.y.add(k.mul(0.7548777)))
        .mul(FIELD[1])
        .add(FIELD[2]),
      p = vec3(x, 0.006, z).toVar(),
      ring = step(0.5, seed.z).toVar(),
      r = mix(0.012, 0.045, old).mul(ring.mul(0.5).add(0.5)).mul(seed.z.mul(0.6).add(0.7)).toVar(),
      lies = flat(p, r),
      stands = upright(p.add(vec3(0, r.mul(0.55), 0)), r.mul(0.8), r.mul(0.55)),
      clip = mix(stands, lies, ring).toVar();
    return {
      at: p.add(vec3(0, 0.05, 0)),
      clip,
      cover: old
        .oneMinus()
        .mul(much)
        .mul(smoothstep(0.6, 1.4, clip.w))
        .mul(smoothstep(15, 6, clip.w))
        .mul(outside(p))
        .mul(rained(p)),
      keep: vec4(old, ring, 0, 0)
    };
  },
  look({ corner, keep }) {
    const r = length(corner).toVar(),
      ring = smoothstep(0.22, 0.04, r.sub(0.76).abs()),
      wall = smoothstep(0.45, 0.1, r.sub(0.62).abs()).mul(smoothstep(-0.5, 0.2, corner.y)),
      drop = smoothstep(0.3, 0, length(corner.sub(vec2(0, keep.x.mul(1.4).sub(0.6))))).mul(0.8);
    return mix(wall.add(drop), ring, keep.y).mul(0.3);
  },
  light: 1.2,
  hides: 0.25,
  sky: 0.35,
  turns: 1,
  soft: 0
};

export const RAIN = [falling, splashes];
