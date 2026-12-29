/* 曲線: torque and power over the engine speed, calculated and driven. The drawing: chart.js */
import { ensureRunning, setMode } from '../../../drive.js';
import { S } from '../../../state.js';
import chart, { compare } from './chart.js';

const figure = (p, name, unit, id) => `<figure data-p="${p}"><figcaption>${name}（<span class="${unit}"></span>）</figcaption><svg id="${id}" tabindex="0" role="img" aria-label="${name}對轉速曲線，左右鍵逐點讀值"></svg></figure>`;
export default {
  id: 'curve', name: '曲線', boot: chart,
  html: `<div class="kit top"></div><p class="peaks" id="peaks"></p><div class="charts" id="charts">${figure('tq', '扭力', 'uT', 'chT')}${figure('kw', '馬力', 'uP', 'chP')}<span id="calc" role="status"></span><div id="tip" hidden></div></div><div class="legend" id="legend"></div>`,
  below: [{ id: 'which', name: '曲線', show: 'tabs', narrow: true, of: [{ id: 'tq', name: '扭力' }, { id: 'kw', name: '馬力' }] }],      // a wide screen shows both
  actions: [
    { id: 'sweep', name: '拉馬力', stop: '停止', main: true, on: () => S.ctl.mode === 'sweep', run() { if (S.ctl.mode === 'sweep') setMode('free'); else ensureRunning(() => setMode('sweep')); } },
    { id: 'keep', name: '留作對照', run: compare.keep },
    { id: 'unkeep', name: '清除對照', when: () => compare.on, run: compare.clear }
  ]
};
