/* The panels in the lower half of the screen, in place of the pedals, one at a time. Each is a <div id="p-…"> in #sheet (index.html); the button that names it in aria-controls opens and closes it. */
import { S, emit, on } from '../state.js';
import { $, enter, leave } from './dom.js';

let open = '', from = null;
/* '' closes. The event sheet tells the others, who fill their panel or make room */
export function show(id = '', by) {
  if (id === open) return; const was = open, inside = $('sheet').contains(document.activeElement); open = id; if (id) emit('opencfg', false);
  for (const p of $('sheet').children) p.hidden = p.id !== id; $('sheet').hidden = !id; $('app').classList.toggle('open', !!id); $('app').dataset.sheet = id;
  for (const b of document.querySelectorAll('[aria-controls^="p-"]')) b.setAttribute('aria-expanded', b.getAttribute('aria-controls') === id);
  emit('sheet', id); if (id) { enter(); from = by || from; $(id).querySelector('.shut').focus({ preventScroll: true }); } else if (was) { leave(); if (inside && from) from.focus({ preventScroll: true }); }
}
export const opened = () => open;

export default function () {
  for (const b of document.querySelectorAll('[aria-controls^="p-"]')) b.onclick = () => { const id = b.getAttribute('aria-controls'); show(open === id ? '' : id, b); };
  for (const b of $('sheet').querySelectorAll('.shut')) b.onclick = () => show();
  addEventListener('keydown', e => { if (e.key === 'Escape' && open) { e.stopPropagation(); show(); } }, true);
  on('back', () => show()); on('view', () => show()); on('ear', () => { if (S.dash) show(); });
}
