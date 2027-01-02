/* Water that is thrown up by what runs through it (inputs/wades.js). Four entries for drops.js, as RAIN is:
     sheets   pressed out to both sides, low and fast, as ragged sheets that tear into drops
     beads    single drops out of these sheets
     flung    taken along by what rolls, and flung off behind it
     clouds   the finest of it: hangs in the air where it was thrown up, spreads and thins out while what threw it up is long gone
   Each bit of water begins at one spot of the ground, at one moment, and flies from there: so how much there is follows from how deep the water stands at that very spot (deep), and behind a puddle hangs a cloud while a mere film gives little. Measured on a wet test road: single clouds behind the puddles, which stay there and grow two to three times as wide as the vehicle; the whole of them 13 m long at 60 km/h and 22 m at 100 (arXiv 2305.16129, 2108.10800).
   It is slowed down by the air, the finer the sooner: what flies with the speed v gets no further than v * SLOW */
import { exp, float, floor, fract, length, max, min, mix, normalize, sin, smoothstep, sqrt, step, vec2, vec3, vec4 } from '../../../three.js';
import { world } from '../inputs/origin.js';
import { Wades } from '../inputs/wades.js';
import { noise } from '../tools/noise.js';
import { AGAIN, along, streak } from './drops.js';

const G = 9.8;
/* how far something has come after t seconds that set out with 1 m/s */
const gone = (t, slow) => exp(t.div(slow).negate()).oneMinus().mul(slow),
  left = (t, slow) => exp(t.div(slow).negate());
/* where and when a bit of water set out.  last: seconds that it is seen, goes into AGAIN a whole number of times.  aside(k): metres to the right of the middle
   speed: how fast that went which threw it up.  u: 0 .. 1 of its time, t: seconds, k: three figures by chance, other ones each time, from: the spot, deep: how much water stood there */
function born({ seed, clock, its }, last, deep, aside) {
  if (Math.abs(AGAIN / last - Math.round(AGAIN / last)) > 1e-6) throw Error(`${last} s`);
  const turn = clock.div(last).add(seed.x).toVar(),
    u = fract(turn).toVar(),
    n = floor(turn).toVar(),
    t = u.mul(last).toVar(),
    k = fract(vec3(0.618034, 0.754878, 0.56984).mul(n).add(seed.yzw)).toVar(),
    from = its.at
      .sub(its.way.mul(its.came(t)))
      .add(its.side.mul(aside(k)))
      .toVar();
  return { u, t, k, from, speed: its.went(t).toVar(), deep: float(deep(world(from).xz.toVar())).clamp(0, 1).toVar() };
}
/* to which side: -1, 1, and how much gets out there */
const sides = (k, its) => {
  const s = step(0.5, k).mul(2).sub(1).toVar();
  return [s, mix(its.left, its.right, s.mul(0.5).add(0.5))];
};
const roofed = (rained, p) => rained(p).mul(0.7).add(0.3);

/* PRESSED: how fast it is pressed out, in parts of the speed of what does it: aside, up, ahead, each from .. to.  The deeper the water, the more of it */
const PRESSED = { aside: [0.1, 0.34], up: [0.03, 0.13], ahead: [0.05, 0.3] },
  between = ([a, b], k) => k.mul(b - a).add(a);
function pressed(f, last, slow, deep) {
  const { its, seed } = f,
    [s, out] = sides(fract(seed.w.mul(7.31)), its),
    b = born(f, last, deep, () => s.mul(its.wide)),
    { t, k } = b,
    speed = min(b.speed, 45).mul(b.deep.mul(0.6).add(0.4)).toVar(),
    v = its.side
      .mul(s.mul(between(PRESSED.aside, k.x)))
      .add(its.way.mul(between(PRESSED.ahead, k.y)))
      .add(vec3(0, between(PRESSED.up, k.z.mul(k.z)), 0))
      .mul(speed)
      .toVar(),
    fall = t.mul(t).mul(G * 0.5),
    p = b.from.add(v.mul(gone(t, slow))).sub(vec3(0, fall.sub(0.03), 0)).toVar();
  return { ...b, fast: b.speed, v, p, out, now: v.mul(left(t, slow)).sub(vec3(0, t.mul(G), 0)) };
}
const sheets = deep => ({
  count: 110,
  each: Wades,
  much: () => (Wades.fastest() > 2 ? 1 : 0),
  put(f) {
    const q = pressed(f, 0.32, 0.3, deep),
      { u, t, v, p, out } = q,
      /* drawn out the way it goes, as seen from what throws it up */
      way = normalize(v.sub(f.its.way.mul(q.fast.mul(0.6)))),
      r = gone(t, 0.3).mul(length(v)).mul(0.24).add(0.08).toVar(),
      clip = along(p.add(vec3(0, r.mul(0.6), 0)), r, 1.8, way).toVar();
    return {
      at: p,
      clip,
      cover: smoothstep(2, 16, q.fast)
        .mul(out)
        .mul(q.deep.mul(0.92).add(0.08))
        .mul(smoothstep(1, 0.25, u))
        .mul(smoothstep(0, 0.05, u))
        .mul(smoothstep(-0.05, 0.05, p.y.sub(f.its.at.y)))
        .mul(smoothstep(0.5, 1.6, clip.w))
        .mul(roofed(f.rained, p)),
      keep: vec4(q.k.xy.mul(5), u, 0)
    };
  },
  /* drawn out along its way, and full of holes that grow */
  look({ corner, keep }) {
    const n = noise(corner.mul(vec2(0.045, 0.13)).add(keep.xy)),
      threads = noise(corner.mul(vec2(0.03, 0.42)).add(keep.yx)).b;
    return smoothstep(1, 0, length(corner))
      .mul(smoothstep(keep.z.mul(0.35).add(0.05), 0.95, n.g.mul(0.55).add(threads.mul(0.45))))
      .mul(0.5);
  },
  light: 1.35,
  hides: 1,
  soft: 0.14
});
/* THIN: metres, half as wide as a drop */
const THIN = 0.0032,
  drop = ({ corner }) => smoothstep(1, 0.2, corner.x.abs()).mul(smoothstep(1, 0.3, corner.y.abs())).mul(0.34);
const beads = deep => ({
  count: 84,
  each: Wades,
  much: () => (Wades.fastest() > 2 ? 1 : 0),
  put(f) {
    const q = pressed(f, 0.5, 0.42, deep),
      { u, p } = q,
      { clip, near, thin } = streak(p, q.now.sub(f.past).mul(f.open), THIN);
    return {
      at: p,
      clip,
      near,
      cover: thin
        .mul(0.75)
        .add(0.25)
        .mul(smoothstep(2, 12, q.fast))
        .mul(q.out)
        .mul(q.deep.mul(0.85).add(0.15))
        .mul(smoothstep(1, 0.5, u))
        .mul(step(f.its.at.y, p.y))
        .mul(smoothstep(0.6, 1.5, near))
        .mul(f.outside(p))
    };
  },
  look: drop,
  light: 1.25,
  hides: 0.45,
  sky: 0.7,
  turns: 0.5,
  soft: 0
});
const flung = deep => ({
  count: 60,
  each: Wades,
  much: () => (Wades.fastest() > 3 ? 1 : 0),
  put(f) {
    const { its } = f,
      q = born(f, 0.5, deep, k => k.x.sub(0.5).mul(1.8).mul(its.wide)),
      { u, t, k } = q,
      speed = min(q.speed, 45),
      SLOW = 0.34,
      /* no higher than it may get, however fast */
      rise = min(speed.mul(0.42), sqrt(its.high.mul(2 * G)).mul(1.35)).mul(k.y.mul(0.75).add(0.25)),
      v = vec3(0, rise, 0)
        .add(its.way.mul(speed.mul(k.y.mul(0.22).add(0.04))))
        .add(its.side.mul(k.z.sub(0.5).mul(speed).mul(0.07)))
        .toVar(),
      p = q.from
        .sub(its.way.mul(its.behind))
        .add(v.mul(gone(t, SLOW)))
        .sub(vec3(0, t.mul(t).mul(G / 2).sub(its.behind.mul(0.3)), 0))
        .toVar(),
      { clip, near, thin } = streak(
        p,
        v
          .mul(left(t, SLOW))
          .sub(vec3(0, t.mul(G), 0))
          .sub(f.past)
          .mul(f.open),
        THIN
      );
    return {
      at: p,
      clip,
      near,
      cover: thin
        .mul(0.75)
        .add(0.25)
        .mul(smoothstep(3, 15, q.speed))
        .mul(q.deep.mul(0.65).add(0.35))
        .mul(smoothstep(1, 0.5, u))
        .mul(step(its.at.y, p.y))
        .mul(smoothstep(0.6, 1.5, near))
        .mul(f.outside(p))
    };
  },
  look: drop,
  light: 1.25,
  hides: 0.45,
  sky: 0.7,
  turns: 0.5,
  soft: 0
});
/* DRAWN: how much of the speed the air behind it has at first.  FAST: metres a second, from where on there is some, and as much as there can be */
const DRAWN = 0.42,
  FAST = [5, 34];
const clouds = deep => ({
  count: 150,
  each: Wades,
  much: () => (Wades.fastest() > FAST[0] ? 1 : 0),
  put(f) {
    const { its } = f,
      q = born(f, 1.6, deep, () => float(0)),
      { u, t, k } = q,
      [wide, high] = [its.trail.x, its.trail.y],
      grown = exp(t.div(-0.5)).oneMinus().toVar(),
      fast = smoothstep(...FAST, q.speed).toVar(),
      /* it turns over as it goes up */
      curl = sin(t.mul(k.z.mul(3).add(2)).add(k.x.mul(6.28))).mul(grown).mul(wide),
      wider = exp(t.div(-0.28)).oneMinus().mul(fast.mul(0.6).add(0.4)).toVar(),
      r = mix(0.16, high.mul(k.x.mul(0.35).add(0.6)), wider).toVar(),
      p = q.from
        .sub(its.way.mul(its.behind))
        .add(its.way.mul(gone(t, 0.4).mul(q.speed).mul(DRAWN).mul(k.y.mul(0.6).add(0.4))))
        .add(its.side.mul(k.x.sub(0.5).mul(2).mul(mix(its.wide, wide.mul(1.5), grown)).add(curl.mul(0.25))))
        .add(
          vec3(
            0,
            r
              .mul(0.6)
              .add(grown.mul(k.y.mul(k.y)).mul(high).mul(fast))
              .add(0.02),
            0
          )
        )
        .toVar(),
      clip = along(p, r, 1.3, its.way).toVar();
    return {
      at: p,
      clip,
      cover: fast
        .mul(its.cloud)
        .mul(mix(0.55, 1, q.deep))
        .mul(u.oneMinus().pow(1.6))
        .mul(smoothstep(0, 0.03, u))
        .mul(smoothstep(0.8, 4, clip.w))
        .mul(roofed(f.rained, p)),
      keep: vec4(k.x.mul(7), k.y.mul(5).add(t.mul(0.05)), u, 0)
    };
  },
  look({ corner, keep }) {
    const n = noise(corner.mul(0.085).add(keep.xy));
    return smoothstep(1, 0.05, length(corner))
      .mul(smoothstep(keep.z.mul(0.2).add(0.05), 0.8, n.g.mul(0.6).add(n.b.mul(0.4))))
      .mul(0.37);
  },
  light: 1.3,
  hides: 1,
  soft: 0.4,
  coarse: true
});

/* deep(w): in a shader, how much water stands at w, metres of the world along x and z: 0 a film .. 1 a puddle. The same that the ground there is drawn with */
export const spray = deep => [clouds(deep), sheets(deep), flung(deep), beads(deep)];
