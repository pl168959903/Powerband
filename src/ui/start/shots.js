/* The camera moves behind the start screen. The vehicle always drives straight on, along x; the camera goes with it.
   A shot: { ms, kind, side, go }.  ms: how long it is.  kind: calm (shows the vehicle), move, punch (short and hard); neon.js cuts them together in this order.  side: seen from this side only.  need(c): whether it can be used here, if not always.
   go(u, c), u from 0 (its start) to 1 (its end; it may be held longer, then u goes on and the camera must still move a little; the shot bends u itself), gives { eye, at, up, close | lens, on, off, roll, trail, tails }.
   eye: where the camera stands, at: what it looks at, in metres.  close: how much larger than what just fits into its place on the screen; when the distance changes and this does not, only what lies behind the vehicle does (a dolly zoom).  lens: a fixed lens instead, looking straight at `at`: the vehicle may grow out of the picture or away (take() helps).  on: a spot to keep in the middle instead of the whole vehicle, and how strongly (0 to 1).  off: how far from the middle, in shares of the width and height of the place.  roll: radians.  trail: how much of the picture before stays (0 to .9), as on a long exposure.  tails: how bright the light of the tail lamps is, drawn out behind the vehicle (0 to 1)
   c: L, T, B: length, height and half the width of the vehicle; axle, R: x of one of its axles and the radius of its wheels; s: 1 or -1, the side it is seen from; wide: the place on the screen is wider than high; rail: z of the rail on the right of the road, if there is one. Add a shot here and it is used */
const mix = (a, b, u) => a + (b - a) * u, UP = [0, 1, 0], RAD = Math.PI / 180;
/* the curves. All go on slowly after 1, because a shot may be held a little longer than it says */
const S = (a, b, u) => { const x = Math.min(1, Math.max(0, (u - a) / (b - a))); return x * x * x * (x * (x * 6 - 15) + 10); };      // from a to b, soft at both ends
const settle = u => 1 - Math.pow(1 - Math.min(1, u), 3) + .05 * u;                 // quick at first, then hardly moving
const ramp = (u, a, b, k) => (1 - k) * u + k * S(a, b, u);                          // creeps; between a and b it rushes through the share k of the way
/* a camera around the vehicle: degrees from the nose (0) over the side (90) to the tail (180); distance in lengths; height in heights of the vehicle */
const ring = (a, d, y, { L, T, s }) => [Math.cos(a * RAD) * d * L, Math.max(.16, y * T), s * Math.sin(a * RAD) * d * L];
/* lens so that the vehicle, seen from `a` degrees at d lengths, is `share` of the width of its place */
const take = (share, a, d) => share * d / (Math.abs(Math.sin(a * RAD)) + .42 * Math.abs(Math.cos(a * RAD)));
export const SHOTS = {
  /* the front corner from close by, then back until all of it is there */
  nose: { ms: 4200, kind: 'calm', go(u, c) { const { L, T, s, wide } = c, e = settle(u); return { eye: ring(mix(64, 20, e), mix(.92, 1.28, e), mix(.24, .36, e), c), at: [mix(.30, .08, e) * L, .42 * T, 0], close: mix(wide ? 1.3 : 1.9, 1.08, e), on: { p: [.30 * L, .4 * T, s * .3 * T], k: (wide ? .35 : .8) * (1 - e) }, off: [0, wide ? 0 : .06], roll: s * mix(-.10, .015, e) }; } },
  /* beside it: falls back to the tail, waits, and runs up to the front wheel */
  beside: { ms: 5200, kind: 'move', go(u, c) { const { L, T, s, wide } = c, a1 = S(0, .44, u), a2 = S(.50, .92, u), a = 97 + 45 * a1 - 66 * a2 + 4 * u, d = .86 + .62 * a1 - .60 * a2; return { eye: ring(a, d, .58 - .10 * a1 - .10 * a2, c), at: [(.10 - .16 * a1 + .30 * a2) * L, .44 * T, 0], close: (wide ? 1.12 : 1.6) - (wide ? .16 : .36) * a1 + (wide ? .16 : .5) * a2, on: { p: [(.02 + .30 * a2) * L, .42 * T, s * .4 * T], k: Math.max(1 - a1, a2) * (wide ? .3 : .8) }, off: [(.12 * a1 - .12 * a2) * .6, 0], roll: s * (.035 * a1 - .06 * a2) }; } },
  /* behind the rail at the edge of the road, which runs along below the picture */
  rail: { ms: 3800, kind: 'move', side: 1, need: c => c.rail, go(u, c) { const { L, T, wide, rail } = c, e = S(0, 1, u) * .8 + .2 * u; return { eye: [mix(-.75, .55, e) * L, mix(.42, 1.12, S(.1, .8, u)), rail + .95], at: [mix(-.12, .16, e) * L, .45 * T, 0], close: mix(wide ? 1.02 : 1.35, wide ? 1.16 : 1.6, e), on: { p: [mix(-.18, .24, e) * L, .45 * T, .5], k: wide ? .3 : .9 }, off: [mix(.10, -.12, e), 0] }; } },
  /* it comes straight at the camera, brushes past, and the camera is flung round after it */
  pass: { ms: 3400, kind: 'punch', go(u, c) { const { L, T, s, B, wide } = c, e = .16 * u + .84 * S(.10, .72, u), x = mix(5.4, -4.4, e), z = B / L + .17, a = Math.atan2(z, x) / RAD, d = Math.hypot(x, z), late = Math.exp(-x * x * 1.6); return { eye: [x * L, .30 * T, s * z * L], at: [0, .46 * T, 0], lens: take(mix(mix(.40, 1.75, Math.exp(-x * x * .55)), wide ? .55 : .7, S(.6, .9, u) * (x < 0 ? 1 : 0)), a, d), off: [s * .4 * x * late, 0], roll: s * -.16 * late, trail: .86 * late }; } },
  /* up from the rear wheel, over the shoulder and round to the nose */
  crane: { ms: 5600, kind: 'calm', go(u, c) { const { L, T, s, R, wide } = c, e = ramp(u, .16, .80, .82), k = 1 - S(.05, .5, u); return { eye: ring(mix(132, 26, e), .74 + .62 * Math.sin(Math.min(1, e) * 1.5), .34 + .65 * L / T * e * (1 - .42 * e), c), at: [mix(-.27, .04, e) * L, mix(R, .40 * T, e), 0], close: mix(wide ? 2.1 : 2.6, wide ? 1.02 : 1.12, S(.05, .75, u)), on: { p: [-.28 * L, R * 1.1, s * .2 * L], k }, off: [0, .05 * e], roll: s * .11 * Math.sin(Math.PI * Math.min(1, e)) }; } },
  /* right behind it, catching up, and then a look over the roof */
  chase: { ms: 4400, kind: 'move', go(u, c) { const { L, T, s, wide } = c, e = settle(u), v = S(.45, 1, u); return { eye: [-mix(3.4, .98, e) * L, mix(.22, .52, v) * T, s * .02 * L], at: [.3 * L, mix(.42, .46, v) * T, 0], close: mix(.62, wide ? 1.0 : .98, e), off: [0, wide ? .04 : .12], tails: T > .45 * L ? 0 : 1 - .6 * v }; } },
  /* the face of it, always as large, while the road opens up behind (a dolly zoom) */
  face: { ms: 4000, kind: 'calm', go(u, c) { const { L, T, s, wide } = c, e = S(.05, .85, u) * .92 + .08 * u; return { eye: [Math.exp(mix(Math.log(7), Math.log(.98), e)) * L, .40 * T, s * .015 * L], at: [0, .44 * T, 0], close: mix(.80, 1.06, e), off: [0, wide ? 0 : .06] }; } },
  /* from straight above, turning until the lanes stand upright, and up */
  above: { ms: 4000, kind: 'calm', go(u, c) { const { L, s, wide } = c, e = settle(u), q = s * mix(74, 0, e) * RAD - s * .05 * u, up = [Math.cos(q), 0, Math.sin(q)]; return { eye: [mix(.10, -.10, e) * L, mix(1.05, 3.1, e) * L, 0], at: [mix(.10, -.10, e) * L, 0, .0001], up: wide ? [up[2], 0, -up[0]] : up, close: mix(1.5, .92, e), off: [0, 0], tails: e }; } },
  /* down from high behind, out of a lean, until it runs level beside the tail */
  dive: { ms: 4600, kind: 'move', go(u, c) { const { L, T, s, wide } = c, e = S(0, .56, u), f = S(.56, 1, u) + .1 * u; return { eye: [-(3.0 - 1.72 * e - .22 * f) * L, mix(2.0 * L, .5 * T, e), s * (mix(1.5, .30, e) + .42 * f) * L], at: [mix(1.0, .06, e) * L, .45 * T * e, 0], close: mix(.42, wide ? 1.02 : 1.08, e) + .08 * f, roll: s * .95 * Math.pow(1 - e, 1.3), off: [0, .05 * e], tails: e }; } },
  /* round it from the tail to the nose, most of the way in one rush */
  orbit: { ms: 5200, kind: 'move', go(u, c) { const { L, T, s, wide } = c, e = ramp(u, .34, .58, .80), v = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - .34) / .24))) * (u > .34 && u < .58 ? 1 : 0); return { eye: ring(mix(158, 22, e), 1.30 - .12 * v, mix(.9, .42, e), c), at: [0, .44 * T, 0], close: (wide ? 1.05 : 1.16) - .10 * v, off: [0, .04], roll: s * -.10 * v, trail: .72 * v }; } },
  /* along the flank, close enough to touch */
  skim: { ms: 3600, kind: 'punch', go(u, c) { const { L, T, s, B, wide } = c, e = .35 * u + .65 * S(.05, .95, u), x = mix(-.44, .33, e); return { eye: [(x - .13) * L, mix(.72, .60, e) * T, s * (B + .20 * L)], at: [(x + .02) * L, mix(.62, .46, e) * T, s * B * .9], lens: (wide ? 1.1 : .95), roll: s * mix(.07, -.05, e) }; } },
  /* a wheel that fills the picture, then all of it at once */
  wheel: { ms: 3800, kind: 'punch', go(u, c) { const { L, T, s, axle, R, wide } = c, e = S(.26, .60, u), f = Math.max(0, u - .55), a = (axle > 0 ? 36 : 144) + (axle > 0 ? -9 : 9) * f, r = ring(a, 1.24, .5, c), big = (wide ? .62 : .88) * .62 * L / (2 * R); return { eye: [mix(axle + (.10 - .16 * u) * L, r[0], e), mix(R * .85, r[1], e), mix(s * .62 * L, r[2], e)], at: [axle * (1 - e), mix(R, .44 * T, e), 0], lens: Math.exp(mix(Math.log(big), Math.log(take(wide ? .95 : 1.08, a, 1.24)), e)) * (1 - .05 * f), roll: s * .09 * (1 - e), trail: .55 * Math.sin(Math.PI * e) }; } }
};

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => a.map((x, i) => x + b[i] * k), len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/* A camera: { eye, f, r, u, n }: where it stands, where it looks, its right and up, and the lens: how large across and up, and how far the middle of the picture lies off its axis.
   This one shows the vehicle in that part of the screen. box: { lo, hi }, the vehicle's corners. zone: { x, y, w, h }, in points, of a screen of W by H */
export function camera({ eye, at, up = UP, close = 1, on, lens, off = [0, 0], roll = 0 }, { lo, hi }, zone, W, H) {
  const f = unit(add(at, eye, -1)), r0 = unit(cross(f, up)), u0 = cross(r0, f), c = Math.cos(roll), z = Math.sin(roll), r = r0.map((x, i) => x * c + u0[i] * z), u = u0.map((x, i) => x * c - r0[i] * z), flat = p => { const d = add(p, eye, -1), w = Math.max(.35, dot(d, f)); return [dot(d, r) / w, dot(d, u) / w]; }; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < 8; i++) { const [x, y] = flat([i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : 0, i & 4 ? hi[2] : lo[2]]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const q = lens ? lens * Math.min(zone.w, 1.5 * zone.h) : Math.min(zone.w / (x1 - x0), zone.h / (y1 - y0)) * close; let cx = lens ? 0 : (x0 + x1) / 2, cy = lens ? 0 : (y0 + y1) / 2; if (on) { const [x, y] = flat(on.p); cx = mix(cx, x, on.k); cy = mix(cy, y, on.k); }
  const nx = 2 * q / W, ny = 2 * q / H; return { eye, f, r, u, n: [nx, ny, (zone.x + zone.w * (.5 + off[0])) / W * 2 - 1 - nx * cx, 1 - (zone.y + zone.h * (.5 + off[1])) / H * 2 - ny * cy] };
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
