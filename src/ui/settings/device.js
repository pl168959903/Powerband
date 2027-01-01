/* 裝置資訊: on what the page runs, as a list that can be taken as a picture. A part of the settings, see sections.js */
import { device } from '../../diary/device.js';
import { S, gauge, on } from '../../state.js';
import { $, make } from '../frame/dom.js';

const html = '<dl id="devList"></dl>';
let seen = false;
async function paint() {
  const o = await device(), q = gauge(), by = q.draw ? `${q.draw.by}　${q.draw.chip}` : S.gfx === 'off' ? '3D 已關閉' : '還沒有 3D 畫面';
  Object.assign(o, { 繪圖: by, 螢幕更新率: `${Math.round(S.hz / 5) * 5} Hz`, 聲音: q.sound?.rate ? `${q.sound.rate} Hz，延遲 ${q.sound.late.toFixed(0)} ms，${{ worklet: '聲音執行緒', script: '網頁自己算' }[q.sound.how] || '還沒發動'}` : '還沒發動' });
  $('devList').replaceChildren(...Object.entries(o).filter(([, v]) => v).flatMap(([k, v]) => { const a = make('dt'), b = make('dd'); a.textContent = k; b.textContent = v; return [a, b]; }));
}
function start() { on('slow', () => { const now = !$('cfg').hidden && $('devList').checkVisibility(); if (now && !seen) paint(); seen = now; }); }
export default { html, start };
