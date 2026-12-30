/* Rows of buttons with a picture on each: the vehicle in use, from the view or in the place that the button stands for. dev/pics.mjs takes the pictures with the 3D scene of the page, before it is put online; they come with the model of the vehicle (io/keep.js). Where there is none, `sketch` draws one; where that is not possible either, there are only the names. */
import { pictures } from '../../io/pictures.js';
import { S, on } from '../../state.js';
import { make } from './dom.js';

/* a picture is named after its place, its shot, and the light */
export const nameOf = q => [q.place, q.shot, ...Object.values(q.air || {})].join(' ');
/* everything that there is a picture of: every view in every place and light */
export const every = (places, cams) => places.flatMap(p => (p.settings || []).reduce((l, q) => q.options ? l.flatMap(a => q.options.map(o => ({ ...a, [q.id]: o[0] }))) : l, [{}]).flatMap(air => cams.map(c => ({ place: p.id, air, seat: c.id, shot: c.id }))));

/* of: the vehicle whose pictures these are, kept: them, by name (nothing until they are here). sketch: draws what is missing, sketch(vehicle, q) gives a canvas; the top of the tree says how (ui/index.js), as the frame knows nothing of vehicles */
const rows = []; let of = '', kept = null, sketch = null; export const without = f => { sketch = f; }; const full = q => S.preset.id + ' ' + nameOf(q);
function album() { const id = S.preset.id; if (of === id) return; of = id; kept = null; pictures(id).then(m => { if (of !== id) return; kept = m; rows.forEach(f => f()); }); }
function draw(cv, q) { const key = full(q), b = kept.get(nameOf(q)); cv.dataset.key = key; (b ? createImageBitmap(b) : sketch(S.preset.id, q)).then(p => { if (cv.dataset.key !== key) return; cv.dataset.v = S.preset.id; cv.width = p.width; cv.height = p.height; cv.getContext('2d').drawImage(p, 0, 0); p.close?.(); }).catch(() => { if (cv.dataset.key === key && cv.dataset.v !== S.preset.id) cv.width = 0; }); }

/* box: the element, in its menu. items() lists { v, name, shot, place, air }: the value, the name, and what the picture shows. get, set: as for seg() in dom.js. Returns what brings the row up to date */
export function strip(box, items, get, set) {
  const menu = box.closest('.pop').id; let here = false, shown = null;
  box.replaceChildren(...items().map(q => { const b = make('button', '', '<canvas></canvas>'); b.dataset.v = q.v; b.append(q.name); b.onclick = () => { set(q.v); paint(); }; return b; }));
  function paint() {
    const now = String(get()); if (here) album(); items().forEach((q, i) => {
      const b = box.children[i], cv = b.firstChild; b.setAttribute('aria-pressed', String(q.v) === now); if (!here || cv.dataset.key === full(q)) return;
      if (of === S.preset.id && kept && (kept.has(nameOf(q)) || sketch)) draw(cv, q); else if (cv.dataset.v !== S.preset.id) cv.width = 0;      // only the light has changed: until the new picture is there, the old one stays
    });
    if (here && shown !== now) { shown = now; const b = box.querySelector('[aria-pressed=true]'); if (b) box.scrollLeft = b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; } if (!here) shown = null;
  }
  rows.push(paint); on('menu', open => { here = open === menu; paint(); }); on('cfg', paint); return paint;
}
