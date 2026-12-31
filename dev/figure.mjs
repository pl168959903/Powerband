/* 所有兩輪車共用的騎手，給不開瀏覽器的工具用（lines.mjs、pics.mjs）。
   sits(id)：這台車坐著共用的騎手時，給出他騎乘時的樣子（meta 是車的資料），不然給 null。
   sign(id)：樣子變了就會不同的一串字；沒有共用騎手的車是空字串 */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url';
globalThis.matchMedia ||= () => ({ matches: false, addEventListener() { } });
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), BIN = ROOT + '/data/rider.bin', { read } = await import('../src/io/rider.js'), { sit } = await import('../src/view3d/rider.js'); let F = null;
const figure = () => { if (!F) { const b = zlib.gunzipSync(fs.readFileSync(BIN)); F = read(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); } return F; };
/* only the beginning of the file is needed: the description stands before the shapes. A vehicle in the site's own old format never has a rider of this kind */
const meta = id => { const f = fs.openSync(`${ROOT}/m/${id}.bin`), a = Buffer.alloc(1 << 18), n = fs.readSync(f, a, 0, a.length, 0); fs.closeSync(f); const b = zlib.gunzipSync(a.subarray(0, n), { finishFlush: zlib.constants.Z_SYNC_FLUSH }); if (b.toString('latin1', 0, 4) !== 'glTF') return null; return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()).scenes[0].extras.powerband.meta; };
export function sits(id, m = meta(id)) { if (!m?.sit) return null; const q = sit(figure(), m, {}); q.along(); return { pos: q.pos, ix: F.ix }; }
export const sign = id => { const q = sits(id); return q ? createHash('sha1').update(fs.readFileSync(BIN)).update(Buffer.from(Int16Array.from(q.pos, x => Math.round(x * 500)).buffer)).digest('hex') : ''; };
