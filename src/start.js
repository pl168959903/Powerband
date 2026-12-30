/* The way in: shows the start screen at once (ui/start/), looks for a new version, then loads the rest of the program (app.js) and waits until the picture is ready. What it says about each step is written here. */
import { arrived, renew } from './io/pwa.js';
import { linesOf, modelUrl } from './io/models.js';
import { keepLines, keepNote, keptLines, known, note } from './io/store.js';
import { latest } from './ui/notes.js';
import { begin } from './ui/start/index.js';
import { VERSION } from './version.js';

const came = arrived(), was = note(), first = !known(), took = {}, T0 = performance.now(), lines = was.look && keptLines(was.look.id), ui = begin({ version: VERSION, look: was.look, lines, share: came?.share });
/* how long each step takes: as long as the last time on this device. These are for the first one */
const USUAL = { check: 400, load: 3000, swap: 500, code: 700, read: 700, sky: 700, make: 4500 }, weight = id => Math.max(120, (was.times || {})[id] || USUAL[id]), plan = (...ids) => ui.plan(ids.map(id => [id, weight(id)])), REST = ['code', 'read', 'sky', 'make'];
const MB = n => (n / 1048576).toFixed(1), ready = name => ui.title(name ? `準備 ${name}` : first ? '第一次開啟' : '準備中');
/* what a mesh of the vehicle is (its name is that of its material), as people call it */
const PARTS = [[/^(paint|body|carbon|white)/, '車身烤漆'], [/^(glass|clear|tint|lens|screen)/, '玻璃'], [/^(led|stop|tail|amber|bulb|reflector|signal)/, '燈具'], [/^(rim|tyre|disc|caliper|well|rubber)/, '輪胎和煞車'], [/^(seat|leather|inside|cloth|dash)/, '座椅和內裝'], [/^(needle|mirror|plate)/, '儀表和後照鏡'], [/^(exh|titan|burnt|hot)/, '排氣管'], [/^(chrome|metal|alu|frame|spring|case|gold)/, '金屬件'], [/^(helmet|suit|glove|boot|skin|flesh)/, '騎士'], [/^film$/, '光暈和景深'], [/^place$/, '路面和景物']], partOf = m => (PARTS.find(([r]) => r.test(m)) || [0, '車身零件'])[1];
let at = '', since = T0; const to = id => { const n = performance.now(); if (at && at !== id) took[at] = (took[at] || 0) + n - since; if (at !== id) { at = id; since = n; } }, step = (id, o) => { to(id); ui.step(id, o); };

if (!first && was.v !== VERSION || came) latest().then(([v, , text]) => ui.news(v, text), () => { });
if (first) ready(); else ready(was.look?.name); plan(...came ? [] : ['check'], ...REST);
const files = document.querySelectorAll('link[rel=modulepreload]').length, app = import('./app.js'); app.catch(() => { });

ui.entered.then(() => { document.getElementById('app').inert = false; });
async function go() {
  if (!came) {
    const how = await renew(s => {
      if (s.note) ui.news(s.v, s.note);
      if (s.step === 'check') step('check', { name: '檢查版本', say: '連線中' });
      else if (s.step === 'load') { if (at !== 'load') { plan('load', 'swap', ...REST); ui.title(`更新到 v${s.v}`); } step('load', { name: '下載程式', part: s.done / s.all, count: `${s.done}／${s.all} 個檔`, say: s.file }); }
      else { if (at === 'check' || !at) plan('swap', ...REST); step('swap', { name: '換成新版', say: s.v ? `從 v${VERSION} 換成 v${s.v}` : '新版已經下載好' }); }
      return ui.whole;
    });
    if (how === 'failed') { plan(...REST); ready(was.look?.name); ui.tell(`這次沒有更新完成，先用 v${VERSION}，下次打開再試`); }
  }
  const tick = () => { const l = performance.getEntriesByType('resource').filter(e => e.name.endsWith('.js')), n = Math.min(files, l.length); step('code', { name: first ? '下載程式' : '讀取程式', part: n / files, count: `${n}／${files} 個檔`, say: l.length ? new URL(l[l.length - 1].name).pathname.split('/').slice(-3).join('/') : '' }); }; tick(); const t = setInterval(tick, 100);
  let run; try { run = await (await app).default(); } catch (e) { console.error(e); } finally { clearInterval(t); }
  if (!run) return ui.finish({});
  const { S, on } = run, now = () => ({ id: S.preset.id, name: S.preset.name, eng: S.preset.eng }), url = () => modelUrl(S.preset.id); let over = false, mine = was.look?.id === S.preset.id && !!lines; ready(S.preset.name); if (!mine) ui.nocar();
  const opened = performance.now(), end = (to, gpu) => { over = true; at && (took[at] = (took[at] || 0) + performance.now() - since); keepNote({ v: VERSION, times: { ...was.times, ...took }, last: { ms: Math.round(performance.now() - T0), took, gpu } }); ui.finish(to); };
  /* The page 觀賞 says what its picture still lacks, or that it is there. After the start, that is still kept: the next one begins with the vehicle last seen. The lines of a vehicle come a moment after its model; while a vehicle is new, they are shown as soon as they are there */
  on('making', m => {
    const k = !mine && linesOf(url()); if (k && !over) { mine = true; ui.car(now(), k); }
    if (m && m.step === 'there') { const look = { ...now(), road: m.road }, from = url(); keepNote({ look }); setTimeout(() => { const l = linesOf(from); if (l && S.preset.id === look.id) keepLines(look.id, l); }, 3000); if (!over) { ui.car(look); end({ lens: m.lens, road: !!m.road }, m.gpu); } return; }
    if (over) return; if (!m) return end({}); if (performance.now() - T0 > 8000 && performance.now() - opened > 500) ui.skip(); const n = m.all ? `${m.done}／${m.all} 件` : '', all = m.all && m.done === m.all;      // handed over; now the graphics chip is at work
    if (m.step === 'read') step('read', { name: m.all && performance.now() - since > 300 ? '下載車輛' : '讀取車輛', part: m.all ? m.done / m.all : undefined, count: m.all ? `${MB(m.done)}／${MB(m.all)} MB` : '', say: `${S.preset.name} 的 3D 模型` });
    else if (m.step === 'sky') step('sky', { name: '佈置場景', part: m.part, count: n, say: `${m.place}的光線和車身倒影` });
    else if (m.step === 'make') step('make', { name: '編譯著色器', part: m.part, count: n, say: all ? '等繪圖晶片做完' : m.what ? partOf(m.what) : '' });
  });
  ui.entered.then(() => run.emit('entered')); if (S.gfx === 'off') end({}); else on('gfx', () => { if (S.gfx === 'off' && !over) end({}); });
}
go();
