/* The farm road in figures, metres: where its surface changes, what lies in it, and how high the land is beside it.
   What one sees and what one feels are the same list: HOLES and PATCHES are drawn by ground.js and go into height(), which shakes the vehicle.
   The sizes are those of real roads of this kind, by the scale for estimating roughness of the World Bank (Uganda's Ministry of Works, "Unpaved Roads Roughness Estimation"): holes 40 to 80 mm deep and up to 1.5 m long, 5 to 10 in 50 m where it is bad; corrugations 6 to 20 mm high, 0.7 to 1.5 m apart. A road as wide as this is made for 25 km/h (forest roads, class 1), and people drive 40 to 60 */
import { hash } from '../../math.js';
import { road } from '../../../physics/spring.js';

/* HALF: half as wide as the road is.  All of its surface comes again after EVERY: old asphalt with patches, then asphalt full of holes (BROKEN), then gravel (GRAVEL), and asphalt again.  SUNK: how much lower the gravel lies.  HOLE, PATCH: in each stretch as long as that there is one of them at the most, and never across its end: the shader has to look at no more than one of each */
export const HALF = 2.1,
  EVERY = 1500,
  BROKEN = [240, 650],
  GRAVEL = [650, 1250],
  SUNK = 0.02,
  HOLE = 5,
  PATCH = 10;
const inside = (x, [a, b], by = 0) => x > a + by && x < b - by,
  between = (a, b, r) => a + (b - a) * r;
/* { at, z: its middle, long, wide, deep }, by cell; nothing where there is none */
export const HOLES = Array.from({ length: EVERY / HOLE }, (_, i) => {
    const r = k => hash(i * 1.37 + k * 11.3),
      at = (i + 0.5) * HOLE + between(-1.35, 1.35, r(1)),
      loose = inside(at, GRAVEL, 4),
      bad = inside(at, BROKEN, 4);
    if (r(2) > (bad ? 0.72 : loose ? 0.36 : 0.06)) return null;
    const long = loose ? between(0.8, 1.7, r(3)) : between(0.5, 1.3, r(3)),
      wide = loose ? between(0.7, 1.4, r(4)) : between(0.5, 1.15, r(4)),
      mine = r(5) < 0.35; // in the way of a motorcycle: whoever rides here keeps out of most of them
    return { at, long, wide, deep: loose ? between(0.018, 0.038, r(6)) : between(0.022, 0.052, r(6)), z: mine ? between(-0.2, 0.2, r(7)) : (r(8) < 0.5 ? -1 : 1) * between(0.65, 1.4, r(7)) };
  }),
  PATCHES = Array.from({ length: EVERY / PATCH }, (_, i) => {
    const r = k => hash(i * 2.11 + k * 7.9 + 3),
      long = between(1.4, 5, r(1)),
      at = (i + 0.5) * PATCH + between(-2, 2, r(2)),
      old = HOLES.some(q => q && Math.abs(q.at - at) < (long + q.long) / 2 && r(7) < 0.7);
    return inside(at, GRAVEL, -6) || old || r(3) > 0.42 ? null : { at, long, wide: between(1.1, 2.8, r(4)), high: between(0.005, 0.013, r(5)), z: between(-0.7, 0.7, r(6)) };
  });
/* the ground under a vehicle that keeps to the middle */
const under = ({ at, z, long, wide }, high, more) => {
    const share = 1 - ((2 * z) / wide) ** 2;
    return share > 0.1 ? [{ at, long: long * Math.sqrt(share), high, ...more }] : [];
  },
  /* only what lies in the same stretch has to be looked at */
  holes = HOLES.map(q => road(q ? under(q, -q.deep, { flat: 0.45 }) : [])),
  patches = PATCHES.map(q => road(q ? under(q, q.high, { flat: 1 - 0.2 / q.long }) : [])),
  sunk = road([{ at: (GRAVEL[0] + GRAVEL[1]) / 2, long: GRAVEL[1] - GRAVEL[0], high: -SUNK, flat: 0.9994 }]),
  things = x => (holes[Math.floor(x / HOLE)]?.(x) ?? 0) + (patches[Math.floor(x / PATCH)]?.(x) ?? 0) + sunk(x),
  /* [waves in EVERY metres, how high] */
  waves = (from, to, n, high) =>
    Array.from({ length: n }, (_, i) => {
      const long = from * (to / from) ** ((i + 0.5 * hash(i + n)) / (n - 1));
      return [(2 * Math.PI * Math.round(EVERY / long)) / EVERY, high(long), 6.283 * hash(i * 3.1 + n)];
    }),
  sum = l => x => l.reduce((y, [k, a, p]) => y + a * Math.sin(k * x + p), 0),
  /* a road that has settled: the longer the waves, the higher */
  settled = sum(waves(1.5, 30, 14, l => 0.00036 * l ** 0.95)),
  /* stones that lie about, and the ripples that wheels leave in gravel: here more, there less */
  stones = sum(waves(0.35, 0.8, 7, () => 0.0011)),
  RIPPLE = (2 * Math.PI * Math.round(EVERY / 0.85)) / EVERY,
  lie = x => Math.max(0, Math.sin(((2 * Math.PI) / EVERY) * 17 * x) + 0.25) * 0.0038;
/* how high the road is, metres, x metres along it, 0 .. EVERY */
export const height = x => things(x) + settled(x) * (inside(x, BROKEN) || inside(x, GRAVEL) ? 1.3 : 1) + (inside(x, GRAVEL) ? stones(x) + lie(x) * Math.sin(RIPPLE * x) : 0);

/* how much of the ground is loose stones, 0 .. 1, for the sound of the tyres */
export const loose = x => Math.min(1, Math.max(0, (x - GRAVEL[0]) / 1.5), Math.max(0, (GRAVEL[1] - x) / 1.5));
/* DITCH: a channel of concrete for the water of the fields, on the right: from, to, how deep.  FIELD: how low the fields lie.  POLES: for the wires, on the left; every third one has a lamp */
export const DITCH = [3.05, 3.65, -0.42],
  FIELD = -0.35,
  POLES = { every: 40, first: 20, at: -3.35, high: 8.6 },
  LAMP = { every: 120, first: 20, high: 6.4, at: -1.9 };
/* how high the land is beside the road: fields, and on the left a hill behind them */
export const up = z => {
  const d = Math.abs(z);
  if (d < 3.9) return 0;
  const low = FIELD * Math.min(1, (d - 3.9) / 0.8);
  return z < 0 ? low + Math.max(0, d - 30) * 0.24 - Math.max(0, d - 110) * 0.14 : low + Math.max(0, d - 95) * 0.05;
};
