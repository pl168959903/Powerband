/* node dev/views.mjs   the page 觀賞: every view, shot and place can be chosen, has its own settings, and comes back as it was after a reload; 還原 brings back the first state. The 3D view is off */
import { choose, go, look, stays, tour } from './visit.mjs';
await tour(
  '視角和場景',
  async ({ p, at, ready, inside, touch }) => {
    /* the page 觀賞: every view opens and fits, and what was set there is still set after a reload; 還原 brings back the first state */
    {
      const vals = () => p.$$eval('#p-listen-set .row:not([hidden]) input', l => l.map(e => `${e.id} ${e.value}`).join()),
        press = q => p.$eval(`${q} [aria-pressed=true]`, e => e.dataset.v),
        first = {},
        kept = {},
        shot = async s => {
          if ((await press('#o-listen-view')) !== s) await choose(p, '#b-listen-view', `#o-listen-view [data-v=${s}]`);
        };
      await go(p, 'listen');
      const start = await press('#o-listen-view'),
        place = await press('#o-listen-place'),
        all = await p.$$eval('#o-listen-view button', l => l.map(e => e.dataset.v));
      for (const s of all) {
        await shot(s);
        if ((await press('#o-listen-view')) !== s) at(`運鏡 ${s} 選不到`);
        for (const m of await look(p)) at(`運鏡 ${s}：${m}`);
        first[s] = await vals();
        await p.$$eval('#p-listen-set .row:not([hidden]) input', l =>
          l.forEach(e => {
            e.value = +e.min + 3 * e.step;
            e.dispatchEvent(new Event('input', { bubbles: true }));
          })
        );
        kept[s] = await vals();
      }
      /* the shots of a view: each can be chosen and leaves room for the other buttons, and the view comes back with the last one */
      for (const s of all) {
        const o = `#o-${s}-shot`,
          b = `#b-${s}-shot`;
        if (!(await p.$(o))) continue;
        await shot(s);
        const l = await p.$$eval(o + ' button', l => l.map(e => e.dataset.v));
        for (const q of l.slice(1)) {
          await choose(p, b, `${o} [data-v=${q}]`);
          if ((await press(o)) !== q) at(`運鏡 ${s}／${q} 選不到`);
          for (const m of await look(p)) at(`運鏡 ${s}／${q}：${m}`);
          if (!(await p.isVisible('#b-listen-set'))) at(`運鏡 ${s}／${q} 沒有自己的設定`);
          else {
            await p.click('#b-listen-set');
            await p.waitForTimeout(250);
            await p.waitForFunction(() => !document.getElementById('p-listen-set').getAnimations({ subtree: true }).length);
            for (const m of await look(p)) at(`${s}／${q} 的設定：${m}`);
            await p.click('#b-listen-set');
          }
        }
        await shot(all.find(v => v !== s));
        await shot(s);
        if ((await press(o)) !== l[l.length - 1]) at(`換視角再換回來，${s} 沒有回到上次的運鏡`);
        await choose(p, b, `${o} [data-v=${l[0]}]`);
      }
      await choose(p, '#b-listen-place', '#o-listen-place button:last-child');
      const there = await press('#o-listen-place');
      await p.click('#b-listen-place');
      await p.waitForTimeout(100);
      await (touch ? p.goBack() : p.keyboard.press('Escape'));
      await p.waitForTimeout(100);
      if ((await stays(p, '#p-listen-place')) || !(await p.isVisible('#v-listen'))) at('按返回鍵或 Esc，選單沒有關上');
      for (const s of all) {
        await shot(s);
        kept[s] = await vals();
      }
      const last = await press('#o-listen-view'); // the ends of a slider may depend on the place
      await p.reload();
      await ready('重新整理後打不開');
      await inside('重新整理後，載入畫面沒有離開');
      await go(p, 'listen');
      if ((await press('#o-listen-view')) !== last || (await press('#o-listen-place')) !== there) at('重新整理後，運鏡或地點沒有還原');
      for (const s of all) {
        await shot(s);
        if ((await vals()) !== kept[s]) at(`重新整理後，${s} 的設定是 ${await vals()}，應該是 ${kept[s]}`);
      }
      await p.$eval('#reset', e => e.click());
      if ((await press('#o-listen-view')) !== start || (await press('#o-listen-place')) !== place) at('還原後，運鏡或地點不是一開始的');
      for (const s of all) {
        await shot(s);
        if ((await vals()) !== first[s]) at(`還原後，${s} 的設定是 ${await vals()}，應該是 ${first[s]}`);
      }
      await shot(start);
    }
    /* the settings of a place stand in the menu in which it is chosen, are kept, and go away with the place */
    {
      const O = '#o-listen-place',
        rows = '#p-listen-place .row:not([hidden])',
        on = () => p.$$eval(`${rows} [aria-pressed=true]`, l => l.map(e => e.dataset.v).join()),
        first = await on(),
        n = (await p.$$(rows)).length,
        home = await p.$eval(`${O} [aria-pressed=true]`, e => e.dataset.v),
        sets = await p.evaluate(async () =>
          Object.fromEntries((await import('./src/view3d/places/index.js')).PLACES.map(q => [q.id, (q.settings || []).length]))
        ),
        quiet = async () => {
          await p.waitForTimeout(300);
          await p.waitForFunction(() => !document.getElementById('p-listen-place').getAnimations({ subtree: true }).length);
        };
      const wide = async () => {
        if (await p.$eval('#p-listen-place', e => e.hidden)) await p.click('#b-listen-place');
        await quiet();
      }; // wide: open, and finished opening. It closes with every choice
      for (const [id, m] of Object.entries(sets)) {
        await wide();
        await p.click(`${O} [data-v=${id}]`);
        await wide();
        if ((await p.$$(rows)).length !== m) at(`場景 ${id} 的選單有 ${(await p.$$(rows)).length} 列設定，應該是 ${m}`);
        for (const w of await look(p)) at(`場景 ${id} 的選單：${w}`);
        const h = await p.$eval('#p-listen-place', e => e.offsetHeight);
        if (touch && h > 125) at(`場景 ${id} 的選單有 ${h} 像素高，擋住畫面`);
      }
      await wide();
      await p.click(`${O} [data-v=${home}]`);
      for (let i = 0; i < n; i++) {
        await wide();
        await p.locator(rows).nth(i).locator('button').last().click();
      }
      const kept = await on();
      if (n && kept === first) at('場景的設定按了沒有變');
      await p.waitForTimeout(700);
      /* the step back that closes a menu on a phone is over */ await p.reload();
      await ready('重新整理後打不開');
      await inside('重新整理後，載入畫面沒有離開');
      await go(p, 'listen');
      if ((await on()) !== kept) at(`重新整理後，場景的設定是 ${await on()}，應該是 ${kept}`);
      await p.$eval('#reset', e => e.click());
      if ((await on()) !== first) at(`還原後，場景的設定是 ${await on()}，應該是 ${first}`);
    }
    /* a menu of pictures goes at once with a choice, so that the change can be seen, and leaves nothing behind; looking around in it does not close it */
    {
      const M = '#p-listen-place',
        hidden = () => p.$eval(M, e => e.hidden);
      await p.click('#b-listen-place');
      await p.waitForTimeout(1500);
      if (await hidden()) at('沒有選東西，選單自己關了');
      for (const q of [
        '#o-listen-place button:nth-child(2)',
        `${M} .row:not([hidden]) button:last-child`,
        '#o-listen-place button:first-child'
      ]) {
        if (await hidden()) await p.click('#b-listen-place');
        if (!(await p.$(q))) continue;
        await p.click(q);
        if (!(await hidden())) at(`選了 ${q}，選單沒有立刻關上`);
      }
      if (!(await hidden())) await p.click('#b-listen-place');
    }
  },
  { said: '運鏡、場景和它們的設定都選得到、記得住' }
);
