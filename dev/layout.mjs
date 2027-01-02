/* node dev/layout.mjs [screen …]   does everything fit? Opens every page, every menu and every page of the settings on six sizes of screen, and looks whether something is cut off, hidden, or too small for a finger. About a minute */
import { ALL, VIEWS, choose, go, look, stays, tour } from './visit.mjs';
/* the settings: the front page, every page it leads to and every one that those lead to, each with room for what is in it; and the way back from there */
const place = p => p.$eval('#cfgBody > .on', e => e.dataset.p),
  leads = (p, of) => p.$$eval(`#cfgBody > [data-p="${of}"] [data-go]`, l => l.filter(e => e.checkVisibility()).map(e => e.dataset.go));
async function settings(p, at) {
  await p.click('#cfgOpen');
  if (!(await p.isVisible('#cfg'))) return at('設定打不開');
  await roomy(p, at, '第一頁');
  const tabs = await leads(p, '');
  if (tabs.length < 6) at(`設定的第一頁只有 ${tabs.length} 項`);
  for (const tab of tabs) {
    await p.click(`#cfgBody [data-go="${tab}"]`);
    await roomy(p, at, tab);
    for (const to of await leads(p, tab)) {
      await p.click(`#cfgBody [data-go="${to}"]`);
      await roomy(p, at, to);
      await p.click('#cfgBack');
      if ((await place(p)) !== tab) at(`從設定的 ${to} 返回，到了「${await place(p)}」`);
    }
    await p.click('#cfgBack');
    if ((await place(p)) !== '') at(`從設定的 ${tab} 返回，到了「${await place(p)}」`);
  }
  /* the back button of a phone: one page at a time, then out */
  if (await p.evaluate(() => innerWidth < 900 || innerHeight < 501)) {
    await p.click('#cfgBody [data-go="about"]');
    await p.click('#cfgBody [data-go="about/use"]');
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await p.waitForTimeout(80);
      await p.evaluate(() => history.back());
      await p.waitForTimeout(450);
      seen.push((await p.isVisible('#cfg')) ? await place(p) : 'x');
    }
    if (seen.join() !== 'about,,x') at(`在設定裡按三次返回鍵，依序到了「${seen}」`);
    await p.click('#cfgOpen');
  }
  await effects(p, at);
  await p.click('#cfgClose');
  if (await stays(p, '#cfg')) at('設定關不掉');
}
async function roomy(p, at, name) {
  await p.waitForFunction(() => !document.querySelector('#cfgBody > .on').getAnimations().length);
  for (const m of await p.evaluate(() => {
    const out = [],
      box = document.getElementById('cfgBody'),
      r0 = box.getBoundingClientRect(),
      touch = matchMedia('(pointer: coarse)').matches,
      seen = q => [...document.querySelectorAll(q)].filter(e => e.checkVisibility({ visibilityProperty: true }));
    if (r0.bottom > innerHeight || r0.height < 150) out.push(`內容只有 ${Math.round(r0.height)} 高`);
    const on = box.querySelector(':scope > .on');
    if (on.offsetHeight < 40 || !document.getElementById('cfgName').textContent) out.push('是空的，或沒有標題');
    for (const e of seen('#cfg button, #cfg input, #cfg .row > *, #cfg .lead b')) {
      const r = e.getBoundingClientRect(),
        n = '#' + (e.id || e.closest('[id]').id) + ' ' + e.textContent.trim().slice(0, 12);
      if ((r.left < r0.left - 1 && r.right <= r0.right) || r.right > innerWidth - 5) out.push(`${n} 超出左右邊`);
      if (touch && e.matches('button, input') && r.height < 43.5 && !e.closest('.tick'))
        out.push(`${n} 只有 ${Math.round(r.height)} 像素高`);
      if (e.matches('.seg') && e.scrollWidth > e.clientWidth + 1) out.push(`${n} 的選項放不下`);
    }
    return out;
  }))
    at(`設定的 ${name}：${m}`);
}
/* 自訂: a line for each effect of the table, with room for it; a choice is kept and counted, and one button takes all of them back. It only is there with the 3D view: that is said to be on, on a page that has none, so that nothing is drawn */
async function effects(p, at) {
  const S = f => p.evaluate(`import('./src/state.js').then(({ S, emit }) => (${f})(S, emit))`),
    press = (id, v) => p.evaluate(([id, v]) => document.querySelector(`#f-${id} + .seg [data-v="${v}"]`).click(), [id, v]),
    was = await S('S => S.view');
  await S("(S, emit) => { S.view = 'data'; S.gfx = 'auto'; emit('look'); }");
  await p.click('#cfgBody [data-go="look"]');
  if (await p.isVisible('#s-fx-photo')) at('沒有選自訂畫質，就看得到各項效果');
  await p.evaluate(() => document.querySelector('#f-own + .seg button').click());
  await roomy(p, at, 'look，自訂畫質');
  const groups = (await leads(p, 'look')).filter(q => q.includes('/fx-'));
  if (groups.length !== 7) at(`自訂畫質有 ${groups.length} 大類，應該有 7`);
  for (const to of groups) {
    await p.click(`#cfgBody [data-go="${to}"]`);
    await roomy(p, at, to);
    await p.click('#cfgBack');
  }
  for (const m of await p.evaluate(async () => {
    const { OPTIONS, choices } = await import('./src/view3d/render/options.js');
    return Object.keys(OPTIONS).filter(
      k => !OPTIONS[k].apart && document.querySelector(`#f-${k} + .seg`)?.querySelectorAll('button').length !== choices(k).length + 1
    );
  }))
    at(`自訂裡沒有 ${m}，或選項的數目不對`);
  await press('focus', 'off');
  await press('edges', 'low');
  const fx = await S('S => JSON.stringify(S.look.fx)'),
    said = await p.$eval('#s-fx-photo small', e => e.textContent);
  if (fx !== '{"focus":"off","edges":"low"}' || !/1/.test(said)) at(`自訂了兩項，記下來的是 ${fx}，標題寫著「${said}」`);
  await p.click('#fxBack');
  const left = await S('S => JSON.stringify(S.look.fx)');
  if (left !== '{}' || (await p.isVisible('#fxBack'))) at(`全部還原成預設之後，還留著 ${left}`);
  await p.evaluate(() => document.querySelector('#f-own + .seg button:last-child').click());
  await S(`(S, emit) => { S.gfx = 'off'; S.view = '${was}'; emit('look'); emit('gfx'); }`);
}
/* every page and every menu, on a screen of this size */
async function fits(p, at) {
  for (const v of VIEWS) {
    await go(p, v);
    await p.waitForTimeout(120);
    if (!(await p.isVisible('#v-' + v))) at(`頁面 ${v} 打不開`);
    for (const m of await look(p)) at(`頁面 ${v}：${m}`);
  }
  await go(p, 'listen');
  if ((await p.$eval('#o-listen-view [data-v=moves]', e => e.getAttribute('aria-pressed'))) !== 'true')
    await choose(p, '#b-listen-view', '#o-listen-view [data-v=moves]');
  for (const [b, id] of [
    ['#b-listen-view', 'p-listen-view'],
    ['#b-moves-shot', 'p-moves-shot'],
    ['#b-listen-place', 'p-listen-place'],
    ['#b-listen-set', 'p-listen-set'],
    ['#gearBtn', 'p-drive'],
    ['#pageBtn', 'p-page']
  ]) {
    if (!(await p.isVisible(b))) continue;
    await p.click(b);
    if (!(await p.isVisible('#' + id))) at(`${b} 沒有打開選單`);
    await p.waitForTimeout(300);
    await p.waitForFunction(id => !document.getElementById(id).getAnimations().length, id);
    for (const m of await look(p)) at(`選單 ${id}：${m}`);
    await p.click('#brk');
    if (!(await p.isVisible('#' + id))) at(`按踏板那一區，選單 ${id} 就關了`);
    await p.click(b);
    if (await stays(p, '#' + id)) at(`再按一次 ${b}，選單沒有關上`);
    await p.click(b);
    await p.waitForTimeout(300);
    const [x, y] = await p.evaluate(() => {
      const r = [...document.querySelectorAll('.ver')].find(e => e.checkVisibility()).getBoundingClientRect();
      return [r.x + 4, r.y + r.height / 2];
    });
    await p.mouse.click(x, y);
    if (await stays(p, '#' + id)) at(`按別的地方，選單 ${id} 沒有關上`);
  }
}
const only = process.argv.slice(2);
await tour(
  '版面',
  async ({ p, at }) => {
    await fits(p, at);
    await settings(p, at);
  },
  { screens: only.length ? only : ALL, said: '每一頁、每個選單、每項設定都放得下' }
);
