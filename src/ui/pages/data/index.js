/* 數據: figures. Each pane is a file of its own; a wide screen shows all of them at once. */
import cylinder from './cylinder.js';
import live from './live.js';
import real from './real.js';
import table from './table.js';

export default { id: 'data', name: '數據', look: 'panes', html: '', below: [{ id: 'what', name: '數據', show: 'tabs', narrow: true, of: [live, real, cylinder, table] }] };
