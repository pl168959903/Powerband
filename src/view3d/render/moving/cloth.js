/* Cloth in the wind: flags. One of them is really worked out, as points on threads that wind and weight pull at; all flags are that one, each at another moment of it.
   three.js has an example of that (webgpu_compute_cloth), but compute shaders are not for WebGL 2. So it is done here by the processor, once, when the first flag is made: some seconds of it, written into a small picture, whose end runs into its beginning. After that a flag costs no more than a look into the picture for each of its corners, and nothing at all has to be worked out while driving. */
import * as T from '../../../../three.js';
import { attribute, fract, normalize, texture, uv, vec2 } from '../../../../three.js';
import { Clock } from '../inputs/clock.js';
import { View } from '../inputs/view.js';
import { chance } from '../tools/nodes.js';

/* ACROSS, DOWN: threads, SIZE: metres, long and high; the edge at x = 0 is the pole.  LONG: seconds until it comes again, JOIN: so many of them the end needs to run into the beginning, BEFORE: seconds until the cloth has unfolded.  RATE: pictures of it a second, STEPS: of the sum for each of them.  PULL: how many times the threads are set right in each step */
const ACROSS = 12,
  DOWN = 6,
  SIZE = [2.4, 1.5],
  LONG = 9,
  JOIN = 1,
  BEFORE = 2,
  RATE = 24,
  STEPS = 5,
  PULL = 6;
/* WIND: metres a second, from the pole outwards; how much of it goes to the side (GUSTS: [strength, waves along, waves up, how much faster or slower than the wind it goes, where it begins]).  WEIGHT: kilograms a square metre, PUSH: half of what a cubic metre of air weighs, and a bit more for the eddies behind the cloth; FALL: metres per second squared */
const WIND = 7.5,
  GUSTS = [
    [1.1, 1.7, 0.5, 0.75, 0],
    [0.8, 2.9, -0.9, 0.62, 2.1],
    [0.5, 0.7, 0.3, 0.9, 4.4]
  ],
  WEIGHT = 0.14,
  PUSH = 0.8,
  FALL = 9.81;

const COLUMNS = ACROSS + 1,
  POINTS = COLUMNS * (DOWN + 1),
  at = (i, j) => i + j * COLUMNS;

/* the cloth, one picture after the other: f(frame, positions) */
function fly(frames, f) {
  const now = new Float64Array(POINTS * 3),
    last = new Float64Array(POINTS * 3),
    force = new Float64Array(POINTS * 3),
    dt = 1 / RATE / STEPS,
    dx = SIZE[0] / ACROSS,
    dy = SIZE[1] / DOWN,
    threads = [];
  /* along, up, and crosswise, which is what gives: cloth is pulled askew more easily than it is drawn out */
  const thread = (a, b, l, firm) => threads.push([a * 3, b * 3, l, firm]);
  for (let j = 0; j <= DOWN; j++)
    for (let i = 0; i <= ACROSS; i++) {
      now.set([i * dx, j * dy, 0.06 * Math.sin(i)], at(i, j) * 3);
      if (i < ACROSS) thread(at(i, j), at(i + 1, j), dx, 1);
      if (j < DOWN) thread(at(i, j), at(i, j + 1), dy, 1);
      if (i < ACROSS && j < DOWN) {
        thread(at(i, j), at(i + 1, j + 1), Math.hypot(dx, dy), 0.35);
        thread(at(i + 1, j), at(i, j + 1), Math.hypot(dx, dy), 0.35);
      }
    }
  last.set(now);
  /* plain rows of figures: this runs a few hundred thousand times.  loose: 0 for what hangs on the pole */
  const ends = Int32Array.from(threads.flatMap(q => q.slice(0, 2))),
    long = Float64Array.from(threads.flatMap(q => q.slice(2))),
    loose = Float64Array.from(now, (_, p) => (((p / 3) | 0) % COLUMNS ? 1 : 0));
  const wind = (x, y, t) =>
      GUSTS.reduce((s, [a, k, l, fast, from]) => s + a * Math.sin(k * (x - WIND * fast * t) + l * y + from + 0.9 * Math.sin(t * 0.7 + from)), 0) *
      (0.75 + 0.25 * Math.sin((t * 2 * Math.PI) / 4.5)),
    blow = 0.5 * PUSH * (1 / (WEIGHT * dx * dy)); // a triangle has half of a square, and gives a third of it to each corner
  const push = (o, x, y, z) => {
    force[o] += x;
    force[o + 1] += y;
    force[o + 2] += z;
  };
  /* the wind pushes at a small piece of cloth the more, the squarer it meets it */
  const piece = (a, b, c, t) => {
    const p = a * 3,
      q = b * 3,
      r = c * 3,
      ux = now[q] - now[p],
      uy = now[q + 1] - now[p + 1],
      uz = now[q + 2] - now[p + 2],
      vx = now[r] - now[p],
      vy = now[r + 1] - now[p + 1],
      vz = now[r + 2] - now[p + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1e-9,
      go = k => (now[p + k] + now[q + k] + now[r + k] - last[p + k] - last[q + k] - last[r + k]) / 3 / dt,
      wx = WIND - go(0),
      wy = -go(1),
      wz = wind(now[p], now[p + 1], t) - go(2),
      meets = (wx * nx + wy * ny + wz * nz) / size,
      k = (meets * Math.abs(meets) * blow) / 3;
    push(p, nx * k, ny * k, nz * k);
    push(q, nx * k, ny * k, nz * k);
    push(r, nx * k, ny * k, nz * k);
  };
  for (let n = 0; n < frames * STEPS; n++) {
    const t = n * dt;
    force.fill(0);
    for (let j = 0; j < DOWN; j++)
      for (let i = 0; i < ACROSS; i++) {
        piece(at(i, j), at(i + 1, j), at(i, j + 1), t);
        piece(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), t);
      }
    for (let p = 0; p < POINTS * 3; p++) {
      if (!loose[p]) continue;
      const was = now[p];
      now[p] += (now[p] - last[p]) * 0.998 + (force[p] - (p % 3 === 1 ? FALL : 0)) * dt * dt;
      last[p] = was;
    }
    for (let i = 0; i < PULL; i++)
      for (let k = 0; k < ends.length; k += 2) {
        const a = ends[k],
          b = ends[k + 1],
          free = loose[a] + loose[b];
        if (!free) continue;
        const x = now[b] - now[a],
          y = now[b + 1] - now[a + 1],
          z = now[b + 2] - now[a + 2],
          d = Math.sqrt(x * x + y * y + z * z),
          much = ((d - long[k]) / d / free) * long[k + 1],
          ma = much * loose[a],
          mb = much * loose[b];
        now[a] += x * ma;
        now[a + 1] += y * ma;
        now[a + 2] += z * ma;
        now[b] -= x * mb;
        now[b + 1] -= y * mb;
        now[b + 2] -= z * mb;
      }
    if (n % STEPS === STEPS - 1) f((n + 1) / STEPS - 1, now);
  }
}
/* The picture: a row for every moment; in it first where all points are, in parts of SIZE, then which way the cloth faces there */
function picture() {
  const rows = LONG * RATE,
    join = JOIN * RATE,
    skip = BEFORE * RATE,
    P = new Float32Array(rows * POINTS * 3),
    out = new Uint16Array(rows * POINTS * 2 * 4),
    half = T.DataUtils.toHalfFloat;
  fly(skip + rows + join, (n, now) => {
    const i = n - skip;
    if (i < 0) return;
    if (i < rows) return P.set(now, i * POINTS * 3);
    const o = (i - rows) * POINTS * 3,
      k = (i - rows) / join;
    for (let p = 0; p < POINTS * 3; p++) P[o + p] = now[p] * (1 - k) + P[o + p] * k;
  });
  const a = new T.Vector3(),
    b = new T.Vector3();
  for (let n = 0; n < rows; n++) {
    const p = (v, i, j) => v.fromArray(P, (n * POINTS + at(Math.min(ACROSS, Math.max(0, i)), Math.min(DOWN, Math.max(0, j)))) * 3);
    for (let j = 0; j <= DOWN; j++)
      for (let i = 0; i <= ACROSS; i++) {
        const o = (n * POINTS * 2 + at(i, j)) * 4;
        p(a, i, j);
        out.set([half(a.x / SIZE[0]), half(a.y / SIZE[1]), half(a.z / SIZE[0]), half(1)], o);
        const along = p(a, i + 1, j)
            .sub(p(b, i - 1, j))
            .clone(),
          up = p(a, i, j + 1).sub(p(b, i, j - 1));
        along.cross(up).normalize();
        out.set([half(along.x), half(along.y), half(along.z), half(1)], o + POINTS * 4);
      }
  }
  const t = new T.DataTexture(out, POINTS * 2, rows, T.RGBAFormat, T.HalfFloatType);
  t.minFilter = t.magFilter = T.LinearFilter; // between two moments; the points themselves are met in the middle
  t.wrapT = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/* A flag: the sheet that it has to be made of, one long and one high, the pole at its left, and the shape for its material (shape, matter/placing.js). Every thing in many() has a moment and a speed of its own */
export const sheet = () => new T.PlaneGeometry(1, 1, ACROSS, DOWN).translate(0.5, 0.5, 0);
let made = null;
export function flying() {
  made ||= texture(picture());
  const own = attribute('iP', 'vec4'),
    luck = chance(own.xz.add(own.y)),
    when = time => fract(time.div(LONG).mul(luck.mul(4).floor().mul(0.08).add(0.9)).add(luck.mul(7.31))),
    point = uv().x.mul(ACROSS).add(0.5).floor().add(uv().y.mul(DOWN).add(0.5).floor().mul(COLUMNS)),
    look = (from, time) => made.sample(vec2(point.add(0.5 + from).div(POINTS * 2), when(time))).level(0).xyz;
  return { at: look(0, Clock.now), normal: normalize(look(POINTS, Clock.now)), was: look(0, Clock.now.sub(View.since)) };
}
