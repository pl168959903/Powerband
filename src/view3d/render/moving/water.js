/* The surface of water, the sea as well as a puddle. One function says how it is tilted at a spot (heave): the waves of the wind, the waves behind ships, and the rings that raindrops make. What is seen in it follows from that.
   Waves of the wind are read from the noise, as slopes: three sizes of them, each on its way with the speed that belongs to its length. three.js has a true ocean (webgpu_ocean), but that one is worked out by compute shaders, which WebGL 2 does not have. */
import {
  Fn,
  If,
  Loop,
  abs,
  cos,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  mod,
  normalize,
  pow,
  reflect,
  select,
  sin,
  smoothstep,
  sqrt,
  vec2,
  vec3
} from '../../../../three.js';
import { Air } from '../inputs/air.js';
import { Clock } from '../inputs/clock.js';
import { Sky } from '../inputs/sky.js';
import { PERIOD, shorter, world } from '../inputs/origin.js';
import { skyAt } from '../lights/dome.js';
import { Q } from '../quality.js';
import { sunPastWorld } from '../shadows/world.js';
import { chance, sq } from '../tools/nodes.js';
import { noise } from '../tools/noise.js';

/* The rings of raindrops, as slopes, at w: metres along the road and across.  The water is divided into squares of CELL metres, in two layers that lie over each other; in every square a drop falls every LIFE seconds, each time somewhere else, and its ring runs outwards, FAST metres a second. THIN: how wide a ring is, STEEP: how steep at first */
const CELL = 0.2,
  LIFE = 0.55,
  FAST = 0.15,
  THIN = 0.011,
  STEEP = 0.3;
export const rings = Fn(
  ([w]) => {
    const s = vec2(0).toVar();
    Loop(2, ({ i }) => {
      const layer = float(i),
        q = w.div(CELL).add(layer.mul(0.5)).toVar(),
        cell = mod(floor(q), 251).add(layer.mul(17)).toVar(),
        time = Clock.now.div(LIFE).add(chance(cell)).toVar(),
        age = fract(time).toVar(),
        turn = mod(floor(time), 97).toVar(),
        /* from where this drop fell */
        d = fract(q)
          .sub(0.5)
          .sub(
            vec2(chance(cell.add(turn.mul(0.37))), chance(cell.yx.add(turn.mul(0.73))))
              .sub(0.5)
              .mul(0.4)
          )
          .mul(CELL)
          .toVar(),
        far = length(d).toVar(),
        x = far
          .sub(age.mul(LIFE * FAST))
          .div(THIN)
          .toVar();
      s.addAssign(
        d
          .div(max(far, 1e-4))
          .mul(sin(x.mul(1.8)))
          .mul(exp(x.mul(x).mul(-0.5)))
          .mul(sq(age.oneMinus()))
          .mul(STEEP)
      );
    });
    return s;
  },
  { w: 'vec2', return: 'vec2' }
);

/* The waves that a ship leaves behind (after Kelvin): those that stand still as seen from the ship. They fill a wedge that is as narrow for a tanker as for a duck, WEDGE to the side for one back. At every spot in it two waves cross: one runs along behind the ship, the other one away to the side.
   u: metres behind the bow, z: to the side, ship: how long it is.  PULL: the earth's, metres per second squared, over the speed squared gives the length of the waves.  Gives the slope, along u and z, and z: how high the wave to the side stands, -1 .. 1, where it may break */
const WEDGE = 1 / Math.sqrt(8),
  PULL = 9.81;
const kelvin = Fn(
  ([u, z, ship, speed]) => {
    const o = vec3(0).toVar(),
      side = max(abs(z), ship.mul(0.01)).toVar(),
      root = u.mul(u).sub(side.mul(side).mul(8)).toVar();
    If(root.greaterThan(0), () => {
      const r = sqrt(root).toVar(),
        /* the tangents of the two directions */
        across = side.mul(-2).div(u.add(r)).toVar(),
        away = u.add(r).div(side).mul(-0.25).toVar(),
        wave = t =>
          cos(
            float(PULL)
              .div(speed.mul(speed))
              .mul(u.add(side.mul(t)))
              .mul(sqrt(t.mul(t).add(1)))
          ),
        weak = inv => inv.add(1).sqrt().reciprocal(),
        edge = smoothstep(0, 0.12, r.div(u)).toVar(), // where the two become one, at the edge of the wedge
        calm = weak(u.div(ship)).mul(edge).toVar(),
        high = wave(away).toVar(),
        a = wave(across).mul(0.06).mul(calm),
        b = high
          .mul(0.17)
          .mul(calm)
          .mul(smoothstep(7, 1.5, away.mul(away))), // very short ones die soon
        lean = (t, much) =>
          vec2(1, t)
            .div(sqrt(t.mul(t).add(1)))
            .mul(much);
      o.assign(vec3(lean(across, a).add(lean(away, b)), high.mul(calm).mul(smoothstep(0.75, 0.1, r.div(u)))));
      o.y.mulAssign(select(z.lessThan(0), float(-1), float(1)));
    });
    return o;
  },
  { u: 'float', z: 'float', ship: 'float', speed: 'float', return: 'vec3' }
);
/* All the ships of a place: [x, z, turn, long], as many() sets them up and lets them go (sail, matter/index.js).  Gives { slope, foam }: behind the screw the water is churned up, white at first; along the hull and where the steepest waves break it is white as well.  BACK: so many lengths of the ship behind it there is nothing left */
const BACK = 7;
function wakes(W, { list, speed }, rough) {
  const at = vec3(-1, 0, 1).toVar(),
    way = vec2(1, 0).toVar(),
    slope = vec2(0).toVar(),
    foam = float(0).toVar();
  for (const [x, z, turn, long] of list) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      dx = shorter(W.x.sub(x).sub(Clock.now.mul(speed * c))).toVar(),
      dz = W.z.sub(z),
      u = dx
        .mul(-c)
        .add(dz.mul(s))
        .add(long / 2)
        .toVar(),
      v = dx.mul(s).add(dz.mul(c)).toVar();
    If(
      u
        .greaterThan(0)
        .and(u.lessThan(long * BACK))
        .and(abs(v).lessThan(u.mul(WEDGE).add(long * 0.1))),
      () => {
        at.assign(vec3(u, v, long));
        way.assign(vec2(-c, s));
      }
    );
  }
  If(at.x.greaterThan(0), () => {
    const { x: u, y: v, z: long } = at,
      on = u.div(long).toVar(),
      side = abs(v).div(long).toVar(),
      end = smoothstep(BACK, BACK * 0.5, on).toVar(),
      k = kelvin(u, v, long, float(speed)).toVar();
    slope.assign(way.mul(k.x).add(vec2(way.y.negate(), way.x).mul(k.y)).mul(end));
    const churned = smoothstep(on.mul(0.018).add(0.085), 0.02, side)
        .mul(smoothstep(0.9, 1.05, on))
        .mul(exp(on.sub(1).mul(-0.75))),
      hull = smoothstep(0.03, 0, abs(side.sub(min(on.mul(0.3), 0.095)))).mul(smoothstep(1.3, 0.1, on)),
      broken = smoothstep(0.25, 0.7, k.z).mul(exp(on.mul(-0.8)));
    foam.assign(churned.mul(rough.mul(1.1).add(0.3)).add(hull.mul(rough).mul(0.9)).add(broken.mul(rough).mul(0.8)).mul(end));
  });
  return { slope, foam };
}

/* How the surface is tilted at W, in the world.  far: metres from the eye.  wind: how high the waves of the wind go, 1: a fresh day at sea.  short: how many times shorter than there they are, a whole number: they have to fit into PERIOD (inputs/origin.js).  ships: see wakes()
   Gives slope, rough: what is too small to be seen as waves, foam: 0 .. 1, and the noise it came from, wide, big, mid, small */
export function heave(W, far, { wind = 1, short = 1, ships } = {}) {
  /* k / PERIOD and a: along x and z towards where they go, j / PERIOD and b: along the crests, longer across the wind than along it. The squares of the noise are pushed about (warp), or one would see them side by side from above */
  const t = Clock.now,
    { x, z } = W,
    wide = noise(
      vec2(
        x
          .mul(2 / PERIOD)
          .add(z.mul(0.0011))
          .add(t.mul(0.0004)),
        z.mul(0.0006).sub(x.mul(1 / PERIOD))
      )
    ).toVar(),
    warp = noise(vec2(x.mul(4 / PERIOD).sub(z.mul(0.0017)), z.mul(0.0014).add(x.mul(3 / PERIOD))))
      .gb.sub(0.5)
      .toVar(),
    at = (k, a, j, b, u, v, push) =>
      noise(
        vec2(
          x
            .mul((k * short) / PERIOD)
            .add(z.mul(a * short))
            .add(t.mul(u * Math.sqrt(short))),
          z
            .mul(b * short)
            .sub(x.mul((j * short) / PERIOD))
            .add(t.mul(v * Math.sqrt(short)))
        ).add(warp.mul(push))
      ).toVar(),
    big = at(21, 0.0094, 20, 0.005, -0.065, 0.005, 0.7),
    mid = at(69, 0.0172, 40, 0.0178, -0.1, -0.011, 1),
    small = at(205, 0.0215, 41, 0.0435, -0.157, 0.016, 1.5),
    /* one size of them: towards (c, s), a: how steep along, b: how steep across */
    size = (q, c, s, a, b) => {
      const u = q.g.sub(0.5).mul(a),
        v = q.b.sub(0.5).mul(b);
      return vec2(u.mul(c).sub(v.mul(s)), u.mul(s).add(v.mul(c)));
    },
    gust = wide.g.mul(1.1).add(0.38).mul(wind).toVar(),
    close = smoothstep(1500 / short, 250 / short, far).toVar();
  const slope = size(big, 0.6, 0.8, 0.13, 0.07)
      .add(size(mid, 0.8, 0.6, 0.21, 0.12))
      .add(size(small, 0.954, 0.3, 0.28, 0.22).mul(close))
      .mul(gust)
      .toVar(),
    rough = mix(0.04, 0.125, smoothstep(80 / short, 1500 / short, far))
      .mul(gust.mul(0.5).add(0.55))
      .add(Air.wet.mul(0.03)) // rain
      .toVar(),
    foam = smoothstep(0.7, 0.86, mid.g.mul(0.55).add(small.b.mul(0.45)).add(wide.g.sub(0.5).mul(0.25)))
      .mul(close)
      .mul(0.38 * wind)
      .toVar();
  if (ships) {
    const behind = wakes(W, ships, mid.b.mul(0.5).add(small.g.mul(0.6)));
    slope.addAssign(behind.slope.mul(smoothstep(1500, 500, far)));
    foam.assign(max(foam, behind.foam));
  }
  return { slope, rough, foam, wide, big, mid, small, close };
}

/* What a wide water looks like at P (W: in the world, inputs/origin.js), seen from V (far metres away): the sky in it, its own colour from below, foam, and the sun on all those slopes.  Seen flatter than its waves are steep it mirrors the sky from higher up, and that is why the sea is darker than the sky at the horizon.
   depth: the colour that comes back from below.  shaded: what stands along the road keeps the sun from it.  For the rest see heave().  Gives the light that comes from it, to be changed by the place (the lights of a coast), and all that heave() gives */
export function wideWater({ P, W, V, far }, { depth, shaded, ...o }) {
  const h = heave(W, far, o),
    { slope, rough, foam } = h,
    N = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar(),
    nv = max(dot(N, V), 0).add(rough.mul(0.9)).toVar(),
    thrown = pow(max(0, nv.oneMinus()), 5).mul(0.98).add(0.02).toVar(),
    M = reflect(V.negate(), N).toVar(),
    sun = float(1).toVar();
  M.y.assign(abs(M.y).add(rough.mul(1.3)));
  if (shaded)
    If(Sky.sunlight.r.greaterThan(0), () => {
      sun.assign(mix(1, sunPastWorld(P), smoothstep(480, 330, abs(P.x))));
    });
  const light = Sky.above.add(Sky.sunlight.mul(max(Sky.sun.y, 0)).mul(sun)).toVar(),
    c = skyAt(normalize(M))
      .mul(thrown)
      .add(depth.mul(light).mul(h.big.b.mul(0.5).add(0.75)))
      .toVar();
  c.assign(mix(c, light.mul(0.42), foam.min(1)));
  /* the sun, or the moon (after Cox and Munk): a glittering road towards it */
  {
    const H = normalize(Sky.sun.add(V)).toVar(),
      q = H.xz.div(max(H.y, 0.05)).negate().sub(slope).toVar(),
      w = sq(rough).mul(1.1).add(0.0016).toVar(),
      p = exp(dot(q, q).div(w.mul(2)).negate()).div(w.mul(6.2832)),
      f = pow(max(0, dot(V, H)).oneMinus(), 5)
        .mul(0.98)
        .add(0.02),
      spark = mix(
        1,
        smoothstep(0.3, 0.85, h.mid.r.add(h.small.r.mul(0.8)))
          .mul(2.6)
          .add(0.15),
        smoothstep(1700, 300, far)
      );
    c.addAssign(Sky.sunlight.mul(sun).mul(p.mul(f).div(nv.add(0.05).mul(4)).mul(spark).min(9)));
  }
  return { ...h, light: c };
}

/* How a puddle is tilted at P: rain falls into it.  much: 0 a wet film .. 1 a puddle.  Only close by, further on the rings are smaller than a point of the picture */
const NEAR = [6, 16];
export const puddle = (P, far, much) => {
  const s = vec2(0).toVar(),
    k = much
      .mul(smoothstep(NEAR[1], NEAR[0], far))
      .mul(Q.rings)
      .toVar();
  If(k.greaterThan(0.02), () => {
    s.assign(rings(world(P).xz).mul(k));
  });
  return s;
};
