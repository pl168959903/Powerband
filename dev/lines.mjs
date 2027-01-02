/* 把每台車的 3D 模型描成霓虹線條，開場畫面和選車清單用。幾台車放在一個檔裡（lines/<組>.bin，哪一組由代號算出來）：私人頁面最多放 512 個檔案。
     node dev/lines.mjs          只重做模型或描線程式（dev/trace.mjs）改過的車，全部重做約半分鐘
     node dev/lines.mjs jet      只看這幾台
   檔案裡記著它是由哪個模型做的，發版時 dev/files.mjs 會核對有沒有漏做 */
import fs from 'fs'; import os from 'os'; import path from 'path'; import zlib from 'zlib'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url'; import { Worker, isMainThread, parentPort } from 'worker_threads'; import { sign, sits } from './figure.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = HERE + '/..', cut = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
/* what the lines of a vehicle are made of, as two whole numbers */
const code = fs.readFileSync(HERE + '/trace.mjs'); const mark = id => { const h = createHash('sha1').update(code).update(fs.readFileSync(`${ROOT}/m/${id}.bin`)).update(sign(id)).digest(); return [h.readInt16LE(0), h.readInt16LE(2)]; };
/* A file holds the vehicles of one group, packed together: how long the list is (4 bytes), the list { id: [where it begins after the list, how long] }, then their lines. group: the same for a vehicle whatever others there are, so a new one changes one file only */
const GROUPS = 16; export const group = id => ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % GROUPS).toString(GROUPS);
export function held(g) { const f = `${ROOT}/lines/${g}.bin`; if (!fs.existsSync(f)) return {}; const b = zlib.gunzipSync(fs.readFileSync(f)), at = 4 + b.readUInt32LE(0); return Object.fromEntries(Object.entries(JSON.parse(b.toString('utf8', 4, at))).map(([id, [o, n]]) => [id, b.subarray(at + o, at + o + n)])); }
function keep(g, all) { const f = `${ROOT}/lines/${g}.bin`, ids = Object.keys(all).sort(); if (!ids.length) return fs.rmSync(f, { force: true }); let o = 0; const list = Buffer.from(JSON.stringify(Object.fromEntries(ids.map(id => { const at = [o, all[id].length]; o += at[1]; return [id, at]; })))), long = Buffer.alloc(4); long.writeUInt32LE(list.length); fs.writeFileSync(f, zlib.gzipSync(Buffer.concat([long, list, ...ids.map(id => all[id])]), { level: 9 })); }
export const fresh = (id, b = held(group(id))[id]) => { if (!b) return false; const m = mark(id); return b.readInt16LE(14) === m[0] && b.readInt16LE(16) === m[1]; };
function pack(q, id) {
  const n = q.length / 9 - 1, join = Buffer.alloc(n), A = [[], [], []], B = [[], [], []], N = [[], [], []]; let p = [0, 0, 0], m = [0, 0, 0]; q.set(mark(id), 7);
  for (let i = 0; i < n; i++) { const [a, e, w] = [0, 3, 6].map(o => [0, 1, 2].map(c => Math.round(q[i * 9 + 9 + o + c] / (o < 6 ? 10 : 312.5)))); if (a.every((x, c) => x === p[c])) join[i] = 1; else a.forEach((x, c) => A[c].push(x - p[c])); e.forEach((x, c) => B[c].push(x - a[c])); w.forEach((x, c) => N[c].push(x - m[c])); p = e; m = w; }
  return Buffer.concat([Buffer.from(q.buffer, 0, 18), join, ...[...A, ...B, ...N].flatMap(c => { const z = c.map(x => x << 1 ^ x >> 31); return [Buffer.from(z.map(x => x >> 8)), Buffer.from(z.map(x => x & 255))]; })]);
}
if (!isMainThread) {
  const { layout } = await import('../src/io/unpack.js'), { trace } = await import('./trace.mjs');
  parentPort.on('message', async id => { const h = await layout(cut(zlib.gunzipSync(fs.readFileSync(`${ROOT}/m/${id}.bin`)))), q = sits(id, h.meta); if (q) { const box = [[9, 9, 9], [-9, -9, -9]]; q.pos.forEach((x, i) => { box[0][i % 3] = Math.min(box[0][i % 3], x); box[1][i % 3] = Math.max(box[1][i % 3], x); }); h.parts = [...h.parts.filter(p => !p.rider), { ...q, n: 'full', m: 'cloth', rider: true, box }]; } const b = pack(trace(h), id); parentPort.postMessage({ id, b }); }); parentPort.postMessage(null);
} else if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const all = fs.readdirSync(ROOT + '/m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)), todo = (process.argv.length > 2 ? process.argv.slice(2) : all).filter(id => !fresh(id)), n = todo.length, made = {}; fs.mkdirSync(ROOT + '/lines', { recursive: true }); for (const f of fs.readdirSync(ROOT + '/lines')) if (!/^[0-9a-f]\.bin$/.test(f)) fs.unlinkSync(`${ROOT}/lines/${f}`);
  await Promise.all(Array(Math.min(os.cpus().length, n)).fill(0).map(() => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url)); w.on('error', no); w.on('message', k => { if (k) made[k.id] = Buffer.from(k.b); if (todo.length) w.postMessage(todo.pop()); else { w.terminate(); ok(); } }); }))); 
  for (let i = 0; i < GROUPS; i++) { const g = i.toString(GROUPS), was = held(g), now = Object.fromEntries(Object.entries({ ...was, ...Object.fromEntries(Object.entries(made).filter(([id]) => group(id) === g)) }).filter(([id]) => all.includes(id))); if (Object.keys(made).some(id => group(id) === g) || Object.keys(now).length < Object.keys(was).length) keep(g, now); }
  console.log(n ? `描好 ${n} 台車的線條` : '每台車的線條都是新的'); process.exit();
}
