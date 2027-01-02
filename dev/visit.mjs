/* What the tests of the page have in common: they open it in a browser, on a desktop and on a phone, and use it as a person would. Each of them tries one thing: layout (does it fit), views (pages, views, places), drive (throttle, gears), pick (vehicles), tune (numbers of the engine), scene (the 3D view).
     await tour('name', async ({ p, at, … }) => { … }, { screens, said, drawn })
   opens the page on each of these screens, side by side, with the 3D view off and always the same vehicle, hands it over, and ends the program with what at('…') named. */
import fs from 'fs';
import { PATIENCE, browser, device } from './browser.mjs';
import { ROOT, serve } from './server.mjs';
const version = fs.readFileSync(ROOT + '/src/version.js', 'utf8').match(/VERSION = '([^']+)'/)[1];
export const cars = JSON.parse(fs.readFileSync(ROOT + '/data/cars.json')).cars;
/* always the same vehicle: some settings depend on it */
const STAND = cars.find(c => c.kind === 'car' && !c.cfg.cvt && c.cfg.idle > 600).id;
const phone = (width, height) => ({ ...device('Pixel 7'), deviceScaleFactor: 1, viewport: { width, height } }),
  desk = (width, height) => ({ viewport: { width, height } });
const SCREENS = {
  電腦: () => desk(1024, 640),
  手機: () => phone(412, 839),
  小手機: () => phone(360, 640),
  手機橫放: () => phone(844, 390),
  大螢幕: () => desk(1440, 900),
  小視窗: () => desk(900, 560)
};
export const ALL = Object.keys(SCREENS);
export const num = s => +s.replace(/[^\d.]/g, '');
export const wait = async (p, what, f, ms = 15000) => {
  const t = Date.now();
  while (Date.now() - t < ms * PATIENCE) {
    if (await f()) return;
    await p.waitForTimeout(150);
  }
  throw new Error(what);
};
/* what is wrong with what is on the screen: too big, too small for a finger, or hidden by something else. An open menu may stand in front of other buttons, but not of its own */
export const look = p =>
  p.evaluate(() => {
    const q = [...document.querySelectorAll('button, input[type=range], select')].filter(
        e => e.checkVisibility({ visibilityProperty: true }) && !e.closest('#cfg, #picker')
      ),
      name = e => '#' + (e.id || (e.closest('[id]') || document.body).id + ' ' + (e.textContent || e.className).trim()),
      out = [],
      more = document.documentElement.scrollHeight - innerHeight;
    if (more > 1 || document.documentElement.scrollWidth > innerWidth + 1) out.push(`超出畫面 ${more} 像素`);
    for (const e of document.querySelectorAll('.pop')) {
      const r = e.getBoundingClientRect();
      if (
        e.checkVisibility({ visibilityProperty: true }) &&
        r.width &&
        (r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
      )
        out.push(`選單 ${name(e)} 有一部分在畫面外`);
    }
    for (const e of q) {
      const r = e.getBoundingClientRect(),
        row = e.closest('.thumbs, .scroll, .panes, .sets'),
        x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      if (row && (r.x < 0 || r.right > innerWidth || y > innerHeight)) continue;
      if (row?.matches('.thumbs')) {
        const s = row.getBoundingClientRect();
        if (x < s.left || x > s.right) {
          if (row.scrollWidth <= row.clientWidth) out.push(`${name(e)} 看不到也滑不到`);
          continue;
        }
      }
      if (row?.matches('.sets')) {
        const s = row.getBoundingClientRect();
        if (r.bottom > s.bottom || r.top < s.top) {
          row.scrollTop = e.offsetTop;
          if (row.scrollHeight <= row.clientHeight) out.push(`${name(e)} 看不到也捲不到`);
          row.scrollTop = 0;
          continue;
        }
      }
      if (r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${name(e)} 有一部分在畫面外`);
      if (matchMedia('(pointer: coarse)').matches && !e.closest('.panes, #nav') && r.height < 43.5)
        out.push(`${name(e)} 只有 ${Math.round(r.height)} 像素高`);
      const top = document.elementFromPoint(x, y);
      if (
        !e.disabled &&
        top &&
        !e.contains(top) &&
        !top.contains(e) &&
        !(top.closest('.pop') && e.getAttribute('aria-expanded') !== 'true')
      )
        out.push(`${name(e)} 被 ${name(top)} 蓋住`);
    }
    for (const e of document.querySelectorAll('#rev, #rev .nums > *, #carName, #nav button, #ign, #gearBtn, #pageBtn, #b-listen-view'))
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && e.id !== 'carName') out.push(`${name(e)} 的字放不下`);
    for (const e of document.querySelectorAll('.kit > .glass'))
      if (e.checkVisibility() && ![...e.children].some(c => c.checkVisibility() && c.getBoundingClientRect().width > 8))
        out.push(`${name(e)} 上面什麼都沒有`);
    for (const k of document.querySelectorAll('.kit')) {
      const l = [...k.querySelectorAll('.glass, .acts button')].filter(e => e.checkVisibility()).map(e => [e, e.getBoundingClientRect()]);
      l.forEach(([e, r], i) => {
        if (r.right > k.getBoundingClientRect().right + 1) out.push(`${name(e)} 超出那一排`);
        if (i && r.left < l[i - 1][1].right + 3) out.push(`${name(e)} 和旁邊的按鈕黏在一起`);
      });
    }
    const n = [...document.querySelectorAll('.nums > *')].map(e => {
      const r = document.createRange();
      r.selectNodeContents(e);
      return r.getBoundingClientRect();
    });
    for (let i = 1; i < n.length; i++) if (n[i].left < n[i - 1].right + 2) out.push('轉速、檔位、時速疊在一起');
    return out;
  });
export const VIEWS = ['listen', 'engine', 'load', 'curve', 'data'];
/* a menu goes away with a movement: is it still there after a while? (Without a graphics card there may be no picture for seconds) */
export const stays = (p, q) =>
  p.waitForSelector(q, { state: 'hidden', timeout: 15000 }).then(
    () => false,
    () => true
  );
export const go = async (p, v) => {
  const menu = await p.isVisible('#pageBtn');
  if (menu) await p.click('#pageBtn');
  await p.click(`#nav [data-v=${v}]`);
  if (menu && (await stays(p, '#p-page'))) throw Error('選了頁面，選單沒有關上');
};
/* one choice in a menu. One with pictures closes by itself */
export const choose = async (p, b, q) => {
  await p.click(b);
  await p.click(q);
  if ((await p.$eval(b, e => e.getAttribute('aria-expanded'))) === 'true') await p.click(b);
  if (await stays(p, '#' + (await p.getAttribute(b, 'aria-controls')))) throw Error(`再按一次 ${b}，選單沒有關上`);
};
async function visit(where, todo, drawn, b, url, bad) {
  const view = SCREENS[where](),
    c = await b.newContext(view);
  /* the 3D view is off from the start: where there is no graphics card it takes a minute to get it ready, just to switch it off. drawn: it is switched off while it gets ready, as a user may do */
  await c.addInitScript(
    ([car, drawn]) => {
      if (!sessionStorage.getItem('powerband-from')) sessionStorage.setItem('powerband-from', JSON.stringify({ car }));
      if (!drawn && !localStorage.getItem('powerband'))
        localStorage.setItem('powerband', JSON.stringify({ v: 6, id: car, gfx: 'off', cfg: null, opt: {} }));
    },
    [STAND, drawn]
  );
  const p = await c.newPage(),
    T = id => p.$eval('#' + id, e => e.textContent),
    at = m => bad.push(`${where}：${m}`),
    gfx = v => p.evaluate(v => document.querySelector(`#f-gfx + .seg [data-v=${v}]`).click(), v),
    rpm = async () => num(await T('rpm'));
  p.setDefaultTimeout(20000 * PATIENCE);
  p.on('pageerror', e => at('程式錯誤 ' + e.message));
  p.on('console', m => {
    if (m.type() === 'error') at('錯誤訊息 ' + m.text().slice(0, 1500));
  });
  p.on('response', r => {
    if (r.status() >= 400) at(`讀不到 ${r.url().replace(url, '')}`);
  });
  /* the program stands, though the start screen may still be there; inside: that has gone too, after a tap. The tap brings whatever vehicle was shown then, so the usual one is taken after that */
  const ready = why => wait(p, why, async () => (await p.$eval('.ver', e => e.textContent)).split(' ')[0] === 'v' + version),
    inside = (why, ms) =>
      wait(
        p,
        why,
        () =>
          p.evaluate(() => {
            document.querySelector('#start.done:not(.go) .tap')?.click();
            return (
              !document.getElementById('start') &&
              !document.getElementById('app').inert &&
              !/arriv/.test(document.getElementById('app').className)
            );
          }),
        ms
      ).then(() =>
        p.evaluate(async car => {
          const { S } = await import('./src/state.js');
          if (S.preset.id !== car) (await import('./src/edit.js')).loadCar(car);
        }, STAND)
      );
  try {
    await p.goto(url);
    await ready('版號沒有出現');
    if (drawn) await gfx('off');
    await inside('關掉 3D 後，載入畫面沒有離開', 45000);
    await wait(p, '曲線沒有算好', () => p.evaluate(async () => (await import('./src/state.js')).S.curve.length > 0));
    await todo({ p, at, T, gfx, rpm, ready, inside, where, touch: !!view.isMobile });
  } catch (e) {
    at(
      `${e.message.split('\n')[0]}（${[...e.stack.matchAll(/\/dev\/(\w+\.mjs:\d+)/g)].map(m => m[1]).find(f => !f.startsWith('visit')) || '打開網頁時'}）`
    );
  }
}
export async function tour(name, todo, { screens = ['電腦', '手機'], said = '', drawn = false } = {}) {
  const bad = [],
    site = await serve(),
    b = await browser({ sound: true, flat: !drawn });
  await Promise.all(screens.map(s => visit(s, todo, drawn, b, site.url, bad)));
  await b.close();
  site.close();
  console.log(bad.length ? [...new Set(bad)].slice(0, 20).join('\n') : `${name}：通過${said && `，${said}`}（${screens.join('、')}）`);
  process.exit(bad.length ? 1 : 0);
}
