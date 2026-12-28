/* Crank and cylinder layouts: firing orders, crank pins, balance. Everything works on the settings it is handed. */
import { Core } from './core.js';
import { copy } from '../util.js';

export const n360 = a => ((Math.round(a) % 360) + 360) % 360;
const ORD = { 1: [1], 2: [1, 2], 3: [1, 3, 2], 4: [1, 3, 4, 2], 5: [1, 2, 4, 5, 3], 6: [1, 5, 3, 6, 2, 4], 7: [1, 3, 5, 7, 2, 4, 6], 8: [1, 6, 2, 5, 8, 3, 7, 4] };
const ordOf = m => ORD[m] || Array.from({ length: m }, (_, i) => i + 1);
export function fromFire(cfg, fire, banks) { return fire.map((f, i) => { const b = banks[i], bank = cfg.layout === 'I' ? 0 : b ? cfg.vee / 2 : -cfg.vee / 2, d = (((bank - f) % 720) + 720) % 720; return { b, bank, pin: +(d % 360).toFixed(1), k: d >= 360 ? 1 : 0 }; }); }
export function evenCyl(cfg, n) {
  const f = Array(n), I = cfg.layout === 'I', bk = cfg.cyl.length === n && !I && cfg.cyl.filter(c => c.b).length === n / 2 ? cfg.cyl.map(c => c.b) : Array.from({ length: n }, (_, i) => I ? 0 : i % 2);
  if (I) ordOf(n).forEach((c, i) => f[c - 1] = i * 720 / n); else { const L = bk.map((b, i) => i).filter(i => !bk[i]), R = bk.map((b, i) => i).filter(i => bk[i]), o = ordOf(n / 2); o.forEach((c, i) => { f[L[c - 1]] = i * 1440 / n; f[R[c - 1]] = (i + .5) * 1440 / n; }); }
  return fromFire(cfg, f, bk);
}
export function sharedPins(cfg) {           // same pin for each left/right pair, with the cycle phases that spread the firings best
  const L = cfg.cyl.filter(c => !c.b), R = cfg.cyl.filter(c => c.b); let best = null;
  R.forEach((c, j) => c.pin = L[j].pin);
  for (let m = 0; m < 1 << cfg.cyl.length; m++) { cfg.cyl.forEach((c, i) => c.k = m >> i & 1); const f = Core.fireAngles(cfg).sort((a, b) => a - b), e = f.reduce((s, x, i) => s + (i < f.length - 1 ? f[i + 1] - x : 720 - x + f[0]) ** 2, 0); if (!best || e < best.e - .01) best = { e, m }; }
  cfg.cyl.forEach((c, i) => c.k = best.m >> i & 1);
}
/* cross-plane crankshafts: a four in line and a V8 of 90 degrees */
const CROSS = { I: [{ b: 0, bank: 0, pin: 0, k: 0 }, { b: 0, bank: 0, pin: 270, k: 0 }, { b: 0, bank: 0, pin: 90, k: 1 }, { b: 0, bank: 0, pin: 180, k: 0 }],
  V: [{ b: 0, bank: -45, pin: 315, k: 1 }, { b: 1, bank: 45, pin: 135, k: 1 }, { b: 0, bank: -45, pin: 45, k: 0 }, { b: 1, bank: 45, pin: 225, k: 0 }, { b: 0, bank: -45, pin: 225, k: 0 }, { b: 1, bank: 45, pin: 45, k: 1 }, { b: 0, bank: -45, pin: 135, k: 1 }, { b: 1, bank: 45, pin: 315, k: 1 }] };
export function crossPlane(cfg) { cfg.cyl = copy(CROSS[cfg.layout === 'I' ? 'I' : 'V']); if (cfg.layout !== 'I') setVee(cfg, cfg.vee); }
export function setVee(cfg, v) { cfg.vee = v; for (const c of cfg.cyl) c.bank = cfg.layout === 'I' ? 0 : c.b ? v / 2 : -v / 2; }
export function balance(cfg) {              // reciprocating force summed over the bank directions, one cylinder = 100 %
  const P = 72, n = cfg.cyl.length, vee = cfg.layout !== 'I', cnt = [0, 0], pos = cfg.cyl.map(c => cnt[vee ? c.b : 0]++), m = Math.max(...cnt), D = Math.PI / 180, mx = [0, 0, 0], lam = cfg.stroke / 2 / cfg.rod;
  for (let q = 0; q < P; q++) { const S = [[0, 0], [0, 0], [0, 0]]; for (let i = 0; i < n; i++) { const c = cfg.cyl[i], a = (q * 5 + c.pin - c.bank) * D, ux = Math.sin(c.bank * D), uy = Math.cos(c.bank * D), f = Math.cos(a), g = Math.cos(2 * a) * lam, z = pos[i] - (m - 1) / 2; S[0][0] += f * ux; S[0][1] += f * uy; S[1][0] += g * ux; S[1][1] += g * uy; S[2][0] += f * z * ux; S[2][1] += f * z * uy; } S.forEach((v, j) => mx[j] = Math.max(mx[j], Math.hypot(...v))); }
  return mx;
}
/* the same engine, firing evenly */
export const evenOut = c => ({ ...c, cyl: c.rotors ? Core.chambers(c.rotors) : evenCyl(c, c.cyl.length) });
