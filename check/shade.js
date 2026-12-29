/* How much open sky each point of the vehicle sees, 0 to 1, with the vehicle itself and the road in the way: the soft shadow in gaps and wheel arches. The same reckoning as in the tools that make the other vehicles (shade() in their kit.py).
   tris: 9 figures for each triangle that is in the way */
export function tree(tris) {
  const n = tris.length / 9, ids = new Uint32Array(n).map((_, i) => i), C = new Float32Array(n * 3), B = new Float32Array(n * 6); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = tris[i * 9 + k], b = tris[i * 9 + 3 + k], c = tris[i * 9 + 6 + k]; B[i * 6 + k] = Math.min(a, b, c); B[i * 6 + 3 + k] = Math.max(a, b, c); C[i * 3 + k] = (a + b + c) / 3; }
  const box = [], kid = [], many = []; const BIN = 12;      // box: 6 figures a node. kid: the first child (the second follows it), or with many > 0 the first triangle
  const fit = (a, b) => { const o = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) { const j = ids[i] * 6; if (B[j + k] < o[k]) o[k] = B[j + k]; if (B[j + 3 + k] > o[3 + k]) o[3 + k] = B[j + 3 + k]; } return o; };
  const area = b => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; }, todo = [[0, 0, n]]; box.push(...fit(0, n)); kid.push(0); many.push(0);
  while (todo.length) {
    const [me, a, b] = todo.pop(), size = b - a; if (size <= 4) { kid[me] = a; many[me] = size; continue; }
    let best = null; for (let k = 0; k < 3; k++) {
      let lo = 1e9, hi = -1e9; for (let i = a; i < b; i++) { const c = C[ids[i] * 3 + k]; if (c < lo) lo = c; if (c > hi) hi = c; } if (hi - lo < 1e-6) continue; const f = BIN / (hi - lo) * .99999, bins = Array.from({ length: BIN }, () => [0, 1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
      for (let i = a; i < b; i++) { const q = bins[(C[ids[i] * 3 + k] - lo) * f | 0], j = ids[i] * 6; q[0]++; for (let m = 0; m < 3; m++) { if (B[j + m] < q[1 + m]) q[1 + m] = B[j + m]; if (B[j + 3 + m] > q[4 + m]) q[4 + m] = B[j + 3 + m]; } }
      const sum = l => { let c = 0; const o = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; return l.map(q => { c += q[0]; for (let m = 0; m < 3; m++) { o[m] = Math.min(o[m], q[1 + m]); o[3 + m] = Math.max(o[3 + m], q[4 + m]); } return c * area(o); }); }, L = sum(bins), R = sum([...bins].reverse()).reverse(); for (let i = 0; i < BIN - 1; i++) { const cost = L[i] + R[i + 1]; if (!best || cost < best.cost) best = { cost, k, at: i, lo, f }; }
    }
    let m = a; if (best) for (let i = a; i < b; i++) if (((C[ids[i] * 3 + best.k] - best.lo) * best.f | 0) <= best.at) { const q = ids[i]; ids[i] = ids[m]; ids[m++] = q; } if (m === a || m === b) m = a + b >> 1;
    const c = kid.length; kid[me] = c; many[me] = 0; box.push(...fit(a, m), ...fit(m, b)); kid.push(0, 0); many.push(0, 0); todo.push([c, a, m], [c + 1, m, b]);
  }
  const T = new Float32Array(n * 9); for (let i = 0; i < n; i++) { const j = ids[i] * 9; for (let k = 0; k < 3; k++) { T[i * 9 + k] = tris[j + k]; T[i * 9 + 3 + k] = tris[j + 3 + k] - tris[j + k]; T[i * 9 + 6 + k] = tris[j + 6 + k] - tris[j + k]; } }
  const X = Float32Array.from(box), K = Uint32Array.from(kid), Y = Uint8Array.from(many), stack = new Uint32Array(128);
  /* is anything hit on the way from o in the direction d */
  return function hits(ox, oy, oz, dx, dy, dz) {
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let s = 0; stack[s++] = 0;
    while (s) {
      const i = stack[--s], j = i * 6, x0 = (X[j] - ox) * ix, x1 = (X[j + 3] - ox) * ix, y0 = (X[j + 1] - oy) * iy, y1 = (X[j + 4] - oy) * iy, z0 = (X[j + 2] - oz) * iz, z1 = (X[j + 5] - oz) * iz, a = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), b = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (a > b) continue; const m = Y[i]; if (!m) { stack[s++] = K[i]; stack[s++] = K[i] + 1; continue; }
      for (let q = K[i] * 9, e = q + m * 9; q < e; q += 9) { const ax = T[q + 3], ay = T[q + 4], az = T[q + 5], bx = T[q + 6], by = T[q + 7], bz = T[q + 8], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, d = ax * px + ay * py + az * pz; if (d > -1e-14 && d < 1e-14) continue; const f = 1 / d, tx = ox - T[q], ty = oy - T[q + 1], tz = oz - T[q + 2], u = f * (tx * px + ty * py + tz * pz); if (u < 0 || u > 1) continue; const cx = ty * az - tz * ay, cy = tz * ax - tx * az, cz = tx * ay - ty * ax, v = f * (dx * cx + dy * cy + dz * cz); if (v < 0 || u + v > 1) continue; if (f * (bx * cx + by * cy + bz * cz) > 1e-6) return true; }
    } return false;
  };
}
export function shade(hits, V, N, rays, floor, step = () => { }) {
  const n = V.length / 3, out = new Float32Array(n), D = Array.from({ length: rays }, (_, k) => { const i = k + .5, a = i * 2.399963, s = Math.sqrt(i / rays); return [s * Math.cos(a), s * Math.sin(a), Math.sqrt(1 - i / rays)]; });
  for (let i = 0; i < n; i++) {
    if (i % 2000 === 0) step(i); const j = i * 3, nx = N[j], ny = N[j + 1], nz = N[j + 2], up = Math.abs(nx) > .8; let xx = up ? nz : 0, xy = up ? 0 : -nz, xz = up ? -nx : ny; const l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l; const yx = ny * xz - nz * xy, yy = nz * xx - nx * xz, yz = nx * xy - ny * xx, ox = V[j] + nx * .003, oy = V[j + 1] + ny * .003, oz = V[j + 2] + nz * .003; let sum = 0;
    for (const d of D) { const dx = d[0] * xx + d[1] * yx + d[2] * nx, dy = d[0] * xy + d[1] * yy + d[2] * ny, dz = d[0] * xz + d[1] * yz + d[2] * nz; if (hits(ox, oy, oz, dx, dy, dz)) continue; sum += !floor || dy >= 0 ? floor || dy >= 0 ? 1 : .35 : .35 * Math.min(1, Math.max(.12, (dy < -1e-3 ? oy / -dy : 9) / .9)); } out[i] = sum / rays;
  } return out;
}
