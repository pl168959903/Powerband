/* The small menus over the picture, one at a time. Each is a <div id="p-…" class="pop"> in #watch (index.html) and stands above all the buttons there, so that none of them is covered. The pedals stay where they are and go on working. */
import { S, emit, on } from '../state.js';
import { $, enter, leave } from './dom.js';
import { clamp } from '../util.js';

let open = '', from = null;
/* '' closes. by: the button that it belongs to; pressing it again closes */
export function show(id = '', by) {
  if (id === open && id) id = ''; if (id === open) return; const inside = open && $(open).contains(document.activeElement); open = id; if (id) emit('opencfg', false); emit('menu', id);
  for (const p of document.querySelectorAll('.pop')) p.hidden = p.id !== id; if (from) from.setAttribute('aria-expanded', false); if (!id) { leave(); if (inside && from) from.focus({ preventScroll: true }); from = null; return; }
  from = by; from.setAttribute('aria-expanded', true); enter(); const p = $(id), box = p.parentElement.getBoundingClientRect(), b = from.getBoundingClientRect(); const left = clamp(b.left - box.left, 0, Math.max(0, box.width - p.offsetWidth)); p.style.left = left + 'px'; p.style.setProperty('--from', b.left - box.left + b.width / 2 - left + 'px');      // --from: it grows out of the middle of its button
}

export default function () {
  for (const b of document.querySelectorAll('[aria-controls^="p-"]')) b.onclick = () => show(b.getAttribute('aria-controls'), b);
  /* a touch anywhere else closes, except on the pedals */
  addEventListener('pointerdown', e => { if (open && !$(open).contains(e.target) && !from.contains(e.target) && !$('deck').contains(e.target)) show(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); show(); } }, true);
  for (const e of ['back', 'view', 'resize']) on(e, () => show()); on('ear', () => { if (S.dash) show(); });
}
