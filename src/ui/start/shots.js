/* The camera moves behind the start screen. The vehicle always drives straight on, along x; the camera goes with it.
   A move gives, for u from 0 (its start) to 1 (its end; a little beyond it goes on): { eye, at, up, close, on }.  eye: where the camera stands, at: what it looks at, in metres; close: how much larger than what just fits into its place on the screen; on: a spot to keep there instead of the whole vehicle, and how strongly (0 to 1).
   L, T: length and height of the vehicle; s: 1 or -1, the side it is seen from; wide: the screen is wider than high. Add a move here and it is used */
const mix = (a, b, u) => a + (b - a) * u, UP = [0, 1, 0];
export const SHOTS = {
  /* low before the nose, sliding round to the side */
  nose: (u, { L, T, s }) => ({ eye: [mix(1.25, .7, u) * L, mix(.34, .62, u) * T, s * mix(.5, 1.25, u) * L], at: [mix(.2, .05, u) * L, .42 * T, 0], close: mix(1.04, .94, u) }),
  /* beside it, from the tail forward */
  beside: (u, { L, T, s }) => ({ eye: [mix(-.62, .5, u) * L, .72 * T, s * 1.3 * L], at: [mix(-.12, .1, u) * L, .45 * T, 0], close: mix(.94, 1.02, u) }),
  /* right behind, near the road, then rising */
  chase: (u, { L, T, s }) => ({ eye: [-mix(1.15, 1.45, u) * L, mix(.42, 1.75, u) * T, s * mix(.62, .4, u) * L], at: [.1 * L, .45 * T, 0], close: mix(1.02, .9, u) }),
  /* from above, along the body */
  above: (u, { L, wide, s }) => ({ eye: [mix(-.5, .34, u) * L, 2.1 * L, s * mix(.12, -.04, u) * L], at: [mix(-.14, .1, u) * L, 0, 0], up: wide ? [0, 0, -1] : [1, 0, 0], close: mix(.98, .92, u) }),
  /* a wheel filling the picture, then all of it */
  wheel: (u, { L, T, s, axle, R }) => { const e = u < 1 ? u * u * (3 - 2 * u) : u; return { eye: [axle + mix(.12, axle > 0 ? .34 : -.34, e) * L, mix(R * .9, .62 * T, e), s * mix(.95, 1.3, e) * L], at: [axle * (1 - e), mix(R, .45 * T, e), 0], close: mix(2.7, .96, e), on: { p: [axle, R, s * .2 * L], k: 1 - e } }; },
  /* half round, from the tail to the nose */
  orbit: (u, { L, T, s }) => { const a = mix(2.65, .5, u); return { eye: [Math.cos(a) * 1.4 * L, mix(1.25, .8, u) * T, s * Math.sin(a) * 1.4 * L], at: [0, .44 * T, 0], close: .95 }; }
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => a.map((x, i) => x + b[i] * k), len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/* A camera: { eye, f, r, u, n }: where it stands, where it looks, its right and up, and the lens: how large across and up, and how far the middle of the picture lies off its axis.
   This one shows the vehicle in that part of the screen. box: { lo, hi }, the vehicle's corners. zone: { x, y, w, h }, in points, of a screen of W by H */
export function camera({ eye, at, up = UP, close = 1, on }, { lo, hi }, zone, W, H) {
  const f = unit(add(at, eye, -1)), r = unit(cross(f, up)), u = cross(r, f), flat = p => { const d = add(p, eye, -1), w = Math.max(.35, dot(d, f)); return [dot(d, r) / w, dot(d, u) / w]; }; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < 8; i++) { const [x, y] = flat([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : 0, i & 4 ? hi[2] : lo[2]]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const q = Math.min(zone.w / (x1 - x0), zone.h / (y1 - y0)) * close; let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; if (on) { const [x, y] = flat(on.p); cx = mix(cx, x, on.k); cy = mix(cy, y, on.k); }
  const nx = 2 * q / W, ny = 2 * q / H; return { eye, f, r, u, n: [nx, ny, (zone.x + zone.w / 2) / W * 2 - 1 - nx * cx, 1 - (zone.y + zone.h / 2) / H * 2 - ny * cy] };
}
/* the same as one matrix, from metres to the screen (-1 to 1), as neon.js uses it */
export function matrix({ eye, f, r, u, n }) { const M = Array(16).fill(0); [add(r.map(t => t * n[0]), f, n[2]), add(u.map(t => t * n[1]), f, n[3]), f, f].forEach((l, i) => { for (let c = 0; c < 3; c++) M[c * 4 + i] = l[c]; M[12 + i] = -dot(l, eye); }); return M; }
/* and back: a camera out of a matrix and the place where it stands */
export function parts({ M, eye }) { const row = i => [M[i], M[4 + i], M[8 + i]], w = len(row(3)), f = unit(row(3)), a = row(0).map(v => v / w), b = row(1).map(v => v / w), cx = dot(a, f), cy = dot(b, f), r = add(a, f, -cx), u = add(b, f, -cy); return { eye, f, r: unit(r), u: unit(u), n: [len(r), len(u), cx, cy] }; }
/* the way from one camera to another, around the vehicle: a camera for e from 0 to 1 */
export function between(A, B) {
  const turn = ([x, y, z], q) => [x * Math.cos(q) + z * Math.sin(q), y, z * Math.cos(q) - x * Math.sin(q)], way = p => Math.atan2(-p.eye[2], p.eye[0]); let q = way(B) - way(A); q -= Math.round(q / 2 / Math.PI) * 2 * Math.PI; const all = (a, b, e) => a.map((x, i) => x + (b[i] - x) * e);
  return e => { const v = k => all(turn(A[k], q * e), turn(B[k], q * (e - 1)), e), eye = v('eye'), f = unit(v('f')), u0 = v('u'), u = unit(add(u0, f, -dot(u0, f))); return { eye, f, r: cross(f, u), u, n: all(A.n, B.n, e) }; };
}
