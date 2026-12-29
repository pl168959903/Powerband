/* The pages in the middle of the screen, chosen in the menu below the button that names the one in use; on a wide screen they stand in the bar. Each is a <section id="v-…"> in index.html. */
import { setPath } from '../audio/host.js';
import { endDash } from '../drive.js';
import { S, emit } from '../state.js';
import { $, seg } from './dom.js';

export default function () {
  const PAGES = [['engine', '引擎'], ['listen', '觀賞'], ['load', '負載'], ['curve', '曲線'], ['data', '數據']], tell = () => { $('app').dataset.view = S.view; $('pageName').textContent = PAGES.find(p => p[0] === S.view)[1]; }; tell();
  seg('nav', PAGES, () => S.view, v => { S.view = v; for (const [k] of PAGES) $('v-' + k).hidden = k !== v; if (v !== 'listen') endDash(); tell(); setPath(); emit('view'); emit('refresh'); });
}
