/* The page as an installed app (PWA). sw.js keeps the files on the device. */
import { VERSION } from '../version.js';

export const asPage = () => /^https?:$/.test(location.protocol) && top === self && !window.claude;
export const alone = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const KEY = 'powerband-app', CAME = 'powerband-from', sw = navigator.serviceWorker, later = (ms, v) => new Promise(ok => setTimeout(ok, ms, v)); let ask = null;
export let seen = false; export const canAsk = () => !!ask;
export function watchInstall(changed) {
  try { seen = !!localStorage.getItem(KEY); } catch (e) { }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; changed(); }); addEventListener('appinstalled', () => { ask = null; seen = true; changed(); });
}
/* false when the browser gave us nothing to ask with */
export async function install() { seen = true; try { localStorage.setItem(KEY, 1); } catch (e) { } if (!ask) return false; const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => { }); return true; }

/* ---------- a new version ----------
   take: it takes over, and the page is loaded again. keep(): what the start screen goes on with (arrived), asked for at the last moment */
let asked = false;
/* The browser only hands over when the sw.js in use has nothing to do. Asked for a file in just that moment, it wakes up again, and then the new one waits for half a minute. So: wait until the page has asked for nothing for a while, but not for long */
async function calm() {
  let last = performance.now(); const end = last + 3e3, o = new PerformanceObserver(() => { last = performance.now(); }); o.observe({ type: 'resource' });
  while (performance.now() < end && performance.now() - last < 400) await later(50); o.disconnect();
}
async function take(w, keep) {
  asked = true; sw.addEventListener('controllerchange', () => { if (!asked) return; asked = false; try { sessionStorage.setItem(CAME, JSON.stringify({ from: VERSION, ...keep?.() })); } catch (e) { } location.reload(); }); await calm(); w.postMessage('go');
}
/* the page has just been loaded again for that: { from, and what tell() gave (renew) }, once */
export function arrived() { try { const s = sessionStorage.getItem(CAME); sessionStorage.removeItem(CAME); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
/* Before the start: is there a new version? If so it is fetched and taken, and this never returns.
   tell(state): { step: check | load | swap, v, note: what is new, done, all, file }; it answers a function that says what the page is to find again after it has been loaded anew.  Returns why it goes on with this version: first (nothing kept yet), same, away (no answer), failed */
export async function renew(tell) {
  let r = null; try { r = asPage() && sw && await sw.getRegistration(); } catch (e) { } if (!r || !sw.controller) return 'first';
  const ready = w => { take(w, tell({ step: 'swap', v })); return later(9e3, 'failed'); }; let v = '', moved = 0; if (r.waiting) return ready(r.waiting);
  tell({ step: 'check' }); const got = await Promise.race([r.update().then(() => 'same', () => 'away'), later(2e3, 'away')]), w = r.installing || r.waiting; if (!w) return got; if (w === r.waiting) return ready(w);
  /* the new sw.js reports what it has fetched. Without a word from it for ten seconds the start goes on; it may still finish, and then a button offers it */
  return new Promise(ok => {
    moved = performance.now(); sw.addEventListener('message', ({ data: d }) => { if (!d?.all) return; moved = performance.now(); v = d.v; tell({ step: 'load', ...d }); }); sw.startMessages?.(); w.postMessage('how');
    const t = setInterval(() => { if (performance.now() - moved > 1e4) { clearInterval(t); ok('failed'); } }, 500);
    w.addEventListener('statechange', () => { if (w.state === 'installed') { clearInterval(t); ready(w).then(ok); } else if (w.state === 'redundant') { clearInterval(t); ok('failed'); } });
  });
}
/* The first visit: all files of the page are fetched for keeps, so that it opens without a network from then on. tell({ done, all, file }).  false when that could not be done */
export function settle(tell) {
  if (!asPage() || !sw) return Promise.resolve(true); let moved = performance.now();
  return new Promise(ok => {
    sw.addEventListener('message', ({ data: d }) => { if (!d?.all) return; moved = performance.now(); tell(d); }); sw.startMessages?.(); const t = setInterval(() => { if (performance.now() - moved > 15e3) end(false); }, 500), end = v => { clearInterval(t); ok(v); };
    sw.register('sw.js', { updateViaCache: 'none' }).then(r => { if (r.active) return end(true); const w = r.installing || r.waiting; if (!w) return end(false); w.postMessage('how'); w.addEventListener('statechange', () => { if (w.state === 'activated') end(true); else if (w.state === 'redundant') end(false); }); if (w.state === 'activated') end(true); }).catch(() => end(false));
  });
}
/* From then on: a new version is taken at once when the page comes back to the front, as long as nothing has been touched since and no engine runs; otherwise a button offers it */
export function watchUpdates(idle, tell) {
  if (!sw) return; let busy = true, back = 0; addEventListener('pointerdown', () => { busy = true; }, { capture: true });
  const offer = w => { if (!sw.controller) return; if (!busy && idle() && performance.now() - back < 2e4) return take(w); tell(() => take(w)); };
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => {
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    if (r.waiting) offer(r.waiting); watch(r.installing); r.addEventListener('updatefound', () => watch(r.installing)); document.addEventListener('visibilitychange', () => { if (document.hidden) return; busy = false; back = performance.now(); if (r.waiting) offer(r.waiting); else r.update().catch(() => { }); });
  }).catch(() => { });
}

/* ---------- the versions so far ----------
   data/notes.json: see ui/notes.js. Read when somebody wants to see it */
let got = null;
export const notes = () => got ||= fetch('data/notes.json').then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }).catch(e => { got = null; throw e; });
