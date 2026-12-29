/* The pages in the middle of the screen, chosen in the panel 頁面. Each is a <section id="v-…"> in index.html. */
import { setPath } from '../audio/host.js';
import { endDash } from '../drive.js';
import { S, emit } from '../state.js';
import { $, seg } from './dom.js';

const PAGES = [['看', [['listen', '觀賞'], ['engine', '引擎']]], ['量', [['load', '負載'], ['curve', '曲線'], ['data', '數據']]]], ALL = PAGES.flatMap(q => q[1]);
export default function () {
  const paint = () => { for (const f of rows) f(); $('pageName').textContent = ALL.find(q => q[0] === S.view)[1]; $('app').classList.toggle('look', S.view === 'listen'); };
  function go(v) { S.view = v; for (const [k] of ALL) $('v-' + k).hidden = k !== v; if (v !== 'listen') endDash(); paint(); setPath(); emit('view'); emit('refresh'); }
  const rows = PAGES.map(([name, list], i) => { const d = document.createElement('div'), id = 'pages' + i; d.innerHTML = `<span id="${id}">${name}</span><div class="seg" role="group" aria-labelledby="${id}"></div>`; $('pages').append(d); return seg(d.lastChild, list, () => S.view, go); });
  paint();
}
