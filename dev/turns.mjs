/* node dev/turns.mjs all [gpu] [vehicle …]   behind the start screen all shaders are made with the vehicle in use and with scraps (scraps() in src/view3d/veh/scraps.js). Does any other vehicle need one more? About a minute with WebGL 2 (gpu: with WebGPU). Nothing is drawn.
   node dev/turns.mjs smooth   changes the vehicle, the place, the light and the view as the page does: nothing may stand still. About a minute.
   node dev/turns.mjs   from every place, time of day and weather to every other, in the 3D view: nothing may fail, and there is something in every picture. About three minutes, most of it WebGPU.
   Targets are made when they are first needed, so what matters is what was drawn before on the same ones. Every pair is therefore drawn on fresh ones (of another size), both as a still (the buttons of the menu 場景) and as the picture in use; after that every choice once.
   Drawn by the processor, with WebGL 2 and with WebGPU side by side */
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { browser } from './browser.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), T0 = Date.now(), bad = [];
const server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, path.normalize(u)); if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html><link rel="icon" href="data:,"><canvas id="c"></canvas>'); if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(f)); });
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
async function go(gpu) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), { PLACES } = await import('./src/view3d/places/index.js'), bad = [], X = await create(document.getElementById('c'), SHOTS, { webgl: !gpu });
  if (gpu && !X.debug().gpu) return [['這裡沒有 WebGPU'], 0]; X.fix(1); if (!await X.load('c125')) return [['讀不到模型'], 0];
  const all = PLACES.flatMap(p => (p.settings || []).reduce((l, q) => l.flatMap(a => q.options.map(o => ({ ...a, [q.id]: o[0] }))), [{}]).map(air => ({ p, air, l: p.light ? p.light(air) : p, name: [p.name, ...Object.values(air)].join(' ') })));
  /* one of each kind: with a floor that mirrors, with a wet road, and neither, under a roof and in the open: the first of each, later places have far more in them */
  const kinds = [...new Map([...all].reverse().map(q => [[!!q.p.mirror, !!q.l.wet, !!q.l.sun].join(), q])).values()], shot = SHOTS.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part).id; let n = 0, w = 64;
  const still = async (q, after) => { n++; const bits = await X.snap(shot, q.p.id, w, 40, q.air); if (!bits) return bad.push(`${q.name}${after}：沒有小圖`); let s = 0; for (let i = 0; i < bits.length; i += 4) s += bits[i] + bits[i + 1] + bits[i + 2]; if (s / bits.length < 2) bad.push(`${q.name}${after}：小圖是黑的`); };
  const live = async (q, after) => { n++; for (let i = 0; i < 2; i++) { await new Promise(requestAnimationFrame); X.frame({ s: i * .4, v: 25, thr: .3, brk: 0, gear: 2, rpm: 4000, on: true, max: 9000, red: 8000, seat: shot, set: {}, place: q.p.id, air: q.air }, 1 / 60, w, 40, { x: 2, y: 2, w: w - 4, h: 36 }); } };
  const step = async (f, q, after = '') => { try { await f(q, after); } catch (e) { bad.push(`${q.name}${after}：${e.message}`); } };
  await step(live, kinds[0]); for (const a of kinds) for (const b of kinds) if (a !== b) { w += 2; for (const f of [still, live]) { await step(f, a); await step(f, b, `（在${a.name}之後）`); await step(f, a, `（在${b.name}之後）`); } }
  for (const q of all) { await step(live, q); await step(still, q); } return [bad, n];
}
/* does the picture go on while another vehicle, place, light or view is made ready, and is everything ready when it is shown? A shader that is only built while a picture is drawn (late) makes the whole page stand still. With WebGPU no picture is handed over while two are not finished, and here the processor builds the shaders and draws as well, so there it only counts that the pictures go on at all */
async function smooth(gpu) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), bad = [], X = await create(document.getElementById('c'), SHOTS, { webgl: !gpu }); if (gpu && !X.debug().gpu) return [['這裡沒有 WebGPU'], 0];
  const st = { v: 0, thr: 0, brk: 0, gear: 1, rpm: 900, on: true, max: 9000, red: 8000, seat: SHOTS.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part).id, set: {}, place: 'open', air: {} }; let n = 0, s = 0, fail = ''; X.cap(.25);
  const draw = async () => { await new Promise(requestAnimationFrame); s += st.v / 60; try { X.frame({ ...st, s }, 1 / 60, 120, 80, { x: 4, y: 4, w: 112, h: 70 }); } catch (e) { fail = e.message; } };
  const step = async (name, f, first) => { await f(); const d = X.drawn, t = performance.now(); let waits = 0; for (let i = 0; i < 2; i++) await draw(); while (X.report()) { await draw(); waits++; if (performance.now() - t > 45e3) return bad.push(`${name}：45 秒後還沒準備好（${JSON.stringify(X.report())}）`); } if (!first && waits > 8 && X.drawn - d < (gpu ? 5 : waits / 2)) bad.push(`${name}：準備的時候畫面停住，${waits} 次只畫了 ${X.drawn - d} 張`); for (let i = 0; i < 6; i++) await draw(); n += X.drawn - d; const late = X.debug().late.splice(0); if (late.length) bad.push(`${name}：畫的時候才做著色器：${late.slice(0, 4).join('、')}`); if (fail) { bad.push(`${name}：${fail}`); fail = ''; } };
  await step('第一次', () => X.load('c125'), true); await step('開車', () => Object.assign(st, { v: 25, thr: 1, rpm: 7000 })); await step('煞車', () => Object.assign(st, { thr: 0, brk: 1 })); await step('放炮', () => { X.bang?.(1); st.bangs = 1; }); st.bangs = 0; await step('熄火', () => Object.assign(st, { v: 0, on: false, rpm: 0 }));
  await step('換到隧道', () => { st.place = 'tunnel'; }); await step('換車', () => X.load('mx5')); await step('雨夜的公路', () => Object.assign(st, { place: 'open', air: { time: 'night', weather: 'rain' }, on: true, rpm: 900 })); await step('駕駛座', () => { st.seat = SHOTS.find(c => c.shot.inside).id; }); return [bad, n];
}
async function every([gpu, cars, lane]) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), { PLACES } = await import('./src/view3d/places/index.js'), bad = [], X = await create(document.getElementById('c'), SHOTS, { webgl: !gpu }); if (gpu && !X.debug().gpu) return [['這裡沒有 WebGPU'], 0]; X.cap(.5); X.fix(1);
  const all = PLACES.flatMap(p => (p.settings || []).reduce((l, q) => l.flatMap(a => q.options.map(o => ({ ...a, [q.id]: o[0] }))), [{}]).map(air => ({ p, place: p.id, air, l: p.light ? p.light(air) : p }))), kinds = [...new Map(all.map(q => [[!!q.p.mirror, !!q.l.wet, !!q.l.sun].join(), q])).values()], list = l => l.flatMap(q => ['out', 'in'].map(seat => ({ ...q, seat })));
  const P = X.debug().R._pipelines.backend, was = P.createRenderPipeline; let names = []; P.createRenderPipeline = function (o, ...a) { names.push(`${o.object.name || o.material.type}（${Object.keys(o.geometry.attributes).join(' ')}）`); return was.call(this, o, ...a); };
  await X.load('c125'); X.frame({ s: 0, v: 0, thr: 0, brk: 0, gear: 1, rpm: 900, on: true, max: 9000, red: 8000, seat: 'out', set: {}, place: 'open', air: {} }, 1 / 60, 64, 40, { x: 2, y: 2, w: 60, h: 36 }); await X.stock(list(all), () => true);
  /* the lights that were left out because others take the same shaders: they do */
  const mine = all.filter(q => PLACES.indexOf(q.p) % 2 === lane && q.air.time !== 'day'); names = []; for (const q of mine) { X.debug().V.known.clear(); await X.stock(list([q]), () => true, true); if (names.length) bad.push(`${[q.p.name, ...Object.values(q.air)].join(' ')} 還要做 ${names.length} 個著色器：${[...new Set(names)].slice(0, 4).join('、')}`); names = []; }
  for (const id of cars) { names = []; if (!await X.load(id)) { bad.push(`${id} 讀不到模型`); continue; } await X.stock(list(kinds), () => true, true); if (names.length) bad.push(`${id} 還要做 ${names.length} 個著色器：${[...new Set(names)].slice(0, 4).join('、')}`); } return [bad, cars.length];
}
const all = process.argv[2] === 'all', own = process.argv.slice(3).filter(x => x !== 'gpu'), list = all ? own.length ? own : fs.readdirSync(ROOT + '/m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)) : [], part = all ? every : process.argv[2] === 'smooth' ? smooth : go;
/* what runs side by side: [WebGPU?, vehicles] */
const lanes = all ? [0, 1].map(k => [process.argv.includes('gpu'), list.filter((_, i) => i % 2 === k), k]).filter(l => l[1].length) : [[false], [true]];
let n = 0; await Promise.all(lanes.map(async ([gpu, cars, lane]) => {
  const b = await browser({ gpu }), p = await b.newPage(), at = m => bad.push(`${gpu ? 'WebGPU' : 'WebGL 2'}：${m}`);
  p.on('pageerror', e => at(e.message)); p.on('console', m => { if (m.type() === 'error') at(m.text().split('\n')[0].slice(0, 200)); });
  try { await p.goto(`http://127.0.0.1:${server.address().port}/`); const [l, k] = await Promise.race([p.evaluate(part, all ? [gpu, cars, lane] : gpu), new Promise((_, no) => setTimeout(no, 48e4, Error('八分鐘沒有做完')))]); l.forEach(at); n += k; } catch (e) { at(e.message.split('\n')[0]); } await b.close();
})); server.close();
const what = all ? '每台車的著色器' : part === go ? '切換場景' : '切換時不停頓'; console.log(bad.length ? `${what}有 ${bad.length} 個問題\n` + [...new Set(bad)].slice(0, 20).join('\n') : `${what}檢查通過：${all ? `開場時都做好了，${n} 台車都不用再做` : `WebGPU 和 WebGL 2 共 ${n} 張`}（${((Date.now() - T0) / 1e3).toFixed(0)} 秒）`); process.exit(bad.length ? 1 : 0);
