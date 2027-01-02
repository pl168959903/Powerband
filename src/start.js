/* The way in: shows the start screen at once (ui/start/), draws a vehicle, looks for a new version, loads the rest of the program (app.js), waits until the picture is ready, and then gets ready whatever could later make it wait: the shaders of all places and views, the files of all vehicles. Only when all of that is done there is a way in: it asks for a tap, and whichever vehicle is shown at that moment is the one that comes. Nothing is put off until after that. What the screen says about each step is written here. */
import { begin as keepLog } from './diary/index.js';
import { vehicles } from './io/cars.js';
import { fetchCars, missing } from './io/keep.js';
import { lines } from './io/lines.js';
import { ids } from './io/models.js';
import { arrived, renew, settle } from './io/pwa.js';
import { check as checkFiles } from './io/sums.js';
import { keepNote, known, note } from './io/store.js';
import { log } from './log.js';
import { latest } from './ui/notes.js';
import { begin } from './ui/start/index.js';
import { moves } from './util.js';
import { NAME, VERSION } from './version.js';

keepLog();
const came = arrived(), was = note(), kept = known(), first = !kept, flat = kept?.gfx === 'off', took = {}, T0 = performance.now(), any = l => l[Math.random() * l.length | 0], wait = ms => new Promise(ok => setTimeout(ok, ms)); let run = null, over = false, there = false;
moves(kept?.look?.play); const ui = begin({ version: NAME, road: was.road, share: came?.share, quiet, stands: id => { calmed(); another(id); }, open, shut: v => keepNote({ shut: v }) }), news = (v, text) => { if (note().shut !== v) ui.news(v, text); };      // once closed, what a version has brought does not come back
/* a line to smile at for each step, one of them each time */
const FUN = {
  check: ['問一下原廠有沒有新料號', '翻一下保養手冊'], load: ['新零件到貨，正在簽收', '這次真的有改，不是只換貼紙'], swap: ['換裝中，扳手先借我'], code: ['找鑰匙中，剛剛明明在口袋', '暖機中，請勿直接拉轉'], first: ['第一台車正在下拖車', '交車中，鑰匙先給你'], read: ['把車從車庫倒出來', '掀開車罩，先擦一下灰塵'], make: ['烤漆上第三層，不要摸', '打蠟中，師傅說要順時針', '清空路面，請其他用路人先讓讓', '正在喬太陽的角度'],
  engine: ['把引擎切一半，裝得回去嗎？', '數一下汽缸有沒有少'], all: ['正在下雨，等等又要洗車', '隧道裡先不要按喇叭'], pics: ['攝影師說車不要動', '每個角度都擺拍一張'], list: ['把每台車的照片貼上牆', '車太多，先貼號碼牌'], cars: [`${ids.length} 台車正在排隊進車庫`, '跟家人說這是最後一台'], files: ['停好了，下次不用再找車位']
}, fun = id => { const l = FUN[id]; return Array.isArray(l) ? FUN[id] = any(l) : l; };
/* how long each step takes: as long as the last time on this device. These are for the first one. The downloads depend on what is there already (own) */
const USUAL = { check: 400, load: 3000, swap: 500, code: 700, read: 700, make: 4500, all: 5000, engine: 400, pics: 1500, list: 200 }, own = { files: was.kept === VERSION ? 0 : 2500, first: 0, cars: 0 }, plan = (...l) => ui.plan(l.filter(id => own[id] !== 0).map(id => [id, own[id] ?? Math.max(120, (was.times || {})[id] || USUAL[id])])), REST = ['code', 'first', 'read', 'make', 'engine', 'all', 'pics', 'list', 'cars', 'files'];
const MB = n => (n / 1048576).toFixed(1);
/* what a mesh of the vehicle is (its name is that of its material), as people call it */
const PARTS = [[/^(paint|body|carbon|white)/, '車身烤漆'], [/^(glass|clear|tint|lens|screen)/, '玻璃'], [/^(led|stop|tail|amber|bulb|reflector|signal)/, '燈具'], [/^(rim|tyre|disc|caliper|well|rubber)/, '輪胎和煞車'], [/^(seat|leather|inside|cloth|dash)/, '座椅和內裝'], [/^(needle|mirror|plate)/, '儀表和後照鏡'], [/^(exh|titan|burnt|hot)/, '排氣管'], [/^(chrome|metal|alu|frame|spring|case|gold)/, '金屬件'], [/^(helmet|suit|glove|boot|skin|flesh)/, '騎士'], [/^film$/, '光暈和景深'], [/^place$/, '路面和景物']], partOf = m => (PARTS.find(([r]) => r.test(m)) || [0, '車身零件'])[1];
let at = '', since = T0; const to = id => { const n = performance.now(); if (at === id) return; if (at) { took[at] = (took[at] || 0) + n - since; log.note('開場', `${at} 做完`, { ms: Math.round(n - since) }); } at = id; since = n; log.note('開場', `開始 ${id}`); }, step = (id, o) => { to(id); ui.step(id, { fun: fun(id), ...o }); };

/* ---------- which vehicle ----------
   One is drawn every time, from those that are on the device (here); at the first visit from all, and that one is fetched before the others. lack: what is not here yet, null where nothing can be kept: then all are fetched when they are needed */
const here = new Set(); let lack = null; const pool = () => lack && !flat ? [...here] : ids;
const drawn = missing().then(l => { lack = l; if (l) { const gone = new Set(l.map(q => q.id)); for (const id of ids) if (!gone.has(id)) here.add(id); } return ids.includes(came?.car) ? came.car : any(pool()) || any(ids); });
const about = async id => { const { name, eng } = (await vehicles).cars.find(c => c.id === id); return { id, name, eng }; }, show = async (id, first) => { const [who, l] = await Promise.all([about(id), lines(id), first]); if (!over) ui.car(who, l); };
/* the lines of one stand (now): the next one. They are shown when it has been made ready behind them, so that a tap finds it there */
async function another(now) {
  for (; !over; await wait(400)) { const l = pool().filter(id => id !== now); if (there && l.length) try { const o = { id: any(l), keep: now }; run.emit('next', o); await show(o.id, o.ready); return; } catch (e) { console.warn(e); await wait(3000); } }
}
/* While the lines change from one vehicle to the next, nothing else keeps the graphics chip busy: a picture that stands still then has no vehicle in it. quiet: from now on what is being got ready pauses at its next step (breath); it comes when that is so. calmed: go on. Neither can hold up the start for long */
let hush = null, busy = false; const calmed = () => { hush?.end(); hush = null; }, breath = () => { hush?.rest(); return hush?.over; };
function quiet() { calmed(); const h = hush = {}; h.over = new Promise(ok => { h.end = ok; }); setTimeout(h.end, 12000); return new Promise(ok => { h.rest = ok; if (!busy) ok(); setTimeout(ok, 8000); }); }
/* the tap on the screen. id: the vehicle shown. Gives { lens: where the camera stands, road, go: lets the picture come together }, or nothing when there is no picture to go to */
async function open(id) {
  over = true; const o = {}, last = { keep: id }; if (!run) return o; run.emit('next', last); await last.ready; if (id && id !== run.S.preset.id) run.loadCar(id, true); run.emit('enter', o); if (!o.go) return o; for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); const { road, ...lens } = o.lens(); return { lens, road: !!road, go: o.go };
}

if (!first && was.v !== VERSION || came) latest().then(([v, , text]) => news(v, text), () => { });
plan(...came ? [] : ['check'], ...REST); drawn.then(show).catch(e => console.warn(e));
const files = document.querySelectorAll('link[rel=modulepreload]').length, app = import('./app.js'); app.catch(() => { });
/* a phone that goes to sleep would stop the downloads */
const awake = navigator.wakeLock?.request('screen').catch(() => null), sleep = () => awake?.then(w => w?.release());
ui.entered.then(() => { sleep(); document.getElementById('app').inert = false; run?.emit('entered'); });

async function go() {
  if (!came) {
    const how = await renew(s => {
      if (s.note) news(s.v, s.note);
      if (s.step === 'check') step('check', { name: '檢查版本' });
      else if (s.step === 'load') { if (at !== 'load') plan('load', 'swap', ...REST); step('load', { name: `下載新版 v${s.v}`, part: s.done / s.all, count: `${s.done}／${s.all} 個檔` }); }
      else { if (at === 'check' || !at) plan('swap', ...REST); step('swap', { name: s.v ? `從 v${VERSION} 換成 v${s.v}` : '換成新版' }); }
      return () => ({ share: ui.leave(), car: ui.id });
    });
    if (how === 'failed') ui.tell(`這次沒有更新完成，先用 v${VERSION}，下次打開再試`);
  }
  /* files of vehicles. One counts as here when all of it is */
  const id = await drawn, mine = flat ? null : lack?.find(q => q.id === id), others = flat ? [] : (lack || []).filter(q => q !== mine), sum = l => l.reduce((a, q) => a + q.size, 0) / 4000, bring = (l, step_, name, say) => { let got = { done: 0, all: 1, n: 0, of: l.length }; const done = log.span('下載', name, { 車: l.map(q => q.id).join(' ') }), ended = (n, e) => done({ 沒有成功: n || undefined, at: e }, n ? 'error' : undefined); const paint = () => { if (at === step_) step(step_, { name, say, part: got.done / got.all, count: `${l.length > 1 ? `${got.n}／${got.of} 台，` : ''}${MB(got.done)}／${MB(got.all)} MB` }); }; return { paint, end: fetchCars(l, s => { got = s; if (s.id) here.add(s.id); paint(); }).then(n => { ended(n); return n; }, e => { ended(l.length, e); return l.length; }) }; };
  own.first = mine ? sum([mine]) : 0; own.cars = sum(others); plan(...REST); const one = mine && bring([mine], 'first', '下載車輛', (await about(id)).name);
  const tick = () => { const l = performance.getEntriesByType('resource').filter(e => e.name.endsWith('.js')), n = Math.min(files, l.length); step('code', { name: first ? '下載程式' : '讀取程式', part: n / files, count: `${n}／${files} 個檔` }); }; tick(); const t = setInterval(tick, 100);
  try { await app; clearInterval(t); if (one) { to('first'); one.paint(); await one.end; } run = await (await app).default(id); } catch (e) { console.error(e); } finally { clearInterval(t); }
  const sums = checkFiles(() => !over).catch(e => { console.warn(e); return null; }).then(r => { if (r) ui.tell(r.text, r.ok); });      // on the private page: are these really the files of this version?
  if (!run) return ui.ready();
  /* the others come in while the shaders for this one are made */
  const { S, on } = run; let coming = null; const fetchOthers = () => { if (!coming && others.length) coming = bring(others, 'cars', '下載車輛', '以後不用再下載'); };
  const end = gpu => { if (at) took[at] = (took[at] || 0) + performance.now() - since; keepNote({ v: VERSION, times: { ...was.times, ...took }, last: { ms: Math.round(performance.now() - T0), took, gpu } }); };
  /* the picture is there (or there is none): the rest. Whoever has something to get ready hands it in (the event stock) */
  async function rest(gpu) {
    there = true; run.emit('curtain', true); const jobs = []; run.emit('stock', jobs); fetchOthers(); plan(...jobs.map(j => j.id), 'cars', 'files');
    busy = true; for (const j of jobs) { await breath(); to(j.id); try { await j.run((part, count, say) => { step(j.id, { name: j.name, part, count, say }); return breath(); }); } catch (e) { console.warn(e); } } busy = false; hush?.rest();
    if (coming) { to('cars'); coming.paint(); const n = await coming.end; if (n) ui.tell(`有 ${n} 台車這次沒有下載到，下次打開再繼續`); }
    if (own.files) { const tell = d => step('files', { name: '存到裝置', part: d.done / d.all, count: `${d.done}／${d.all} 個檔`, say: '以後沒有網路也打得開' }); tell({ done: 0, all: files }); if (await settle(tell)) keepNote({ kept: VERSION }); }
    await Promise.race([sums, wait(2e4)]);
    end(gpu); log.note('開場', '全部好了', { ms: Math.round(performance.now() - T0) }); sleep(); ui.ready();
  }
  /* The page 觀賞 says what its picture still lacks, or that it is there. What lies along the road there is kept for the next start */
  on('making', m => {
    if (m && m.step === 'there') { keepNote({ road: m.road }); if (!there) { ui.road(m.road); rest(m.gpu); } return; }
    if (there) return; if (!m) return void rest(); if (m.step === 'make') fetchOthers(); const n = m.all ? `${m.done}／${m.all} 件` : '', all = m.all && m.done === m.all;      // handed over; now the graphics chip is at work
    if (m.step === 'read') step('read', { name: lack ? '讀取車輛' : '下載車輛', part: m.all ? m.done / m.all : undefined, count: m.all ? `${MB(m.done)}／${MB(m.all)} MB` : '', say: S.preset.name });
    else if (m.step === 'make') step('make', { name: '編譯著色器', part: m.part, count: n, say: all ? '等繪圖晶片做完' : m.what ? partOf(m.what) : '' });
  });
  if (S.gfx === 'off') rest(); else on('gfx', () => { if (S.gfx === 'off' && !there) rest(); });
}
go();
