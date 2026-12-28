/* node dev/page.mjs [vehicle …]   opens the page in a browser, on a desktop and on a phone, uses it briefly and names what does not work. A release runs this with the vehicles that changed.
   The 3D view is drawn without a graphics card here, seconds per picture, so it is off while the controls are tried and comes on once at the end. The models are read by the page's own program.
   Two pictures to look at are written to the folder named by OUT (left out: none) */
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), { chromium, devices } = createRequire(import.meta.url)('playwright'), ids = process.argv.slice(2), bad = [];
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png' }, version = fs.readFileSync(ROOT + '/src/version.js', 'utf8').match(/VERSION = '([^']+)'/)[1];
const cars = JSON.parse(fs.readFileSync(ROOT + '/data/cars.json')).cars, server = http.createServer((q, r) => { const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }).end(fs.readFileSync(f)); });
await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${server.address().port}/`, b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'] });
const num = s => +s.replace(/[^\d.]/g, ''), wait = async (p, what, f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return; await p.waitForTimeout(150); } throw new Error(what); };
async function visit(where, view, pick) {
  const p = await (await b.newContext(view)).newPage(), T = id => p.$eval('#' + id, e => e.textContent), at = m => bad.push(`${where}：${m}`), gfx = v => p.evaluate(v => { const e = document.getElementById('gfx'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v); p.setDefaultTimeout(20000);
  p.on('pageerror', e => at('程式錯誤 ' + e.message)); p.on('console', m => { if (m.type() === 'error') at('錯誤訊息 ' + m.text().slice(0, 160)); }); p.on('response', r => { if (r.status() >= 400) at(`讀不到 ${r.url().replace(url, '')}`); });
  try {
    await p.goto(url); await gfx('off'); await wait(p, '版號沒有出現', async () => (await p.$eval('.ver', e => e.textContent)) === 'v' + version);
    await p.click('#ign'); await wait(p, '發動後沒有轉速', async () => num(await T('rpm')) > 400); await p.waitForTimeout(1500);
    const idle = num(await T('rpm')); await p.keyboard.down('ArrowUp'); await wait(p, `踩油門轉速沒有上升（怠速 ${idle}）`, async () => num(await T('rpm')) > 1.3 * idle); await p.keyboard.up('ArrowUp');
    for (const v of ['listen', 'load', 'curve', 'data', 'engine']) { await p.click(`#nav [data-v=${v}]`); await p.waitForTimeout(250); if (!await p.isVisible('#v-' + v)) at(`分頁 ${v} 打不開`); const o = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight); if (o > 1) at(`分頁 ${v} 超出畫面 ${o} 像素`); }
    for (const id of pick) { const c = cars.find(x => x.id === id); await p.click('#car'); await p.click(`#kindSeg [data-v=${c.kind}]`); await p.click(`#pickList [data-id=${id}]`); await wait(p, `${id} 沒有轉速`, async () => num(await T('rpm')) > .5 * c.cfg.idle);
      const m = await p.evaluate(async id => { try { const V = await import('./src/view3d/veh.js'), { modelUrl } = await import('./src/io/models.js'), h = await V.load(modelUrl(id)), v = V.make(h, h.look || {}); let n = 0; v.root.traverse(o => { if (o.geometry) n += (o.geometry.index || o.geometry.attributes.position).count / 3; }); return n > 1000 ? '' : `只有 ${n} 面`; } catch (e) { return e.message; } }, id); if (m) at(`${id} 的模型讀不進來：${m}`); }
    await p.click('#cfgOpen'); if (!await p.isVisible('#cfg')) at('設定打不開'); await p.click('#cfgClose');
    await gfx('save'); await p.evaluate(() => document.querySelector('#nav [data-v=listen]').click()); await wait(p, '3D 畫面沒有出現', () => p.evaluate(() => document.getElementById('app').classList.contains('scene') && document.getElementById('sceneMsg').hidden), 40000);
    if (process.env.OUT) await p.screenshot({ path: `${process.env.OUT}/${where}.jpg`, quality: 80, type: 'jpeg', timeout: 40000 });
  } catch (e) { at(e.message.split('\n')[0]); }
}
const pick = ids.length ? ids : [cars[0], cars.find(c => c.kind === 'car')].map(c => c.id), half = pick.length + 1 >> 1;
await Promise.all([visit('電腦', { viewport: { width: 1024, height: 640 } }, pick.slice(0, half)), visit('手機', { ...devices['Pixel 7'], deviceScaleFactor: 1 }, pick.slice(half))]); await b.close(); server.close();
console.log(bad.length ? [...new Set(bad)].slice(0, 20).join('\n') : `網頁測試通過：v${version}，電腦和手機都能發動、催油門、換頁、換車（${pick.join('、')}）`); process.exit(bad.length ? 1 : 0);
