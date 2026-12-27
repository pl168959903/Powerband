const { chromium } = require('playwright');
const num = s => +s.replace(',', '');
const J = {
  async life(p, T, ok) {
    await p.click('#ign'); await p.waitForTimeout(1500); ok('started', num(await T('rpm')) > 500);
    for (const [k, id] of [['moto', 'c125'], ['moto', 'cyg'], ['bike', 'z25'], ['car', 'v12'], ['moto', 'drg']]) {
      await p.click('#car'); await p.click(`#kindSeg [data-v=${k}]`); await p.click(`#pickList [data-id=${id}]`); await p.waitForTimeout(2600);
      const r = num(await T('rpm')); ok('swap ' + id + ' idles ' + r, r > 500 && r < 2600);
    }
    await p.keyboard.down('ArrowUp'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(6000);
    ok('CVT speed ' + await T('kmh') + ' rpm ' + await T('rpm'), +await T('kmh') > 45); ok('gear D', await T('gearOut') === 'D');
    await p.keyboard.up('ArrowUp'); await p.keyboard.down('ArrowDown'); await p.waitForTimeout(2500); await p.keyboard.up('ArrowDown');
    ok('braked ' + await T('kmh'), +await T('kmh') < 3); ok('no stall ' + await T('rpm'), num(await T('rpm')) > 800);
    await p.click('#snd'); ok('muted', await p.getAttribute('#snd', 'aria-pressed') === 'false');
    await p.click('#ign'); await p.waitForTimeout(1500); ok('off ' + await T('rpm'), num(await T('rpm')) < 200); ok('button', await T('ign') === '發動');
  },
  async edit(p, T, ok) {
    await p.click('#cfgOpen'); const dis = id => p.$eval('#' + id, e => e.disabled); ok('undo off', await dis('undo'));
    await p.click('#cylP'); await p.waitForTimeout(700); ok('5 cyl', await T('cylN') === '5'); ok('edited label', /已修改/.test(await T('carEng')));
    await p.click('#laySeg [data-v=V]'); await p.waitForTimeout(700); ok('V6', await T('cylN') === '6');
    await p.click('#undo'); await p.waitForTimeout(300); ok('undo to 5', await T('cylN') === '5');
    await p.click('#undo'); await p.waitForTimeout(300); ok('undo to 4', await T('cylN') === '4'); ok('undo off again', await dis('undo'));
    const b = await p.locator('#star g.pin').nth(0).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + 70, b.y + 80, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(600);
    ok('pin dragged', !(await dis('reset'))); await p.click('#reset'); await p.waitForTimeout(500); ok('reset', await dis('reset'));
    for (const t of ['spec', 'car', 'sound', 'misc']) { await p.click(`#cfgTabs [data-v=${t}]`); await p.waitForTimeout(150); await p.screenshot({ path: `u_cfg_${t}.png` }); }
    await p.click('#cfgTabs [data-v=car]'); await p.fill('#gear0', '3.5'); await p.press('#gear0', 'Enter'); await p.waitForTimeout(500);
    await p.click('#cfgTabs [data-v=misc]'); await p.selectOption('#unit', 'hp'); await p.click('#cfgClose'); await p.click('#nav [data-v=curve]'); await p.waitForTimeout(2500); ok('hp units', /hp/.test(await T('peaks')));
    await p.click('#keep'); await p.click('#cfgOpen'); await p.click('#cfgTabs [data-v=spec]'); await p.fill('#f-crn', '9'); await p.press('#f-crn', 'Enter'); await p.waitForTimeout(4500); await p.click('#cfgClose');
    ok('compare delta', /（[+−]/.test(await T('peaks'))); await p.screenshot({ path: 'u_compare.png' }); await p.reload(); await p.waitForTimeout(2500); ok('kept after reload', /已修改/.test(await T('carEng')));
  },
  async back(p, T, ok) {
    await p.click('#cfgOpen'); await p.waitForTimeout(200); ok('open', await p.isVisible('#cfg')); await p.goBack(); await p.waitForTimeout(300); ok('back closes settings', !(await p.isVisible('#cfg')));
    await p.click('#car'); await p.waitForTimeout(200); await p.goBack().catch(() => 0); await p.waitForTimeout(300); ok('back closes picker', !(await p.isVisible('#picker'))); ok('still here', (await p.title()) === 'Powerband');
    for (const v of ['load', 'curve', 'data']) {
      await p.click(`#nav [data-v=${v}]`);
      for (const b of await p.$$(`#v-${v} .seg.tabs button, #v-${v} .narrow button`)) {
        if (!await b.isVisible()) continue; await b.click(); await p.waitForTimeout(250); const n = await b.textContent(); await p.screenshot({ path: `u_${v}_${await b.getAttribute('data-v')}.png` });
        const o = await p.evaluate(v => { const e = document.querySelector(`#v-${v} .pane.on`); return e ? [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth] : [0, 0]; }, v); ok(`${v}/${n} pane overflow ${o}`, o[1] <= 0);
      }
    }
  }
};
const t0 = Date.now();
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'] });
  await Promise.all(Object.entries(J).filter(([n])=>!process.argv[3]||n===process.argv[3]).map(async ([n, f]) => {
    const ph = n === 'back', c = await b.newContext({ viewport: ph ? { width: 390, height: 664 } : { width: 1440, height: 900 }, hasTouch: ph, isMobile: ph }), p = await c.newPage();
    p.on('pageerror', e => console.log(n, 'ERR', e.message, (e.stack || '').split('\n')[1])); await p.goto(process.argv[2] || 'http://localhost:8123/', { waitUntil: 'domcontentloaded', timeout: 40000 }); console.log(n, 'loaded', Date.now() - t0); p.setDefaultTimeout(40000); await p.waitForTimeout(2500);
    const T = id => p.$eval('#' + id, e => e.textContent);
    try { await f(p, T, (m, v) => console.log(n, v ? 'ok  ' : 'FAIL', m)); } catch (e) { console.log(n, 'THROW', e.message.split('\n')[0]); await p.screenshot({ path: `u_fail_${n}.png` }); }
  }));
  await b.close();
})();
