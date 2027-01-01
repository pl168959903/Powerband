/* The page of the settings: opening and closing it, its tabs, and the sections that unfold below the line that was pressed. What there is to set is written in sections.js and fields.js; nothing is named here. */
import { send, setOut } from '../../audio/host.js';
import { latch, setAuto } from '../../drive.js';
import { changed, save, touched } from '../../edit.js';
import { S, emit, on } from '../../state.js';
import { $, choice, enter, icon, leave, make, slider, tabs, tick } from '../frame/dom.js';
import { show } from '../frame/menus.js';
import { SECTIONS, TABS } from './sections.js';
import { wideMq } from '../../util.js';

/* where a number is kept, and what follows when it changes */
const APP = { spk() { setOut(); touched(); }, unit() { emit('unit'); save(); }, gfx() { emit('gfx'); save(); }, auto() { setAuto(S.auto); save(); }, latch() { latch(S.latch); save(); } };
const STORES = {
  car: [k => S.cfg[k], (k, v) => { S.cfg[k] = v; changed(); }],
  mix: [k => S.mix[k], (k, v) => { S.mix[k] = v; send({ ctl: { [k]: v } }); touched(); }],
  app: [k => S[k], (k, v) => { S[k] = v; APP[k](); }],
  look: [k => S.look[k], (k, v) => { S.look[k] = v; emit('look'); save(); }],
  fx: [k => S.look.fx[k] || '', (k, v) => { if (v) S.look.fx[k] = v; else delete S.look.fx[k]; emit('look'); save(); }],
  dev: [k => S.dev[k], (k, v) => { S.dev[k] = v; emit('dev'); save(); }]
};
const say = x => typeof x === 'function' ? x(S.cfg) : x;

/* one line. Its element, the field it shows, and what brings it up to date */
function line(q, of) {
  const [get, set] = STORES[of], m = q.scale, id = 'f-' + q.key, name = say(q.name);
  const [e, paint] = q.tick ? tick({ ...q, id, name }, () => get(q.key), v => set(q.key, v)) : q.options ? choice({ ...q, id, name }, () => get(q.key), v => set(q.key, v)) : slider({ ...q, id, name }, () => +((get(q.key) ?? q.min / m) * m).toFixed(3), v => set(q.key, +(v / m).toFixed(5)), true);
  return { e, q, paint };
}
/* one section: a line with its name and present state, and below it, unfolded, what is in it */
function section(s) {
  const e = make('section', 'fold', `<h3><button type="button" aria-expanded="false" aria-controls="s-${s.id}-in"><b></b><small></small>${icon('chev', 's')}</button></h3><div class="in" id="s-${s.id}-in"><div></div></div>`); e.id = 's-' + s.id; e.hidden = !!s.hidden;
  const head = e.querySelector('button'), box = e.querySelector('.in > div'), now = s.now || s.part?.now; box.innerHTML = s.html || s.part?.html || ''; const lines = (s.rows || []).map(q => line(q, q.of || s.of)); box.append(...lines.map(l => l.e));
  const fold = open => { head.setAttribute('aria-expanded', open); e.classList.toggle('open', open); if (open) follow(e); }; head.onclick = () => fold(!e.classList.contains('open')); if (s.open) { e.classList.add('open'); head.setAttribute('aria-expanded', true); }
  const tell = () => { head.children[0].textContent = say(s.name); head.children[1].textContent = now ? now(S.cfg) : ''; for (const l of lines) l.e.hidden = !!l.q.only && !l.q.only(S.cfg); if (lines.length && !box.children[lines.length]) e.hidden = lines.every(l => l.e.hidden); if (s.only) e.hidden = !s.only(); };      // with nothing in it the section goes as well
  const paint = () => { for (const l of lines) { if (typeof l.q.name === 'function') l.e.firstChild.firstChild.data = say(l.q.name); l.paint(); } };
  return { ...s, e, fold, tell, paint };
}
/* while a section unfolds, the page moves up just as far as it takes to see it */
function follow(e) { const end = performance.now() + 300; (function f() { e.scrollIntoView({ block: 'nearest' }); if (performance.now() < end) requestAnimationFrame(f); })(); }

export default function () {
  const body = $('cfgBody'), all = SECTIONS.map(section); for (const [id, , tools] of TABS) { const d = make('div'); d.dataset.p = id; if (tools) d.dataset.tools = ''; d.append(...all.filter(s => s.tab === id).flatMap(s => s.head ? [make('h4', '', s.head), s.e] : [s.e])); body.append(d); }
  const go = tabs('cfgTabs', TABS, body, TABS[0][0]); for (const s of all) s.part?.start();

  function open(on) { if ($('cfg').hidden === !on) return; $('cfg').hidden = !on; $('cfgOpen').setAttribute('aria-expanded', on); if (on) { show(); enter(); if (!wideMq.matches) $('cfgClose').focus(); } else { leave(); $('cfgOpen').focus(); } }
  $('cfgOpen').onclick = () => open($('cfg').hidden); $('cfgClose').onclick = () => open(false); on('back', () => { if (!document.querySelector('dialog[open]')) open(false); });      // what lies above it goes first
  /* another part asks for a section, by its id; false closes the page */
  on('opencfg', id => { open(id !== false); const s = all.find(s => s.id === id); if (s) { go(s.tab); s.fold(true); } });

  /* what the design check has found, on the lines and sections that are to blame. A field, by its key, is a line; a part gives the same name to an element of its own */
  let found = [];
  function blame() {
    for (const e of body.querySelectorAll('[data-lv]')) { delete e.dataset.lv; e.querySelector(':scope > .why')?.remove(); }
    for (const q of found) for (const k of q.f) { const e = ($('f-' + k) || $(k))?.closest('.gr, .row'); if (!e || e.dataset.lv) continue; e.dataset.lv = q.lv; if (e.matches('.row')) e.append(make('p', 'why', q.title)); const f = e.closest('.fold'); f.dataset.lv = Math.max(f.dataset.lv || 0, q.lv); }
    const top = found[0]; $('s-check').dataset.lv = top ? top.lv : 0; $('cfgOpen').dataset.lv = top ? top.lv : 0; $('cfgOpen').setAttribute('aria-label', top ? `設定，設計檢查有 ${found.length} 項問題` : '設定');
  }
  const tell = () => { for (const s of all) s.tell(); }, paint = () => { for (const s of all) s.paint(); };
  on('issues', l => { found = l; tell(); blame(); }); on('cfg', o => { tell(); if (o.all) paint(); blame(); }); on('boot', () => { tell(); paint(); }); for (const e of ['set', 'unit', 'gfx']) on(e, tell); for (const e of ['auto', 'latch', 'look', 'dev']) on(e, () => { tell(); paint(); });
}
