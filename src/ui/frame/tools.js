/* The row of a page (.kit): a button with a menu for every choice, one for the settings, and a button for everything that can be done. It is drawn from the tree (tree.js); no page, view or setting is named here. */
import { car } from '../../drive.js';
import { adjust } from '../../edit.js';
import { at as here, emit, on, valueOf } from '../../state.js';
import { choice, icon, make, seg, slider } from './dom.js';
import { show } from './menus.js';
import { strip } from './thumbs.js';
import { all, chosen, inUse, text } from './tree.js';

/* one setting on one line: its element and what brings it up to date */
export function field(q, node) {
  const at = x => () => typeof x === 'function' ? x(car, here) : x, get = q.get || (() => valueOf(q, car)), set = q.set || (v => adjust(q, v)), id = `set-${node.id}-${q.id}`;
  return q.kind === 'pick' ? choice({ ...q, id }, get, set) : slider({ ...q, id, min: at(q.min), max: at(q.max), step: at(q.step) }, get, set);
}
/* page: a node; section: its element, in which .kit marks the place of the row */
export function tools(page, section) {
  const box = section.querySelector('.kit'), parts = [], homes = new Map(); let use = new Set();
  const part = (to, e, paint, shown) => { to.append(e); parts.push([e, paint, shown]); };
  const opener = (key, sign) => { const b = make('button', 'glass', (sign ? icon(sign) : '') + '<span></span>' + icon('chev', 's turn')), menu = make('div', 'pop'); b.id = 'b-' + key; menu.id = 'p-' + key; menu.hidden = true; menu.setAttribute('role', 'group'); b.setAttribute('aria-expanded', false); b.setAttribute('aria-controls', menu.id); return [b, menu, b.querySelector('span')]; };
  /* a choice. With a single thing to choose from there is nothing to choose, and no button */
  function branch(b, node) {
    if (b.of.length < 2) return; const key = `${node.id}-${b.id}`, get = () => chosen(b).id, set = id => { if (b.go) b.go(id); else b.at = id; paint(); if (!b.go) { section.scrollTop = 0; emit('refresh'); } }, used = () => use.has(node);
    const row = make('div', b.show === 'pictures' ? 'thumbs' : 'seg' + (b.narrow ? ' narrow' : '')); row.id = 'o-' + key; row.setAttribute('role', 'group'); row.setAttribute('aria-label', b.name);
    const names = () => b.of.forEach((n, i) => { const e = row.children[i].lastChild, t = text(n.name); if (e.textContent !== t) e.textContent = t; }), plain = () => { const f = seg(row, b.of.map(n => [n.id, text(n.name)]), get, set); return () => { names(); f(); }; };
    if (b.show === 'tabs') { const f = plain(); part(box, row, f, used); return; }
    const [e, menu, name] = opener(key, b.icon); box.append(menu); menu.append(row); menu.classList.add(b.show); menu.setAttribute('aria-label', b.name);
    if (b.settled) for (const n of b.of) homes.set(n, menu);
    const f = b.show === 'pictures' ? strip(row, () => b.of.map(n => ({ v: n.id, name: text(n.name), ...b.picture(n) })), get, set) : plain();
    if (b.show === 'pictures') menu.addEventListener('click', e => { if (e.target.closest('button')) show(); });      // it goes at once: what has been chosen shows in the picture behind it, from the first moment of the change on
    part(box, e, () => { f(); name.textContent = text(chosen(b).name); e.setAttribute('aria-label', `${b.name}：${name.textContent}`); }, used);
  }
  const nodes = [...new Set(all(page))], rows = nodes.flatMap(n => (n.settings || []).map(q => [q, n])), counts = ([q, n]) => use.has(n) && (!q.when || q.when());
  for (const n of nodes) for (const b of n.below || []) branch(b, n);
  const line = (to, r) => { const [e, paint] = field(...r); part(to, e, paint, () => counts(r)); };
  const kept = rows.filter(([q, n]) => !q.inline && !homes.has(n)); for (const r of rows) if (!r[0].inline && homes.has(r[1])) line(homes.get(r[1]), r); if (kept.length) {
    const [e, menu, now] = opener(page.id + '-set', 'tune'); now.className = 'num'; menu.classList.add('sets'); box.append(menu); part(box, e, () => { const l = kept.filter(counts); now.textContent = l.filter(([q]) => q.brief).map(([q]) => `${valueOf(q, car)} ${q.unit}`).join('・') || '調整'; const who = [...new Set(l.map(([, n]) => text(n.name)))].join('、') + '的設定'; for (const x of [e, menu]) x.setAttribute('aria-label', who); }, () => kept.some(counts));
    for (const r of kept) line(menu, r);
  }
  for (const r of rows) if (r[0].inline) { const [e, paint] = field(...r); e.classList.add('inline'); part(box, e, paint, () => counts(r)); }
  const acts = make('div', 'acts'); box.append(acts);
  for (const a of new Set(nodes.flatMap(n => n.actions || []))) { const by = nodes.filter(n => n.actions?.includes(a)), b = make('button', a.main ? 'primary' : ''); b.id = 'do-' + a.id; b.onclick = () => { a.run(); paint(); }; part(acts, b, () => { const under = !!a.on && a.on(); b.textContent = under && a.stop || text(a.name); b.classList.toggle('going', under && !!a.stop); if (a.on && !a.stop) b.setAttribute('aria-pressed', under); }, () => by.some(n => use.has(n)) && (!a.when || a.when())); }      // several nodes may offer the same thing: that is one button
  function paint() {
    use = new Set(inUse(page)); for (const [e, f, shown] of parts) { const is = shown(); if (e.hidden === is) { e.hidden = !is; if (!is && e.getAttribute('aria-expanded') === 'true') show(); } if (is) f(); }
    /* what the page shows only while a certain node is in use carries the id of that node */
    const ids = new Set([...use].map(n => n.id)); for (const e of section.querySelectorAll('[data-p]')) e.classList.toggle('on', ids.has(e.dataset.p));
  }
  for (const e of ['boot', 'cfg', 'curve', 'ear', 'view', 'mode', 'unit', 'set']) on(e, paint); on('tools', () => { if (!section.hidden) paint(); });
}
