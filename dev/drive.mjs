/* node dev/drive.mjs   the controls: 發動, throttle with finger and keys, 油門定住, gears by hand and automatic, 衝線 and what ends it. The 3D view is off */
import { choose, go, look, num, tour, wait } from './visit.mjs';
await tour(
  '駕駛',
  async ({ p, at, T, rpm }) => {
    const press = async (q, ms = 250) => {
        await p.hover(q);
        await p.mouse.down();
        await p.waitForTimeout(ms);
        await p.mouse.up();
      },
      thr = () => T('thrOut'),
      kmh = async () => num(await T('kmh')),
      gear = () => T('gearOut');
    await go(p, 'listen');
    /* the throttle is only a throttle, 發動 only starts and stops */
    await press('#thr');
    if ((await T('ign')) !== '發動' || (await rpm()) > 0) at('沒發動時踩油門，引擎自己動了');
    await p.click('#ign');
    await wait(p, '發動後沒有轉速', async () => (await rpm()) > 400);
    await p.waitForTimeout(1500);
    if ((await T('ign')) !== '熄火') at('發動後按鈕不是熄火');
    const idle = await rpm();
    await p.hover('#thr');
    await p.mouse.down();
    await wait(p, `按住油門轉速沒有上升（怠速 ${idle}）`, async () => (await rpm()) > 1.3 * idle);
    await p.mouse.up();
    if ((await thr()) !== '0%') at('放開後油門沒有回到 0');
    await wait(p, '放開油門後轉速沒有下降', async () => (await rpm()) < 1.25 * idle);
    await p.keyboard.down('ArrowUp');
    await wait(p, '用鍵盤踩油門，轉速沒有上升', async () => (await rpm()) > 1.3 * idle);
    await p.keyboard.up('ArrowUp');
    /* a menu is open and the throttle works; 油門定住 */
    await p.click('#b-listen-place');
    await p.hover('#thr');
    await p.mouse.down();
    await wait(p, '選單開著時不能踩油門', async () => (await thr()) !== '0%');
    await p.mouse.up();
    if (!(await p.isVisible('#p-listen-place'))) at('踩油門時選單關了');
    await p.click('#b-listen-place');
    await choose(p, '#gearBtn', '#set-drive-latch + .seg [data-v="1"]');
    await press('#thr');
    await p.waitForTimeout(200);
    if ((await thr()) === '0%') at('油門沒有定住');
    await choose(p, '#gearBtn', '#set-drive-latch + .seg [data-v="0"]');
    if ((await thr()) !== '0%') at('取消定住後油門沒有放開');
    /* gears by hand, then an automatic: it stands in neutral until + is pressed, and keeps a gear that was chosen by hand */
    await wait(p, '取消定住後轉速沒有下降', async () => (await rpm()) < 1.25 * idle); // put into first gear at high revs, the car is pushed off and still rolls when 自排 is tried below
    await p.click('#up');
    if ((await gear()) !== '1') at('按 + 沒有進檔');
    await p.click('#dn');
    if ((await gear()) !== 'N') at('按 − 沒有退到空檔');
    await choose(p, '#gearBtn', '#set-drive-auto + .seg [data-v="1"]');
    if (!(await p.isVisible('#up')) || !(await p.isVisible('#dn'))) at('自排時沒有 ＋−');
    await press('#thr', 900);
    if ((await gear()) !== 'N' || (await kmh()) > 0) at('自排在空檔踩油門，車自己走了');
    await p.click('#up');
    await p.hover('#thr');
    await p.mouse.down();
    await wait(p, '自排進檔、踩油門後車沒有走', async () => (await kmh()) > 22);
    await p.mouse.up();
    const g0 = num(await gear());
    await p.click('#up');
    await p.waitForTimeout(1800);
    if (num(await gear()) !== g0 + 1) at(`自排時手動升檔沒有保持：D${g0} 變成 ${await gear()}`);
    while (await p.isEnabled('#dn')) {
      await p.click('#dn');
      await p.waitForTimeout(120);
    }
    if ((await gear()) !== 'N') at('自排按 − 退不到空檔');
    await choose(p, '#gearBtn', '#set-drive-auto + .seg [data-v="0"]');
    /* a run past the line leaves the controls as they are; stopping it, and taking over */
    {
      for (const how of ['#do-dash', '#brk']) {
        await p.click('#do-dash');
        await p.waitForTimeout(900);
        if ((await T('do-dash')) !== '停止') at('衝線時按鈕不是停止');
        if ((await p.$eval('#set-drive-auto + .seg [aria-pressed=true]', e => e.dataset.v)) !== '0') at('衝線時手排變成自排');
        for (const m of await look(p)) at(`衝線時：${m}`);
        await press(how, 60);
        await wait(p, `衝線時按 ${how} 沒有停下來`, async () => (await T('do-dash')) === '衝線');
        await p.waitForTimeout(500);
      }
      while (await p.isEnabled('#dn')) {
        await p.click('#dn');
        await p.waitForTimeout(120);
      }
    }
    /* what belongs to a move is there only while that move is in use, and a run ends when it is left */
    {
      const views = await p.$$eval('#o-listen-view button', l => l.map(e => e.dataset.v)),
        running = () => p.evaluate(async () => !!(await import('./src/state.js')).S.dash);
      await p.click('#do-dash');
      await p.waitForTimeout(700);
      if (!(await running())) at('按衝線，車沒有衝');
      for (const v of views.slice(1)) {
        await choose(p, '#b-listen-view', `#o-listen-view [data-v=${v}]`);
        if (await running()) at(`換到 ${v}，衝線沒有結束`);
        for (const q of ['#do-dash', '#b-listen-set']) if (await p.isVisible(q)) at(`在 ${v} 還看得到運鏡的 ${q}`);
      }
      await choose(p, '#b-listen-view', `#o-listen-view [data-v=${views[0]}]`);
      if (!(await p.isVisible('#do-dash')) || !(await p.isVisible('#b-listen-set'))) at('回到運鏡，衝線或設定沒有出現');
      await p.click('#do-dash');
      await p.waitForTimeout(700);
      await p.evaluate(async () => (await import('./src/edit.js')).look('side'));
      await p.waitForTimeout(100);
      if ((await running()) || (await p.isVisible('#do-dash'))) at('換到並排跟車，衝線沒有結束，或按鈕還在');
      await p.evaluate(async () => (await import('./src/edit.js')).look('road'));
    }
    await p.click('#ign');
    await wait(p, '熄火後按鈕不是發動', async () => (await T('ign')) === '發動');
  },
  { said: '發動、油門、換檔、衝線都正常' }
);
