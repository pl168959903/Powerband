/* The frame: builds what the tree describes. Every page gets a <section>, its row of tools and the panes of its tabs; then every node that has one gets its boot() called, once. No page is named here. */
import { S, on } from '../../state.js';
import { $, make, seg } from './dom.js';
import { tools } from './tools.js';
import { all, chosen } from './tree.js';

export default root => () => {
  const [pages] = root.below, made = pages.of.map(p => {
    const e = make('section', 'v ' + (p.look || ''), p.html); e.id = 'v-' + p.id; e.setAttribute('aria-label', p.name); if (!e.querySelector('.kit')) e.prepend(make('div', 'kit top'));
    for (const n of all(p)) if (n !== p && n.html) { const pane = make('div', 'pane', n.html); pane.dataset.p = n.id; e.append(pane); } return e;
  });
  $('view').append(...made); const tell = () => { const now = chosen(pages); $('app').dataset.view = now.id; $('pageName').textContent = now.name; pages.of.forEach((p, i) => made[i].hidden = p !== now); };
  tell(); on('view', tell); const row = seg('nav', pages.of.map(p => [p.id, p.name]), pages.now, pages.go); on('view', row);
  /* what can be done on every page has its button in the bar */
  const acts = root.actions.map(a => { const b = $('do-' + a.id); b.onclick = a.run; return () => b.setAttribute('aria-pressed', a.on()); }), paint = () => { for (const f of acts) f(); }; for (const e of ['boot', 'mute']) on(e, paint);
  pages.of.forEach((p, i) => tools(p, made[i])); for (const n of new Set(all(root))) if (n.boot) n.boot();
};
