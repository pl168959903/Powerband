/* Brings onto the device what belongs to each vehicle: its 3D model, and itself as lines (models.js, goods). The files of the page itself are the business of sw.js. What is there already is not fetched again, so this takes long only the first time, and after an update only for what has changed */
import { log } from '../log.js';
import { STORE, goods, ids } from './models.js';
import { asPage } from './pwa.js';

const AT_ONCE = 6;
const store = () => { try { return asPage() && self.caches; } catch (e) { return null; } }, pause = ms => new Promise(ok => setTimeout(ok, ms)), full = u => new URL(u, document.baseURI).href;
/* the file as one piece; tell(n): n bytes more. A line that gives nothing for 20 seconds is given up. no-store: sw.js keeps out of it */
async function pull(url, tell) {
  const stop = new AbortController(); let t = 0; const wait = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), 2e4); }; wait();
  try { const r = await fetch(url, { cache: 'no-store', signal: stop.signal }); if (!r.ok) throw Error(url + ' ' + r.status); if (!r.body) return new Response(await r.blob(), { headers: r.headers }); const l = [], from = r.body.getReader(); for (; ;) { const { done, value } = await from.read(); if (done) break; wait(); l.push(value); tell(value.length); } return new Response(new Blob(l), { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } }); } finally { clearTimeout(t); }
}
async function each(l, n, f) { const q = [...l]; await Promise.all(Array(Math.min(n, q.length)).fill(0).map(async () => { while (q.length) await f(q.shift()); })); }

/* which vehicles are not all here yet: [{ id, size, files: what is missing of it }], the largest first, or so the last one would keep everybody waiting; null where nothing can be kept */
export async function missing() {
  const c = store(); if (!c) return null;
  try { const box = await c.open(STORE), keys = await box.keys(), have = new Set(keys.map(r => r.url)); const own = new Set(ids.flatMap(id => goods(id).map(q => full(q.url)))); for (const r of keys) if (/\/pics\//.test(r.url) || /\/lines\//.test(r.url) && !own.has(r.url)) box.delete(r); /* the pictures of the menus, from before 1.33, and the lines from when every vehicle had a file of its own */ return ids.map(id => ({ id, files: goods(id).filter(q => !have.has(full(q.url))) })).filter(q => q.files.length).map(q => ({ ...q, size: q.files.reduce((a, f) => a + f.size, 0) })).sort((a, b) => b.size - a.size); } catch (e) { return null; }
}
/* fetches them. tell({ done, all: bytes, n, of: vehicles, id: the one that has just been completed }).  Gives how many could not be had; they are tried again at the next start */
export async function fetchCars(l, tell) {
  const box = await store().open(STORE), all = l.reduce((a, q) => a + q.size, 0); let done = 0, n = 0, failed = 0, lost = 0; navigator.storage?.persist?.().catch(() => { });      // asks the browser not to clear it away
  const say = id => tell({ done: Math.min(done, all), all, n, of: l.length, id });
  /* several vehicles may share a file: it is fetched once, and each counts its part */
  const asked = new Map(), one = async q => { const first = asked.get(q.url); if (first) { const ok = await first; if (ok) done += q.size; return ok; } const p = get(q); asked.set(q.url, p); return p; };
  async function get({ url, size }) {
    for (let k = 0; ; k++) {
      let got = 0; try {
        if (!await box.match(url)) { const r = await pull(url, b => { got += b; done += b; say(); }); await box.put(url, r); done += size - got; for (const o of await box.keys(url, { ignoreSearch: true })) if (o.url !== full(url)) box.delete(o); } else done += size; lost = 0; return true;
      } catch (e) { done -= got; log.warn('下載', '沒有下載到', { file: url, 第幾次: k + 1, 收到: got, 網路: navigator.onLine, at: e.message }); if (k > 1 || navigator.onLine === false) { lost++; return false; } await pause(1000 * (k + 1)); }
    }
  }
  await each(l, AT_ONCE, async q => { let ok = lost <= AT_ONCE; for (const f of q.files) ok &&= await one(f); if (ok) { n++; say(q.id); } else failed++; }); return failed;      // lost: the line is dead
}
