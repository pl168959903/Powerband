/* 把模型檔 m/<車>.bin 壓小，一個三角形、一個數字都不變（無損）：完全相同的點只存一次，點和三角形重新排順序，再用 meshopt 和 gzip 存。
     node dev/small.mjs                  壓所有還沒壓的
     node dev/small.mjs jet h2           只壓這幾台
     node dev/small.mjs check [提交]     全部和 git 裡的那一版（預設 HEAD）逐個三角形比對，有任何不同就結束代碼 1
     node dev/small.mjs open jet 檔案     解回沒壓過的樣子，給 powerband-cars 的 Python 工具讀
   已經壓過的檔不會再動。讀的那一邊是 src/io/unpack.js 和 src/io/glb.js */
import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import { execFileSync } from 'child_process'; import { fileURLToPath } from 'url'; import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { MeshoptEncoder as ME } from './meshopt_encoder.mjs'; import { close, isGlb, open } from '../src/io/glb.js'; import { layout } from '../src/io/unpack.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), PACK = 'KHR_meshopt_compression', cut = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), file = id => `${ROOT}/m/${id}.bin`; await ME.ready;

/* rows: a table of one or more columns of bytes, [{ b, w }], n lines. Gives them without doubles and in the order in which the triangles I ask for them */
function tidy(cols, n, I) {
  const w = cols.reduce((a, c) => a + c.w, 0), T = Buffer.alloc(n * w); let at = 0; for (const c of cols) { for (let i = 0; i < n; i++) for (let k = 0; k < c.w; k++) T[i * w + at + k] = c.b[i * c.w + k]; at += c.w; }
  const seen = new Map(), one = new Uint32Array(n), from = []; for (let i = 0; i < n; i++) { const key = T.latin1Slice(i * w, i * w + w); let k = seen.get(key); if (k === undefined) { seen.set(key, k = from.length); from.push(i); } one[i] = k; }
  const ix = Uint32Array.from(I, i => one[i]), [order, u] = ME.reorderMesh(ix, true, true), back = new Uint32Array(u); for (let k = 0; k < order.length; k++) if (order[k] !== 0xffffffff) back[order[k]] = from[k];
  return { ix, u, cols: cols.map(c => { const o = new Uint8Array(u * c.w); for (let i = 0; i < u; i++) for (let k = 0; k < c.w; k++) o[i * c.w + k] = c.b[back[i] * c.w + k]; return o; }) };
}
const corners = (b, n, w) => ME.encodeVertexBufferLevel(b, n, w, 3, 1), triangles = (ix, wide) => { const a = wide ? ix : Uint16Array.from(ix); return ME.encodeIndexBuffer(new Uint8Array(a.buffer), a.length, wide ? 4 : 2); };

function plain(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), out = []; if (head.mo) return null; let o = 4 + n;
  for (const p of head.parts) {
    const v = p.v, q = new Uint16Array(buf.slice(o, o += v * 6)), b = new Uint8Array(buf, o, v * 4); o += v * 4; const D = p.big ? Int32Array : Int16Array, d = new D(buf.slice(o, o += p.f * 3 * D.BYTES_PER_ELEMENT)), I = p.big ? new Uint32Array(p.f * 3) : new Uint16Array(p.f * 3); let s = 0; for (let i = 0; i < d.length; i++) { s += d[i]; I[i] = s; }
    const C = new Uint8Array(v * 12), W = new DataView(C.buffer); for (let i = 0; i < v; i++) { for (let c = 0; c < 3; c++) W.setUint16(i * 12 + c * 2, q[c * v + i], true); for (let c = 0; c < 4; c++) C[i * 12 + 8 + c] = b[c * v + i]; }
    const t = tidy([{ b: C, w: 12 }], v, I), e = [corners(t.cols[0], t.u, 12), triangles(t.ix, t.u >= 65536)]; p.v = t.u; p.e = e.map(x => x.length); delete p.big; out.push(...e);
  }
  head.mo = 1; const j = Buffer.from(JSON.stringify(head)), text = Buffer.concat([j, Buffer.alloc(-j.length & 3, 32)]), size = Buffer.alloc(4); size.writeUInt32LE(text.length); return Buffer.concat([size, text, ...out]);
}
function handed(buf) {
  const g = open(buf), { G } = g; if (G.extensionsUsed?.includes(PACK)) return null; const views = [], chunks = [], done = new Set(); let size = 0, whole = 0;
  const put = b => { const gap = -size & 3; if (gap) { chunks.push(Buffer.alloc(gap)); size += gap; } chunks.push(b); size += b.length; return size - b.length; }, pack = (b, count, byteStride, mode, target) => { whole += -whole & 3; views.push({ buffer: 1, byteOffset: whole, byteLength: count * byteStride, ...mode === 'ATTRIBUTES' && { byteStride }, target, extensions: { [PACK]: { buffer: 0, byteOffset: put(b), byteLength: b.length, byteStride, mode, count } } }); whole += count * byteStride; return views.length - 1; };
  for (const m of G.meshes) for (const p of m.primitives) {
    const l = Object.values(p.attributes), n = G.accessors[l[0]].count, cols = l.map(a => { const q = g.get(a), one = new Uint8Array(q.buffer), w = one.length / n, s = w + 3 & ~3, b = new Uint8Array(n * s); if (done.has(a)) throw Error('兩塊零件共用同一份點'); done.add(a); for (let i = 0; i < n; i++) for (let k = 0; k < w; k++) b[i * s + k] = one[i * w + k]; return { b, w: s }; }), t = tidy(cols, n, g.get(p.indices));
    l.forEach((a, k) => { Object.assign(G.accessors[a], { bufferView: pack(corners(t.cols[k], t.u, cols[k].w), t.u, cols[k].w, 'ATTRIBUTES', 34962), byteOffset: 0, count: t.u }); }); const wide = t.u >= 65536; Object.assign(G.accessors[p.indices], { bufferView: pack(triangles(t.ix, wide), t.ix.length, wide ? 4 : 2, 'TRIANGLES', 34963), byteOffset: 0, componentType: wide ? 5125 : 5123 });
  }
  for (const i of G.images || []) { const b = Buffer.from(g.part(i.bufferView)); views.push({ buffer: 0, byteOffset: put(b), byteLength: b.length }); i.bufferView = views.length - 1; }
  G.bufferViews = views; G.buffers = [{ byteLength: size }, { byteLength: whole, extensions: { [PACK]: { fallback: true } } }]; for (const k of ['extensionsUsed', 'extensionsRequired']) G[k] = [...new Set([...G[k] || [], PACK])]; return Buffer.from(close(G, Buffer.concat(chunks)));
}
/* a model file as it lies in m/ -> the small one, or null when it is that already */
export function small(b) { const buf = cut(zlib.gunzipSync(b)), o = isGlb(buf) ? handed(buf) : plain(buf); return o && zlib.gzipSync(o, { level: 9 }); }
/* and the first kind back again, as the tools in Python read it */
async function whole(b) {
  const buf = cut(zlib.gunzipSync(b)); if (isGlb(buf)) throw Error('這台是 .glb，不用解'); const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); if (!head.mo) return b; const { decodeIndices, decodeVertices } = await import('../src/io/meshopt.js'), out = []; let o = 4 + n;
  for (const p of head.parts) { const v = p.v, C = new Uint8Array(v * 12), D = Buffer.alloc(v * 10), I = new Uint32Array(p.f * 3); decodeVertices(C, v, 12, new Uint8Array(buf, o, p.e[0])); decodeIndices(I, I.length, 4, new Uint8Array(buf, o + p.e[0], p.e[1])); o += p.e[0] + p.e[1]; for (let i = 0; i < v; i++) { for (let c = 0; c < 3; c++) { D[(c * v + i) * 2] = C[i * 12 + c * 2]; D[(c * v + i) * 2 + 1] = C[i * 12 + c * 2 + 1]; } for (let c = 0; c < 4; c++) D[v * 6 + c * v + i] = C[i * 12 + 8 + c]; } let s = 0; p.big = v >= 32768; const T = p.big ? Int32Array : Int16Array, d = T.from(I, x => { const r = x - s; s = x; return r; }); delete p.e; out.push(D, Buffer.from(d.buffer)); }
  delete head.mo; const j = Buffer.from(JSON.stringify(head)), text = Buffer.concat([j, Buffer.alloc(-j.length & 3, 32)]), size = Buffer.alloc(4); size.writeUInt32LE(text.length); return zlib.gzipSync(Buffer.concat([size, text, ...out]), { level: 9 });
}
/* what the page makes of a file, whatever the order of the triangles and with whichever corner each begins: for every part its marks, the number of triangles, and three sums over all of them */
async function sums(b) {
  const q = await layout(cut(zlib.gunzipSync(b))), bits = new DataView(new ArrayBuffer(4)), f = x => { bits.setFloat32(0, x); return bits.getInt32(0); }, mix = (h, x) => { h = Math.imul(h ^ x, 0x5bd1e995); return h ^ h >>> 15; };
  return q.parts.map(({ pos, nor, ao, uv, ix, box, ball, v, f: n, e, big, ...marks }) => {
    const V = ao.length, H = [new Int32Array(V), new Int32Array(V), new Int32Array(V)], S = [0, 0, 0]; for (let i = 0; i < V; i++) for (let k = 0; k < 3; k++) { let h = 0x9747b28c + k * 77777 | 0; for (let c = 0; c < 3; c++) h = mix(mix(h, f(pos[i * 3 + c])), nor[i * 4 + c]); h = mix(h, f(ao[i])); if (uv) h = mix(mix(h, f(uv[i * 2])), f(uv[i * 2 + 1])); H[k][i] = h; }
    for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = H[k][ix[i]], b = H[k][ix[i + 1]], c = H[k][ix[i + 2]], t = (x, y, z) => mix(mix(mix(k + 1, x), y), z), l = [t(a, b, c), t(b, c, a), t(c, a, b)]; S[k] = S[k] + Math.min(...l) | 0; }
    return JSON.stringify([marks, ix.length / 3, S]);
  }).concat(JSON.stringify([q.meta, q.look]));
}
const share = async (l, what) => { const n = Math.min(os.cpus().length, l.length), q = [...l]; let out = []; await Promise.all(Array(n).fill(0).map(() => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: what }); w.on('error', no); w.on('message', r => { if (r) out.push(r); if (q.length) w.postMessage(q.shift()); else { w.terminate(); ok(); } }); }))); return out; };
if (!isMainThread) { parentPort.on('message', async id => { const b = fs.readFileSync(file(id)); if (workerData.check) { const old = execFileSync('git', ['show', `${workerData.check}:m/${id}.bin`], { cwd: ROOT, maxBuffer: 1 << 28 }), [x, y] = [await sums(old), await sums(b)], bad = x.length === y.length ? x.filter((s, i) => s !== y[i]).length : -1; parentPort.postMessage({ id, was: old.length, now: b.length, bad, n: x.length - 1, f: x.slice(0, -1).reduce((a, s) => a + JSON.parse(s)[1], 0) }); } else { const o = small(b); if (o) fs.writeFileSync(file(id), o); parentPort.postMessage({ id, was: b.length, now: (o || b).length, did: !!o }); } }); parentPort.postMessage(null); }
else if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [c, ...l] = process.argv.slice(2), every = fs.readdirSync(ROOT + '/m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).sort((a, b) => fs.statSync(file(b)).size - fs.statSync(file(a)).size), MB = r => ['was', 'now'].map(k => (r.reduce((a, q) => a + q[k], 0) / 1048576).toFixed(1)).join(' → ') + ' MB';
  if (c === 'open') fs.writeFileSync(l[1], await whole(fs.readFileSync(l[2] || file(l[0]))));
  else if (c === 'check') { const r = await share(every, { check: l[0] || 'HEAD' }), bad = r.filter(q => q.bad); console.log(`${r.length} 台、${r.reduce((a, q) => a + q.n, 0)} 塊零件、${r.reduce((a, q) => a + q.f, 0)} 個三角形比對過：${bad.length ? '不同的車 ' + bad.map(q => `${q.id}（${q.bad} 塊）`).join('、') : '全部相同'}，${MB(r)}`); process.exit(bad.length ? 1 : 0); }
  else { const r = (await share(c ? [c, ...l] : every, {})).filter(q => q.did); console.log(r.length ? `壓小了 ${r.length} 台：${MB(r)}` : '模型檔都已經是壓過的'); }
}
