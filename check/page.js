/* The preview page for modellers: a .glb dropped here is checked (rules.js) and shown as the site would show it: the same scene, the same shots, the same materials. Nothing leaves the device. */
import * as Scene3D from '../src/view3d/scene.js';
import { PLACES } from '../src/view3d/places/index.js';
import { SHOTS } from '../src/ui/pages/listen/views/index.js';
import { $, make, seg } from '../src/ui/frame/dom.js';
import { vehicles } from '../src/io/cars.js';
import { close, open } from '../src/io/glb.js';
import { about, bytes, modelUrl } from '../src/io/models.js';
import { VERSION } from '../src/version.js';
import { calm } from '../src/util.js';
import { inform } from './rules.js';

const P = { files: [], n: 0, id: '', base: null, url: '', buf: null, which: 'new', shot: 'out', place: PLACES[0].id, on: true, brk: false, run: false, told: {}, text: '' }, cv = $('cv'), hint = (t = '', low) => { $('hint').textContent = t; $('hint').classList.toggle('low', !!low); }, { cars } = await vehicles;
$('ver').textContent = 'v' + VERSION; for (const c of [...cars].sort((a, b) => a.name.localeCompare(b.name))) $('car').append(new Option(c.name, c.id));

/* ---------- the picture ---------- */
const scene = await Scene3D.create(cv, SHOTS); if (!scene) hint('這台裝置畫不出 3D，檢查結果仍然有效');
let s = -20, v = 0, was = 0, bang = 0, shown = '';
/* the new model when there is one, unless the present one is asked for */
async function show() {
  const now = P.url && (P.which === 'new' || !P.id) ? P.url : P.id ? modelUrl(P.id) : ''; $('which').hidden = !(P.url && P.id); if (!scene || !now || now === shown) return; shown = now;
  if (!await scene.load(now, P.base?.look, now) && shown === now) { shown = ''; hint('這個模型畫不出來，請把檢查結果的文字傳給我們'); }
}
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (t - was) / 1e3 || .016); was = t; if (!scene?.ready()) return; const c = cars.find(q => q.id === P.id)?.cfg, max = Math.ceil((c?.redline || 8000) * 1.06 / 1e3) * 1e3, a = cv.getBoundingClientRect(), low = document.querySelector('.bar.low').getBoundingClientRect(), top = 60;
  v += ((P.run ? 22 : 0) - v) * (1 - Math.exp(-dt * 1.2)); if (!P.run && v < .05) v = 0; s += v * dt; if (s > 60) s = -60; if (!P.run && !v) s *= Math.exp(-dt * 3); const b = bang; bang = 0;
  scene.frame({ s, v, thr: P.run ? .4 : 0, brk: P.brk ? 1 : 0, gear: P.run ? 3 : 0, rpm: P.on ? 1200 + v * 160 : 0, boost: 0, on: P.on, max, red: max * .94, cvt: !!c?.cvt, seat: P.shot, set: {}, place: P.place, bangs: b, calm }, dt, a.width, a.height, { x: 12, y: top, w: a.width - 24, h: Math.max(60, low.top - a.top - top - 12) });
}
requestAnimationFrame(frame);
{ const held = new Map(), at = e => { const a = cv.getBoundingClientRect(); return [e.clientX - a.left, e.clientY - a.top]; }, apart = () => { const [a, b] = [...held.values()]; return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); }, grab = () => { if (held.size === 1) scene.grab(...[...held.values()][0]); };
  cv.addEventListener('pointerdown', e => { if (!scene || held.size > 1) return; held.set(e.pointerId, at(e)); cv.setPointerCapture(e.pointerId); grab(); });
  cv.addEventListener('pointermove', e => { const p = held.get(e.pointerId); if (!p) return; const d = held.size > 1 && apart(), q = at(e); held.set(e.pointerId, q); if (d) scene.zoom(apart() / d); else scene.turn(q[0] - p[0], q[1] - p[1]); });
  for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => { if (held.delete(e.pointerId)) grab(); }); cv.addEventListener('dblclick', () => scene?.home()); cv.addEventListener('wheel', e => { e.preventDefault(); scene?.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : e.ctrlKey ? .01 : .0015))); }, { passive: false }); }
const paint = seg('which', [['old', '現在的'], ['new', '新的']], () => P.which, x => { P.which = x; show(); }); seg('shot', SHOTS.filter(c => c.shot.turn || c.shot.inside || c.shot.part && !c.shot.cast || c.id === 'road').map(c => [c.id, c.shot.name]), () => P.shot, x => { P.shot = x; }); seg('place', PLACES.map(p => [p.id, p.name]), () => P.place, x => { P.place = x; });
for (const [k, t] of [['on', '點火'], ['brk', '煞車'], ['run', '行駛']]) { const b = make('button', 'glass'); b.textContent = t; b.setAttribute('aria-pressed', P[k]); b.onclick = () => { P[k] = !P[k]; b.setAttribute('aria-pressed', P[k]); }; $('acts').append(b); } { const b = make('button', 'glass'); b.textContent = '回火'; b.onclick = () => { bang = 1; }; $('acts').append(b); }

/* ---------- the check ---------- */
const work = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const ask = draw => { if (!P.files.length) return; $('sum').textContent = '檢查中'; $('sum').className = ''; $('result').hidden = false; work.postMessage({ n: ++P.n, files: P.files, base: P.base || undefined, id: P.id || 'new', name: cars.find(c => c.id === P.id)?.name, draw }); };
work.onmessage = ({ data: d }) => {
  if (d.n !== P.n) return; const bad = d.list?.filter(q => q.level === '錯').length;
  if (d.kind === 'failed') { tell([{ level: '錯', what: d.text, fix: '' }], '讀不了', {}, d.text); hint('讀不了這個檔案'); }
  if (d.kind === 'checked') { P.buf = d.buf; $('diff').hidden = !d.diff; $('diff').textContent = d.diff ? ['和原本的整台比', ...d.diff].join('\n') : ''; P.text = d.text; tell(d.list, bad ? `${bad} 個地方要改` : '合格，可以交件', d.facts, d.text); for (const e of $('info').elements) if (e.name && document.activeElement !== e) e.value = d.info[e.name] || ''; if (!d.can) hint('照右邊的清單改好之後，才看得到畫面'); }
  if (d.kind === 'step') hint(`正在算陰影 ${Math.round(d.s * 100)}%`, true);
  if (d.kind === 'model') { const old = P.url; P.url = URL.createObjectURL(new Blob([d.buf])); P.which = 'new'; hint(); show().then(() => { paint(); if (old) URL.revokeObjectURL(old); }); }
};
function tell(list, sum, facts, text) {
  P.text = text; $('sum').textContent = sum; $('sum').className = list.some(q => q.level === '錯') ? 'bad' : 'ok'; $('list').replaceChildren(...['錯', '提醒'].flatMap(l => list.filter(q => q.level === l)).map(q => { const li = make('li', q.level === '錯' ? 'bad' : ''), b = make('b'), i = make('small'); b.textContent = q.what; i.textContent = q.fix; const box = make('div'); box.append(b, i); li.append(box); return li; }));
  $('facts').replaceChildren(...Object.entries(facts).map(([k, v]) => { const e = make('div'), a = make('dt'), b = make('dd'); a.textContent = k; b.textContent = v; e.append(a, b); return e; })); $('info').hidden = !Object.keys(facts).length;
}
async function choose(id) {
  P.id = id; $('car').value = id; P.base = null; if (id) try { P.base = { name: cars.find(c => c.id === id).name, ...about(await bytes(modelUrl(id))) }; } catch (e) { hint('連不到網站，讀不到這台車現在的模型'); } if (P.id !== id) return; if (P.files.length) ask(true); else { hint(id ? '' : '把 .glb 拖進來'); show(); }
}
/* files that were given: one vehicle, or a vehicle and changed parts of it. Which one it is can often be told from the file */
async function take(list) {
  const L = [...list].filter(f => /\.glb$/i.test(f.name)); if (!L.length) return hint('只收 .glb 檔', !!shown); P.files = await Promise.all(L.map(async f => ({ name: f.name, buf: await f.arrayBuffer() }))); $('names').textContent = L.map(f => f.name).join('、'); hint('讀取中', !!shown);
  const word = P.files.flatMap(f => { let t = ''; try { t = open(f.buf).G.scenes?.[0].extras?.車名 || ''; } catch (e) { /* told by the check */ } return [f.name.replace(/\.glb$/i, ''), t]; }), c = cars.find(c => word.includes(c.id) || word.includes(c.name)); if (c && c.id !== P.id) choose(c.id); else ask(true);
}
$('pick').onclick = () => $('file').click(); $('file').onchange = e => { take(e.target.files); e.target.value = ''; }; $('car').onchange = e => { P.url = ''; shown = ''; choose(e.target.value); };
let over = 0; const drop = d => { over = Math.max(0, over + d); $('look').classList.toggle('drop', over > 0); }; addEventListener('dragenter', e => { e.preventDefault(); drop(1); }); addEventListener('dragleave', () => drop(-1)); addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); drop(-9); take(e.dataTransfer.files); });
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(P.text); $('copy').textContent = '複製好了'; setTimeout(() => { $('copy').textContent = '複製文字'; }, 1500); } catch (e) { $('copy').textContent = '不能複製'; } };
/* the four things that are written into the file */
const write = () => { const g = open(P.buf), v = Object.fromEntries([...$('info').elements].filter(e => e.name).map(e => [e.name, e.value.trim()])); const buf = close(inform(g.G, v), g.bin); P.files = [{ name: P.files.length > 1 ? `${P.id || '整台'}.glb` : P.files[0].name, buf }]; };
$('info').onchange = () => { if (P.buf) { write(); ask(false); } }; $('info').onsubmit = e => { e.preventDefault(); if (!P.buf) return; write(); const a = make('a'); a.href = URL.createObjectURL(new Blob([P.files[0].buf], { type: 'model/gltf-binary' })); a.download = P.files[0].name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); };
{ const q = new URLSearchParams(location.search).get('car'); if (cars.some(c => c.id === q)) choose(q); }
/* an installed copy of the site may still hold older programs than this page needs */
if (VERSION.split('.').reduce((a, b) => a * 1e3 + +b, 0) < 1027e3) hint('這台裝置裡的 Powerband 是舊版。先打開 Powerband 更新，再回來這裡');
document.body.dataset.ready = 1;
