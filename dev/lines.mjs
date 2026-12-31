/* 把每台車的 3D 模型描成霓虹線條，存成 lines/<車>.bin，開場畫面和選車清單用。
     node dev/lines.mjs          只重做模型或描線程式（dev/trace.mjs）改過的車，全部重做約半分鐘
     node dev/lines.mjs jet      只看這幾台
   檔案裡記著它是由哪個模型做的，發版時 dev/files.mjs 會核對有沒有漏做 */
import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url'; import { Worker, isMainThread, parentPort } from 'worker_threads'; import { sign, sits } from './figure.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = HERE + '/..', cut = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
/* what the lines of a vehicle are made of, as two whole numbers */
const code = fs.readFileSync(HERE + '/trace.mjs'); const mark = id => { const h = createHash('sha1').update(code).update(fs.readFileSync(`${ROOT}/m/${id}.bin`)).update(sign(id)).digest(); return [h.readInt16LE(0), h.readInt16LE(2)]; };
export const fresh = id => { const f = `${ROOT}/lines/${id}.bin`; if (!fs.existsSync(f)) return false; const b = zlib.gunzipSync(fs.readFileSync(f)), m = mark(id); return b.readInt16LE(14) === m[0] && b.readInt16LE(16) === m[1]; };
function pack(q, id) {
  const n = q.length / 9 - 1, join = Buffer.alloc(n), A = [[], [], []], B = [[], [], []], N = [[], [], []]; let p = [0, 0, 0], m = [0, 0, 0]; q.set(mark(id), 7);
  for (let i = 0; i < n; i++) { const [a, e, w] = [0, 3, 6].map(o => [0, 1, 2].map(c => Math.round(q[i * 9 + 9 + o + c] / (o < 6 ? 10 : 312.5)))); if (a.every((x, c) => x === p[c])) join[i] = 1; else a.forEach((x, c) => A[c].push(x - p[c])); e.forEach((x, c) => B[c].push(x - a[c])); w.forEach((x, c) => N[c].push(x - m[c])); p = e; m = w; }
  return zlib.gzipSync(Buffer.concat([Buffer.from(q.buffer, 0, 18), join, ...[...A, ...B, ...N].flatMap(c => { const z = c.map(x => x << 1 ^ x >> 31); return [Buffer.from(z.map(x => x >> 8)), Buffer.from(z.map(x => x & 255))]; })]), { level: 9 });
}
if (!isMainThread) {
  const { layout } = await import('../src/io/unpack.js'), { trace } = await import('./trace.mjs');
  parentPort.on('message', async id => { const h = await layout(cut(zlib.gunzipSync(fs.readFileSync(`${ROOT}/m/${id}.bin`)))), q = sits(id, h.meta); if (q) { const box = [[9, 9, 9], [-9, -9, -9]]; q.pos.forEach((x, i) => { box[0][i % 3] = Math.min(box[0][i % 3], x); box[1][i % 3] = Math.max(box[1][i % 3], x); }); h.parts = [...h.parts.filter(p => !p.rider), { ...q, n: 'full', m: 'cloth', rider: true, box }]; } const b = pack(trace(h), id); fs.mkdirSync(ROOT + '/lines', { recursive: true }); fs.writeFileSync(`${ROOT}/lines/${id}.bin`, b); parentPort.postMessage(b.length); }); parentPort.postMessage(0);
} else if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const all = fs.readdirSync(ROOT + '/m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)), todo = (process.argv.length > 2 ? process.argv.slice(2) : all).filter(id => !fresh(id)), n = todo.length; let sum = 0; for (const f of fs.existsSync(ROOT + '/lines') ? fs.readdirSync(ROOT + '/lines') : []) if (!all.includes(f.slice(0, -4))) fs.unlinkSync(`${ROOT}/lines/${f}`);
  await Promise.all(Array(Math.min(os.cpus().length, n)).fill(0).map(() => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url)); w.on('error', no); w.on('message', k => { sum += k; if (todo.length) w.postMessage(todo.pop()); else { w.terminate(); ok(); } }); }))); console.log(n ? `描好 ${n} 台車的線條，共 ${(sum / 1024).toFixed(0)} KB` : '每台車的線條都是新的'); process.exit();
}
