/* A vehicle as lines, for the start screen and the list of vehicles: the sharp edges of its model, cuts through its skin, and circles for the wheels; only what can be seen from outside. Works on what src/io/unpack.js made.
   Gives nine whole numbers for each line: two points in tenths of a millimetre, and the direction in which that spot faces, ten thousand long. The body comes first, then the front wheel, then the rear one, so that these can turn; the first nine numbers say how many lines each has, and x of the axle and radius of both (src/ui/start/neon.js) */
const EDGES = 1500, CUTS = 1500, SHORT = { paint: .05, body: .05, glass: .05, led: .04, ledr: .03, gap: .06, mirror: .03, plate: .03, stop: .03, tail: .03, rim: .05, chrome: .05, reflector: .05 };      // how many lines at most; the shortest edge worth drawing, in metres, for each material
const SKIN = /^(paint\d?|body|glass|gloss|seat|leather|skin2?|helmet|cloth|white|red)$/, CLEAR = /^(clear|screen|tint)$/, THIN = .82;      // the cosine from which on an edge counts as sharp
const powers = n => { let k = 1; while (k < n) k *= 2; return k; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/* the corners of a part without doubles, half a millimetre apart */
function weld(pos, put) {
  const n = pos.length / 3, size = powers(n * 2), slot = new Int32Array(size).fill(-1), same = new Uint32Array(n), at = new Float32Array(n * 3), key = new Int32Array(n * 3); let c = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.round(pos[i * 3] * 2000), b = Math.round(pos[i * 3 + 1] * 2000), d = Math.round(pos[i * 3 + 2] * 2000); let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(d, 83492791)) & size - 1, j;
    while ((j = slot[h]) >= 0 && !(key[j * 3] === a && key[j * 3 + 1] === b && key[j * 3 + 2] === d)) h = h + 1 & size - 1;
    if (j < 0) { slot[h] = j = c++; key[j * 3] = a; key[j * 3 + 1] = b; key[j * 3 + 2] = d; put(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], at, j * 3); } same[i] = j;
  }
  return { same, at };
}
/* pictures of the distance, from 25 sides: what a point has to pass to be seen from outside */
function outside(pieces, L, T) {
  const N = 760, R = Math.hypot(L / 2, T / 2, 1) + .05, k = N / 2 / R, mid = [0, T / 2, 0], views = [[0, 90]]; for (let a = 0; a < 360; a += 30) for (const e of [4, 34]) views.push([a, e]);
  const maps = views.map(([a, e]) => {
    a *= Math.PI / 180; e *= Math.PI / 180; const f = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], r = [-Math.sin(a), 0, Math.cos(a)], u = [f[1] * r[2], f[2] * r[0] - f[0] * r[2], -f[1] * r[0]], D = new Float32Array(N * N).fill(-99), flat = (at, i) => { const x = at[i] - mid[0], y = at[i + 1] - mid[1], z = at[i + 2] - mid[2]; return [(x * r[0] + z * r[2]) * k + N / 2, (x * u[0] + y * u[1] + z * u[2]) * k + N / 2, x * f[0] + y * f[1] + z * f[2]]; };
    for (const { at, tri, clear } of pieces) if (!clear) for (let i = 0; i < tri.length; i += 3) {
      const [x0, y0, d0] = flat(at, tri[i] * 3), [x1, y1, d1] = flat(at, tri[i + 1] * 3), [x2, y2, d2] = flat(at, tri[i + 2] * 3), area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(area) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), yb = Math.min(N - 1, Math.floor(Math.max(y0, y1, y2))); y <= yb; y++) for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), xb = Math.min(N - 1, Math.floor(Math.max(x0, x1, x2))); x <= xb; x++) { const b = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / area, c = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / area; if (b < 0 || c < 0 || b + c > 1) continue; const d = d0 + (d1 - d0) * b + (d2 - d0) * c, q = y * N + x; if (d > D[q]) D[q] = d; }
    }
    return { D, flat };
  });
  return (p, tol = .014) => maps.some(({ D, flat }) => { const [x, y, d] = flat(p, 0), X = Math.round(x), Y = Math.round(y); if (X < 1 || Y < 1 || X > N - 2 || Y > N - 2) return true; let front = 99; for (const q of [0, 1, -1, N, -N]) front = Math.min(front, D[Y * N + X + q]); return d > front - tol; });
}
const far = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-12, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)); return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1], p[2] - a[2] - t * d[2]); };
/* which points of a curve are enough to draw it within e */
function few(P, e, from = 0, to = P.length - 1) { let m = 0, k = 0; for (let i = from + 1; i < to; i++) { const d = far(P[i], P[from], P[to]); if (d > m) { m = d; k = i; } } return m < e ? [from, to] : [...few(P, e, from, k).slice(0, -1), ...few(P, e, k, to)]; }
/* pieces [a, b, direction] joined to curves, straight on where they meet; each drawn with as few lines as will do. Gives [length, lines] */
function join(segs, least, e) {
  const key = p => p.map(x => Math.round(x * 1500)).join(), ends = new Map(), used = new Uint8Array(segs.length), out = [], note = (q, i) => { const l = ends.get(q); if (l) l.push(i); else ends.set(q, [i]); }, K = segs.map(([a, b], i) => { const p = [key(a), key(b)]; note(p[0], i); note(p[1], i); return p; });
  const walk = (q, from, at) => { const l = []; for (; ;) { let best = -1, m = -2; for (const j of ends.get(q)) if (!used[j]) { const o = segs[j][K[j][0] === q ? 1 : 0], c = ((o[0] - at[0]) * (at[0] - from[0]) + (o[1] - at[1]) * (at[1] - from[1]) + (o[2] - at[2]) * (at[2] - from[2])) / (dist(o, at) * dist(at, from) || 1); if (c > m) { m = c; best = j; } } if (best < 0) return l; used[best] = 1; const o = K[best][0] === q ? 1 : 0; from = at; at = segs[best][o]; l.push([at, best]); q = K[best][o]; } };
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue; used[i] = 1; const [a, b] = segs[i], f = walk(K[i][1], a, b), h = walk(K[i][0], b, a).reverse(), pts = [...h.map(q => q[0]), a, b, ...f.map(q => q[0])], own = [...h.map(q => q[1]), i, ...f.map(q => q[1])]; let l = 0; for (let j = 1; j < pts.length; j++) l += dist(pts[j], pts[j - 1]); if (l < least) continue;
    const m = pts.length >> 1, pick = dist(pts[0], pts[pts.length - 1]) > 1e-3 ? few(pts, e) : [...few(pts, e, 0, m).slice(0, -1), ...few(pts, e, m)], set = []; for (let j = 1; j < pick.length; j++) set.push([pts[pick[j - 1]], pts[pick[j]], segs[own[Math.min(own.length - 1, pick[j - 1] + pick[j] >> 1)]][2]]); out.push([l, set]);
  }
  return out;
}
/* the longest curves, until there are enough lines */
const best = (curves, most) => { const l = []; for (const [, set] of curves.sort((p, q) => q[0] - p[0])) if (l.length + set.length <= most) l.push(...set); return l; };

export function trace({ meta, parts }) {
  const { ax, R = [.33], z } = meta, L = meta.L || 4, boxes = parts.filter(p => !/^w[fr]$/.test(p.n)).map(p => p.box), top = Math.max(...boxes.map(b => b[1][1])), half = Math.max(...boxes.map(b => Math.max(b[1][2], -b[0][2]))), pieces = [];
  for (const p of parts) {
    if (p.n === 'needle') continue; const w = p.n === 'wf' ? 0 : p.n === 'wr' ? 1 : -1;
    for (const s of w >= 0 ? z && z[w] ? p.side ? [p.side] : [1, -1] : [0] : p.n !== 'full' && !p.once ? [1, -1] : [1]) {
      const flip = w >= 0 ? s < 0 && !p.side ? -1 : 1 : s, { same, at } = weld(p.pos, (x, y, q, a, i) => { a[i] = w < 0 ? x : x + ax[w]; a[i + 1] = w < 0 ? y : y + R[w]; a[i + 2] = q * flip + (w >= 0 && z && z[w] ? s * z[w] : 0); }); pieces.push({ at, tri: Uint32Array.from(p.ix, i => same[i]), flip, w, name: p.m || '', rider: !!p.rider, clear: CLEAR.test(p.m) });
    }
  }
  const seen = outside(pieces, L, top), step = L / 36, planes = [[0, []], [2, [0, .28, .55, .78].flatMap(k => k ? [k * half, -k * half] : [0]).map(v => v + .0011)], [1, [.40, .52, .64, .76, .88].map(k => k * top)]]; for (let x = -L / 2; x < L / 2; x += step) planes[0][1].push(x + .0013); planes[1][1].sort((a, b) => a - b);
  const edges = [], cuts = [], wheels = [[], []], mid = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), three = (a, b) => [.2, .5, .8].filter(t => seen(mid(a, b, t))).length > 1;
  for (const { at, tri, flip, w, name, rider } of pieces) {
    const F = tri.length / 3, size = powers(F * 3), slot = new Int32Array(size).fill(-1), E = new Uint32Array(F * 6), first = new Int32Array(F * 3), nrm = new Float32Array(F * 3), state = new Uint8Array(F * 3), turn = new Float32Array(F * 9), cut = w < 0 && (rider || SKIN.test(name)), sharp = w < 0 ? !rider : /^(rim|body)/.test(name), segs = new Map(), P = i => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]; let c = 0; if (!cut && !sharp) continue;
    for (let i = 0; i < F; i++) {
      const t = [tri[i * 3], tri[i * 3 + 1], tri[i * 3 + 2]], [a, b, d] = t.map(k => k * 3), ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[d] - at[a], vy = at[d + 1] - at[a + 1], vz = at[d + 2] - at[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-10) continue; const k = flip / l; nrm[i * 3] = nx * k; nrm[i * 3 + 1] = ny * k; nrm[i * 3 + 2] = nz * k;
      if (cut) for (const [axis, list] of planes) {
        const A = at[a + axis], B = at[b + axis], D = at[d + axis], lo = Math.min(A, B, D), hi = Math.max(A, B, D);
        for (let j = axis ? 0 : Math.max(0, Math.ceil((lo + L / 2 - .0013) / step)); j < list.length && (axis || list[j] < hi); j++) { const v = list[j]; if (v <= lo || v >= hi) continue; const h = []; for (const [f, g] of [[a, b], [b, d], [d, a]]) if ((at[f + axis] - v) * (at[g + axis] - v) < 0) { const r = (v - at[f + axis]) / (at[g + axis] - at[f + axis]); h.push([0, 1, 2].map(k => at[f + k] + (at[g + k] - at[f + k]) * r)); }
          if (h.length === 2 && seen(mid(h[0], h[1], .5))) { const id = axis * 1000 + j; if (!segs.has(id)) segs.set(id, []); segs.get(id).push([h[0], h[1], [nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]]]); } }
      }
      if (sharp) for (let e = 0; e < 3; e++) {
        const p0 = Math.min(t[e], t[(e + 1) % 3]), p1 = Math.max(t[e], t[(e + 1) % 3]); let h = (Math.imul(p0, 73856093) ^ Math.imul(p1, 19349663)) & size - 1, j; while ((j = slot[h]) >= 0 && !(E[j * 2] === p0 && E[j * 2 + 1] === p1)) h = h + 1 & size - 1;
        if (j < 0) { slot[h] = c; E[c * 2] = p0; E[c * 2 + 1] = p1; first[c] = i; state[c++] = 1; } else { const q = first[j] * 3; state[j] = state[j] === 1 && nrm[q] * nrm[i * 3] + nrm[q + 1] * nrm[i * 3 + 1] + nrm[q + 2] * nrm[i * 3 + 2] > THIN ? 2 : 3; if (state[j] === 3) for (let k = 0; k < 3; k++) turn[j * 3 + k] = nrm[q + k] + nrm[i * 3 + k]; }
      }
    }
    for (const l of segs.values()) cuts.push(...join(l, .1, .005));
    const list = []; for (let j = 0; j < c; j++) if (state[j] !== 2) { const a = P(E[j * 2]), b = P(E[j * 2 + 1]); if (!three(a, b)) continue; const q = first[j] * 3, n = state[j] === 1 ? [nrm[q], nrm[q + 1], nrm[q + 2]] : [turn[j * 3], turn[j * 3 + 1], turn[j * 3 + 2]], m = Math.hypot(...n) || 1; list.push([a, b, n.map(x => x / m)]); }
    (w < 0 ? edges : wheels[w]).push(...join(list, SHORT[name.replace(/\d$/, '')] || .08, .004));
  }
  const out = [...best(edges, EDGES), ...best(cuts, CUTS)], rims = wheels.map((l, w) => { for (const c of l) { const r = c[1].flatMap(([a, b]) => [a, b]).map(p => Math.hypot(p[0] - ax[w], p[1] - (R[w] || R[0]))); c[0] += 12 * (Math.max(...r) - Math.min(...r)); } return best(l, 420); });      // the spokes before the many circles
  for (const w of [0, 1]) for (const s of [1, -1]) for (const r of [1, .72]) for (let i = 0; i < 30; i++) { const c = (z && z[w] ? z[w] + .1 : .05) * s, [a, b] = [i, i + 1].map(k => [ax[w] + r * R[w] * Math.cos(k * Math.PI / 15), R[w] + r * R[w] * Math.sin(k * Math.PI / 15), c]); rims[w].push([a, b, [0, 0, s]]); }
  const whole = x => Math.max(-32767, Math.min(32767, Math.round(x * 1e4)));
  return Int16Array.from([out.length, rims[0].length, rims[1].length, ...[ax[0], R[0], ax[1], R[1] || R[0]].map(whole), 0, 0, ...[...out, ...rims[0], ...rims[1]].flat(2).map(whole)]);
}
