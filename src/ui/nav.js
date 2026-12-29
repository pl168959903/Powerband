/* The views in the middle of the page. Each is a <section id="v-…"> in index.html. */
import { setPath } from '../audio/host.js';
import { endDash } from '../drive.js';
import { S, emit } from '../state.js';
import { $, seg } from './dom.js';

export default function () {
  const VIEWS = [['engine', '引擎'], ['listen', '觀賞'], ['load', '負載'], ['curve', '曲線'], ['data', '數據']];
  seg('nav', VIEWS, () => S.view, v => { S.view = v; for (const [k] of VIEWS) $('v-' + k).hidden = k !== v; if (v !== 'listen') endDash(); setPath(); emit('view'); emit('refresh'); });
}
