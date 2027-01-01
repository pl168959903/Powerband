/* 除錯日誌: marking what is wrong right now, the whole of the log as a file, and how much of it is kept. A part of the settings, see sections.js. What is in the log is the business of diary/ */
import { mark, marking } from '../../diary/mark.js';
import { hand } from '../../diary/report.js';
import { session } from '../../diary/keep.js';
import { clear, lasting, total } from '../../io/diary.js';
import { S, on } from '../../state.js';
import { $ } from '../frame/dom.js';

const html = '<div class="acts" id="logActs"><button id="logMark" type="button">標記</button><button id="logOut" class="primary" type="button">匯出日誌</button><button id="logClear" type="button">清除</button></div><p class="note" id="logNote" role="status"></p>';
const SURE = 4000, size = n => n < 1048576 ? `${Math.ceil(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
let seen = false, sure = 0, busy = false, word = '';

function paint() {
  const many = `${size(total())}／${S.dev.most} MB`;
  $('s-log').querySelector('h3 small').textContent = many;
  $('logNote').textContent = word || `目前用了 ${many}。${lasting() ? '' : '這裡不能存到裝置，關掉頁面就沒有了。'}`;
  $('logMark').hidden = !S.dev.deep;
  $('logMark').disabled = marking();
  $('logMark').textContent = marking() ? '標記中' : '標記';
  $('logOut').disabled = busy;
  $('logClear').textContent = sure ? '確定清除' : '清除';
}
/* a word on what has just been done, for a moment in the place of the note */
function tell(s) { word = s; paint(); setTimeout(() => { if (word === s) { word = ''; paint(); } }, 5000); }

function start() {
  /* the lines to choose from come first */
  const box = $('logActs').parentElement;
  box.append($('logActs'), $('logNote'));
  $('logMark').onclick = () => mark();
  $('logOut').onclick = async () => {
    busy = true;
    paint();
    let said = '';
    try { if (!await hand()) said = '沒有匯出。'; } catch (e) { said = '匯出失敗。'; }
    busy = false;
    tell(said);
  };
  /* asks by itself to be pressed once more */
  $('logClear').onclick = async () => {
    clearTimeout(sure);
    if (!sure) { sure = setTimeout(() => { sure = 0; paint(); }, SURE); return paint(); }
    sure = 0;
    await clear(session());
    tell('已經清除。');
  };
  on('slow', () => { const now = !$('cfg').hidden && $('logNote').checkVisibility(); if (now && (!seen || performance.now() - painted > 1000)) { painted = performance.now(); paint(); } seen = now; });
  for (const e of ['dev', 'boot', 'marked']) on(e, paint);
}
let painted = 0;
export default { html, start };
