/* 預覽圖: the pictures on the buttons of the menus are taken by the device when they are needed (ui/pages/listen/previews.js). Here all of them can be taken in one go, which takes a while. A part of the settings, see sections.js */
import { albums } from '../../io/pictures.js';
import { S, emit, on } from '../../state.js';
import { $, enter, leave, make } from '../frame/dom.js';
import { every } from '../frame/thumbs.js';

const HOT = '渲染期間裝置可能會發燙', html = `<button id="preGo" type="button">預先渲染全部預覽圖</button><p class="note" id="preNote" style="margin-top:8px"></p>`, MB = n => (n / 1048576).toFixed(n < 1e7 ? 1 : 0);
let sheet = null, seen = false;
async function paint() {
  const { counts, size, lasting } = await albums(), most = every(S.places, S.cams).length, n = [...counts.values()].filter(k => k >= most).length, off = S.gfx === 'off'; $('preGo').disabled = off;
  $('s-previews').querySelector('h3 small').textContent = `${n}／${S.cars.length} 台`;
  $('preNote').textContent = (off ? '要先開啟 3D 才能渲染。' : `把 ${S.cars.length} 台車在每個場景、時間和天氣的預覽圖一次做好。${HOT}，可以隨時停止，下次接著做。`) + (size ? `目前存了 ${MB(size)} MB。` : '') + (lasting ? '' : '這裡不能把圖存到裝置，關掉頁面就要重新渲染。');
}
function open() {
  if (sheet) return sheet; sheet = make('dialog', '', `<h2 id="preT">正在渲染預覽圖</h2><output class="num"></output><div class="rail"><i></i></div><p role="status"></p><p class="note">${HOT}。請讓這個畫面開著，已經做好的會保留。</p><button type="button">停止</button>`); sheet.id = 'render'; sheet.setAttribute('aria-labelledby', 'preT'); document.body.append(sheet);
  sheet.querySelector('button').onclick = () => sheet.close(); sheet.addEventListener('close', leave); on('back', () => { if (sheet.open) sheet.close(); }); return sheet;
}
async function run() {
  const d = open(), [out, line] = [d.querySelector('output'), d.querySelector('p')], t0 = performance.now(); let first = null, last = '', awake = null;
  const o = { tell({ n, of, id, i, all, part }) {
    first ??= part; const p = (part < .1 ? (Math.floor(part * 1000) / 10).toFixed(1) : Math.floor(part * 100)) + '%'; if (out.textContent !== p) out.textContent = p; d.querySelector('i').style.transform = `scaleX(${part})`;
    const t = performance.now() - t0, left = part > first && t > 15000 ? Math.ceil(t / (part - first) * (1 - part) / 6e4) : 0, s = `第 ${Math.min(n + 1, of)}／${of} 台 ${S.cars.find(c => c.id === id).name}` + (all > 1 ? `\n${i}／${all} 張` : '') + (left ? `\n大約再 ${left} 分鐘` : ''); if (s !== last) line.textContent = last = s; return d.open;
  } };
  out.textContent = '0%'; line.textContent = '準備中'; d.showModal(); enter(); emit('prerender', o); if (!o.done) { d.close(); $('preNote').textContent = '3D 畫面還沒有準備好，回到「觀賞」看到車之後再試一次。'; return; }
  try { awake = await navigator.wakeLock?.request('screen'); } catch (e) { } try { await o.done; } finally { awake?.release(); if (d.open) d.close(); paint(); }
}
function start() { $('preGo').onclick = run; on('slow', () => { const now = !$('cfg').hidden && $('preGo').checkVisibility(); if (now && !seen) paint(); seen = now; }); on('gfx', () => { if (seen) paint(); }); }
export default { html, start };
