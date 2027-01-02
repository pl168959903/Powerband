/* What runs through the water that stands on the ground, and throws it up: a wheel, a foot, the bow of a boat. The app says where each of them is and how it goes, before every picture (wades()); what the water does then is in moving/spray.js.
   Each, in metres of the picture (inputs/origin.js):
     at      where it touches the ground, [x, y, z]
     way     which way it goes, of length 1, level, [x, y, z]
     speed   metres a second
     past    past(t): how many metres it has come in the last t seconds, up to LONG. Left out: it has always gone as fast as now. Water that hangs in the air stays where it is, also while a vehicle brakes: so this must be right when the speed changes
     wide    half as wide as it is
     behind  so far behind `at` the water leaves it that it takes along
     high    how high that water gets at the most: little under a mudguard
     left, right   how much of what it presses aside gets out there, 0 .. 1: none where something stands beside it
     trail   [half as wide, as high] as the cloud gets that stays behind: about as large as what it belongs to
     cloud   how much of such a cloud it leaves, 1: as much as one wheel of a car, less where something behind it catches the water */
import * as T from '../../../three.js';
import { clamp, cross, dot, renderGroup, uniformArray, vec3, vec4 } from '../../../three.js';

/* LONG: seconds that water is seen at the most, in four equal parts */
export const LONG = 1.6;
const PART = LONG / 4,
  MOST = 32,
  ROWS = 5,
  PLAIN = { at: [0, 0, 0], way: [1, 0, 0], speed: 0, wide: 0.1, behind: 0, high: 0.5, left: 1, right: 1, trail: [0.5, 0.8], cloud: 1 },
  rows = Array.from({ length: MOST * ROWS }, () => new T.Vector4()),
  figures = uniformArray(rows, 'vec4').setGroup(renderGroup);
let count = 0,
  fastest = 0;

/* list: those there are in this picture. More than MOST are left out */
export function wades(list = []) {
  count = Math.min(MOST, list.length);
  fastest = 0;
  for (let i = 0; i < count; i++) {
    const { at, way, speed, wide, behind, high, left, right, trail, cloud, past = t => speed * t } = { ...PLAIN, ...list[i] };
    rows[i * ROWS].set(...at, wide);
    rows[i * ROWS + 1].set(...way, speed);
    rows[i * ROWS + 2].set(left, right, high, behind);
    rows[i * ROWS + 3].set(...trail, cloud, 0);
    const come = [1, 2, 3, 4].map(k => past(k * PART));
    rows[i * ROWS + 4].set(...come);
    fastest = Math.max(fastest, speed, come[3] / LONG);
  }
}
/* as the table of drops.js wants a list (each) */
export const Wades = {
  most: MOST,
  count: () => count,
  fastest: () => fastest,
  /* i: a figure of the shader */
  one(i) {
    const row = k => figures.element(i.toInt().mul(ROWS).add(k)).toVar(),
      [a, b, c, d, e] = [0, 1, 2, 3, 4].map(row),
      /* how fast it was in each of the four parts */
      was = e.sub(vec4(0, e.xyz)).div(PART).toVar();
    return {
      at: a.xyz.toVar(), // a part of a part, as in a.xyz.y, is more than Chrome 153 can compile with WebGPU
      wide: a.w,
      way: b.xyz.toVar(),
      side: cross(b.xyz, vec3(0, 1, 0)).toVar(), // to its right
      left: c.x,
      right: c.y,
      high: c.z,
      behind: c.w,
      trail: { x: d.x, y: d.y },
      cloud: d.z,
      /* t seconds ago: how far back it was, and how fast */
      came: t => dot(clamp(vec4(t).sub(vec4(0, 1, 2, 3).mul(PART)), 0, PART), was),
      went(t) {
        const q = t.div(PART).add(0.5).toVar(),
          part = k => q.sub(k).clamp(0, 1);
        return b.w
          .add(part(0.5).mul(2).min(1).mul(was.x.sub(b.w)))
          .add(part(1).mul(was.y.sub(was.x)))
          .add(part(2).mul(was.z.sub(was.y)))
          .add(part(3).mul(was.w.sub(was.z)));
      }
    };
  }
};
