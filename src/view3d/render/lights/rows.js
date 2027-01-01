/* Lamps in two rows above the road, one every so many metres: those in a tunnel and the street lamps. There are hundreds of them, so they are not lights of their own: every point looks for the ones that are nearest to it. */
import {
  Fn,
  If,
  Loop,
  abs,
  atan,
  clamp,
  cross,
  dot,
  float,
  floor,
  fract,
  inverseSqrt,
  max,
  min,
  mix,
  mod,
  normalize,
  reflect,
  select,
  smoothstep,
  sqrt,
  step,
  vec2,
  vec3
} from '../../../../three.js';
import { Lamps } from '../inputs/lamps.js';
import { Sky } from '../inputs/sky.js';
import { Origin, world } from '../inputs/origin.js';
import { Q } from '../quality.js';
import { lampOnItself } from '../shadows/movers.js';
import { bridge } from '../shadows/world.js';
import { sq } from '../tools/nodes.js';
import { lamp } from './lamp.js';

const { x: HIGH, y: SIDE, z: EVERY, w: LONG } = Lamps.rows,
  SIDES = [-1, 1];
/* which lamp is the nearest to P, and the way from P to the i-th one after it, in row r */
export const nearest = P => floor(world(P).x.sub(Lamps.first).div(EVERY).add(0.5)).toVar();
export const toLamp = (P, k, r) =>
  vec3(k.mul(EVERY).add(Lamps.first), HIGH, Lamps.middle.add(SIDE.mul(r)))
    .sub(Origin.at)
    .sub(P)
    .toVar();

/* how bright one lamp makes a surface that faces N. D: the way to it, which is one metre long after this. lampS: how much it also shines to the side. Nothing goes up from a street lamp: a bridge that hangs above it is lit by the road alone */
const from = (D, N) => {
  const d2 = dot(D, D).add(0.7).toVar();
  D.mulAssign(inverseSqrt(d2));
  return max(0, dot(D, N))
    .mul(mix(max(0, D.y), 1, Lamps.spill))
    .mul(mix(1, smoothstep(-0.05, 0.25, D.y), Sky.open))
    .div(d2);
};
/* all lamps that matter at P: the nearest one of each row, the one before and the one after it */
export const lampsAt = Fn(
  ([P, N]) => {
    const k = nearest(P),
      e = float(0).toVar();
    for (const r of SIDES)
      for (const i of [-1, 0, 1]) {
        const D = toLamp(P, k.add(i), r);
        e.addAssign(from(D, N).mul(bridge(P, D)));
      }
    return e.mul(Lamps.strength);
  },
  { P: 'vec3', N: 'vec3', return: 'float' }
);
/* how much light of the lamps goes past P: for what falls through the air */
export const lampsPast = Fn(
  ([P]) => {
    const k = nearest(P),
      e = float(0).toVar();
    Loop(6, ({ i }) => {
      const D = toLamp(P, k.add(mod(float(i), 3)).sub(1), step(3, float(i)).mul(2).sub(1)),
        d2 = dot(D, D).toVar();
      e.addAssign(max(0, D.y).mul(inverseSqrt(d2)).mul(bridge(P, D)).div(d2.add(1)));
    });
    return e.mul(Lamps.strength);
  },
  { P: 'vec3', return: 'float' }
);
/* The cones of light below the lamps, as they are seen in air that is not quite clear: how much of their light comes along a line of sight, from the point `eye` in the direction `way`, between near and far metres.
   Steps along the line would miss the cones, which are narrow at the top. So what one lamp gives between the two points where the line enters its cone and leaves it is worked out in one go: the integral of 1 / distance squared is an arc tangent.
   EDGE: cosines, where a cone ends and where it is full. ROW: so many lamps of a row, beginning with the one behind `eye`; the last of them fade in. thick(P, t): how much there is at P, t metres on, that shows the light */
const EDGE = [0.6, 0.9],
  ROW = 9;
export const conesAlong = (eye, way, near, far, thick) => {
  const sum = float(0).toVar(),
    on = select(way.x.lessThan(0), float(-1), float(1)).toVar(),
    first = nearest(eye).sub(on).toVar(),
    c2 = EDGE[0] ** 2,
    steep = way.y.mul(way.y).sub(c2).toVar(),
    a = select(abs(steep).lessThan(1e-3), float(-1e-3), steep).toVar();
  Loop(ROW * 2, ({ i }) => {
    const n = mod(float(i), ROW).toVar(),
      D = toLamp(eye, first.add(n.mul(on)), step(ROW, float(i)).mul(2).sub(1)),
      along = dot(D, way).toVar(),
      d2 = dot(D, D).toVar(),
      /* where the line meets the cone: a t² - 2 b t + c = 0 */
      b = D.y.mul(way.y).sub(along.mul(c2)).toVar(),
      c = D.y.mul(D.y).sub(d2.mul(c2)).toVar(),
      root = b.mul(b).sub(a.mul(c)).toVar();
    If(root.greaterThan(0).or(a.greaterThan(0)), () => {
      const r = sqrt(max(root, 0)).toVar(),
        t1 = b.sub(r).div(a).toVar(),
        t2 = b.add(r).div(a).toVar(),
        /* a flat line is in the cone between the two points, a steep one from one of them on, upwards or downwards */
        flat = a.lessThan(0),
        up = way.y.greaterThan(0),
        t0 = max(near, select(flat, min(t1, t2), select(up, float(0), max(t1, t2)))).toVar(),
        end = min(far, select(flat, max(t1, t2), select(up, min(t1, t2), far))).toVar();
      If(end.greaterThan(t0), () => {
        const s = sqrt(max(d2.sub(along.mul(along)), 0).add(0.15)).toVar(),
          much = atan(end.sub(along).div(s))
            .sub(atan(t0.sub(along).div(s)))
            .div(s)
            .toVar(),
          /* everything else is taken from one point of that stretch, the brightest */
          t = clamp(along, mix(t0, end, 0.25), mix(t0, end, 0.75)).toVar(),
          P = eye.add(way.mul(t)).toVar(),
          L = D.sub(way.mul(t)).toVar(),
          down = L.y.mul(inverseSqrt(dot(L, L))).toVar();
        sum.addAssign(
          much
            .mul(max(0, down))
            .mul(smoothstep(...EDGE, down))
            .mul(smoothstep(ROW - 1, ROW - 3, n))
            .mul(bridge(P, L))
            .mul(thick(P, t))
        );
      });
    });
  });
  return sum.mul(Lamps.strength);
};
/* The same on the mover that the picture is about, where each lamp has a shadow of its own. The two lamps between which P lies are enough; they fade out before others take their place. x: how bright, y: how much of the light gets past it at all */
const lampsOnIt = Fn(
  ([P, N]) => {
    const k = floor(world(P).x.sub(Lamps.first).div(EVERY)).toVar(),
      got = float(0).toVar(),
      all = float(1e-5).toVar(),
      light = float(0).toVar();
    /* a loop over the four of them, and no shadow is looked up where a lamp does not shine: shorter shaders, and faster ones */
    Loop(4, ({ i }) => {
      const r = step(2, float(i)).mul(2).sub(1),
        n = k.add(mod(float(i), 2)).toVar(),
        D = toLamp(P, n, r),
        near = smoothstep(1, 0.8, abs(D.x).div(EVERY)).toVar(),
        weigh = near.div(sq(D.x).add(1)).toVar(),
        e = from(D, N).mul(near).toVar();
      weigh.mulAssign(smoothstep(0, 0.15, dot(D, N)));
      If(e.greaterThan(0), () => {
        const past = lampOnItself(P, N, D, n, r).toVar();
        light.addAssign(e.mul(bridge(P, D)).mul(past));
        got.addAssign(weigh.mul(past));
      });
      all.addAssign(weigh);
    });
    return vec2(light.mul(Lamps.strength), got.div(all));
  },
  { P: 'vec3', N: 'vec3', return: 'vec2' }
);

/* What a surface mirrors of the lamps, in one go for all of them. The mirrored ray meets the ceiling somewhere: how much of a lamp is there, seen through a lobe that gets wider with the roughness of the surface and the way. Looking along the road the lobe is stretched, and so are the reflections */
const share = x => x.div(sqrt(x.mul(x).add(1))).mul(0.5),
  between = (x, half, wide) => share(x.add(half).div(wide)).sub(share(x.sub(half).div(wide)));
const glint = Fn(
  ([P, N, V, rough]) => {
    const R = reflect(V.negate(), N).toVar(),
      W = world(P).toVar(),
      up = max(R.y, 0.03).toVar(),
      t = max(0, HIGH.sub(W.y)).div(up).toVar(),
      nv = max(dot(N, V), 0.06),
      lobe = sq(rough).mul(1.7).toVar();
    const x = P.x.add(R.x.mul(t)).add(Origin.at.x).sub(Lamps.first).toVar(),
      z = W.z.add(R.z.mul(t)).sub(Lamps.middle).toVar();
    /* e1, e2: the two ways in which the lobe is wide; what that makes on the ceiling */
    const e1 = normalize(N.sub(R.mul(dot(N, R))).add(vec3(1e-4, 0, 2e-4))).toVar(),
      e2 = cross(R, e1).toVar(),
      on = e => e.xz.sub(R.xz.mul(e.y).div(up));
    const a = on(e1).toVar(),
      b = on(e2).mul(nv).toVar(),
      wide = sqrt(a.mul(a).add(b.mul(b)))
        .mul(lobe)
        .mul(t)
        .add(vec2(0.02))
        .toVar();
    const px = fract(x.div(EVERY).add(0.5)).sub(0.5).mul(EVERY).toVar(),
      half = LONG.mul(0.5),
      along = float(0).toVar();
    for (const i of [-1, 0, 1]) along.addAssign(between(px.add(EVERY.mul(i)), half, wide.x));
    along.assign(mix(along, LONG.div(EVERY), smoothstep(EVERY.mul(0.4), EVERY.mul(1.2), wide.x)));
    const across = between(z.sub(SIDE), 0.15, wide.y).add(between(z.add(SIDE), 0.15, wide.y));
    return along
      .mul(across)
      .mul(smoothstep(0, 0.05, R.y))
      .mul(smoothstep(0, 0.4, HIGH.sub(W.y))); // from above the lamps nothing is seen of them
  },
  { P: 'vec3', N: 'vec3', V: 'vec3', rough: 'float', return: 'float' }
);

/* The same in water that lies level, below street lamps that stand far apart. There every lamp is a streak that is drawn out towards whoever looks; taken as a line of light, as above, they would run together along the road.
   So the lamps are taken one by one: in each row those from NEARER before to FURTHER behind the spot on it that a mirror would show at P; the first and the last of them fade in. One row counts twice where both are the same.  Each gives what a surface with that roughness shows of a small lamp (GGX, the height-correlated form), without what the water itself lets pass */
const NEARER = 3,
  FURTHER = 3,
  OF_ROW = NEARER + FURTHER;
const streaks = Fn(
  ([P, V, rough]) => {
    const nv = max(V.y, 0.02).toVar(),
      t = max(0, HIGH.sub(world(P).y)).div(nv),
      at = P.x.sub(V.x.mul(t)).add(Origin.at.x).sub(Lamps.first).div(EVERY).toVar(),
      on = select(V.x.lessThan(0), float(1), float(-1)).toVar(),
      first = floor(at.mul(on))
        .sub(NEARER - 1)
        .toVar(),
      a2 = sq(sq(rough)).toVar(),
      two = step(0.05, SIDE).toVar(),
      e = float(0).toVar();
    Loop(two.add(1).mul(OF_ROW).toInt(), ({ i }) => {
      const k = first.add(mod(float(i), OF_ROW)).toVar(),
        D = toLamp(P, k.mul(on), step(OF_ROW, float(i)).mul(2).sub(1)),
        d2 = dot(D, D).toVar(),
        off = k.sub(at.mul(on)).toVar();
      D.mulAssign(inverseSqrt(d2));
      const nl = max(D.y, 0).toVar(),
        h = normalize(D.add(V)).y.toVar(),
        d = h.mul(h).mul(a2.sub(1)).add(1).toVar(),
        g = nl.mul(sqrt(nv.mul(nv).mul(a2.oneMinus()).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(a2.oneMinus()).add(a2))));
      e.addAssign(
        a2
          .div(d.mul(d))
          .mul(0.5)
          .div(g)
          .mul(nl)
          .mul(nl)
          .div(d2)
          .mul(smoothstep(-NEARER, 1.2 - NEARER, off))
          .mul(smoothstep(FURTHER, FURTHER - 1.2, off))
      );
    });
    return e.mul(two.oneMinus().add(1)).mul(Lamps.strength);
  },
  { P: 'vec3', V: 'vec3', rough: 'float', return: 'float' }
);

export const rows = lamp('Rows', s => {
  const { P, N, V } = s;
  If(Lamps.strength.greaterThan(0), () => {
    const e = vec2(0, 1).toVar(),
      plain = () => e.assign(vec2(lampsAt(P, N), 1));
    if (s.itself) e.assign(lampsOnIt(P, N));
    else if (s.moves) If(s.mover.equal(0), () => e.assign(lampsOnIt(P, N))).Else(plain);
    else plain();
    s.diffuse(Lamps.colour.mul(e.x).mul(s.seen));
    /* The uppermost layer that is there shows the lamps best; those below it are left out first (Q.glint) */
    const [top, ...below] = [...s.mirrors].reverse(),
      seenIn = m =>
        m.level
          ? select(Sky.open.greaterThan(0), streaks(P, V, m.rough), glint(P, m.N, V, m.rough).mul(Lamps.shine))
          : glint(P, m.N, V, m.rough).mul(Lamps.shine),
      add = m => () =>
        m.add(
          Lamps.colour
            .mul(min(seenIn(m), Lamps.most))
            .mul(e.y)
            .mul(s.seen)
        );
    const some = Q.glint.greaterThan(0),
      more = Q.glint.greaterThan(1);
    If(top.when ? some.and(top.when) : some, add(top));
    for (const m of below) If(top.when ? more.or(some.and(top.when.not())) : more, add(m));
  });
});
