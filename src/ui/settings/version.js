/* 版本紀錄: what each version has brought, and how long the last start took (kept by start.js). A part of the settings, see sections.js */
import { note } from '../../io/store.js';
import { VERSION } from '../../version.js';
import { openNotes } from '../notes.js';
import { $, enter } from '../frame/dom.js';

const html = '<button id="notesGo" type="button">看每一版改了什麼</button><p class="note" id="lastStart" style="margin-top:8px"></p>', STEPS = { check: '檢查版本', load: '下載新版', swap: '換成新版', code: '讀取程式', read: '讀取車輛', sky: '佈置場景', make: '編譯著色器', all: '其他場景的著色器', pics: '選單預覽圖', engine: '引擎剖視圖', cars: '下載車輛', files: '存到裝置' }, sec = ms => (ms / 1000).toFixed(1);
function paint() { const l = note().last; $('lastStart').textContent = l ? `上次開啟用了 ${sec(l.ms)} 秒：${Object.keys(STEPS).filter(k => l.took[k] >= 50).map(k => `${STEPS[k]} ${sec(l.took[k])}`).join('、')}${l.gpu ? `（${l.gpu}）` : ''}` : ''; }
function start() { $('notesGo').onclick = () => openNotes(null, enter);      // the button for going back belongs to the settings again
  $('s-notes').querySelector('h3 button').addEventListener('click', paint); }
export default { html, start, now: () => 'v' + VERSION };
