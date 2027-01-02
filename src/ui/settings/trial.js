/* 效能測試: a button that lets the page 觀賞 find out by itself what each effect costs on this device (ui/pages/listen/trial.js), and shows what came of it. All figures go into the log as well, so that the file is enough for whoever looks into it. A part of the settings, see sections.js */
import { hand } from '../../diary/report.js';
import { log } from '../../log.js';
import { S, emit, on } from '../../state.js';
import { $, enter, make } from '../frame/dom.js';

const html = '<button id="trialGo" type="button">開始測試</button><p class="note" id="trialNote"></p>';
const ABOUT = '用現在這台車在賽車場的雨夜自動開約 2 分鐘，輪流關掉各項效果，量出每一項花多少時間。你的設定不會改變。測試期間裝置可能會發燙，可以隨時停止。', NONE = '要先在「觀賞」看到 3D 的車，才能測試。';
let sheet = null, busy = false, stop = false;

function open() {
  if (sheet) return sheet;
  sheet = make('dialog', '', '<h2 id="trialT"></h2><div class="rail"><i></i></div><p role="status"></p><div class="out"></div><div class="acts"><button type="button" class="primary" hidden>匯出日誌</button><button type="button"></button></div>');
  sheet.id = 'trial';
  sheet.setAttribute('aria-labelledby', 'trialT');
  document.body.append(sheet);
  const [out, shut] = sheet.querySelectorAll('button');
  shut.onclick = () => sheet.close();
  out.onclick = async () => {
    out.disabled = true;
    try { if (!await hand()) line('沒有匯出。'); } catch (e) { line('匯出失敗。'); }
    out.disabled = false;
  };
  sheet.addEventListener('close', () => { stop = true; enter(); });
  on('back', () => { if (sheet.open) sheet.close(); });
  return sheet;
}
const line = s => { const e = sheet.querySelector('p'); if (e.textContent !== s) e.textContent = s; };
/* done: it is over, one way or the other */
function stand(title, done) {
  sheet.querySelector('h2').textContent = title;
  sheet.querySelector('.rail').hidden = done;
  const [out, shut] = sheet.querySelectorAll('button');
  out.hidden = !done;
  shut.textContent = done ? '關閉' : '停止';
}

const cells = (tag, l) => { const r = make('tr'); for (const t of l) { const e = make(tag); e.textContent = t; r.append(e); } return r; };
function table({ runs, noise, drive }) {
  const t = make('table'), first = runs[0], rest = runs.filter(r => !r.base).sort((a, b) => b.saves - a.saves), [top] = rest;
  t.append(cells('th', ['項目', '每張', '省下']), cells('td', ['原設定', `${first.ms.toFixed(1)} ms`, '']), ...rest.map(r => cells('td', [r.name, `${r.ms.toFixed(1)} ms`, r.saves > noise ? `${r.saves.toFixed(1)} ms` : r.saves < -noise ? `多花 ${(-r.saves).toFixed(1)} ms` : '看不出'])));
  sheet.querySelector('.out').replaceChildren(t);
  const why = Object.entries(drive.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n} 次`).join('、');
  line((top.saves > noise ? `省最多的是「${top.name}」，每張少 ${top.saves.toFixed(1)} ms。` : '沒有哪一項特別花時間。') + `\n${drive.seconds} 秒內卡頓 ${drive.late} 次${why ? `：${why}` : ''}。\n數字都在除錯日誌裡，按「匯出日誌」就能交出去。`);
}

async function run() {
  if (busy) return;
  const o = { size: null, tell: (part, what) => { sheet.querySelector('i').style.transform = `scaleX(${part})`; line(`${Math.floor(part * 100)}%　${what}`); return !stop; }, note: (what, data) => log.note('效能測試', what, data) };
  open();
  stop = false;
  emit('trial', o);
  if (!o.done) { $('trialNote').textContent = NONE; return; }
  busy = true;
  emit('opencfg', false);
  sheet.querySelector('.out').replaceChildren();
  stand('效能測試', false);
  line('準備中');
  sheet.showModal();
  enter();
  const end = log.span('效能測試', '整個測試', { 車: S.preset.id, 螢幕: devicePixelRatio, 幀率上限: S.look.fps });
  let awake = null;
  try {
    awake = await navigator.wakeLock?.request('screen').catch(() => null);
    const came = await o.done;
    end();
    stand('測試結果', true);
    table(came);
  } catch (e) {
    end({ 原因: e.message || '使用者停止' }, e.stopped ? 'note' : 'error');
    if (sheet.open) { stand('測試沒有做完', true); line(e.message); }
  } finally {
    awake?.release();
    busy = false;
  }
}
function start() {
  $('trialGo').onclick = run;
  $('trialNote').textContent = ABOUT;
  for (const e of ['view', 'gfx']) on(e, () => { $('trialNote').textContent = ABOUT; });
}
export default { html, start };
