/* 幀率: how many pictures a second the browser gives at best (S.hz, measured in app.js). A part of the settings, see sections.js. No page can ask for more than that; on an iPhone it is 60 unless the owner allows more in the settings of the phone */
import { MOST, S, on } from '../../state.js';
import { $ } from '../frame/dom.js';

const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const html = '<p class="note" id="hz"></p>', best = () => Math.round(S.hz / 5) * 5;
let shown = '';
function paint() { const hz = best(), t = `瀏覽器目前最多給 ${hz} 幀。` + (hz > 65 ? '' : apple ? 'iPhone 預設把網頁鎖在 60 幀，要更高請到手機的「設定 → App → Safari → 進階 → 功能旗標」，關掉「Prefer Page Rendering Updates near 60fps」，並關閉低耗電模式。' : '螢幕能更高的話，請確認手機的更新率設定，並關閉省電模式。'); if (t !== shown) $('hz').textContent = shown = t; }
export default { html, start() { $('hz').parentElement.append($('hz')); on('slow', () => { if (!$('cfg').hidden && $('hz').checkVisibility()) paint(); }); }, now: () => `${S.look.fps < MOST ? S.look.fps : '不限'}${S.look.show ? '，顯示' : ''}` };
