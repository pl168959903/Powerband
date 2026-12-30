/* Reads .glb files (glTF 2.0), also with views packed as KHR_meshopt_compression says. It only works on bytes: no network, no drawing, so the page, the checker (check/) and its command line share it. */
import { decodeIndices, decodeVertices } from './meshopt.js';

const KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, FULL = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export const isGlb = buf => buf.byteLength > 20 && new DataView(buf).getUint32(0, true) === 0x46546c67;
/* G: the description. bin: the bytes that go with it. get(i): the figures of accessor i, side by side, as they stand; floats(i): as the numbers that are meant. picture(i): the bytes of image i */
export function open(buf) {
  const d = new DataView(buf), text = new TextDecoder(); let o = 12, G = null, B = new Uint8Array(0);
  while (o + 8 <= buf.byteLength) { const n = d.getUint32(o, true), t = d.getUint32(o + 4, true); if (o + 8 + n > buf.byteLength) throw Error('檔案不完整，後面有一段不見了，請重新輸出或重新下載'); if (t === 0x4e4f534a) G = JSON.parse(text.decode(new Uint8Array(buf, o + 8, n))); else if (t === 0x004e4942) B = new Uint8Array(buf, o + 8, n); o += 8 + n; }
  if (!G) throw Error('檔案裡沒有模型的說明，不是完整的 .glb');
  const packed = new Map(), slice = (at = 0, n) => { if (at + n > B.length) throw Error('檔案不完整，後面有一段不見了，請重新輸出或重新下載'); return B.subarray(at, at + n); };
  const part = v => {
    const q = G.bufferViews[v], e = q.extensions?.KHR_meshopt_compression; if (!e) return slice(q.byteOffset, q.byteLength); if (packed.has(v)) return packed.get(v);
    if (e.filter && e.filter !== 'NONE' || !/^(ATTRIBUTES|TRIANGLES)$/.test(e.mode)) throw Error('模型用了不支援的壓縮方式，請輸出成沒有壓縮的 .glb'); const out = new Uint8Array(e.count * e.byteStride); (e.mode === 'TRIANGLES' ? decodeIndices : decodeVertices)(out, e.count, e.byteStride, slice(e.byteOffset, e.byteLength)); packed.set(v, out); return out;
  };
  /* n rows of k figures of kind T, out of a view that may hold other things in between */
  const rows = (v, at, T, k, n) => { const b = part(v), size = T.BYTES_PER_ELEMENT * k, step = G.bufferViews[v].byteStride || size, out = new Uint8Array(size * n); if (step === size) out.set(b.subarray(at, at + size * n)); else for (let i = 0; i < n; i++) out.set(b.subarray(at + i * step, at + i * step + size), i * size); return new T(out.buffer); };
  const get = i => {
    const a = G.accessors[i], T = KIND[a.componentType], k = WIDE[a.type], out = a.bufferView === undefined ? new T(a.count * k) : rows(a.bufferView, a.byteOffset || 0, T, k, a.count), s = a.sparse;
    if (s) { const at = rows(s.indices.bufferView, s.indices.byteOffset || 0, KIND[s.indices.componentType], 1, s.count), to = rows(s.values.bufferView, s.values.byteOffset || 0, T, k, s.count); at.forEach((q, j) => out.set(to.subarray(j * k, j * k + k), q * k)); } return out;
  };
  return {
    G, get, part, bin: B,
    floats(i) { const a = G.accessors[i], q = get(i); if (a.componentType === 5126) return q; const f = a.normalized ? FULL[a.componentType] : 1; return Float32Array.from(q, x => f === 1 ? x : Math.max(-1, x / f)); },
    picture(i) {
      const q = G.images[i]; if (q.bufferView !== undefined) return { bytes: part(q.bufferView), type: q.mimeType || 'image/png' };
      const m = /^data:([^;,]+);base64,(.*)$/.exec(q.uri || ''); if (!m) throw Error(`貼圖「${q.name || q.uri}」沒有包進 .glb，請在輸出時選擇把貼圖放進檔案`); return { bytes: Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)), type: m[1] };
    }
  };
}
/* 4 by 4 matrices, column after column as in the format */
export const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export function matrix(n) {
  if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], [a, b, c] = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * a, 2 * (x * y + z * w) * a, 2 * (x * z - y * w) * a, 0, 2 * (x * y - z * w) * b, (1 - 2 * (x * x + z * z)) * b, 2 * (y * z + x * w) * b, 0, 2 * (x * z + y * w) * c, 2 * (y * z - x * w) * c, (1 - 2 * (x * x + y * y)) * c, 0, ...t, 1];
}
/* puts a file together: G the description, whose bufferViews are already right; bin its bytes */
export function close(G, bin) {
  const text = new TextEncoder().encode(JSON.stringify(G)), a = Math.ceil(text.length / 4) * 4, b = Math.ceil(bin.length / 4) * 4, out = new Uint8Array(28 + a + b).fill(32, 20 + text.length, 20 + a), d = new DataView(out.buffer);
  [0x46546c67, 2, out.length, a, 0x4e4f534a].forEach((v, i) => d.setUint32(i * 4, v, true)); out.set(text, 20); d.setUint32(20 + a, b, true); d.setUint32(24 + a, 0x004e4942, true); out.set(bin, 28 + a); return out.buffer;
}
