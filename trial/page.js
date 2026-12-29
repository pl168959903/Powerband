/* The page that shows the present picture (../src/view3d, unchanged) and the new one (new/view.js) of the same vehicle, from one and the same camera */
import { create as before } from '../src/view3d/scene.js';
import { camera } from '../src/view3d/camera.js';
import out from '../src/ui/pages/listen/views/chase/orbit.js';
import { modelUrl } from '../src/io/models.js';
import { VERSION } from '../src/version.js';

const $ = id => document.getElementById(id), stage = $('stage'), SHOTS = [{ id: 'out', shot: out, settings: [] }], cam = new THREE.PerspectiveCamera(40, 1, .06, 3000), eye = camera(cam, SHOTS);
const say = t => { $('say').textContent = t; $('say').hidden = !t; }, press = (id, on) => $(id).setAttribute('aria-pressed', !!on), FX = ['ao', 'ssr', 'aa'];
let A = null, B = null, mode = 'old', cut = .5, on = { ao: true, ssr: true, aa: true }, go = false, s = 0, v = 0, t0 = 0, times = [], busy = false, trouble = '';
$('sub').textContent = `對照 v${VERSION}，Aventador`;

/* ---------- drawing ---------- */
const ratio = () => Math.min(devicePixelRatio || 1, 2);
/* a picture counts when it is finished. WebGPU only takes orders and says later when they are done: without waiting for that, the number would be far too high. At most two pictures are under way */
let under = 0, tick = null; const drawn = () => { const t = performance.now(); times.push(t); if (tick) tick(t); };
function draw(t) {
  requestAnimationFrame(draw); if (document.hidden || !A || under > 1) return; const dt = Math.min(.1, Math.max(.001, (t - t0) / 1000)); t0 = t; v += ((go ? 8 : 0) - v) * (1 - Math.exp(-dt / .8)); if (!go && v < .02) v = 0; s += v * dt;
  const W = stage.clientWidth, H = stage.clientHeight, foot = document.querySelector('footer').offsetHeight, F = { x: 12, y: 64, w: W - 24, h: Math.max(120, H - 64 - foot) }, o = { s, v, thr: 0, brk: 0, gear: 1, rpm: 900, max: 8000, boost: 0, seat: 'out', set: {}, place: 'garage', bangs: 0, on: true, calm: true }, D = A.debug();
  Object.assign(D.C.orbit, eye.C.orbit); if (mode !== 'new') { A.frame(o, dt, W, H, F); if (mode === 'old') drawn(); } eye.C.ax = mode === 'new' ? 0 : D.C.ax;
  const here = { camera: PLACE.camera }; eye.aim(o, dt, F, { V: D.V, here, time: 0, fresh: 0, W, H }); if (B && mode !== 'old') { try { B.on = on; B.frame(cam, s, v, W, H, ratio(), dt, false, D.V.lamp); if (B.gpu) { under++; const end = () => { under--; drawn(); }; B.R.backend.device.queue.onSubmittedWorkDone().then(end, end); } else drawn(); } catch (e) { fail(e); } }
  while (times[0] < t - 1000) times.shift(); if (!draw.last || t - draw.last > 400) { draw.last = t; $('fps').textContent = mode === 'both' || times.length < 3 ? '–' : Math.round((times.length - 1) * 1000 / (times[times.length - 1] - times[0])); }
}
let PLACE = null;
function show(m) {
  mode = m; for (const k of ['old', 'both', 'new']) press('m-' + k, k === m); const n = B && B.cv; $('old').style.visibility = m === 'new' ? 'hidden' : ''; if (n) { n.style.visibility = m === 'old' ? 'hidden' : ''; n.style.clipPath = m === 'both' ? `inset(0 0 0 ${cut * 100}%)` : ''; }
  $('cut').hidden = m !== 'both'; $('cut').style.left = cut * 100 + '%'; $('cut').setAttribute('aria-valuenow', Math.round(cut * 100)); for (const f of FX) $('f-' + f).disabled = !B || m === 'old' || busy; A.pause(); times = []; $('fps').textContent = '–'; api();
}
const api = () => { $('api').innerHTML = '<small></small>'; $('api').firstChild.textContent = mode === 'old' ? '現在：WebGL2' : mode === 'both' ? `新版：${name()}` : name(); };
const name = () => B ? B.gpu ? 'WebGPU' : 'WebGL2' : '';
function fail(e) { console.warn(e); trouble = String(e && e.message || e).slice(0, 300); if (B) { B.cv.remove(); B = null; } $('m-both').disabled = $('m-new').disabled = $('test').disabled = true; show('old'); say('新版畫面在這台裝置開不起來：' + trouble); }

/* ---------- start: the present picture first, then the new one beside it ---------- */
(async () => {
  try { A = before($('old'), SHOTS); if (!A) throw Error('這個瀏覽器沒有 WebGL2'); if (!await A.load('avent')) throw Error('車輛模型下載失敗'); } catch (e) { say('畫面開不起來：' + e.message); return; }
  A.fix(1); eye.pick('out'); PLACE = (await import('../src/view3d/places/index.js')).PLACES.find(p => p.id === 'garage'); requestAnimationFrame(draw); show('old'); $('m-old').disabled = $('drive').disabled = false;
  say('正在準備新版畫面'); try {
    const { create } = await import('./new/view.js'), cv = document.createElement('canvas'); $('old').after(cv); cv.style.visibility = 'hidden';
    const N = await create(cv, modelUrl('avent'), { step: t => say('正在準備新版畫面：' + t) }); N.cv = cv; if (N.gpu) { const d = N.R.backend.device; d.onuncapturederror = e => { trouble ||= e.error.message.slice(0, 300); console.warn(e.error.message); }; d.lost.then(i => { if (B) fail(i.message || 'GPU 停止回應'); }); }
    B = N; $('m-both').disabled = $('m-new').disabled = $('test').disabled = false; say('拖中間的線比較，拖車子可以轉，兩指可以拉近'); show('both'); setTimeout(() => { if (!busy && B) say(''); }, 7000);
  } catch (e) { fail(e); }
})();

/* ---------- controls ---------- */
for (const k of ['old', 'both', 'new']) $('m-' + k).onclick = () => { if (!busy) show(k); };
for (const f of FX) $('f-' + f).onclick = () => { on = { ...on, [f]: !on[f] }; press('f-' + f, on[f]); times = []; };
$('drive').onclick = () => { go = !go; press('drive', go); };
{ const at = new Map(); let far = 0; const gap = () => { const [a, b] = [...at.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stage.onpointerdown = e => { if (e.target.closest('#cut')) return; stage.setPointerCapture(e.pointerId); at.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (at.size === 1) eye.grab(e.clientX, e.clientY); else if (at.size === 2) far = gap(); };
  stage.onpointermove = e => { const p = at.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (at.size === 1) eye.turn(dx, dy); else if (at.size === 2) { const g = gap(); if (far > 0) eye.zoom(g / far); far = g; } };
  stage.onpointerup = stage.onpointercancel = e => { at.delete(e.pointerId); }; stage.ondblclick = e => { if (!e.target.closest('#cut')) eye.home(); }; stage.addEventListener('wheel', e => { e.preventDefault(); eye.zoom(Math.exp(-e.deltaY * .0012)); }, { passive: false }); }
{ const c = $('cut'), to = x => { cut = Math.min(.96, Math.max(.04, x)); show('both'); }; let held = false; c.onpointerdown = e => { held = true; c.setPointerCapture(e.pointerId); e.preventDefault(); }; c.onpointermove = e => { if (held) to(e.clientX / stage.clientWidth); }; c.onpointerup = c.onpointercancel = () => { held = false; }; c.onkeydown = e => { const d = { ArrowLeft: -.05, ArrowRight: .05 }[e.key]; if (d) { e.preventDefault(); to(cut + d); } }; }

/* ---------- how fast ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms));
/* what each one draws: a while to get going, then the time between the pictures */
async function pace(first, ms) { const list = [], next = f => new Promise(done => { tick = t => { if (f(t)) { tick = null; done(); } }; }); await wait(first); let n = 10, a = 0, z = 0; await next(() => --n <= 0); await next(t => { if (z) list.push(t - z); else a = t; z = t; return t - a >= ms && list.length; }); const sum = list.reduce((x, y) => x + y, 0), by = [...list].sort((x, y) => x - y); return { fps: list.length * 1000 / sum, slow: by[Math.floor(by.length * .95)] || by[by.length - 1] }; }
const card = () => { try { const R = B.gpu ? null : B.R.backend.gl, i = B.gpu && (B.R.backend.device.adapterInfo || {}); if (i) return [i.vendor, i.architecture, i.description].filter(Boolean).join(' ') || '未提供'; const x = R.getExtension('WEBGL_debug_renderer_info'); return x ? R.getParameter(x.UNMASKED_RENDERER_WEBGL) : R.getParameter(R.RENDERER); } catch { return '未提供'; } };
let report = '';
$('test').onclick = async () => {
  if (busy || !B) return; const was = { mode, on, go }, all = { ao: true, ssr: true, aa: true }, runs = [['現在的網站', 'old', all], ['新版，全開', 'new', all], ['不開貼地陰影', 'new', { ...all, ao: false }], ['不開車身反射', 'new', { ...all, ssr: false }], ['不開抗鋸齒', 'new', { ...all, aa: false }], ['新版，全關', 'new', { ao: false, ssr: false, aa: false }]], got = []; let hid = false; const look = () => { if (document.hidden) hid = true; }; document.addEventListener('visibilitychange', look);
  busy = true; go = true; for (const b of document.querySelectorAll('footer button')) b.disabled = true;
  for (const [i, [label, m, fx]] of runs.entries()) { if (!B) break; on = fx; show(m); say(`正在量 ${i + 1}／${runs.length}：${label}`); got.push([label, await pace(PACE[0], PACE[1])]); }
  document.removeEventListener('visibilitychange', look); busy = false; ({ on, go } = was); for (const b of document.querySelectorAll('footer button')) b.disabled = false; if (!B) return fail(trouble); show(was.mode); say(''); if (hid) return say('量的時候畫面被切走了，請再量一次');
  $('rows').replaceChildren(...got.map(([l, r]) => { const tr = document.createElement('tr'); for (const x of [l, r.fps.toFixed(0), r.slow.toFixed(0)]) { const td = document.createElement('td'); td.textContent = x; tr.append(td); } return tr; }));
  const [px, py] = B.pixels(), head = `新版用的是 ${name()}，顯示晶片 ${card()}，畫面 ${px}×${py}${trouble ? `，有錯誤：${trouble}` : ''}`; $('what').textContent = head; report = `新舊畫面比較（對照 v${VERSION}）\n${head}\n${got.map(([l, r]) => `${l}：每秒 ${r.fps.toFixed(0)} 張，最慢 ${r.slow.toFixed(0)} 毫秒`).join('\n')}\n${navigator.userAgent}`; $('sheet').showModal();
};
const PACE = [1800, 3200];
$('close').onclick = () => $('sheet').close();
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(report); $('copy').textContent = '已複製'; } catch { const r = document.createRange(); r.selectNodeContents($('sheet')); getSelection().removeAllRanges(); getSelection().addRange(r); $('copy').textContent = '請長按選取後複製'; } setTimeout(() => { $('copy').textContent = '複製結果'; }, 2500); };
if (location.hash === '#probe') window.probe = { get A() { return A; }, get B() { return B; }, eye, cam, PACE, show };
