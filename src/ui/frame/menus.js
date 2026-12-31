/* The small menus over the picture, one at a time. Each is a <div id="p-…" class="pop"> beside its button in index.html and opens right at that button: upwards at the foot of the picture, downwards (.down) in the bar. The pedals are never covered and go on working. */
import { S, emit, on } from '../../state.js';
import { $, enter, leave } from './dom.js';
import { clamp } from '../../util.js';

let open = '', from = null;
/* '' closes. by: the button that it belongs to; pressing it again closes */
export function show(id = '', by) {
  if (id === open && id) id = ''; if (id === open) return; const inside = open && $(open).contains(document.activeElement); open = id; if (id) emit('opencfg', false); emit('menu', id);
  for (const p of document.querySelectorAll('.pop')) p.hidden = p.id !== id; if (from) from.setAttribute('aria-expanded', false); if (!id) { leave(); if (inside && from) from.focus({ preventScroll: true }); from = null; return; }
  from = by; from.setAttribute('aria-expanded', true); enter(); place();
}
/* the open menu, right at its button: also when it has become smaller or larger (fold.js) */
export function place() {
  if (!open) return; const p = $(open), box = p.offsetParent.getBoundingClientRect(), b = from.getBoundingClientRect(), w = p.offsetWidth, left = clamp((b.left + b.right > innerWidth ? b.right - w : b.left) - box.left, 0, Math.max(0, box.width - w));      // in line with the outer side of its button
  p.style.left = left + 'px'; p.style.setProperty('--from', b.left - box.left + b.width / 2 - left + 'px');      // --from: it grows out of the middle of its button
}

export default function () {
  for (const b of document.querySelectorAll('[aria-controls^="p-"]')) b.onclick = () => show(b.getAttribute('aria-controls'), b);
  /* a touch anywhere else closes, except on the controls of the driver */
  addEventListener('pointerdown', e => { if (open && !$(open).contains(e.target) && !from.contains(e.target) && !$('deck').contains(e.target)) show(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); show(); } }, true);
  for (const e of ['back', 'view', 'resize']) on(e, () => show()); on('ear', () => { if (S.dash) show(); });
}
