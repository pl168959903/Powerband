/* Fetches the 3D models. A model file is one of two kinds, told apart by how it begins, not by its name: packed by the tools of the vehicle repository, or a .glb made by check/pack.js from what a modeller handed in. */
import { log } from '../log.js';
import { isGlb, open } from './glb.js';
import { MADE } from './made.js';
import { layout } from './unpack.js';

/* What there is for each vehicle, made before the page is put online: its 3D model, and itself as lines (lines.js). ?v= is the edition of this one file, taken from its content: when that changes, only this one is fetched again (sw.js).
The lines of some vehicles share a file, so what stands there for each is [its part of the bytes, edition, name of the file] */
const url = kind => id => `${kind}/${MADE[kind][id]?.[2] ?? id}.bin?v=${MADE[kind][id]?.[1]}`; export const modelUrl = url('m'), linesUrl = url('lines');
/* the vehicles there are files for, and all files of one: [{ url, size }], the small ones that are shown first at the beginning. STORE: where they are kept on the device (keep.js, sw.js) */
export const ids = Object.keys(MADE.m), goods = id => ['lines', 'm'].filter(k => MADE[k][id]).map(k => ({ url: url(k)(id), size: MADE[k][id][0] })), STORE = 'powerband-models-10';
const kept = async url => { try { return await self.caches?.match(url, { cacheName: STORE }); } catch (e) { } };
/* tell: (so many bytes, of how many, or 0 when nobody knows) */
export async function bytes(url, tell) {
  const r = await kept(url) || await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); let b;
  if (tell && r.body) { const all = +r.headers.get('content-length') || 0, l = [], from = r.body.getReader(); let n = 0; for (; ;) { const { done, value } = await from.read(); if (done) break; l.push(value); tell(n += value.length, Math.max(all, all && n)); } b = await new Blob(l).arrayBuffer(); } else b = await r.arrayBuffer();
  const u = new Uint8Array(b); if (u[0] !== 31 || u[1] !== 139) return b;                                     // some servers unpack it on the way
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/* what a model file (unpacked, as bytes() gives it) says about its vehicle: { meta, look } */
export const about = b => { if (isGlb(b)) return open(b).G.scenes[0].extras.powerband; const { meta, look } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, new DataView(b).getUint32(0, true)))); return { meta, look }; };

/* A model, laid out as unpack.js says. A worker does it; where there is none, the page does */
let worker, count = 0; const jobs = new Map();
function help() {
  if (worker !== undefined) return worker; worker = null;
  try {
    const w = new Worker(new URL('./reader.js', import.meta.url), { type: 'module' }), fail = () => { worker = null; w.terminate(); for (const [k, j] of jobs) { jobs.delete(k); here(j); } };
    w.onmessage = ({ data: d }) => { const j = jobs.get(d.id); if (!j) return; if (d.done) return j.tell?.(d.done, d.all); jobs.delete(d.id); if (d.raw) j.ok(d.raw); else j.no(Error(d.error)); }; w.onerror = e => { e.preventDefault?.(); log.warn('模型', '背景執行緒壞了，改由網頁自己拆', { message: e.message }); fail(); }; worker = w;
  } catch (e) { log.warn('模型', '不能用背景執行緒，改由網頁自己拆', e); } return worker;
}
const here = j => bytes(j.url, j.tell).then(layout).then(j.ok, j.no);
export const model = (url, tell) => new Promise((ok, no) => { const j = { url, tell, ok, no }, w = help(); if (!w) return here(j); jobs.set(++count, j); w.postMessage({ id: count, url: new URL(url, document.baseURI).href }); });
