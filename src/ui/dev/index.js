/* The plate with figures for whoever looks for a fault, in the corner of every page: what it shows is ticked in the settings (開發者選項), and written in items.js. With nothing ticked, or the switch off, nothing of it is there and nothing is worked out.
   With 詳細記錄 on it has the button 標記 as well: at hand when something sounds wrong (diary/mark.js) */
import { mark, marking } from '../../diary/mark.js';
import { S, gauge, on } from '../../state.js';
import { touch } from '../../util.js';
import { $, make } from '../frame/dom.js';
import { ITEMS } from './items.js';
import { wave } from './wave.js';

const EVERY = 500, NONE = touch ? '這支手機不提供' : '這台電腦不提供';
const mean = l => l.reduce((a, b) => a + b, 0) / l.length;

export default function () {
  const box = $('meter'), text = make('div'), graph = wave(), press = make('button', '', '標記');
  box.append(text, graph.e, press);
  let wanted = [], took = [], work = [], drew = false, last = 0, since = 0, now = 0;

  function show() {
    const { dev } = S;
    wanted = dev.on ? ITEMS.filter(q => dev[q.key]) : [];
    graph.e.hidden = !wanted.some(q => q.key === 'wave');
    press.hidden = !(dev.on && dev.deep);
    box.hidden = !wanted.length && press.hidden;
    text.textContent = '';
    graph.clear();
    took = []; work = [];
    last = since = 0;
  }
  for (const e of ['dev', 'boot']) on(e, show);
  press.onclick = mark;
  on('marked', () => { press.textContent = marking() ? '標記中' : '標記'; press.disabled = marking(); });

  /* in 3D a picture counts when it has been drawn; the other pages change with every beat */
  const scene = () => S.view === 'listen' && $('app').classList.contains('scene');
  on('drew', () => { drew = true; });
  on('frame', (s, dt, t) => {
    if (!wanted.length) return;
    now = t;
    const counts = drew || !scene();
    drew = false;
    since ||= t;
    if (!counts) return;
    /* when it has just begun to draw again the time since the last one says nothing */
    if (last && !(S.rest && t - last > 250)) { took.push(t - last); if (!graph.e.hidden) graph.add(t - last, goal()); }
    last = t;
  });
  /* thirty are enough while nothing moves (ui/pages/listen/rest.js) */
  const goal = () => Math.min(S.look.fps, S.hz, S.rest ? 30 : Infinity);
  /* how long the program was busy with this one */
  on('worked', ms => {
    if (!wanted.length || !since) return;
    work.push(ms);
    const in3D = scene();
    if (now - since < (in3D && !took.length && !S.rest ? 2000 : EVERY)) return;
    const q = { goal: goal(), idle: in3D && S.rest > 0, fps: in3D && S.rest > 1 ? null : Math.round(took.length * 1e3 / (now - since)), took: took.length ? mean(took) : 0, worst: Math.max(0, ...took), work: mean(work), most: Math.max(...work), js: performance.memory?.usedJSHeapSize, draw: gauge().draw };
    paint(wanted.flatMap(w => w.show?.(q) || []));
    took = []; work = [];
    since = now;
  });
  /* one line each; only what has changed is written */
  function paint(lines) {
    while (text.children.length > lines.length) text.lastChild.remove();
    lines.forEach(([name, value, lv = 0], i) => {
      const e = text.children[i] || text.appendChild(make('p', '', '<b></b><span></span>')), [b, v] = e.children;
      for (const [q, t] of [[b, name], [v, value ?? NONE]]) if (q.textContent !== t) q.textContent = t;
      e.dataset.lv = value === null ? 'none' : lv;
    });
  }
}
