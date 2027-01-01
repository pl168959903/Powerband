/* node dev/levels.mjs   does the table of effects (render/options.js) do what it says? Some two minutes, with WebGL 2 and with WebGPU side by side.
   - every level, and every step of every effect over it, gives a picture, and none of them needs a new shader, also when everything was switched off at the start
   - a device that is too slow gives things up in the order of the table, then pixels; the best level gives up nothing, and what the user has chosen is left alone
   - the stills for the menus look the same, however slow the device is */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), T0 = Date.now(), bad = [];
const { chromium } = createRequire(import.meta.url)('playwright');
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, path.normalize(u));
  if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html><canvas id="c"></canvas>');
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));

async function look(gpu) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), { Q } = await import('./src/view3d/render/quality.js'), { LEVELS, OPTIONS } = await import('./src/view3d/render/options.js');
  const bad = [], X = await create(document.getElementById('c'), SHOTS, { webgl: !gpu }), rows = Object.keys(Q), to = step => Object.fromEntries(rows.filter(n => step in OPTIONS[n].steps).map(n => [n, step])), figure = (n, level) => OPTIONS[n].steps[OPTIONS[n].levels[LEVELS.indexOf(level)]], out = SHOTS.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part).id, road = SHOTS.find(c => c.shot.rig === 'road').id;
  if (gpu && !X.debug().gpu) return ['這裡沒有 WebGPU'];
  const W = 96, H = 64, st = { s: 0, v: 20, thr: .5, brk: 0, gear: 2, rpm: 4000, on: true, max: 9000, red: 8000, seat: road, set: {}, place: 'open', air: {} };
  const draw = async (n = 1) => { while (n--) { await new Promise(requestAnimationFrame); st.s = (st.s + 280 + st.v / 60) % 560 - 280; X.frame(st, 1 / 60, W, H, { x: 3, y: 3, w: W - 6, h: H - 6 }); } };
  const there = async () => { await draw(2); for (const t = performance.now(); X.report();) { await draw(); if (performance.now() - t > 6e4) throw Error('一分鐘後還沒準備好'); } };
  const late = name => { const l = X.debug().late.splice(0); if (l.length) bad.push(`${name}：畫的時候才做著色器：${l.slice(0, 3).join('、')}`); };

  /* everything is off while the shaders are made ready */
  X.tune({ level: 'save', own: to('off') }); await X.load('c125'); await there(); X.debug().late.length = 0;
  for (const [place, seat] of [['open', road], ['tunnel', out]]) {
    Object.assign(st, { place, seat, s: 0 }); await there(); late(`換到 ${place}`);
    for (const level of ['auto', 'high', 'mid', 'save']) for (const own of [{}, { streaks: 'off' }, { focus: 'off' }, { mirrors: 'off', corners: 'off' }, { mirrors: 'off', corners: 'off', edges: 'off' }, to('off'), to('low'), to('high')]) {
      X.tune({ level, own }); await draw(2); late(`${place} ${level} ${JSON.stringify(own)}`);
      for (const n of rows) { const want = own[n] ? OPTIONS[n].steps[own[n]] : figure(n, level === 'auto' ? 'high' : level); if (Q[n].value !== want) bad.push(`${level} 的 ${n} 是 ${Q[n].value}，應該是 ${want}`); }
    }
    for (const n of rows) for (const step of Object.keys(OPTIONS[n].steps)) { X.tune({ level: 'high', own: { [n]: step } }); await draw(); late(`${place} ${n} ${step}`); }
  }
  /* Wants more pictures a second than there can be. With WebGPU the processor is too slow here to go down all of the table; the first step shows that the pictures are counted there, too.  apart: how far two stills differ; the grain of the film is never the same twice */
  const still = () => X.snap(out, 'tunnel', 48, 32, {}), goal = () => 1e5, apart = (a, b) => a.reduce((most, x, i) => Math.max(most, Math.abs(x - b[i])), 0), given = () => X.debug().quality;
  await still(); X.debug().late.length = 0;
  X.tune({ level: 'high', own: {}, goal }); await draw(40); if (given().down.length || given().pixels !== 1) bad.push(`最高畫質自己降了：${JSON.stringify(given())}`); const best = await still();
  X.tune({ level: 'auto', own: { glint: 'high', shadows: 'low' }, goal }); const enough = gpu ? () => given().down.length : () => given().pixels <= .4; for (const t = performance.now(); !enough() && performance.now() - t < 6e4;) await draw();
  const { down, pixels } = given(), all = rows.filter(n => figure(n, 'least') < figure(n, 'high') && !['glint', 'shadows'].includes(n)), want = gpu ? all.slice(0, Math.max(1, down.length)) : all; if (down.join() !== want.join()) bad.push(`自動降級的順序是 ${down}，應該是 ${want}`); if (!gpu && pixels !== .4) bad.push(`自動降級停在 ${pixels} 的畫素`);
  if (Q.glint.value !== OPTIONS.glint.steps.high || Q.shadows.value !== OPTIONS.shadows.steps.low) bad.push('自動降級動到使用者自己調過的項目');
  X.tune({ level: 'auto', own: { pixels: 'mid' }, goal }); if (given().pixels !== OPTIONS.pixels.steps.mid) bad.push(`自己選的解析度沒有用上，是 ${given().pixels}`);
  /* the pictures on surfaces are the one exception: see best() in render/quality.js */
  X.tune({ level: 'save', own: { ...to('low'), maps: 'high' }, goal });
  /* they come back one with each picture that is really drawn; a slow chip leaves out most of those it is asked for */
  for (const had = X.drawn, t = performance.now(); X.drawn < had + 20 && performance.now() - t < 9e4;) await draw();
  const d = apart(await still(), best); if (d > 4) bad.push(`畫質降低以後，選單的預覽圖也變差了（最多差 ${d}）`); late('自動降級'); return bad;
}
await Promise.all([false, true].map(async gpu => {
  const name = gpu ? 'WebGPU' : 'WebGL 2', at = m => bad.push(`${name}：${m}`);
  const b = await chromium.launch({ args: gpu ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage();
  p.on('pageerror', e => at(e.message)); p.on('console', m => { if (m.type() === 'error') at(m.text().split('\n')[0].slice(0, 200)); });
  try { await p.goto(`http://127.0.0.1:${server.address().port}/`); (await Promise.race([p.evaluate(look, gpu), new Promise((_, no) => setTimeout(no, 24e4, Error('四分鐘沒有做完')))])).forEach(at); } catch (e) { at(e.message.split('\n')[0]); }
  await b.close();
}));
server.close();
console.log(bad.length ? `畫質分級有 ${bad.length} 個問題\n` + [...new Set(bad)].slice(0, 20).join('\n') : `畫質分級檢查通過（${((Date.now() - T0) / 1e3).toFixed(0)} 秒）`);
process.exit(bad.length ? 1 : 0);
