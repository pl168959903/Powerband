/* slim.mjs 的小工：一次減一小塊。整台車一起算的話，單精度的誤差就有零點幾公釐，圓角會被減壞；一塊 20 幾公分就準 */
import { workerData as D, parentPort as port } from 'worker_threads'; import { MeshoptSimplifier as M } from './meshopt_simplifier.js';
await M.ready; const XP = new Float32Array(D.XP), VN = new Float32Array(D.VN), TW = new Float32Array(D.TW), weld = new Uint32Array(D.weld), shared = new Uint8Array(D.shared), local = new Int32Array(XP.length / 3).fill(-1);
port.on('message', ({ id, I, levels, look, unit }) => {
  const own = []; const J = new Uint32Array(I.length); for (let k = 0; k < I.length; k++) { let t = local[I[k]]; if (t < 0) { t = local[I[k]] = own.length; own.push(I[k]); } J[k] = t; } for (const v of own) local[v] = -1;
  const n = own.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const v of own) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], XP[v * 3 + c]); hi[c] = Math.max(hi[c], XP[v * 3 + c]); } const wide = Math.max(...lo.map((x, c) => hi[c] - x)) || 1; own.forEach((v, t) => { for (let c = 0; c < 3; c++) { P[t * 3 + c] = XP[v * 3 + c] - lo[c]; N[t * 3 + c] = VN[v * 3 + c]; } });
  let R = J; const lock = new Uint8Array(n); for (const [l, e] of levels) { let any = 0; for (let t = 0; t < n; t++) { const w = weld[own[t]], free = !shared[w] && TW[w] === Math.fround(l); lock[t] = !free; any |= free; } if (any && R.length) R = M.simplifyWithAttributes(R, P, 3, N, 3, Array(3).fill(look * unit / wide), lock, 0, e * unit, ['ErrorAbsolute'])[0]; }
  // look：反光方向差一點點（1/look 弧度左右）就等於表面差 1 公釐，亮面的倒影才會順
  const O = new Uint32Array(R.length); for (let k = 0; k < R.length; k++) O[k] = own[R[k]]; port.postMessage({ id, I: O }, [O.buffer]);
});
