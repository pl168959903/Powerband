/* Building blocks shared by all pages: how a row of choices, a slider, a − n + and a sign look and move is decided here and in style.css, nowhere else. */
import { emit } from '../../state.js';
import { calm, clamp, wideMq } from '../../util.js';

export const $ = id => document.getElementById(id);
/* the signs are drawn once, at the top of index.html */
export const icon = (name, more = '') => `<svg class="ic ${more}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
export function make(tag, cls = '', html = '') { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; if (cls) e.className = cls; e.innerHTML = html; return e; }
export const fillRange = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');

/* ---------- a row of choices ----------
   A white mark lies under the one in use and slides to the next one: .seg::before in style.css, at the place measured here. A row that is too long can be swept; the one in use comes into view */
const sizes = new ResizeObserver(l => { for (const box of new Set(l.map(e => e.target.parentElement))) if (box) mark(box, true); });
function mark(box, still) {
  const b = box.querySelector(':scope > [aria-pressed=true]'); if (still) box.classList.add('still'); box.style.setProperty('--on', b && b.offsetWidth ? 1 : 0);
  if (b) for (const [k, v] of [['x', b.offsetLeft], ['y', b.offsetTop], ['w', b.offsetWidth], ['h', b.offsetHeight]]) box.style.setProperty('--m' + k, v + 'px');
  if (b && box.scrollWidth > box.clientWidth + 1) box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: still || calm ? 'instant' : 'smooth' });
  if (still) { void box.offsetWidth; box.classList.remove('still'); }
}
/* items: [value, name]. get, set: the value in use. Returns what brings the row up to date */
export function seg(id, items, get, set) {
  const box = typeof id === 'string' ? $(id) : id; let now;
  const paint = () => { const v = String(get()); for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === v); if (v !== now) { mark(box, now === undefined); now = v; } };
  box.replaceChildren(...items.map(([v, t]) => { const b = make('button'); b.dataset.v = v; b.textContent = t; b.onclick = () => { set(v); paint(); }; return b; })); for (const b of box.children) sizes.observe(b); paint(); return paint;
}
/* panes behind such a row: the children of root with data-p. Returns what brings one to the front */
export function tabs(id, items, root, first) {
  let cur = first; const show = () => { for (const e of root.querySelectorAll(':scope > [data-p]')) e.classList.toggle('on', e.dataset.p === cur); };
  const go = v => { cur = v; show(); root.scrollTop = 0; emit('refresh'); }, paint = seg(id, items, () => cur, go); show(); return v => { if (v !== cur) { go(v); paint(); } };
}

/* ---------- one thing that can be set, on one line ----------
   Each returns its element and what brings it up to date. get, set: the value as it is shown. */
const now = x => typeof x === 'function' ? x() : x;
/* q: { id, name, unit, min, max, step, text(value) }; all but id, name and text may be functions. bare: the name is not shown. typed: the value can be typed in too */
export function slider(q, get, set, typed) {
  const e = make('div', 'row' + (q.bare ? ' bare' : ''), `<label for="${q.id}">${q.name}${typed && q.unit ? `<small>${q.unit}</small>` : ''}</label><input type="range" id="${q.id}" aria-label="${q.name}">` + (typed ? `<input type="number" id="${q.id}-n" inputmode="decimal" aria-label="${q.name}">` : '<output></output>')), [, r, out] = e.children;
  const tell = v => { if (typed) out.value = v; else { const t = `${q.text ? q.text(v) : v} <small>${now(q.unit) || ''}</small>`; if (out.innerHTML !== t) out.innerHTML = t; } fillRange(r); };
  const paint = () => { for (const f of typed ? [r, out] : [r]) { f.min = now(q.min); f.max = now(q.max); f.step = now(q.step); } r.value = get(); tell(typed ? get() : r.value); };
  r.oninput = () => { set(+r.value); tell(r.value); }; if (typed) out.onchange = () => { if (out.value !== '' && isFinite(out.value)) set(clamp(+out.value, now(q.min), now(q.max))); paint(); };
  return [e, paint];
}
/* something that is there or not. small: a word of warning below the name */
export function tick(q, get, set) { const e = make('label', 'tick', `<input type="checkbox" id="${q.id}"><span>${q.name}${q.small ? `<small>${q.small}</small>` : ''}</span>`), c = e.firstChild; c.onchange = () => set(c.checked); const paint = () => { c.checked = get(); }; return [e, paint]; }
/* q: { id, name, options }; wide: the choices need the whole width, below the name */
export function choice(q, get, set) { const e = make('div', 'row' + (q.wide ? ' wide' : ''), `<span id="${q.id}">${q.name}</span><div class="seg" role="group" aria-labelledby="${q.id}"></div>`); return [e, seg(e.lastChild, q.options, get, set)]; }

/* ---------- on a phone the back button closes what is open ---------- */
let pushed = false, want = false, own = false;
/* when one thing closes and another opens at once, nothing has to be done: hence the wait. own: the step back is ours, nobody pressed the button */
const settle = () => setTimeout(() => { if (own || want === pushed) return; try { if (want) history.pushState({ panel: 1 }, ''); else { own = true; setTimeout(() => own = false, 500); history.back(); } pushed = want; } catch (e) { pushed = own = false; } });
export const enter = () => { if (!wideMq.matches) { want = true; settle(); } }, leave = () => { want = false; settle(); };
addEventListener('popstate', () => { if (own) { own = false; settle(); return; } pushed = want = false; emit('back'); });
