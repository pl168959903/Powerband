/* Pictures painted by the program: noise, trees and signs. */
import * as T from '../../three.js';
import { clamp } from '../util.js';
import { hash, mix } from './math.js';

/* noise picture used by every surface: R grains, G soft clouds, B other clouds, A blotches */
export function noiseTex() {
  const n = 256, d = new Uint8Array(n * n * 4), lay = (cells, seed) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = hash(i * 1.37 + seed * 91.7); return (x, y) => { const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, k = v - j, a = f * f * (3 - 2 * f), b = k * k * (3 - 2 * k), G = (p, q) => g[(q % cells) * cells + p % cells]; return mix(mix(G(i, j), G(i + 1, j), a), mix(G(i, j + 1), G(i + 1, j + 1), a), b); }; };
  const A = [4, 8, 16, 32, 64].map((c, i) => lay(c, i + 1)), B = [6, 12, 24, 48, 96].map((c, i) => lay(c, i + 9)), C = [16, 32, 128].map((c, i) => lay(c, i + 21));
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { let a = 0, b = 0, w = .5, t = 0; for (let i = 0; i < 5; i++) { a += w * A[i](x, y); b += w * B[i](x, y); t += w; w *= .55; } const h = hash(x * 3.1 + y * 517.3); d[o] = 255 * clamp(h * h * .75 + .35 * C[2](x, y), 0, 1); d[o + 1] = 255 * clamp((a / t - .5) * 1.9 + .5, 0, 1); d[o + 2] = 255 * clamp((b / t - .5) * 1.9 + .5, 0, 1); d[o + 3] = 255 * clamp((C[0](x, y) * .6 + C[1](x, y) * .4 - .55) * 5, 0, 1); }
  const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/* four broad-leaved trees, painted leaf by leaf from the shade outwards */
export function treeTex() {
  const n = 384, c = document.createElement('canvas'); c.width = n * 4; c.height = n; const g = c.getContext('2d'); let q = 1; const r = () => hash(q++ * .731);
  for (let k = 0; k < 4; k++) {
    const X = k * n + n / 2, wide = [.40, .30, .43, .36][k], hi = [.46, .47, .38, .44][k], cy = n * [.50, .49, .56, .52][k], bl = []; g.strokeStyle = '#1b1610'; g.lineCap = 'round'; g.lineWidth = 9; g.beginPath(); g.moveTo(X, n); g.lineTo(X + 3, n * .6); g.stroke();
    for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()), x = X + Math.cos(a) * d * n * wide, y = cy + Math.sin(a) * d * n * hi * (Math.sin(a) > 0 ? .75 : 1), R = n * (.05 + .07 * r()) * (1.15 - .4 * d); bl.push([x, y, R]); g.lineWidth = 1.5 + 2 * r(); g.beginPath(); g.moveTo(X, n * (.9 - .2 * r())); g.quadraticCurveTo(X + (x - X) * .2, y + (n * .75 - y) * .4, x, y); g.stroke(); }
    const L = []; for (const [x, y, R] of bl) for (let i = 0; i < 250; i++) { const a = r() * 6.283, d = Math.pow(r(), .6) * R * (.9 + .45 * r()), px = x + Math.cos(a) * d * 1.15, py = y + Math.sin(a) * d * .9, sh = .42 - .55 * (py - cy) / (n * hi) * .6 - .45 * Math.sin(a) * d / R + .22 * Math.cos(a) * d / R + (r() - .5) * .7; L.push([px, py, sh]); }
    L.sort((a, b) => a[2] - b[2]); for (const [x, y, l] of L) { const v = clamp(l, 0, 1.15), h = 66 + r() * 26 - 8 * v; g.fillStyle = `hsl(${h},${20 + 16 * r()}%,${5 + 19 * v}%)`; g.beginPath(); g.ellipse(clamp(x, k * n + 3, k * n + n - 3), clamp(y, 3, n), 1.5 + 1.5 * r(), .9 + .8 * r(), r() * 3, 0, 7); g.fill(); }
  }
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return t;
}
/* signs: one picture with all lettering */
export function signTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const panel = (x, y, w, h, bg, ln) => { g.fillStyle = bg; g.fillRect(x, y, w, h); g.strokeStyle = ln; g.lineWidth = 6; g.beginPath(); g.roundRect(x + 9, y + 9, w - 18, h - 18, 16); g.stroke(); };
  panel(0, 0, 512, 256, '#0b5a34', '#fff'); g.fillStyle = '#fff'; g.font = '700 84px ' + F; g.fillText('台中', 170, 92); g.fillText('台南', 170, 184); g.textAlign = 'right'; g.fillText('38', 470, 92); g.fillText('172', 470, 184); g.textAlign = 'center';
  panel(512, 0, 512, 256, '#0b5a34', '#fff'); g.fillStyle = '#fff'; g.font = '700 80px ' + F; g.fillText('休息站', 768, 92); g.font = '700 64px ' + F; g.fillText('2 公里 ↗', 768, 184);
  g.fillStyle = '#06863c'; g.fillRect(0, 256, 256, 128); g.fillStyle = '#eafff0'; g.font = '700 58px ' + F; g.fillText('出口 →', 128, 300); g.font = '700 38px ' + F; g.fillText('EXIT 250m', 128, 352);
  g.fillStyle = '#d8dcdc'; g.fillRect(256, 256, 128, 128); g.fillStyle = '#c21a1a'; g.fillRect(264, 264, 112, 112); g.fillStyle = '#fff'; g.font = '700 46px ' + F; g.fillText('SOS', 320, 322);
  for (let i = 0; i < 4; i++) { g.fillStyle = ['#c8901a', '#2f6d9c', '#a83a2c', '#4c7a3c'][i]; g.fillRect(384 + i * 128, 256, 128, 128); g.fillStyle = '#fff'; g.font = '700 66px ' + F; g.fillText('A' + (i * 6 + 5), 448 + i * 128, 322); }
  g.fillStyle = '#fff'; g.fillRect(0, 384, 128, 128); g.strokeStyle = '#c01818'; g.lineWidth = 14; g.beginPath(); g.arc(64, 448, 54, 0, 7); g.stroke(); g.fillStyle = '#111'; g.font = '700 50px ' + F; g.fillText('2.1m', 64, 450);
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}
