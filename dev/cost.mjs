/* node dev/cost.mjs [scene …]   what does each effect of the picture cost? Everything is at its best, then one effect after the other is left out (render/options.js), and what a picture takes with and without it is compared. Some quarter of an hour, two scenes at a time; with ONLY a minute or two.
   scene: some of SCENES below, all of them if none is named
   STEP=low: turned down instead of left out.   CAR=gtr   SIZE=640x360   ROUNDS=4: how many times round, eight pictures each time, because one picture is never like the next: 15% up or down.   ONLY=shape,around: just these
   There is no graphics card here: the processor draws. Counted is how long it really worked on the picture, all its cores added up, not how long that took on the clock, which depends on whatever else is going on. So the shares are what to look at; those of a phone differ */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), { STEP = 'off', SIZE = '640x360', ROUNDS = '4', CAR = 'mx5', ONLY } = process.env, [W, H] = SIZE.split('x').map(Number);
const { chromium } = createRequire(import.meta.url)('playwright');
export const SCENES = {
  road: { name: '公路', place: 'open', seat: 'road', v: 30, s: 4 },
  tunnel: { name: '隧道，駕駛位', place: 'tunnel', seat: 'in', v: 25, s: -40 },
  rain: { name: '公路，雨夜', place: 'open', seat: 'out', v: 20, s: 30, air: { time: 'night', weather: 'rain' } },
  garage: { name: '車庫', place: 'garage', seat: 'out', v: 0, s: 0 }
};
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, path.normalize(u));
  if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html><canvas id="c"></canvas>');
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));

/* in the page: begins, then run(own) draws the same few metres of the road with these effects changed */
async function begin({ scene, car, W, H }) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), { OPTIONS } = await import('./src/view3d/render/options.js');
  const X = await create(document.getElementById('c'), SHOTS, { webgl: true }), gl = X.debug().R.backend.gl, one = new Uint8Array(4), names = Object.keys(OPTIONS), best = Object.fromEntries(names.map(n => [n, 'high']));
  const st = { thr: .5, brk: 0, gear: 3, rpm: 5000, on: true, max: 9000, red: 8000, set: {}, air: {}, ...scene }, rest = () => new Promise(requestAnimationFrame);
  /* 30 pictures a second: then whatever follows at its best does so in each picture. Reading a pixel waits until all is drawn */
  const draw = i => { X.frame({ ...st, s: st.s + i * st.v / 30 }, 1 / 30, W, H, { x: 3, y: 3, w: W - 6, h: H - 6 }); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); };
  window.set = own => { X.tune({ level: 'high', own: { ...best, ...own } }); };
  window.run = async (from, n) => { for (let i = from; i < from + n; i++) { await rest(); draw(i); } };
  /* until nothing is made or changed in the background any more */
  window.settle = async () => { do await run(0, 1); while (X.report() || X.stats().shapes.left); };
  set({}); if (!await X.load(car)) throw Error('讀不到模型'); await settle(); await run(0, 6);
  return Object.fromEntries(names.map(n => [n, { name: OPTIONS[n].name, steps: Object.keys(OPTIONS[n].steps) }]));
}
/* milliseconds that all threads of a process have worked so far */
const worked = pid => { let t = 0; for (const k of fs.readdirSync(`/proc/${pid}/task`)) try { t += +fs.readFileSync(`/proc/${pid}/task/${k}/schedstat`, 'utf8').split(' ')[0]; } catch (e) { } return t / 1e6; };
const children = pid => fs.readdirSync('/proc').filter(d => { try { return /^\d+$/.test(d) && fs.readFileSync(`/proc/${d}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')[1] === String(pid); } catch (e) { return false; } }), family = pid => children(pid).flatMap(c => [c, ...family(c)]);

const all = {}, COUNT = 8, mid = l => [...l].sort((a, b) => a - b)[l.length >> 1];
async function measure(id) {
  const s = await chromium.launchServer({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), b = await chromium.connect(s.wsEndpoint()), p = await b.newPage(); p.setDefaultTimeout(6e5);
  p.on('pageerror', e => console.log('程式錯誤 ' + e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/`);
  const table = await p.evaluate(begin, { scene: SCENES[id], car: CAR, W, H }), gpu = family(s.process().pid).find(c => fs.readFileSync(`/proc/${c}/cmdline`, 'utf8').includes('--type=gpu-process'));
  const names = Object.keys(table).filter(n => !ONLY || ONLY.split(',').includes(n)), less = Object.fromEntries(Object.keys(table).map(n => [n, table[n].steps.includes(STEP) ? STEP : 'low'])), only = l => Object.fromEntries(l.map(n => [n, less[n]]));
  const runs = { base: {}, again: {}, ...Object.fromEntries(names.map(n => [n, only([n])])), ...!ONLY && { first: only(['mirrors', 'corners', 'edges']), rest: only(Object.keys(table).filter(n => n !== 'pixels')), all: less } }, took = Object.fromEntries(Object.keys(runs).map(n => [n, []]));
  /* the first picture after a change is not counted: something may be made anew for it */
  for (let k = 0; k < +ROUNDS; k++) for (const n in runs) { await p.evaluate(async own => { set(own); await settle(); await run(0, 1); }, runs[n]); for (let i = 1; i <= COUNT; i++) { const t = worked(gpu); await p.evaluate(i => run(i, 1), i); took[n].push(worked(gpu) - t); } }
  const base = mid([...took.base, ...took.again]); all[id] = { base, saved: Object.fromEntries(Object.keys(runs).slice(1).map(n => [n, (n === 'again' ? mid(took.base) : base) - mid(took[n])])), names: Object.fromEntries(names.map(n => [n, table[n].name])) };
  await b.close(); await s.close();
}
const cols = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES), todo = [...cols], next = async () => { while (todo.length) await measure(todo.shift()); };
await Promise.all([next(), next()]); server.close();
const { names, saved: rows } = all[cols[0]], line = (name, f) => console.log(`| ${name} | ${cols.map(f).join(' | ')} |`), less = n => c => { const { base, saved } = all[c]; return `${saved[n].toFixed(0)}（${(saved[n] / base * 100).toFixed(0)}%）`; };
line(`${SIZE}，${STEP === 'off' ? '關掉' : '調低'}省幾毫秒`, c => SCENES[c].name); console.log('|---|' + cols.map(() => '---|').join(''));
line('全部開到最高，一張', c => all[c].base.toFixed(0)); line('什麼都不關，再量一次（誤差）', less('again'));
for (const n in names) line(`${names[n]} \`${n}\``, less(n));
if (rows.all) { line('角落陰影、螢幕空間反射、抗鋸齒三個一起', less('first')); line('解析度以外全部', less('rest')); line('以上全部', less('all')); }
