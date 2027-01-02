/* node dev/scene.mjs [電腦 | 手機]   the page with its 3D view: the picture is there on both pages that have one, the engine waits for the picture when the vehicle changes, and the start screen leads to it. Without a graphics card every picture takes seconds.
   Pictures to look at are written to the folder named by OUT (left out: none) */
import { PATIENCE } from './browser.mjs';
import { cars, tour, wait } from './visit.mjs';
/* is there something in the 3D picture on this canvas? Looked at right after it was drawn, small: how many of 1200 points are not black, and how many shades there are */
const drawn = (p, id) =>
  p.evaluate(async id => {
    const { emit, on } = await import('./src/state.js'),
      k = document.createElement('canvas'),
      g = k.getContext('2d', { willReadFrequently: true });
    k.width = 40;
    k.height = 30;
    let ask = null;
    on('frame', () => {
      if (!ask) return;
      g.clearRect(0, 0, 40, 30);
      g.drawImage(document.getElementById(id), 0, 0, 40, 30);
      const d = g.getImageData(0, 0, 40, 30).data,
        s = new Set();
      let n = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = d[i] + d[i + 1] + d[i + 2];
        if (l > 24) {
          n++;
          s.add(l >> 4);
        }
      }
      ask([n, s.size]);
      ask = null;
    });
    for (let i = 0; i < 40; i++) {
      const [n, s] = await new Promise(ok => {
        emit('resize');
        ask = ok;
      });
      if (n > 40 && s > 5) return '';
      await new Promise(ok => setTimeout(ok, 250));
    }
    return '是空的';
  }, id);
const only = process.argv.slice(2);
await tour(
  '3D 畫面',
  async ({ p, at, gfx, inside, where }) => {
    p.setDefaultTimeout(90000 * PATIENCE); // from here on every picture takes seconds, and those on the buttons of the places are taken in between: a click may have to wait for several of them
    await gfx('save');
    await p.evaluate(() => document.querySelector('#nav [data-v=listen]').click());
    await wait(
      p,
      '3D 畫面沒有出現',
      () => p.evaluate(() => document.getElementById('app').classList.contains('scene') && document.getElementById('sceneMsg').hidden),
      40000
    );
    /* another vehicle while the engine runs: it is off until the new one stands there, then it starts by itself. The plate shows how many pictures there are */
    {
      await p.evaluate(async () => {
        const { S, emit } = await import('./src/state.js');
        S.dev.on = true;
        emit('dev');
      });
      if (!(await p.evaluate(async () => (await import('./src/drive.js')).running()))) {
        await p.click('#ign');
        await p.waitForTimeout(2500);
      }
      const m = await p.evaluate(async other => {
        const { S } = await import('./src/state.js'),
          d = await import('./src/drive.js');
        (await import('./src/edit.js')).loadCar(other);
        return S.ctl.ign || !d.waiting() ? '換車的時候，畫面還沒好引擎就發動了' : '';
      }, cars[1].id);
      if (m) at(m);
      await wait(
        p,
        '換車之後，引擎沒有自己發動',
        () =>
          p.evaluate(async () => {
            const d = await import('./src/drive.js');
            return d.running() && !d.waiting();
          }),
        60000
      );
      {
        const plate = () => p.$eval('#meter', e => (e.hidden ? '' : e.querySelector('p')?.textContent || '')),
          good = async () => /^FPS\d+( 省電中)?$/.test(await plate());
        await wait(p, '', good, 3000).catch(async () => at(`幀率的小牌寫著「${await plate()}」`));
      } /* it is written twice a second, so it may be a moment behind the first picture */
      await p.evaluate(async () => {
        const { S, emit } = await import('./src/state.js');
        S.dev.on = false;
        emit('dev');
      });
      await p.click('#ign');
    }
    for (const [v, id] of [
      ['listen', 'sceneCv'],
      ['engine', 'gl']
    ]) {
      await p.evaluate(v => document.querySelector(`#nav [data-v=${v}]`).click(), v);
      const m = await drawn(p, id);
      if (m) at(`${v} 的 3D 畫面${m}`);
    }
    /* opened once more, with the 3D view: the start screen shows a vehicle as lines and what is being done, 版本紀錄 opens while it goes on, there is no way in before all is ready, and then the tap leads to the page 觀賞 with its picture there */
    await p.evaluate(() => document.querySelector('#nav [data-v=listen]').click());
    await wait(p, '3D 畫面沒有回來', () => p.evaluate(() => document.getElementById('sceneMsg').hidden), 40000);
    await p.reload();
    await wait(p, '載入畫面上沒有車', () => p.evaluate(() => !!document.querySelector('#start:not(.nocar) .tag b')?.textContent), 20000);
    await p.click('#start .notes');
    await wait(p, '載入畫面的版本紀錄是空的', () => p.$$eval('#notes article', l => l.length > 4), 10000);
    await p.click('#notes header button');
    {
      const m = await p.evaluate(() => {
        const s = document.querySelector('#start');
        if (s.classList.contains('done')) return '';
        s.querySelector('.stage').click();
        dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        return s.classList.contains('hit')
          ? '還沒全部備好，點畫面就進去了'
          : [...s.querySelectorAll('button')].some(e => !e.closest('[hidden]') && !e.matches('.tap, .notes, .news *'))
            ? '還沒全部備好，就有按鈕可以進去'
            : '';
      });
      if (m) at(m);
    }
    await wait(p, '載入畫面一直沒有備好', () => p.evaluate(() => !!document.querySelector('#start.done')), 280000);
    await p.evaluate(() => document.querySelector('#start .tap').click());
    await inside('點了以後，載入畫面沒有離開', 40000);
    /* inside() may just have put the usual vehicle back: its message comes a moment later, so once without it is not enough */
    const there = () => p.$eval('#sceneMsg', e => e.hidden);
    await wait(p, '進去之後，3D 畫面沒有出現', async () => (await there()) && (await p.waitForTimeout(800), await there()), 40000);
    if ((await p.$eval('#app', e => e.dataset.view)) !== 'listen') at('載入之後，不在觀賞的畫面');
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/${where}.jpg`, quality: 80, type: 'jpeg', timeout: 40000 });
  },
  { drawn: true, screens: only.length ? only : ['電腦', '手機'], said: '畫面、換車、載入畫面都正常' }
);
