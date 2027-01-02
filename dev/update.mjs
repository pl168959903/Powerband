/* node dev/update.mjs [folder]   does an installed copy get the new version, without the user doing anything? Plays it through with a server of its own, whose version number it raises. About 30 seconds.
   folder: the version that is installed at first, as files (left out: this one). The 3D view is off: dev/start.mjs is for that */
import fs from 'fs'; import os from 'os'; import path from 'path';
import { PATIENCE, lasting } from './browser.mjs';
import { ROOT, serve } from './server.mjs';
const T0 = Date.now(), bad = [], old = process.argv[2] && path.resolve(process.argv[2]), number = d => fs.readFileSync(d + '/src/version.js', 'utf8').match(/VERSION = '([^']+)'/)[1];
let root = old || ROOT, version = number(root), broken = '', slow = 0, edition = 0; const hits = [];
const before = (q, r, u) => {
  hits.push(q.url);
  if (/^\/pics\//.test(u)) { const h = Buffer.from('{"list":[]}'), n = Buffer.alloc(4); n.writeUInt32LE(h.length); return r.writeHead(200).end(Buffer.concat([n, h])); }      // what versions before 1.33 ask for
  if (broken && u.endsWith(broken)) return r.writeHead(404).end();
};
/* the installed version may be in another folder, without the models and the lines */
const find = u => path.join(/^\/(m|lines)\//.test(u) ? ROOT : root, u.endsWith('/') ? u + 'index.html' : u);
const change = async (u, b) => {
  if (/\/(sw|version)\.js$/.test(u)) b = b.toString().replaceAll(number(root), version).replace(/DEV = [^;]+;/, 'DEV = false;').replace(/(\/\* note \*\/ )'[^']*'/, `$1'第一點；第二點'`);
  if (edition && u.endsWith('/made.js')) b = b.toString().replace(/( c125: \[\d+, ')/, '$1new');
  await new Promise(ok => setTimeout(ok, slow)); return b;
};
const site = await serve({ host: 'localhost', headers: { 'cache-control': 'max-age=600' }, before, find, change }), { url } = site, home = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-')), b = await lasting(home, { flat: true });
await b.addInitScript(() => { if (!localStorage.getItem('powerband')) localStorage.setItem('powerband', JSON.stringify({ v: 6, id: 'c125', gfx: 'off', cfg: null, opt: {} })); const seen = window.SEEN = JSON.parse(sessionStorage.getItem('SEEN') || '[]'), keep = () => sessionStorage.setItem('SEEN', JSON.stringify(seen)); seen.push('載入'); keep(); const way = JSON.parse(sessionStorage.getItem('WAY') || '[]'), mark = t => { if (way.at(-1)?.[1] !== t) { way.push([Date.now(), t]); sessionStorage.setItem('WAY', JSON.stringify(way)); } }; window.WAY = way; mark('載入'); let lastS = ''; setInterval(async () => { const r = await navigator.serviceWorker.getRegistration(), t = '[' + ['installing', 'waiting', 'active'].map(k => r?.[k]?.state || '-').join(' ') + ']'; if (t !== lastS) mark(lastS = t); }, 50); navigator.serviceWorker.addEventListener('controllerchange', () => mark('換手')); addEventListener('DOMContentLoaded', () => { const w = document.getElementById('start'); if (!w) return; let last = ''; const f = () => { if (!w.isConnected) return; const q = s => w.querySelector(s)?.textContent, s = [q('.ver'), q('.pct'), q('.what'), q('.count'), q('.say'), w.querySelector('.news').hidden ? '' : '更新內容'].join(' | '); if (s !== last) { seen.push(last = s); keep(); } mark(q('.what')); requestAnimationFrame(f); }; f(); }); });
const state = p => p.evaluate(() => document.querySelector('#start.done:not(.go) .tap')?.click() || ({ v: document.querySelector('#app .ver')?.textContent.split(' ')[0],      /* what follows says that it is a trial */
  in: !document.getElementById('start') && !document.getElementById('app').inert, sw: !!navigator.serviceWorker.controller, button: !document.getElementById('newVer').hidden })).catch(() => ({}));
const until = async (what, f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms * PATIENCE) { if (await f()) return true; await new Promise(ok => setTimeout(ok, 60)); } bad.push(what); return false; };
async function open() { const p = await b.newPage(); p.on('pageerror', e => bad.push('程式錯誤 ' + e.message)); await p.goto(url).catch(() => { }); return p; }
/* when it does not get there: what the start screen said, when, and where the new version is by then */
const story = p => p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(), name = w => w ? w.state : '-'; return `經過 ${WAY.map(([t, x]) => ((t - WAY[0][0]) / 1e3).toFixed(1) + ' ' + x).slice(0, 40).join(' ▸ ')}；現在 ${document.querySelector('#app .ver')?.textContent}，安裝中 ${name(r?.installing)}、等待中 ${name(r?.waiting)}、使用中 ${name(r?.active)}，更新按鈕${document.getElementById('newVer').hidden ? '沒有出現' : '出現了'}`; }).catch(e => e.message.split('\n')[0]);
const reach = async (p, what, v, ms) => { const ok = await until(`${what}：沒有進到 v${v}`, async () => { const s = await state(p); return s.v === 'v' + v && s.in; }, ms); if (!ok) bad.push('　' + await story(p)); return ok; }, seen = p => p.evaluate(() => SEEN), loads = l => l.filter(x => x === '載入').length;
/* installed, and opened once before */
{ const p = await open(); await reach(p, '第一次開', version); await until('第一次開之後，檔案沒有存到裝置上', async () => (await state(p)).sw); await p.close(); }
/* a new version is out: opening the app is enough */
const steps = []; root = ROOT; const base = number(ROOT).split('.').map(Number), next = () => { base[2]++; return base.join('.'); };
if (old) { version = number(ROOT); const p = await open(); await reach(p, `從 v${number(old)} 更新`, version, 20000); steps.push(`從 v${number(old)} 換到 v${version}`); await p.close(); }
{ version = next(); slow = 40; const p = await open(); if (await reach(p, '有新版時打開', version)) { const l = await seen(p); if (loads(l) !== 2) bad.push(`有新版時打開：頁面載入了 ${loads(l)} 次，應該是 2 次`); if (!l.some(x => /下載新版 v[\d.]+ \| \d+／\d+ 個檔/.test(x))) bad.push('更新時沒有顯示下載進度'); if (!l.some(x => /更新內容/.test(x))) bad.push('更新時沒有顯示更新內容'); const n = l.filter(x => x !== '載入').map(x => +x.split(' | ')[1].replace('%', '')); if (n.some((x, i) => i && x < n[i - 1])) bad.push('總進度往回走：' + n.join(' ')); if (process.env.LOG) console.log(l.join('\n')); steps.push('打開就換成新版'); } slow = 0; await p.close(); }
/* one file cannot be read: the start goes on with what is there, and says so */
{ const have = version; version = next(); broken = 'dome.js'; const p = await open(); if (await reach(p, '新版有一個檔讀不到', have)) { if (!(await seen(p)).some(x => /這次沒有更新完成/.test(x))) bad.push('更新失敗時沒有說明'); steps.push('更新失敗時照樣能用'); } broken = ''; await p.close(); }
{ const p = await open(); await reach(p, '修好之後再開', version); await p.close(); }
/* no network */
{ await b.setOffline(true); const t = Date.now(), p = await open(); if (await reach(p, '沒有網路時', version)) steps.push(`沒有網路時 ${((Date.now() - t) / 1e3).toFixed(1)} 秒進入`); await b.setOffline(false); await p.close(); }
/* it comes out while the app is open: taken when the app comes back to the front, but not while an engine runs */
{ const p = await open(); await reach(p, '再開一次', version); const back = () => p.evaluate(() => { for (const h of [true, false]) { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); } }); version = next(); await p.click('body', { position: { x: 5, y: 300 } }); await back(); if (await reach(p, '從背景回來，引擎沒開', version)) steps.push('從背景回來就換'); const have = version; await p.evaluate(async () => { (await import('./src/state.js')).S.ctl.ign = 1; }); version = next(); await back(); if (await until('引擎開著時從背景回來：沒有出現更新按鈕', async () => (await state(p)).button)) { if ((await state(p)).v !== 'v' + have) bad.push('引擎開著時就換了版本'); await p.click('#newVer'); if (await reach(p, '按更新按鈕', version)) steps.push('引擎開著時改用按鈕'); } await p.close(); }
/* models: kept, and fetched again only when that one has changed */
{ const p = await open(); await reach(p, '讀模型之前', version); const get = id => p.evaluate(async id => { const { modelUrl } = await import('./src/io/models.js'); return (await fetch(modelUrl(id))).status; }, id), asked = id => hits.filter(h => h.startsWith(`/m/${id}.bin`)).length, wait = () => p.waitForTimeout(200); for (const id of ['c125', 'mx5']) { await get(id); await wait(); await get(id); if (asked(id) !== 1) bad.push(`${id} 的模型下載了 ${asked(id)} 次`); } await p.close();
  edition = 99; version = next(); const q = await open(); await reach(q, '換了一台車的模型', version); const again = id => q.evaluate(async id => { const { modelUrl } = await import('./src/io/models.js'); return (await fetch(modelUrl(id))).status; }, id); for (const id of ['c125', 'mx5']) await again(id); await q.waitForTimeout(300); if (asked('c125') !== 2) bad.push('改過的模型沒有重新下載'); if (asked('mx5') !== 1) bad.push('沒改的模型也重新下載了'); const n = await q.evaluate(async () => { let n = 0; for (const k of await caches.keys()) n += (await (await caches.open(k)).keys()).filter(r => r.url.includes('/m/c125')).length; return n; }); if (n !== 1) bad.push(`c125 的模型在裝置上有 ${n} 份`); steps.push('只重新下載改過的車'); await q.close(); }
await b.close(); site.close(); fs.rmSync(home, { recursive: true, force: true });
console.log(bad.length ? `更新有 ${bad.length} 個問題\n` + [...new Set(bad)].join('\n') : `更新檢查通過：${steps.join('、')}（${((Date.now() - T0) / 1e3).toFixed(0)} 秒）`); process.exit(bad.length ? 1 : 0);
