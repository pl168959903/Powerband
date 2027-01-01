/* The page of the settings. It has a front page with one line for each tab; that leads to the page of the tab, and some lines there to a page of their own. A way back stands at the top, and the back button of the phone takes the same one.
   What there is to set is written in sections.js and fields.js; nothing is named here. */
import { send, setOut } from '../../audio/host.js';
import { latch, setAuto } from '../../drive.js';
import { changed, save, touched } from '../../edit.js';
import { S, emit, on } from '../../state.js';
import { $, choice, enter, icon, leave, make, slider, tick } from '../frame/dom.js';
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

/* one thing to set. Its element, the field it shows, and what brings it up to date */
function line(q, of) {
  const [get, set] = STORES[of], m = q.scale, id = 'f-' + q.key, name = say(q.name);
  const [e, paint] = q.tick ? tick({ ...q, id, name }, () => get(q.key), v => set(q.key, v))
    : q.options ? choice({ ...q, id, name }, () => get(q.key), v => set(q.key, v))
      : slider({ ...q, id, name }, () => +((get(q.key) ?? q.min / m) * m).toFixed(3), v => set(q.key, +(v / m).toFixed(5)), true);
  return { e, q, paint };
}

/* A place is written as a path: '' is the front page, 'tune' a tab, 'tune/block' a section of it. A page carries its own in data-p, a line that leads to it in data-go */
const up = at => at.includes('/') ? at.split('/')[0] : '';
const sheet = at => { const e = make('div'); e.dataset.p = at; return e; };
const lead = (to, name = '', about = '') => make('div', 'lead', `<h3><button type="button" data-go="${to}"><b>${name}</b><small>${about}</small>${icon('chev', 's')}</button></h3>`);

/* one section. open: all of it stands on the page of its tab, below its name. Otherwise only a line stands there, with its name and present state, and leads to a page of its own */
function section(s) {
  const at = s.open ? s.tab : `${s.tab}/${s.id}`,
    e = s.open ? make('section', 'part', '<h3><b></b><small></small></h3>') : lead(at),
    page = s.open ? null : sheet(at),
    box = make('div', 'in', s.html || s.part?.html || ''),
    lines = (s.rows || []).map(q => line(q, q.of || s.of)),
    [name, state] = e.querySelectorAll('b, small'),
    now = !s.open && (s.now || s.part?.now);
  e.id = 's-' + s.id;
  e.hidden = !!s.hidden;
  box.append(...lines.map(l => l.e));
  (page || e).append(box);
  const tell = () => {
    name.textContent = say(s.name);
    if (now) state.textContent = now(S.cfg);
    for (const l of lines) l.e.hidden = !!l.q.only && !l.q.only(S.cfg);
    if (lines.length && !box.children[lines.length]) e.hidden = lines.every(l => l.e.hidden);      // with nothing in it the section goes as well
    if (s.only) e.hidden = !s.only();
  };
  const paint = () => { for (const l of lines) { if (typeof l.q.name === 'function') l.e.firstChild.firstChild.data = say(l.q.name); l.paint(); } };
  return { ...s, at, e, page, box, tell, paint };
}

export default function () {
  const body = $('cfgBody'), back = $('cfgBack'), all = SECTIONS.map(section), front = sheet(''), ways = {};
  front.className = 'front';
  body.append(front);
  for (const [id, name, about, tools] of TABS) {
    const page = sheet(id), mine = all.filter(s => s.tab === id);
    front.append(ways[id] = lead(id, name, about));
    page.append(...mine.flatMap(s => s.head ? [make('h4', '', s.head), s.e] : [s.e]));
    const pages = [page, ...mine.map(s => s.page).filter(Boolean)];
    if (tools) for (const e of pages) e.dataset.tools = '';
    body.append(...pages);
  }
  for (const s of all) s.part?.start();

  /* ---------- from page to page ---------- */
  let at = null;
  const left = {};      // how far down each page was when it was left
  const name = () => { const s = all.find(s => s.page && s.at === at); return s ? say(s.name) : (TABS.find(t => t[0] === at) || ['', '設定'])[1]; };
  function title() { $('cfgName').textContent = name(); }
  function go(to) {
    if (to === at) return;
    const from = at, home = from !== null && up(from) === to && from !== '';
    if (from !== null) left[from] = body.scrollTop;
    at = to;
    body.classList.toggle('back', home);
    for (const e of body.children) e.classList.toggle('on', e.dataset.p === to);
    back.hidden = !to;
    $('cfg').querySelector('.ver').hidden = !!to;
    title();
    body.scrollTop = home ? left[to] || 0 : 0;
    /* the finger or the keyboard goes on from where it was */
    if (from !== null && (body.contains(document.activeElement) || document.activeElement === back || document.activeElement === document.body)) (home ? body.querySelector(`[data-go="${from}"]`) : back).focus({ preventScroll: true });
    emit('refresh');
  }
  body.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  back.onclick = () => go(up(at));
  go('');

  /* ---------- opening and closing ---------- */
  function open(on) {
    if ($('cfg').hidden === !on) return;
    $('cfg').hidden = !on;
    $('cfgOpen').setAttribute('aria-expanded', on);
    if (!on) { leave(); $('cfgOpen').focus(); return; }
    go('');
    show();
    enter();
    if (!wideMq.matches) $('cfgClose').focus();
  }
  $('cfgOpen').onclick = () => open($('cfg').hidden);
  $('cfgClose').onclick = () => open(false);
  /* one page back, and from the front page out. What lies above the settings goes first */
  on('back', () => { if ($('cfg').hidden || document.querySelector('dialog[open]')) return; if (!at) return open(false); go(up(at)); enter(); });
  /* another part asks for a section, by its id; false closes the page */
  on('opencfg', id => { open(id !== false); const s = all.find(s => s.id === id); if (s) { go(s.at); if (s.open) s.e.scrollIntoView({ block: 'nearest' }); } });

  /* What the design check has found, on the lines that are to blame and on all that lead to them. A field, by its key, is a line; a part gives the same name to an element of its own */
  let found = [];
  const worse = (e, lv) => { e.dataset.lv = Math.max(e.dataset.lv || 0, lv); };
  function blame() {
    for (const e of body.querySelectorAll('[data-lv]')) { delete e.dataset.lv; e.querySelector(':scope > .why')?.remove(); }
    for (const q of found) for (const k of q.f) {
      const e = ($('f-' + k) || $(k))?.closest('.gr, .row');
      if (!e || e.dataset.lv) continue;
      e.dataset.lv = q.lv;
      if (e.matches('.row')) e.append(make('p', 'why', q.title));
      const s = all.find(s => s.box.contains(e));
      worse(s.e, q.lv);
      worse(ways[s.tab], q.lv);
    }
    const top = found[0];
    $('s-check').dataset.lv = top ? top.lv : 0;
    if (top) worse(ways[all.find(s => s.id === 'check').tab], top.lv);
    $('cfgOpen').dataset.lv = top ? top.lv : 0;
    $('cfgOpen').setAttribute('aria-label', top ? `設定，設計檢查有 ${found.length} 項問題` : '設定');
  }
  function tell() { for (const s of all) s.tell(); title(); const here = all.find(s => s.page && s.at === at); if (here?.e.hidden) go(up(at)); }
  const paint = () => { for (const s of all) s.paint(); };
  on('issues', l => { found = l; tell(); blame(); });
  on('cfg', o => { tell(); if (o.all) paint(); blame(); });
  on('boot', () => { tell(); paint(); });
  for (const e of ['set', 'unit', 'gfx']) on(e, tell);
  for (const e of ['auto', 'latch', 'look', 'dev']) on(e, () => { tell(); paint(); });
}
