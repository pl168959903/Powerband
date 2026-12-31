/* Lamps in two rows above the road, one every so many metres: those in a tunnel and the street lamps. There are hundreds of them, so they are not lights of their own: every point looks for the ones that are nearest to it. */
import {
  Fn,
  If,
  Loop,
  abs,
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
  smoothstep,
  sqrt,
  step,
  vec2,
  vec3
} from '../../../../three.js';
import { U } from '../../kit/state.js';
import { sq } from '../../nodes.js';
import { Q } from '../quality.js';
import { bridge } from '../shadows/world.js';
import { lampOnVehicle } from '../shadows/vehicle.js';
import { lamp } from './lamp.js';

const { x: HIGH, y: SIDE, z: EVERY, w: LONG } = U.lampA,
  SIDES = [-1, 1];
/* which lamp is the nearest to P, and the way from P to the i-th one after it, in row r */
export const nearest = P => floor(P.x.add(U.uS).sub(U.lampX).div(EVERY).add(0.5)).toVar();
export const toLamp = (P, k, r) => vec3(k.mul(EVERY).add(U.lampX).sub(U.uS).sub(P.x), HIGH.sub(P.y), U.lampO.add(SIDE.mul(r)).sub(P.z)).toVar();

/* how bright one lamp makes a surface that faces N. D: the way to it, which is one metre long after this. lampS: how much it also shines to the side */
const from = (D, N) => {
  const d2 = dot(D, D).add(0.7).toVar();
  D.mulAssign(inverseSqrt(d2));
  return max(0, dot(D, N))
    .mul(mix(max(0, D.y), 1, U.lampS))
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
    return e.mul(U.lampE);
  },
  { P: 'vec3', N: 'vec3', return: 'float' }
);
/* The same on the vehicle, where each lamp has a shadow of its own. The two lamps between which P lies are enough; they fade out before others take their place. x: how bright, y: how much of the light gets past the vehicle at all */
const lampsOnVehicle = Fn(
  ([P, N]) => {
    const k = floor(P.x.add(U.uS).sub(U.lampX).div(EVERY)).toVar(),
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
        const past = lampOnVehicle(P, N, D, n, r).toVar();
        light.addAssign(e.mul(bridge(P, D)).mul(past));
        got.addAssign(weigh.mul(past));
      });
      all.addAssign(weigh);
    });
    return vec2(light.mul(U.lampE), got.div(all));
  },
  { P: 'vec3', N: 'vec3', return: 'vec2' }
);

/* What a surface mirrors of the lamps, in one go for all of them. The mirrored ray meets the ceiling somewhere: how much of a lamp is there, seen through a lobe that gets wider with the roughness of the surface and the way. Looking along the road the lobe is stretched, and so are the reflections */
const share = x => x.div(sqrt(x.mul(x).add(1))).mul(0.5),
  between = (x, half, wide) => share(x.add(half).div(wide)).sub(share(x.sub(half).div(wide)));
const glint = Fn(
  ([P, N, V, rough]) => {
    const R = reflect(V.negate(), N).toVar(),
      up = max(R.y, 0.03).toVar(),
      t = max(0, HIGH.sub(P.y)).div(up).toVar(),
      nv = max(dot(N, V), 0.06),
      lobe = sq(rough).mul(1.7).toVar();
    const x = P.x.add(R.x.mul(t)).add(U.uS).sub(U.lampX).toVar(),
      z = P.z.add(R.z.mul(t)).sub(U.lampO).toVar();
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
    return along.mul(across).mul(smoothstep(0, 0.05, R.y));
  },
  { P: 'vec3', N: 'vec3', V: 'vec3', rough: 'float', return: 'float' }
);

export const rows = lamp('Rows', s => {
  const { P, N, V } = s;
  If(U.lampE.greaterThan(0), () => {
    const e = (s.vehicle ? lampsOnVehicle(P, N) : vec2(lampsAt(P, N), 1)).toVar();
    s.diffuse(U.lampC.mul(e.x).mul(s.seen));
    /* The uppermost layer that is there shows the lamps best; those below it are left out first (Q.glint) */
    const [top, ...below] = [...s.mirrors].reverse(),
      add = m => () =>
        m.add(
          U.lampC
            .mul(min(glint(P, m.N, V, m.rough).mul(U.lampL), U.lampM))
            .mul(e.y)
            .mul(s.seen)
        );
    const some = Q.glint.greaterThan(0),
      more = Q.glint.greaterThan(1);
    If(top.when ? some.and(top.when) : some, add(top));
    for (const m of below) If(top.when ? more.or(some.and(top.when.not())) : more, add(m));
  });
});
