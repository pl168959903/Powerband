/* The top of the tree: the pages, and what can be done on every one of them. A new page is a folder in pages/ and a name in this list. How the tree works: frame/tree.js */
import { setMute, setPath } from '../audio/host.js';
import { S, emit, on } from '../state.js';
import { $ } from './frame/dom.js';
import { without } from './frame/thumbs.js';
import { sketch } from './outline.js';
import engine from './pages/engine/index.js';
import listen from './pages/listen/index.js';
import load from './pages/load/index.js';
import curve from './pages/curve/index.js';
import data from './pages/data/index.js';

export default {
  id: 'app', name: 'Powerband',
  below: [{ id: 'page', name: '頁面', show: 'list', of: [engine, listen, load, curve, data], now: () => S.view, go(id) { S.view = id; setPath(); emit('view'); emit('refresh'); } }],
  actions: [{ id: 'sound', name: '聲音', on: () => !S.muted, run() { S.muted = !S.muted; setMute(); } }],
  boot() { without(sketch); on('mute', () => $('hush').toggleAttribute('hidden', !S.muted)); }
};
