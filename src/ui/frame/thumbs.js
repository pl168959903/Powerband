/* Rows of buttons with a picture on each: the vehicle in use, from the view or in the place that the button stands for. The page that has the 3D scene takes the pictures (ui/pages/listen/previews.js) and hands them over here. Where there is none yet the button waits for it; without 3D there are only the names. */
import { S, on } from '../../state.js';
import { make } from './dom.js';

/* a picture is named after its place, its shot, and the light */
export const nameOf = q => [q.place, q.shot, ...Object.values(q.air || {})].join(' ');
/* everything that there is a picture of: every view in every place and light */
export const every = (places, cams) => places.flatMap(p => (p.settings || []).reduce((l, q) => q.options ? l.flatMap(a => q.options.map(o => ({ ...a, [q.id]: o[0] }))) : l, [{}]).flatMap(air => cams.map(c => ({ place: p.id, air, seat: c.id, shot: c.id }))));

/* of: the vehicle whose pictures these are, kept: them, by name */
const rows = [], full = q => S.preset.id + ' ' + nameOf(q); let of = '', kept = new Map();
/* the pictures of a vehicle, or more of them */
export function hang(id, map) { of = id; kept = map; for (const f of rows) f(); }
/* what the buttons show at present, those that can be seen first */
export const needed = () => [...rows].sort((a, b) => b.open() - a.open()).flatMap(f => f.items());
function draw(cv, q) { const key = full(q); cv.dataset.key = key; createImageBitmap(kept.get(nameOf(q))).then(p => { if (cv.dataset.key !== key) return; cv.dataset.v = S.preset.id; cv.width = p.width; cv.height = p.height; cv.getContext('2d').drawImage(p, 0, 0); p.close(); }).catch(() => { }); }

/* box: the element, in its menu. items() lists { v, name, shot, place, air }: the value, the name, and what the picture shows. get, set: as for seg() in dom.js. Returns what brings the row up to date */
export function strip(box, items, get, set) {
  const menu = box.closest('.pop').id; let here = false, shown = null;
  box.replaceChildren(...items().map(q => { const b = make('button', '', '<canvas></canvas>'); b.dataset.v = q.v; b.append(make('span', '', q.name)); b.onclick = () => { set(q.v); paint(); }; return b; }));
  function paint() {
    const now = String(get()); items().forEach((q, i) => {
      const b = box.children[i], cv = b.firstChild; b.setAttribute('aria-pressed', String(q.v) === now); if (!here || cv.dataset.key === full(q)) return;
      if (of === S.preset.id && kept.has(nameOf(q))) draw(cv, q); else if (cv.dataset.v !== S.preset.id) cv.width = 0;      // only the light has changed: until the new picture is there, the old one stays
    });
    if (here && shown !== now) { shown = now; const b = box.querySelector('[aria-pressed=true]'); if (b) box.scrollLeft = b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2; } if (!here) shown = null;
  }
  paint.items = items; paint.open = () => here; rows.push(paint); on('menu', open => { here = open === menu; paint(); }); on('cfg', paint); return paint;
}
