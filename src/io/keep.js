/* Brings onto the device whatever the page could later ask the network for: the models of all vehicles and the letters. (The files of the page itself are the business of sw.js.) What is there already is not fetched again, so this takes long only the first time, and after an update only for what has changed.
   data/keep.json, written by dev/files.mjs, says what there is: models { id: bytes }, letters: every sign that the page writes */
import { modelUrl } from './models.js';
import { asPage } from './pwa.js';

const CARS = 'powerband-models-10', FONTS = 'powerband-fonts', PICS = 'powerband-pics-', AT_ONCE = 6;      // the names are those of sw.js
const store = () => { try { return asPage() && self.caches; } catch (e) { return null; } }, pause = ms => new Promise(ok => setTimeout(ok, ms)), full = u => new URL(u, document.baseURI).href;
let list = null; const wanted = () => list ||= fetch('data/keep.json').then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); });
/* the file as one piece; tell(n): n bytes more. A line that gives nothing for 20 seconds is given up. no-store: sw.js keeps out of it */
async function pull(url, tell) {
  const stop = new AbortController(); let t = 0; const wait = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), 2e4); }; wait();
  try { const r = await fetch(url, { cache: 'no-store', signal: stop.signal }); if (!r.ok) throw Error(url + ' ' + r.status); if (!r.body) return new Response(await r.blob(), { headers: r.headers }); const l = [], from = r.body.getReader(); for (; ;) { const { done, value } = await from.read(); if (done) break; wait(); l.push(value); tell(value.length); } return new Response(new Blob(l), { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } }); } finally { clearTimeout(t); }
}
async function each(l, n, f) { const q = [...l]; await Promise.all(Array(Math.min(n, q.length)).fill(0).map(async () => { while (q.length) await f(q.shift()); })); }

/* which models are missing: [{ id, url, size }], the largest first, or so the last one would keep everybody waiting; null where nothing can be kept */
export async function missing() {
  const c = store(); if (!c) return null;
  try { const { models } = await wanted(), box = await c.open(CARS), have = new Set((await box.keys()).map(r => r.url)); return Object.entries(models).map(([id, size]) => ({ id, size, url: full(modelUrl(id)) })).filter(q => !have.has(q.url)).sort((a, b) => b.size - a.size); } catch (e) { return null; }
}
/* fetches them. tell({ done, all: bytes, n, of: vehicles, id }).  Gives how many could not be had; they are tried again at the next start */
export async function fetchModels(l, tell) {
  const box = await store().open(CARS), all = l.reduce((a, q) => a + q.size, 0); let done = 0, n = 0, failed = 0, lost = 0; navigator.storage?.persist?.().catch(() => { });      // asks the browser not to clear it away
  await each(l, AT_ONCE, async q => {
    if (lost > AT_ONCE) { failed++; return; }      // the line is dead
    for (let k = 0; ; k++) {
      let got = 0; try {
        if (!await box.match(q.url)) { const r = await pull(q.url, b => { got += b; done += b; tell({ done: Math.min(done, all), all, n, of: l.length, id: q.id }); }); await box.put(q.url, r); done += q.size - got; for (const o of await box.keys(q.url, { ignoreSearch: true })) if (o.url !== q.url) box.delete(o); } else done += q.size;
        n++; lost = 0; tell({ done: Math.min(done, all), all, n, of: l.length, id: q.id }); return;
      } catch (e) { done -= got; if (k > 1 || navigator.onLine === false) { failed++; lost++; return; } await pause(1000 * (k + 1)); }
    }
  }); return failed;
}
/* The letters come in slices, each for some hundred signs, and the browser fetches one when it first meets a sign of it. All that the page can ever need are fetched here.  url: the style sheet that names them */
export async function fetchLetters(url) {
  const c = store(); if (!c || !url) return; const { letters } = await wanted(), box = await c.open(FONTS), own = { ignoreVary: true }; let css = await box.match(url, own); if (!css) { css = await fetch(url, { cache: 'no-store' }); if (!css.ok) throw Error('HTTP ' + css.status); await box.put(url, css.clone()); }
  const signs = [...letters].map(s => s.codePointAt(0)); for (let i = 32; i < 127; i++) signs.push(i); const need = new Set();
  for (const [, face] of (await css.text()).matchAll(/@font-face\s*\{([^}]*)\}/g)) { const at = face.match(/url\(["']?([^"')]+)/)?.[1], of = (face.match(/unicode-range:([^;]+)/)?.[1] || 'U+0-10FFFF').split(',').map(s => s.trim().slice(2).split('-').map(x => parseInt(x, 16))); if (at && signs.some(s => of.some(([a, b = a]) => s >= a && s <= b))) need.add(at); }
  const have = new Set((await box.keys()).map(r => r.url)); await each([...need].filter(u => !have.has(u)), AT_ONCE, async u => { const r = await fetch(u, { cache: 'no-store' }); if (r.ok) await box.put(u, r); });
}

/* The small pictures on the buttons of the menus, by vehicle: a Map from a name to a picture as a file (ui/frame/thumbs.js). A new version of the page takes them anew */
const album = v => PICS + v, page = id => full('p/' + id);
export async function keptPictures(v, id) { try { const r = await (await store().open(album(v))).match(page(id)); if (!r) return new Map(); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), names = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n; return new Map(names.map(([k, size]) => { const q = new Blob([new Uint8Array(b, o, size)]); o += size; return [k, q]; })); } catch (e) { return new Map(); } }
export async function keepPictures(v, id, map) { try { const l = [...map], names = new TextEncoder().encode(JSON.stringify(l.map(([k, b]) => [k, b.size]))), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, names.length, true); await (await store().open(album(v))).put(page(id), new Response(new Blob([n, names, ...l.map(q => q[1])]))); } catch (e) { } }
