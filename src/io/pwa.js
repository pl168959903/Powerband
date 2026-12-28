/* The page as an installed app (PWA). sw.js keeps the files on the device. */
export const asPage = () => /^https?:$/.test(location.protocol) && top === self && !window.claude;
export const alone = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const KEY = 'powerband-app'; let ask = null;
export let seen = false; export const canAsk = () => !!ask;
export function watchInstall(changed) {
  try { seen = !!localStorage.getItem(KEY); } catch (e) { }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; changed(); }); addEventListener('appinstalled', () => { ask = null; seen = true; changed(); });
}
/* false when the browser gave us nothing to ask with */
export async function install() { seen = true; try { localStorage.setItem(KEY, 1); } catch (e) { } if (!ask) return false; const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => { }); return true; }
export function watchUpdates(idle, tell) {
  const sw = navigator.serviceWorker; if (!sw) return;
  /* a new version is taken at once while nothing has been touched yet; otherwise a button offers it, so a running engine is never cut off */
  let busy = false, asked = false; addEventListener('pointerdown', () => busy = true, { once: true, capture: true });
  const take = w => { asked = true; w.postMessage('go'); }, offer = w => { if (!sw.controller) return; if (!busy && idle() && performance.now() < 15e3) return take(w); tell(() => take(w)); };
  sw.addEventListener('controllerchange', () => { if (asked) { asked = false; location.reload(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => {
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    if (r.waiting) offer(r.waiting); watch(r.installing); r.addEventListener('updatefound', () => watch(r.installing)); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); });
  }).catch(() => { });
}
