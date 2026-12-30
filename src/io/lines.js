/* A vehicle as lines, for the start screen: the sharp edges of its model, cuts through the body, and circles for the wheels.
   Gives nine whole numbers for each line: two points in tenths of a millimetre, and the direction in which that spot faces, ten thousand long. Works on what unpack.js made */
const MOST = 1500, KEEP = { paint: .03, body: .03, glass: .03, gloss: .04, led: .03, ledr: .02, gap: .05, black: .06, chrome: .03, reflector: .04, mirror: .02, plate: .02, stop: .02, tail: .02, metal: .04, alu: .05, frame: .04, rim: .045, clear: .02, seat: .04, leather: .04 }, SKIN = /^(paint\d?|body|glass|gloss|seat|leather|skin2?|helmet|cloth)$/;
const powers = n => { let k = 1; while (k < n) k *= 2; return k; };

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
const far = (p, a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-12, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l)); return Math.hypot(p[0] - a[0] - t * d[0], p[1] - a[1] - t * d[1], p[2] - a[2] - t * d[2]); };
/* which points of a curve are enough to draw it within e */
function few(P, e, from = 0, to = P.length - 1) { let m = 0, k = 0; for (let i = from + 1; i < to; i++) { const d = far(P[i], P[from], P[to]); if (d > m) { m = d; k = i; } } return m < e ? [from, to] : [...few(P, e, from, k).slice(0, -1), ...few(P, e, k, to)]; }

export function trace({ meta, parts }) {
  const { ax, R = [.33], z } = meta, L = meta.L || 4, boxes = parts.filter(p => !/^w[fr]$/.test(p.n)).map(p => p.box), top = Math.max(...boxes.map(b => b[1][1])), half = Math.max(...boxes.map(b => Math.max(b[1][2], -b[0][2]))), out = [], edges = [], cuts = new Map();
  const step = L / 36, planes = [[0, []], [2, [0, .28, .55, .78].flatMap(k => k ? [k * half, -k * half] : [0]).map(v => v + .0011)], [1, [.40, .52, .64, .76, .88].map(k => k * top)]]; for (let x = -L / 2; x < L / 2; x += step) planes[0][1].push(x + .0013); planes[1][1].sort((a, b) => a - b);
  for (const p of parts) {
    if (p.n === 'needle' || p.rider && !SKIN.test(p.m)) continue; const w = p.n === 'wf' ? 0 : p.n === 'wr' ? 1 : -1, name = p.m || '', keep = KEEP[name.replace(/\d$/, '')] || KEEP[name], cut = w < 0 && SKIN.test(name); if (w >= 0 && !/^rim/.test(name) || !keep && !cut) continue;
    const sides = w >= 0 ? z && z[w] ? p.side ? [p.side] : [1, -1] : [0] : p.n !== 'full' && !p.once ? [1, -1] : [1], piv = /^(pop|wing)$/.test(p.n) ? [0, 0] : null;
    for (const s of sides) {
      const flip = w >= 0 ? s < 0 && !p.side ? -1 : 1 : s, { same, at } = weld(p.pos, (x, y, q, a, i) => { a[i] = w < 0 ? x : x + ax[w]; a[i + 1] = w < 0 ? y : y + R[w]; a[i + 2] = q * flip + (w >= 0 && z && z[w] ? s * z[w] : 0); }), ix = p.ix, F = ix.length / 3, size = powers(F * 3), slot = new Int32Array(size).fill(-1), E = new Uint32Array(F * 6), first = new Int32Array(F * 3), nrm = new Float32Array(F * 3), state = new Uint8Array(F * 3), turn = new Float32Array(F * 9); let c = 0;
      for (let i = 0; i < F; i++) {
        const t = [same[ix[i * 3]], same[ix[i * 3 + 1]], same[ix[i * 3 + 2]]], [a, b, d] = t.map(k => k * 3), ux = at[b] - at[a], uy = at[b + 1] - at[a + 1], uz = at[b + 2] - at[a + 2], vx = at[d] - at[a], vy = at[d + 1] - at[a + 1], vz = at[d + 2] - at[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-10) continue; const k = flip / l; nrm[i * 3] = nx * k; nrm[i * 3 + 1] = ny * k; nrm[i * 3 + 2] = nz * k;
        if (cut) for (const [axis, list] of planes) {
          const A = at[a + axis], B = at[b + axis], D = at[d + axis], lo = Math.min(A, B, D), hi = Math.max(A, B, D);
          for (let j = axis ? 0 : Math.max(0, Math.ceil((lo + L / 2 - .0013) / step)); j < list.length && (axis || list[j] < hi); j++) { const v = list[j]; if (v <= lo || v >= hi) continue; const h = []; for (const [f, g] of [[a, b], [b, d], [d, a]]) if ((at[f + axis] - v) * (at[g + axis] - v) < 0) { const r = (v - at[f + axis]) / (at[g + axis] - at[f + axis]); h.push([0, 1, 2].map(k => at[f + k] + (at[g + k] - at[f + k]) * r)); }
            if (h.length === 2) { const id = `${name}|${s}|${axis}|${j}`; if (!cuts.has(id)) cuts.set(id, []); cuts.get(id).push([h[0], h[1], i, nrm]); } }
        }
        if (keep) for (let e = 0; e < 3; e++) {
          const p0 = Math.min(t[e], t[(e + 1) % 3]), p1 = Math.max(t[e], t[(e + 1) % 3]); let h = (Math.imul(p0, 73856093) ^ Math.imul(p1, 19349663)) & size - 1, j; while ((j = slot[h]) >= 0 && !(E[j * 2] === p0 && E[j * 2 + 1] === p1)) h = h + 1 & size - 1;
          if (j < 0) { slot[h] = c; E[c * 2] = p0; E[c * 2 + 1] = p1; first[c] = i; state[c++] = 1; } else { const q = first[j] * 3; state[j] = state[j] === 1 && nrm[q] * nrm[i * 3] + nrm[q + 1] * nrm[i * 3 + 1] + nrm[q + 2] * nrm[i * 3 + 2] > .82 ? 2 : 3; if (state[j] === 3) for (let k = 0; k < 3; k++) turn[j * 3 + k] = nrm[q + k] + nrm[i * 3 + k]; }
        }
      }
      for (let j = 0; j < c; j++) if (state[j] !== 2) { const a = E[j * 2] * 3, b = E[j * 2 + 1] * 3, l = Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]); if (l < (keep || .05)) continue; const q = state[j] === 1 ? first[j] * 3 : -1, n = q < 0 ? [turn[j * 3], turn[j * 3 + 1], turn[j * 3 + 2]] : [nrm[q], nrm[q + 1], nrm[q + 2]], m = Math.hypot(...n) || 1; edges.push([l, [at[a], at[a + 1], at[a + 2]], [at[b], at[b + 1], at[b + 2]], n.map(x => x / m)]); }
    }
  }
  /* the longest edges, each once */
  const seen = new Set(), at80 = p => p.map(x => Math.round(x * 80)).join(); let k = 0; for (const [, a, b, n] of edges.sort((p, q) => q[0] - p[0])) { if (k >= MOST) break; const x = at80(a), y = at80(b), id = x < y ? x + y : y + x; if (seen.has(id)) continue; seen.add(id); out.push([a, b, n]); k++; }
  /* the cuts: pieces joined to curves, and those drawn with as few lines as will do */
  const key = p => p.map(x => Math.round(x * 1500)).join(), found = [];
  for (const segs of cuts.values()) {
    const ends = new Map(), used = new Uint8Array(segs.length), note = (q, i) => { const l = ends.get(q); if (l) l.push(i); else ends.set(q, [i]); }, K = segs.map(([a, b], i) => { const p = [key(a), key(b)]; note(p[0], i); note(p[1], i); return p; });
    const walk = q => { const l = []; for (; ;) { const j = ends.get(q)?.find(j => !used[j]); if (j === undefined) return l; used[j] = 1; const other = K[j][0] === q ? 1 : 0; l.push([segs[j][other], j]); q = K[j][other]; } };
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue; used[i] = 1; const f = walk(K[i][1]), b = walk(K[i][0]).reverse(), pts = [...b.map(q => q[0]), segs[i][0], segs[i][1], ...f.map(q => q[0])], own = [...b.map(q => q[1]), i, ...f.map(q => q[1])]; let l = 0; for (let j = 1; j < pts.length; j++) l += Math.hypot(...pts[j].map((x, k) => x - pts[j - 1][k])); if (l < .16) continue;
      const mid = pts.length >> 1, pick = Math.hypot(...pts[0].map((x, k) => x - pts[pts.length - 1][k])) > 1e-3 ? few(pts, .006) : [...few(pts, .006, 0, mid).slice(0, -1), ...few(pts, .006, mid)]; const set = []; for (let j = 1; j < pick.length; j++) { const [, , t, nrm] = segs[own[Math.min(own.length - 1, pick[j - 1] + pick[j] >> 1)]]; set.push([pts[pick[j - 1]], pts[pick[j]], [nrm[t * 3], nrm[t * 3 + 1], nrm[t * 3 + 2]]]); } found.push([l, set]);
    }
  }
  k = 0; for (const [, set] of found.sort((p, q) => q[0] - p[0])) { if (k > MOST) break; out.push(...set); k += set.length; }
  for (const w of [0, 1]) for (const s of [1, -1]) for (const r of [1, .72]) for (let i = 0; i < 30; i++) { const c = (z && z[w] ? z[w] + .1 : .05) * s, [a, b] = [i, i + 1].map(k => [ax[w] + r * R[w] * Math.cos(k * Math.PI / 15), R[w] + r * R[w] * Math.sin(k * Math.PI / 15), c]); out.push([a, b, [0, 0, s]]); }
  return Int16Array.from(out.flat(2), x => Math.max(-32767, Math.min(32767, Math.round(x * 1e4))));
}
