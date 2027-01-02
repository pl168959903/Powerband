/* Is the graphics chip slower than before? Draws the same pictures with several versions in turn, on a real card that Google Colab lends (T4), and compares how long the chip took. Started by dev/chip.sh, which says how.
   ROOTS=name=folder,name=folder: the versions, the first is the one before.   CAR=gtr   SIZE=800x1189   ROUNDS=8
   FX='[{},{"floor":"off"}]': the same with these effects changed (render/options.js)
   Counted is the time of each pass by the clock of the chip, added up, so waiting for the program is not in it. Less than 3% is no difference. The program's own time is of no use there: the two processors are slow and uneven. What a phone does, above all how warm it gets, only a phone tells */
import { chromium } from 'playwright-core';
import { serve } from './server.mjs';
const [W, H] = (process.env.SIZE || '800x1189').split('x').map(Number);
const ARGS = '--no-sandbox --headless=new --enable-unsafe-webgpu --ignore-gpu-blocklist --use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface --disable-gpu-sandbox --use-webgpu-adapter=default --use-vulkan=native'.split(' ');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, ignoreDefaultArgs: ['--enable-unsafe-swiftshader', '--disable-gpu', '--disable-field-trial-config'], args: ARGS });

async function begin({ W, H, car }) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js');
  const X = window.X = await create(document.getElementById('c'), SHOTS, {}), D = X.debug();
  const view = SHOTS.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part);
  const set = Object.fromEntries((view.settings || []).filter(q => 'value' in q && typeof q.value !== 'function').map(q => [q.id, q.value]));
  const still = { place: 'race', air: { time: 'night', weather: 'rain' }, seat: view.id, set, v: 80, thr: 1, brk: 0, gear: 6, cvt: false, rpm: 6300, boost: 0, on: true, max: 8000, red: 7000, bangs: 0, calm: false, easy: false };
  const dev = D.R.backend.device, q = dev.queue, beat = () => new Promise(requestAnimationFrame);
  let x = 0;
  const draw = dt => { const was = X.drawn, t = performance.now(); x += 80 * dt; X.frame({ ...still, s: x - 600 * Math.round(x / 600), at: [x, 0, 0] }, dt, W, H, { x: 0, y: 0, w: W, h: H }); return X.drawn > was ? performance.now() - t : null; };
  const settle = async fx => { X.tune({ level: 'high', own: fx, goal: () => 60 }); let calm = 0; const t0 = performance.now(); while (calm < 20) { draw(1 / 60); await beat(); calm = X.busy() || X.report() || X.stats().shapes?.left ? 0 : calm + 1; if (performance.now() - t0 > 200000) throw Error('場景一直沒有準備好'); } };
  /* the time of each pass by the clock of the chip, added up */
  const M = 1024, qs = dev.createQuerySet({ type: 'timestamp', count: M }), rb = dev.createBuffer({ size: M * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), mb = dev.createBuffer({ size: M * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  let n0 = 0, on = false, lost = 0;
  const mk = dev.createCommandEncoder.bind(dev);
  dev.createCommandEncoder = d => { const c = mk(d); for (const k of ['beginRenderPass', 'beginComputePass']) { const f = c[k].bind(c); c[k] = (o = {}) => { if (!on) return f(o); if (o.timestampWrites || n0 + 2 > M) { lost++; return f(o); } const i = n0; n0 += 2; return f({ ...o, timestampWrites: { querySet: qs, beginningOfPassWriteIndex: i, endOfPassWriteIndex: i + 1 } }); }; } return c; };
  window.bench = async (fx, n, warm) => {
    await settle(fx); x = 0; lost = 0; const l = [], c = []; let tris = 0;
    for (let i = 0; i < warm + n;) {
      n0 = 0; on = i >= warm; const cpu = draw(1 / 60); on = false;
      if (cpu === null) { await q.onSubmittedWorkDone(); await beat(); continue; }
      if (i++ < warm) { await q.onSubmittedWorkDone(); continue; }
      const e = mk(); e.resolveQuerySet(qs, 0, n0, rb, 0); e.copyBufferToBuffer(rb, 0, mb, 0, n0 * 8); q.submit([e.finish()]);
      await mb.mapAsync(GPUMapMode.READ); const v = new BigUint64Array(mb.getMappedRange().slice(0, n0 * 8)); mb.unmap();
      let sum = 0; for (let k = 0; k < n0; k += 2) sum += Number(v[k + 1] - v[k]);
      l.push(sum / 1e6); c.push(cpu); tris += X.stats().tris;
    }
    l.sort((a, b) => a - b); return { mid: +l[l.length >> 1].toFixed(2), cpu: +(c.reduce((a, b) => a + b, 0) / n).toFixed(1), tris: Math.round(tris / n), lost, size: X.stats().size };
  };
  if (!await X.load(car)) throw Error('讀不到模型');
  return { gpu: X.gpu, chip: X.stats().chip };
}
async function open(root) {
  const site = await serve({ root, own: { '/': `<!DOCTYPE html><link rel="icon" href="data:,"><style>body{margin:0}</style><canvas id="c" style="width:${W}px;height:${H}px"></canvas>` } });
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(280000);
  p.on('pageerror', e => console.log('ERR', e.message.slice(0, 400)));
  await p.goto(site.url); console.log(root, JSON.stringify(await p.evaluate(begin, { W, H, car: process.env.CAR || 'gtr' })));
  await p.evaluate(() => bench({}, 60, 40)); return { p, site };
}
const roots = process.env.ROOTS.split(',').map(r => r.split('=')), pages = [], out = {};
for (const [, folder] of roots) pages.push(await open(folder));
const fxs = JSON.parse(process.env.FX || '[{}]'), N = +process.env.ROUNDS || 8, order = [...roots.keys()], middle = l => [...l].sort((a, b) => a - b)[l.length >> 1];
for (let k = 0; k < N; k++) for (const fx of fxs) for (const j of k % 2 ? [...order].reverse() : order) ((out[JSON.stringify(fx)] ??= {})[j] ??= []).push(await pages[j].p.evaluate(fx => bench(fx, 40, 15), fx));
for (const fx in out) {
  const first = out[fx][0];
  for (const j of order) {
    const l = out[fx][j], ms = middle(l.map(r => r.mid)), more = middle(l.map((r, i) => r.mid / first[i].mid - 1)) * 100;
    console.log(`${roots[j][0]}${fx === '{}' ? '' : ' ' + fx}：${ms.toFixed(2)} ms${j ? `，${Math.abs(more) < 3 ? '沒有差別' : more > 0 ? '變慢' : '變快'}（${more > 0 ? '+' : ''}${more.toFixed(1)}%）` : ''}　各輪 ${l.map(r => r.mid).join(' ')}　三角形 ${(l[0].tris / 1e4).toFixed(0)} 萬${l[0].lost ? `　有 ${l[0].lost} 道沒量到` : ''}`);
  }
}
await b.close(); for (const q of pages) q.site.close();
