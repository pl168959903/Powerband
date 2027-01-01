/* The small pictures. cards: a photograph of each vehicle for the list, all in one file that comes with the page (data/cards.bin, made by dev/pics.mjs): a head in JSON with id and size of each, then the pictures one after the other, as WebP.
   albums: the pictures on the buttons of the menus. The device takes them itself (ui/pages/listen/previews.js) and they are kept here, by vehicle, a Map from a name to a picture: in IndexedDB, or only as long as the page is open where there is none. A picture is good until the model of the vehicle changes, or what the scenes and views look like (LOOK) */
import { log } from '../log.js';
import { LOOK, MADE } from './made.js';

export async function cards() {
  const r = await fetch('data/cards.bin'); if (!r.ok) throw Error('data/cards.bin ' + r.status); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), { list } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n;
  return new Map(list.map(([id, size]) => { const q = new Blob([new Uint8Array(b, o, size)]); o += size; return [id, q]; }));
}

const edition = id => MADE.m[id]?.[1] + '.' + LOOK, held = new Map(); let db = null;      // held: what could not be kept on the device
const open = () => db ||= new Promise((ok, no) => { const r = indexedDB.open('powerband-previews', 1); r.onupgradeneeded = () => { r.result.createObjectStore('heads'); r.result.createObjectStore('albums'); }; r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error); });
/* f(heads, albums) asks for something; resolves to that once all of it is done. The browser may have let go of the store in the meantime, so it is opened once more */
async function ask(mode, f, again) {
  try { const d = await open(); return await new Promise((ok, no) => { const t = d.transaction(['heads', 'albums'], mode), q = f(t.objectStore('heads'), t.objectStore('albums')); t.oncomplete = () => ok(q?.result); t.onabort = t.onerror = () => no(t.error); }); }
  catch (e) { db = null; if (again || e?.name === 'QuotaExceededError') throw e; return ask(mode, f, true); }
}
export async function album(id) {
  try { const a = await ask('readonly', (h, l) => l.get(id)); if (a?.v === edition(id)) { let o = 0; return new Map(a.list.map(([k, size, type]) => { const q = new Blob([new Uint8Array(a.data, o, size)], { type }); o += size; return [k, q]; })); } } catch (e) { }
  return new Map(held.get(id));
}
/* Gives whether they are on the device now */
export async function keepAlbum(id, map) {
  const l = [...map], data = await new Blob(l.map(q => q[1])).arrayBuffer(), v = edition(id);
  try { await ask('readwrite', (h, a) => { a.put({ v, list: l.map(([k, b]) => [k, b.size, b.type]), data }, id); h.put({ v, n: l.length, size: data.byteLength }, id); }); held.delete(id); return true; } catch (e) { log.warn('儲存', '預覽圖存不起來', { 車: id, at: e }); held.set(id, map); return false; }
}
/* how many there are of each vehicle: { counts: Map from id to number, size: bytes on the device, lasting: whether they stay there }. What is out of date goes */
export async function albums() {
  const counts = new Map([...held].map(([id, m]) => [id, m.size])); let size = 0;
  try {
    const [ids, heads] = await Promise.all([ask('readonly', h => h.getAllKeys()), ask('readonly', h => h.getAll())]), old = ids.filter((id, i) => heads[i].v !== edition(id)); ids.forEach((id, i) => { if (!old.includes(id)) { counts.set(id, heads[i].n); size += heads[i].size; } });
    if (old.length) await ask('readwrite', (h, a) => { for (const id of old) { h.delete(id); a.delete(id); } }); return { counts, size, lasting: !held.size };
  } catch (e) { return { counts, size, lasting: false }; }
}
