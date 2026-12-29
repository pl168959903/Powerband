/* Building blocks shared by the panels. */
import { emit } from '../state.js';
import { clamp, wideMq } from '../util.js';

export const $ = id => document.getElementById(id);
export const fillRange = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
export function seg(id, items, get, set) { const box = typeof id === 'string' ? $(id) : id; const paint = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v) === String(get())); };
  box.replaceChildren(...items.map(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.textContent = t; b.onclick = () => { set(v); paint(); }; return b; })); paint(); return paint; }
/* panes behind a row of buttons */
export const tabs = (id, items, root, first) => { let cur = first; const show = () => { for (const e of root.querySelectorAll(':scope > [data-p]')) e.classList.toggle('on', e.dataset.p === cur); }; seg(id, items, () => cur, v => { cur = v; show(); root.scrollTop = 0; emit('refresh'); }); show(); };
export const painters = [];
export function field(box, f, obj, on) {
  const d = document.createElement('div'); d.className = 'fld'; d.dataset.k = f.k; const id = 'f-' + f.k; let paint;
  if (f.opts) { d.innerHTML = `<label id="${id}l">${f.t}</label><div class="seg" role="group" aria-labelledby="${id}l"></div>`; paint = seg(d.lastChild, f.opts, () => obj()[f.k], v => { obj()[f.k] = v; on(f); }); }
  else {
    d.innerHTML = `<label for="${id}">${f.t}${f.u ? `<small>${f.u}</small>` : ''}</label><input type="number" id="${id}n" aria-label="${f.t}" min="${f.a}" max="${f.b}" step="${f.s}"><input type="range" id="${id}" min="${f.a}" max="${f.b}" step="${f.s}">`;
    const [, num, rng] = d.children, m = f.m || 1; paint = () => { if (obj()[f.k] === undefined) return; const v = +(obj()[f.k] * m).toFixed(3); rng.value = v; num.value = v; fillRange(rng); };
    rng.oninput = () => { obj()[f.k] = +(rng.value / m).toFixed(5); num.value = rng.value; fillRange(rng); on(f); };
    num.onchange = () => { if (num.value === '' || !isFinite(num.value)) return paint(); obj()[f.k] = +(clamp(+num.value, f.a, f.b) / m).toFixed(5); paint(); on(f); };
  }
  box.append(d); painters.push(paint); paint();
}
/* on a phone the back button closes what is open */
let pushed = false, want = false, own = false;
/* when one thing closes and another opens at once, nothing has to be done: hence the wait. own: the step back is ours, nobody pressed the button */
const settle = () => setTimeout(() => { if (own || want === pushed) return; try { if (want) history.pushState({ panel: 1 }, ''); else { own = true; setTimeout(() => own = false, 500); history.back(); } pushed = want; } catch (e) { pushed = own = false; } });
export const enter = () => { if (!wideMq.matches) { want = true; settle(); } }, leave = () => { want = false; settle(); };
addEventListener('popstate', () => { if (own) { own = false; settle(); return; } pushed = want = false; emit('back'); });
