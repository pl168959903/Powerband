/* Rows of buttons with a picture on each: the vehicle in use, from the view or in the place that the button stands for. The 3D scene takes the pictures one by one while the menu is open; they are kept. Without 3D there are only the names. */
import { S, on } from '../../state.js';
import { make } from './dom.js';

const W = 120, H = 76, MOST = 60, kept = new Map(), k = Math.min(2, Math.ceil(devicePixelRatio || 1)); let todo = [], rest = 0, busy = false;
const draw = (cv, pic) => { cv.dataset.v = S.preset.id; cv.width = pic.width; cv.height = pic.height; cv.getContext('2d').putImageData(pic, 0, 0); };
/* box: the element, in its menu. items() lists { v, name, shot, place, air }: the value, the name, and what the picture shows. get, set: as for seg() in dom.js. Returns what brings the row up to date */
export function strip(box, items, get, set) {
  const menu = box.closest('.pop').id; let here = false, shown = null;
  box.replaceChildren(...items().map(q => { const b = make('button', '', '<canvas></canvas>'); b.dataset.v = q.v; b.append(q.name); b.onclick = () => { set(q.v); paint(); }; return b; }));
  function paint() {
    const now = String(get()); items().forEach((q, i) => {
      const b = box.children[i], cv = b.firstChild, key = [S.preset.id, q.place, q.shot, ...Object.values(q.air || {})].join(' '); b.setAttribute('aria-pressed', String(q.v) === now); if (!here || cv.dataset.key === key) return;
      const pic = kept.get(key); if (pic) { cv.dataset.key = key; draw(cv, pic); } else { if (cv.dataset.v !== S.preset.id) cv.width = 0; /* only the light has changed: until the new picture is there, the old one stays */ cv.dataset.key = ''; if (!todo.some(t => t.key === key && t.cv === cv)) { todo = todo.filter(t => t.cv !== cv); todo.push({ key, cv, ...q }); } }
    });
    if (here && shown !== now) { shown = now; const b = box.querySelector('[aria-pressed=true]'); if (b) box.scrollLeft = b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; } if (!here) { shown = null; todo = todo.filter(t => !box.contains(t.cv)); }
  }
  on('menu', open => { here = open === menu; paint(); }); on('cfg', paint); return paint;
}
/* called after every picture of the scene: takes at most one of those still missing, with a pause in between so that the scene goes on moving */
export function work(scene, now) {
  if (busy || !todo.length || now < rest) return; const t = todo[0], w = W * k, h = H * k; busy = true;
  scene.snap(t.shot, t.place, w, h, t.air).then(bits => { rest = now + 60; if (!bits) return; todo = todo.filter(q => q !== t); const pic = new ImageData(bits, w, h); kept.set(t.key, pic); if (kept.size > MOST) kept.delete(kept.keys().next().value); t.cv.dataset.key = t.key; draw(t.cv, pic); }).catch(e => { console.warn('3D', e); todo = todo.filter(q => q !== t); /* it would fail again, over and over: the button does without a picture */ }).finally(() => { busy = false; });
}
