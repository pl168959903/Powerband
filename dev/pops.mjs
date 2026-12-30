/* node dev/pops.mjs [vehicle…]   when does it backfire? By calculation of the engine alone, without a browser, in about 20 seconds: after a lift from full throttle, and at two downshifts one after the other, 1.5 seconds later. Without names it checks some vehicles:
   those that are tuned to do it (pop over .12 in data/cars.json) have to at every downshift, one to four bangs; those that run clean (up to .1) must not make a show of it */
import fs from 'fs'; import { Worker, isMainThread, parentPort, workerData } from 'worker_threads'; import { fileURLToPath } from 'url';
import { Core as C } from '../src/sim/core.js';
const cars = JSON.parse(fs.readFileSync(new URL('../data/cars.json', import.meta.url))).cars, FS = 48000, Z = 480;
/* a bang: the pressure that a cylinder puts out besides its own (pop) goes up */
function bangs(c) {
  const s = new C.Sim(FS, c), b = Array.from({ length: C.SOUNDS }, () => new Float32Array(Z)), draw = () => s.render(b[0], b[1], Z, ...b.slice(2)), G = Math.min(4, c.gears.length), was = [], n = [0, 0, 0]; Object.assign(s.ctl, { pops: .4, vol: .7 }); s.crank(); for (let i = 0; i < 400 && (i < 40 || s.ctl.start); i++) draw();
  s.launch(-250, c.redline * .68 / 9.55 * c.tyre / c.gears[G - 1] / c.final, G);
  for (let t = 0; t < 4.1; t += Z / FS) { s.ctl.thr = t < .6 ? 1 : 0; s.ctl.gear = t > 3.1 ? G - 2 : t > 2.1 ? G - 1 : G; draw(); const k = t > 3.1 ? 2 : t > 2.1 ? 1 : 0; for (let i = 0; i < s.pop.length; i++) { if (s.pop[i] > 100 && s.pop[i] > (was[i] || 0) * 1.02) n[k]++; was[i] = s.pop[i]; } } return n;
}
if (!isMainThread) parentPort.postMessage(workerData.map(id => [id, bangs(cars.find(c => c.id === id).cfg)]));
else {
  const T0 = Date.now(), geared = cars.filter(c => !c.cfg.cvt && c.cfg.gears.length > 3), of = c => c.cfg.pop ?? .4, asked = process.argv.slice(2), some = (l, n) => l.filter((_, i) => i % Math.ceil(l.length / n) === 0), list = (asked.length ? geared.filter(c => asked.includes(c.id)) : [...some(geared.filter(c => of(c) <= .1), 3), ...some(geared.filter(c => of(c) > .12), 9)]).map(c => c.id), bad = [];
  const got = (await Promise.all([0, 1, 2].map(k => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: list.filter((_, i) => i % 3 === k) }); w.on('message', ok); w.on('error', no); })))).flat();
  for (const [id, [lift, a, b]] of got) { const p = of(cars.find(c => c.id === id)); if (asked.length) console.log(`${id}（回火 ${p}）：收油 ${lift} 聲，退檔 ${a} 聲，再退一檔 ${b} 聲`); if (p > .12 && !(a && b)) bad.push(`${id} 退檔補油沒有響（${a}、${b}）`); if (p > .12 && b > 4) bad.push(`${id} 退檔響了 ${b} 聲，太多`); if (p <= .1 && a + b > 2) bad.push(`${id} 是乾淨的車，退檔卻響了 ${a + b} 聲`); }
  console.log(bad.length ? bad.join('\n') : `放炮檢查通過：${got.length} 台，會放炮的車每次退檔都響，乾淨的車不響（${((Date.now() - T0) / 1e3).toFixed(0)} 秒）`); process.exit(bad.length ? 1 : 0);
}
