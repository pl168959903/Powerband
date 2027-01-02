/* node dev/pick.mjs [vehicle …]   choosing a vehicle: from the list, by searching, and while the throttle is held open. The vehicles named (left out: the first and the first car) are driven and their 3D models read, by the page's own program but not drawn */
import { cars, stays, tour, wait } from './visit.mjs';
const ids = process.argv.slice(2),
  all = ids.length ? ids : [cars[0], cars.find(c => c.kind === 'car')].map(c => c.id),
  half = (all.length + 1) >> 1;
await tour(
  '選車',
  async ({ p, at, rpm, where }) => {
    await p.click('#ign');
    await wait(p, '發動後沒有轉速', async () => (await rpm()) > 400);
    const pick = where === '電腦' ? all.slice(0, half) : all.slice(half);
    for (const id of pick) {
      const c = cars.find(x => x.id === id);
      await p.click('#car');
      await p.click(`#kindSeg [data-v=${c.kind}]`);
      await p.click(`#pickList [data-id=${id}]`);
      await wait(p, `${id} 沒有轉速`, async () => (await rpm()) > 0.5 * c.cfg.idle);
      const m = await p.evaluate(async id => {
        try {
          const V = await import('./src/view3d/veh.js'),
            { modelUrl } = await import('./src/io/models.js'),
            h = await V.load(modelUrl(id)),
            v = V.make(h, h.look || {});
          let n = 0;
          v.root.traverse(o => {
            if (o.geometry) n += (o.geometry.index || o.geometry.attributes.position).count / 3;
          });
          return n > 1000 ? '' : `只有 ${n} 面`;
        } catch (e) {
          return e.message;
        }
      }, id);
      if (m) at(`${id} 的模型讀不進來：${m}`);
    }
    /* the search looks through all vehicles, whatever kind is chosen, also by the Chinese name of the make */
    {
      const n = cars.filter(c => c.brand === 'Honda').length;
      await p.click('#car');
      if (await p.evaluate(() => document.activeElement.matches('input'))) at('一打開選車清單就選進搜尋欄，手機會跳出鍵盤');
      await p.fill('#pickFind', '本田');
      const l = await p.$$eval('#pickList button', l => l.map(e => e.querySelector('b').textContent));
      if (l.length !== n || l.some(t => !/Honda/.test(t))) at(`搜尋「本田」找到 ${l.length} 台，應該是 ${n} 台 Honda`);
      await p.fill('#pickFind', '');
      if (!(await p.isVisible('#kindSeg'))) at('搜尋清空後，車種沒有回來');
      await p.click('#pickClose');
      if (await stays(p, '#picker')) at('選車清單關不掉');
    }
    /* a throttle that was left open is let go when the vehicle changes: the engine idles afterwards */
    {
      const id = await p.evaluate(
        async other => {
          const d = await import('./src/drive.js'),
            { S } = await import('./src/state.js');
          d.latch(true);
          d.pressThr(0.8);
          d.thrUp();
          const was = S.ctl.thr;
          (await import('./src/edit.js')).loadCar(other);
          return was > 0.7 ? '' : '定住油門沒有作用';
        },
        cars.find(c => c.kind === 'bike').id
      );
      if (id) at(id);
      await wait(
        p,
        '油門定住時換車，引擎沒有自己發動',
        () =>
          p.evaluate(async () => {
            const d = await import('./src/drive.js');
            return d.running() && !d.waiting() && !d.cranking();
          }),
        30000
      );
      await p.waitForTimeout(1000);
      const [thr, r, idle, kept] = await p.evaluate(async () => {
        const { S } = await import('./src/state.js'),
          o = [S.ctl.thr, S.snap.rpm, S.cfg.idle, S.latch];
        (await import('./src/drive.js')).latch(false);
        return o;
      });
      if (thr || !kept) at(`油門定住時換車，油門是 ${thr}，定住是 ${kept}`);
      if (r < idle * 0.5 || r > idle * 2.2) at(`油門定住時換車，發動後是 ${Math.round(r)} rpm，怠速應該是 ${idle}`);
    }
  },
  { said: '清單、搜尋、換車都正常' }
);
