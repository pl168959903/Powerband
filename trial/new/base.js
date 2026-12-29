/* The model file and the painted pictures, for the new renderer. Same data as src/view3d/veh.js and textures.js; only the calls that three.js has renamed differ. */
import * as T from 'three/webgpu';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, hash = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/* head.parts: { n: where it goes (full, half, wf, wr), m: material, g: geometry } */
export async function model(url) {
  const b0 = await (await fetch(url)).arrayBuffer(), u = new Uint8Array(b0), buf = u[0] === 31 && u[1] === 139 ? await new Response(new Blob([b0]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b0;
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n;
  for (const p of head.parts) {
    const pos = new Float32Array(p.v * 3), nor = new Float32Array(p.v * 3), ao = new Float32Array(p.v), q = new Uint16Array(buf.slice(o, o += p.v * 6)), b = new Uint8Array(buf, o, p.v * 4), v = p.v; o += v * 4;
    for (let k = 0; k < 3; k++) for (let i = 0; i < v; i++) { pos[i * 3 + k] = p.lo[k] + q[k * v + i] * p.sc[k]; if (!head.nf) nor[i * 3 + k] = (b[k * v + i] << 24 >> 24) / 127; }
    if (head.nf) for (let i = 0; i < v; i++) { const l = b[2 * v + i]; let x = (b[i] << 4 | l >> 4) / 2047.5 - 1, y = (b[v + i] << 4 | l & 15) / 2047.5 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(t)) * (y < 0 ? -1 : 1); } const k = 1 / Math.hypot(x, y, z); nor.set([x * k, y * k, z * k], i * 3); }
    for (let i = 0; i < v; i++) ao[i] = (b[3 * v + i] > 127 ? 0 : b[3 * v + i] * 2) / 255;
    const D = p.big ? Int32Array : Int16Array, d = new D(buf.slice(o, o += p.f * 3 * D.BYTES_PER_ELEMENT)), ix = new Uint32Array(p.f * 3); let s = 0; for (let i = 0; i < d.length; i++) { s += d[i]; ix[i] = s; }
    const g = p.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('ao', new T.BufferAttribute(ao, 1)); g.setIndex(new T.BufferAttribute(ix, 1));
  }
  return head;
}

export function noiseTex() {
  const n = 256, d = new Uint8Array(n * n * 4), lay = (cells, seed) => { const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = hash(i * 1.37 + seed * 91.7); return (x, y) => { const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, k = v - j, a = f * f * (3 - 2 * f), b = k * k * (3 - 2 * k), G = (p, q) => g[(q % cells) * cells + p % cells]; return mix(mix(G(i, j), G(i + 1, j), a), mix(G(i, j + 1), G(i + 1, j + 1), a), b); }; };
  const A = [4, 8, 16, 32, 64].map((c, i) => lay(c, i + 1)), B = [6, 12, 24, 48, 96].map((c, i) => lay(c, i + 9)), C = [16, 32, 128].map((c, i) => lay(c, i + 21));
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { let a = 0, b = 0, w = .5, t = 0; for (let i = 0; i < 5; i++) { a += w * A[i](x, y); b += w * B[i](x, y); t += w; w *= .55; } const h = hash(x * 3.1 + y * 517.3); d[o] = 255 * clamp(h * h * .75 + .35 * C[2](x, y), 0, 1); d[o + 1] = 255 * clamp((a / t - .5) * 1.9 + .5, 0, 1); d[o + 2] = 255 * clamp((b / t - .5) * 1.9 + .5, 0, 1); d[o + 3] = 255 * clamp((C[0](x, y) * .6 + C[1](x, y) * .4 - .55) * 5, 0, 1); }
  const t = new T.DataTexture(d, n, n, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
/* the numbers on the pillars and the exit sign: the part of src/view3d/textures.js signTex that the garage uses */
export function signTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), F = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#06863c'; g.fillRect(0, 256, 256, 128); g.fillStyle = '#eafff0'; g.font = '700 58px ' + F; g.fillText('出口 →', 128, 300); g.font = '700 38px ' + F; g.fillText('EXIT 250m', 128, 352);
  for (let i = 0; i < 4; i++) { g.fillStyle = ['#c8901a', '#2f6d9c', '#a83a2c', '#4c7a3c'][i]; g.fillRect(384 + i * 128, 256, 128, 128); g.fillStyle = '#fff'; g.font = '700 66px ' + F; g.fillText('A' + (i * 6 + 5), 448 + i * 128, 322); }
  const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
}
