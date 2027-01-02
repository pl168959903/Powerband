/* node dev/starts.mjs   does an engine that comes in the place of another one keep running once it has caught (core.js, halt)? The lightest engine takes the place of the heaviest one with as many cylinders, again and again, each time at another moment. Without a browser. About 20 seconds */
import fs from 'fs';
import { Core } from '../src/sim/core.js';

const { cars } = JSON.parse(fs.readFileSync(new URL('../data/cars.json', import.meta.url))),
  TIMES = 80,
  BLOCK = 128,
  out = Array.from({ length: Core.SOUNDS }, () => new Float32Array(BLOCK)),
  go = (s, n) => {
    for (let i = 0; i < n; i++) s.render(out[0], out[1], BLOCK, ...out.slice(2));
  };
const fours = cars.filter(c => c.cfg.cyl.length === 4).sort((a, b) => a.cfg.inertia - b.cfg.inertia),
  now = fours[0],
  before = fours.at(-1);
let died = 0;
for (let i = 0; i < TIMES; i++) {
  const s = new Core.Sim(48000, before.cfg);
  s.w = 0;
  s.crank();
  go(s, 200 + ((i * 37) % 900));
  /* as loadCar() in src/edit.js does it */
  Object.assign(s.ctl, { thr: 0, ign: 0, gear: 0, mode: 'free' });
  s.v = s.s = 0;
  s.halt();
  s.configure(now.cfg);
  s.crank();
  go(s, 900);
  if (!(s.w * 9.5493 > now.cfg.idle / 2)) died++;
}
console.log(died ? `換車後發動：${before.id} 換成 ${now.id}，${TIMES} 次裡有 ${died} 次點著後又熄掉` : `換車後發動檢查通過：${before.id} 換成 ${now.id}，${TIMES} 次都沒有熄掉`);
process.exit(died ? 1 : 0);
