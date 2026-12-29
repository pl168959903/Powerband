/* Rows of buttons with a picture on each: the vehicle in use, from the view or in the place that the button stands for. The 3D scene takes the pictures one by one while the menu is open; they are kept. Without 3D there are only the names. */
import { S, on } from '../../state.js';
import { make } from './dom.js';

const W = 120, H = 76, MOST = 60, kept = new Map(), k = Math.min(2, Math.ceil(devicePixelRatio || 1)); let todo = [], rest = 0;
const draw = (cv, pic) => { cv.width = pic.width; cv.height = pic.height; cv.getContext('2d').putImageData(pic, 0, 0); };
/* box: the element, in its menu. items() lists { v, name, shot, place }: the value, the name, and what the picture shows. get, set: as for seg() in dom.js. Returns what brings the row up to date */
export function strip(box, items, get, set) {
  const menu = box.closest('.pop').id; let here = false, shown = null;
  box.replaceChildren(...items().map(q => { const b = make('button', '', '<canvas></canvas>'); b.dataset.v = q.v; b.append(q.name); b.onclick = () => { set(q.v); paint(); }; return b; }));
  function paint() {
    const now = String(get()); items().forEach((q, i) => {
      const b = box.children[i], cv = b.firstChild, key = `${S.preset.id} ${q.place} ${q.shot}`; b.setAttribute('aria-pressed', String(q.v) === now); if (!here || cv.dataset.key === key) return;
      const pic = kept.get(key); if (pic) { cv.dataset.key = key; draw(cv, pic); } else { cv.width = 0; cv.dataset.key = ''; if (!todo.some(t => t.key === key && t.cv === cv)) { todo = todo.filter(t => t.cv !== cv); todo.push({ key, cv, ...q }); } }
    });
    if (here && shown !== now) { shown = now; const b = box.querySelector('[aria-pressed=true]'); if (b) box.scrollLeft = b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; } if (!here) { shown = null; todo = todo.filter(t => !box.contains(t.cv)); }
  }
  on('menu', open => { here = open === menu; paint(); }); on('cfg', paint); return paint;
}
/* called after every picture of the scene: takes at most one of those still missing, with a pause in between so that the scene goes on moving */
export function work(scene, now) {
  if (!todo.length || now < rest) return; const t = todo[0], w = W * k, h = H * k, bits = scene.snap(t.shot, t.place, w, h); if (!bits) return; todo.shift(); rest = now + 60;
  const pic = new ImageData(w, h); for (let y = 0; y < h; y++) pic.data.set(bits.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);      // the scene delivers the lowest row first
  kept.set(t.key, pic); if (kept.size > MOST) kept.delete(kept.keys().next().value); t.cv.dataset.key = t.key; draw(t.cv, pic);
}
