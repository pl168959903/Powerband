/* Rows of buttons with a picture on each: the vehicle in use, from the view or in the place that the button stands for. The 3D scene takes the pictures. Those of the vehicle in use are taken behind the start screen (stock) and kept on the device (io/keep.js); after a change of vehicle they follow one by one while the scene goes on. Without 3D there are only the names. */
import { keepPictures, keptPictures } from '../../io/keep.js';
import { S, on } from '../../state.js';
import { VERSION } from '../../version.js';
import { make } from './dom.js';

const W = 120, H = 76, k = Math.min(2, Math.ceil(devicePixelRatio || 1)), w = W * k, h = H * k, rows = [], bad = new Set(); let rest = 0, busy = false;      // bad: those that cannot be taken; their buttons do without
/* of: the vehicle whose pictures these are, kept: them, by name; fresh: there are some that are not on the device yet */
let of = '', kept = new Map(), fresh = false, reading = null;
const nameOf = q => [q.place, q.shot, ...Object.values(q.air || {})].join(' '), full = q => S.preset.id + ' ' + nameOf(q);
function album() { const id = S.preset.id; if (of === id) return reading; save(); of = id; kept = new Map(); return reading = keptPictures(VERSION, id + '-' + k).then(m => { if (of !== id) return; for (const [n, b] of m) if (!kept.has(n)) kept.set(n, b); rows.forEach(f => f()); }); }
function save() { if (fresh && of) keepPictures(VERSION, of + '-' + k, kept); fresh = false; }
/* takes one, unless it is there. false: not yet, the scene has to get ready for it first */
async function take(scene, q) {
  const id = S.preset.id, n = nameOf(q); if (kept.has(n) || bad.has(n)) return true; const bits = await scene.snap(q.shot, q.place, w, h, q.air); if (!bits) return false; const c = make('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(bits, w, h), 0, 0);
  const b = await new Promise(ok => c.toBlob(ok, 'image/webp', .86)); if (b && of === id && S.preset.id === id) { kept.set(n, b); fresh = true; } return true;
}
function draw(cv, q) { const key = full(q), b = kept.get(nameOf(q)); cv.dataset.key = key; createImageBitmap(b).then(p => { if (cv.dataset.key !== key) return; cv.dataset.v = S.preset.id; cv.width = p.width; cv.height = p.height; cv.getContext('2d').drawImage(p, 0, 0); p.close(); }).catch(() => { }); }

/* box: the element, in its menu. items() lists { v, name, shot, place, air }: the value, the name, and what the picture shows. get, set: as for seg() in dom.js. Returns what brings the row up to date */
export function strip(box, items, get, set) {
  const menu = box.closest('.pop').id; let here = false, shown = null;
  box.replaceChildren(...items().map(q => { const b = make('button', '', '<canvas></canvas>'); b.dataset.v = q.v; b.append(q.name); b.onclick = () => { set(q.v); paint(); }; return b; }));
  function paint() {
    const now = String(get()); items().forEach((q, i) => {
      const b = box.children[i], cv = b.firstChild; b.setAttribute('aria-pressed', String(q.v) === now); if (!here || cv.dataset.key === full(q)) return;
      if (of === S.preset.id && kept.has(nameOf(q))) draw(cv, q); else if (cv.dataset.v !== S.preset.id) cv.width = 0;      // only the light has changed: until the new picture is there, the old one stays
    });
    if (here && shown !== now) { shown = now; const b = box.querySelector('[aria-pressed=true]'); if (b) box.scrollLeft = b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; } if (!here) shown = null;
  }
  paint.items = items; paint.open = () => here; rows.push(paint); on('menu', open => { here = open === menu; paint(); }); on('cfg', paint); return paint;
}
/* called after every picture of the scene: takes at most one of those that the buttons need now, sooner while they are looked at, with a pause in between so that the scene goes on moving */
export function work(scene, now) {
  if (busy || now < rest) return; const l = rows.filter(f => f.open()), hurry = l.length > 0, t = (hurry ? l : rows).flatMap(f => f.items()).find(q => of !== S.preset.id || !kept.has(nameOf(q)) && !bad.has(nameOf(q))); if (!t) { rest = now + (hurry ? 60 : 400); return save(); } busy = true;
  Promise.resolve(album()).then(() => take(scene, t)).then(ok => { rest = performance.now() + (hurry ? 60 : 160); if (ok) rows.forEach(f => f()); }).catch(e => { console.warn('3D', e); bad.add(nameOf(t)); /* it would fail again, over and over */ }).finally(() => { busy = false; });
}
/* behind the start screen: all of them at once. list: { shot, place, air }; tell(done, all, q) answers false when nobody waits any more */
export async function stock(scene, list, tell) {
  busy = true; try { await album(); const l = [...new Map(list.map(q => [nameOf(q), q])).values()].filter(q => !kept.has(nameOf(q))); let i = 0; for (const q of l) { if (tell(i, l.length, q) === false) break; if (!await take(scene, q)) await take(scene, q); i++; } } catch (e) { console.warn('3D', e); } finally { busy = false; save(); rows.forEach(f => f()); }
}
