/* The way in: shows the start screen at once (ui/start/), looks for a new version, loads the rest of the program (app.js), waits until the picture is ready, and then gets ready whatever could later make it wait: the shaders of all places and views, the pictures of the menus, the models of all vehicles, the letters. Only then it asks for a tap. What it says about each step is written here. */
import { fetchLetters, fetchModels, missing } from './io/keep.js';
import { linesOf, modelUrl } from './io/models.js';
import { arrived, renew, settle } from './io/pwa.js';
import { keepLines, keepNote, keptLines, known, note } from './io/store.js';
import { latest } from './ui/notes.js';
import { begin } from './ui/start/index.js';
import { VERSION } from './version.js';

const came = arrived(), was = note(), first = !known(), took = {}, T0 = performance.now(), lines = was.look && keptLines(was.look.id), lack = missing(); let run = null, over = false, busy = null;
const ui = begin({ version: VERSION, look: was.look, lines, share: came?.share, open });
/* how long each step takes: as long as the last time on this device. These are for the first one. The last ones depend on what is there already */
const USUAL = { check: 400, load: 3000, swap: 500, code: 700, read: 700, sky: 700, make: 4500, all: 5000, engine: 400 }, own = { pics: was.v === VERSION ? 200 : 6000, files: was.kept === VERSION ? 0 : 2500 }, weight = id => own[id] ?? Math.max(120, (was.times || {})[id] || USUAL[id]), plan = (...ids) => ui.plan(ids.filter(id => own[id] !== 0).map(id => [id, weight(id)])), REST = ['code', 'read', 'sky', 'make', 'all', 'pics', 'engine', 'cars', 'files']; own.cars = 0;
const MB = n => (n / 1048576).toFixed(1), ready = name => ui.title(name ? `準備 ${name}` : first ? '第一次開啟' : '準備中');
/* what a mesh of the vehicle is (its name is that of its material), as people call it */
const PARTS = [[/^(paint|body|carbon|white)/, '車身烤漆'], [/^(glass|clear|tint|lens|screen)/, '玻璃'], [/^(led|stop|tail|amber|bulb|reflector|signal)/, '燈具'], [/^(rim|tyre|disc|caliper|well|rubber)/, '輪胎和煞車'], [/^(seat|leather|inside|cloth|dash)/, '座椅和內裝'], [/^(needle|mirror|plate)/, '儀表和後照鏡'], [/^(exh|titan|burnt|hot)/, '排氣管'], [/^(chrome|metal|alu|frame|spring|case|gold)/, '金屬件'], [/^(helmet|suit|glove|boot|skin|flesh)/, '騎士'], [/^film$/, '光暈和景深'], [/^place$/, '路面和景物']], partOf = m => (PARTS.find(([r]) => r.test(m)) || [0, '車身零件'])[1];
let at = '', since = T0; const to = id => { const n = performance.now(); if (at && at !== id) took[at] = (took[at] || 0) + n - since; if (at !== id) { at = id; since = n; } }, step = (id, o) => { to(id); ui.step(id, o); }, late = () => { if (performance.now() - T0 > 8000) ui.skip(); };

if (!first && was.v !== VERSION || came) latest().then(([v, , text]) => ui.news(v, text), () => { });
if (first) ready(); else ready(was.look?.name); plan(...came ? [] : ['check'], ...REST);
const files = document.querySelectorAll('link[rel=modulepreload]').length, app = import('./app.js'); app.catch(() => { });

/* the tap on the screen, also before all is done: what is under way is ended first. Gives { lens: where the camera stands, road, go: lets the picture come together }, or nothing when there is no picture to go to */
async function open() {
  over = true; await busy; const o = {}; run?.emit('enter', o); if (!o.go) return o; for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); const { road, ...lens } = o.lens(); return { lens, road: !!road, go: o.go };
}
/* a phone that goes to sleep would stop the downloads */
const awake = navigator.wakeLock?.request('screen').catch(() => null); const sleep = () => awake?.then(w => w?.release());

ui.entered.then(() => { sleep(); document.getElementById('app').inert = false; run?.emit('entered'); });

async function go() {
  if (!came) {
    const how = await renew(s => {
      if (s.note) ui.news(s.v, s.note);
      if (s.step === 'check') step('check', { name: '檢查版本', say: '連線中' });
      else if (s.step === 'load') { if (at !== 'load') { plan('load', 'swap', ...REST); ui.title(`更新到 v${s.v}`); } step('load', { name: '下載程式', part: s.done / s.all, count: `${s.done}／${s.all} 個檔`, say: s.file }); }
      else { if (at === 'check' || !at) plan('swap', ...REST); step('swap', { name: '換成新版', say: s.v ? `從 v${VERSION} 換成 v${s.v}` : '新版已經下載好' }); }
      return ui.whole;
    });
    if (how === 'failed') { ready(was.look?.name); ui.tell(`這次沒有更新完成，先用 v${VERSION}，下次打開再試`); }
  }
  const cars = await lack || []; own.cars = cars.reduce((a, q) => a + q.size, 0) / 4000; plan(...REST);
  const tick = () => { const l = performance.getEntriesByType('resource').filter(e => e.name.endsWith('.js')), n = Math.min(files, l.length); step('code', { name: first ? '下載程式' : '讀取程式', part: n / files, count: `${n}／${files} 個檔`, say: l.length ? new URL(l[l.length - 1].name).pathname.split('/').slice(-3).join('/') : '' }); }; tick(); const t = setInterval(tick, 100);
  try { run = await (await app).default(); } catch (e) { console.error(e); } finally { clearInterval(t); }
  if (!run) return ui.ready();
  const { S, on } = run, now = () => ({ id: S.preset.id, name: S.preset.name, eng: S.preset.eng }), url = () => modelUrl(S.preset.id); let mine = was.look?.id === S.preset.id && !!lines, there = false, coming = null, got = null; ready(S.preset.name); if (!mine) ui.nocar();
  /* the models of the other vehicles come in while the shaders of this one are made */
  const fetchCars = () => { if (!coming && cars.length && S.gfx !== 'off') coming = fetchModels(cars, s => { got = s; if (at === 'cars') showCars(); }).catch(() => cars.length); }, showCars = () => { late(); if (got && !over) step('cars', { name: '下載車輛', part: got.done / got.all, count: `${got.n}／${got.of} 台`, say: `${MB(got.done)}／${MB(got.all)} MB，以後不用再下載` }); };
  const end = gpu => { if (at) took[at] = (took[at] || 0) + performance.now() - since; keepNote({ v: VERSION, times: { ...was.times, ...took }, last: { ms: Math.round(performance.now() - T0), took, gpu } }); };
  /* the picture is there (or there is none): the rest. Whoever has something to get ready hands it in (the event stock) */
  async function rest(gpu) {
    there = true; if (over) return end(gpu); run.emit('curtain', true); const jobs = []; run.emit('stock', jobs); if (S.gfx === 'off') own.cars = 0; else fetchCars(); plan(...jobs.map(j => j.id), 'cars', 'files');
    for (const j of jobs) { if (over) break; const tell = (part, count, say) => { late(); if (!over) step(j.id, { name: j.name, part, count, say }); return !over; }; tell(0); await (busy = Promise.resolve(j.run(tell)).catch(e => console.warn(e))); }
    if (coming && !over) { got ||= { done: 0, all: 1, n: 0, of: cars.length }; to('cars'); showCars(); const n = await Promise.race([coming, new Promise(ok => { const t = setInterval(() => { late(); if (over) { clearInterval(t); ok(0); } }, 300); coming.finally(() => clearInterval(t)); })]); if (n) ui.tell(`有 ${n} 台車這次沒有下載到，下次打開再繼續`); }
    if (own.files && !over) { const tell = d => over || step('files', { name: '存到裝置', part: d.done / d.all * .8, count: `${d.done}／${d.all} 個檔`, say: '以後沒有網路也打得開' }); tell({ done: 0, all: files }); if (await settle(tell) && !over) { step('files', { name: '存到裝置', part: .8, say: '字型' }); await fetchLetters(document.querySelector('link[href*="fonts.googleapis"]')?.href).then(() => keepNote({ kept: VERSION }), () => { }); } }
    end(gpu); sleep(); if (!over) ui.ready();
  }
  /* The page 觀賞 says what its picture still lacks, or that it is there. After the start, that is still kept: the next one begins with the vehicle last seen. The lines of a vehicle come a moment after its model; while a vehicle is new, they are shown as soon as they are there */
  on('making', m => {
    const k = !mine && linesOf(url()); if (k && !over) { mine = true; ui.car(now(), k); }
    if (m && m.step === 'there') { const look = { ...now(), road: m.road }, from = url(); keepNote({ look }); setTimeout(() => { const l = linesOf(from); if (l && S.preset.id === look.id) keepLines(look.id, l); }, 3000); if (!there) { ui.car(look); rest(m.gpu); } return; }
    if (there) return; if (!m) return void rest(); if (m.step === 'sky' || m.step === 'make') fetchCars(); if (over) return; late(); const n = m.all ? `${m.done}／${m.all} 件` : '', all = m.all && m.done === m.all;      // handed over; now the graphics chip is at work
    if (m.step === 'read') step('read', { name: m.all && performance.now() - since > 300 ? '下載車輛' : '讀取車輛', part: m.all ? m.done / m.all : undefined, count: m.all ? `${MB(m.done)}／${MB(m.all)} MB` : '', say: `${S.preset.name} 的 3D 模型` });
    else if (m.step === 'sky') step('sky', { name: '佈置場景', part: m.part, count: n, say: `${m.place}的光線和車身倒影` });
    else if (m.step === 'make') step('make', { name: '編譯著色器', part: m.part, count: n, say: all ? '等繪圖晶片做完' : m.what ? partOf(m.what) : '' });
  });
  if (S.gfx === 'off') rest(); else on('gfx', () => { if (S.gfx === 'off' && !there) rest(); });
}
go();
