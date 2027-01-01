/* node dev/log.mjs   does the log (src/diary/) have what is needed to find a fault afterwards? About a minute.
   A shader is broken on purpose, a vehicle is asked for with the line cut, and the page crashes. Opened once more, the file that 匯出日誌 gives has to tell all three. Then the plate with every figure, a mark with its sound, and that nothing of it is there when nothing is ticked.
   OUT=folder: also writes the exported files and two pictures there */
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), { chromium } = createRequire(import.meta.url)('playwright'), T0 = Date.now(), { OUT } = process.env;
const TYPE = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' }, bad = [], say = [];
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader'] });
const c = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, serviceWorkers: 'block', acceptDownloads: true });
/* Opened with #break, some of the first shaders hold nonsense */
await c.addInitScript(() => {
  sessionStorage.setItem('powerband-from', JSON.stringify({ car: 'mx5' }));
  let n = 0;
  const spoil = s => location.hash === '#break' && ++n > 40 && n < 44 ? s + '\nthis is no shader;' : s;
  const gl = WebGL2RenderingContext.prototype, source = gl.shaderSource;
  gl.shaderSource = function (x, s) { return source.call(this, x, spoil(s)); };
  if (window.GPUDevice) { const make = GPUDevice.prototype.createShaderModule; GPUDevice.prototype.createShaderModule = function (o) { return make.call(this, { ...o, code: spoil(o.code) }); }; }
});

const url = `http://127.0.0.1:${server.address().port}/`;
/* With the 3D picture off there is little to get ready on the start screen; it comes on afterwards, and then takes only what it needs */
async function open() {
  const p = await c.newPage();
  p.setDefaultTimeout(90000);
  await p.addInitScript(() => { if (!sessionStorage.getItem('flat')) { sessionStorage.setItem('flat', 1); localStorage.setItem('powerband', JSON.stringify({ v: 7, id: 'mx5', own: {}, opt: {}, gfx: 'off' })); } });
  await p.goto(url);
  for (let i = 0; ; i++) {
    if (await p.evaluate(() => { document.querySelector('#start.done:not(.go) .tap')?.click(); return !document.getElementById('start') && !document.getElementById('app')?.inert; })) break;
    if (i > 1200) throw Error('打不開');
    await p.waitForTimeout(150);
  }
  await p.evaluate(async () => { window.M = { ...await import('./src/state.js'), ...await import('./src/edit.js'), ...await import('./src/drive.js'), diary: await import('./src/io/diary.js') }; window.N = 0; M.on('drew', () => N++); document.querySelector('#f-gfx + .seg [data-v=save]').click(); document.querySelector('#nav [data-v=listen]').click(); });
  await upTo(p, '3D 畫面沒有出現', () => N > 5, 60000);
  return p;
}
const upTo = async (p, what, f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await p.evaluate(f)) return true; await p.waitForTimeout(100); } bad.push(what); return false; };
/* to: a place in the settings, as its line there has it (data-go) */
const page = (p, to) => p.evaluate(to => { if (document.getElementById('cfg').hidden) document.getElementById('cfgOpen').click(); document.querySelector(`#cfgBody [data-go="${to}"]`).click(); }, to);

/* what is in a .zip, by name */
function unzip(z) {
  const out = {};
  for (let end = z.lastIndexOf(Buffer.from([80, 75, 5, 6])), n = z.readUInt16LE(end + 10), o = z.readUInt32LE(end + 16); n--;) {
    const [how, packed, long] = [z.readUInt16LE(o + 10), z.readUInt32LE(o + 20), z.readUInt16LE(o + 28)], at = z.readUInt32LE(o + 42), name = z.toString('utf8', o + 46, o + 46 + long), from = at + 30 + z.readUInt16LE(at + 26) + z.readUInt16LE(at + 28), data = z.subarray(from, from + packed);
    out[name] = how ? zlib.inflateRawSync(data) : data;
    o += 46 + long + z.readUInt16LE(o + 30) + z.readUInt16LE(o + 32);
  }
  return out;
}
async function take(p) {
  await page(p, 'dev/log');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#logOut')]), data = fs.readFileSync(await d.path()), name = d.suggestedFilename();
  if (OUT) fs.writeFileSync(path.join(OUT, name), data);
  const files = name.endsWith('.zip') ? unzip(data) : { [name]: data }, key = Object.keys(files).find(k => k.endsWith('.txt'));
  return { files, text: files[key].toString() };
}

try {
  /* ---------- three things go wrong ----------
     all of it behind the start screen, which is where most of it happens, and saves the time to go in */
  let p = await c.newPage();
  await p.goto(url + '#break');
  const until = (what, f) => upTo(p, what, f, 40000);
  await until('車和著色器沒有準備到一半', async () => { const { S } = await import('./src/state.js'), d = await import('./src/io/diary.js'), [h] = d.sessions(); return !!S.preset && !!h && (await d.text(h)).map(b => new TextDecoder().decode(b)).join('').split('編譯著色器：好了').length > 2; });
  await p.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); });
  await c.setOffline(true);
  await p.evaluate(async () => (await import('./src/edit.js')).loadCar('ae86'));
  await p.waitForTimeout(2500);
  await c.setOffline(false);
  const cdp = await c.newCDPSession(p);
  cdp.send('Page.crash').catch(() => { });
  await p.waitForEvent('crash');

  p = await open();
  if (!await p.$eval('#meter', e => e.hidden)) bad.push('什麼都沒有打開，畫面上就有效能監視');
  await page(p, 'dev');
  if (await p.isVisible('#s-log')) bad.push('開發者選項沒開，就看得到下面的項目');
  await p.click('#f-on + .seg [data-v=true]');
  const first = await take(p), [, before = '', now = ''] = first.text.split('\n==========').map((t, i, l) => i && i < l.length - 1 ? t : i ? t : '');
  const has = (t, r, what) => { if (!r.test(t)) bad.push(`日誌裡沒有${what}`); };
  has(first.text, /版號：v\d/, '版號');
  has(before, /錯誤.*(shader|Shader|program|pipeline)/i, '弄壞的著色器');
  has(before, /錯誤.*讀模型：失敗.*ae86/, '沒有網路時讀不到的車');
  has(before, /斷了/, '網路斷線');
  has(before, /沒有正常結束/, '當掉的紀錄');
  has(before, /編譯著色器：好了/, '著色器花的時間');
  has(now, /警告.*上一次：沒有正常結束/, '上一次當掉的警告');
  if (/127\.0\.0\.1/.test(first.text)) bad.push('日誌裡有網址');
  say.push(`日誌 ${(first.text.length / 1024).toFixed(0)} KB`);

  /* ---------- the plate ---------- */
  await p.evaluate(() => { for (const e of document.querySelectorAll('#cfgBody [data-p="dev/watch"] input')) if (!e.checked) e.click(); });
  if (OUT) { await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/log-settings.png` }); }
  await p.evaluate(() => { document.getElementById('cfgClose').click(); M.useCam('out'); M.emit('ear'); M.startUp(); });
  await upTo(p, '引擎沒有發動', () => M.running() && !M.cranking() && M.S.snap.rpm > 300, 20000);
  await p.waitForTimeout(3000);
  const plate = await p.$$eval('#meter p', l => l.map(e => e.textContent));
  for (const k of ['FPS', '1% LOW', '0.1% LOW', 'FRAME', 'CPU', 'GPU', 'DRAW', 'TRI', 'JS', 'VRAM', 'RES', 'Q']) { const t = plate.find(t => t.startsWith(k)); if (!t || t === k || /^\w+0$/.test(t)) bad.push(`效能監視的 ${k} 寫著「${t}」`); }
  /* a line, not a block: a column may be painted from one picture's time to the next one's, but never down to the bottom */
  const [line, foot] = await p.$eval('#meter canvas', e => { const at = (y, h) => e.getContext('2d').getImageData(0, y, e.width, h).data.filter((v, i) => i % 4 === 3 && v === 255).length; return [e.hidden ? 0 : at(0, e.height), at(e.height - 1, 1)]; });
  if (line < 20 || foot) bad.push(`波形圖不是一條線（${line} 點，底部 ${foot} 點）`);
  const size = await p.$eval('#meter', e => { const q = e.getBoundingClientRect(); return [q.width, q.height].map(Math.round); });
  if (size[0] > 110 || size[1] > 185) bad.push(`效能監視全部打開時有 ${size.join('×')}，太大了`);
  if (await p.$$eval('#meter p', l => l.some(e => e.scrollWidth > e.clientWidth))) bad.push('效能監視有一行太長');
  /* of a thousand pictures ten are slow, one of them more so */
  const low = await p.evaluate(async () => { const q = (await import('./src/ui/dev/lows.js')).lows(), few = []; for (let i = 0; i < 1000; i++) { if (i === 99 || i === 100) few.push(q.of([.01])[0]); q.add(i % 100 === 5 ? i === 505 ? 100 : 45 : 10); } return [few[0], few[1], ...q.of([.01, .001])].map(x => x && Math.round(x * 10) / 10); });
  if (`${low}` !== ',22.2,19.8,10') bad.push(`Low 幀算錯了：${low}`);
  say.push(plate.join('｜'));
  if (OUT) await p.screenshot({ path: `${OUT}/log-plate.png` });

  /* ---------- a mark, with its sound ---------- */
  await p.evaluate(() => document.getElementById('f-deep').click());
  await p.waitForTimeout(3000);
  await p.evaluate(() => document.querySelector('#meter button').click());
  await p.waitForTimeout(1500);
  await upTo(p, '標記沒有做完', () => document.querySelector('#meter button').textContent === '標記', 15000);
  const { files } = await take(p), wav = Object.entries(files).find(([k]) => k.endsWith('.wav'))?.[1], info = Object.entries(files).find(([k]) => /標記.*json$/.test(k))?.[1];
  if (!wav || !info) bad.push(`標記以後，匯出的只有 ${Object.keys(files).join('、')}`);
  else {
    const q = JSON.parse(info), s = new Int16Array(wav.buffer.slice(wav.byteOffset + 44, wav.byteOffset + wav.length)), loud = Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length), rpm = q.每一列.indexOf('rpm');
    if (loud < 50) bad.push(`標記的錄音沒有聲音（${loud.toFixed(0)}）`);
    if (q.列.length < 30 || !(q.列.at(-1)[rpm] > 300)) bad.push(`標記的數值只有 ${q.列.length} 列，轉速 ${q.列.at(-1)?.[rpm]}`);
    if (!q.各部位的音量.值?.some(l => l[0] > 0)) bad.push('標記裡沒有各部位的音量');
    say.push(`錄音 ${(s.length / 2 / wav.readUInt32LE(24)).toFixed(1)} 秒`);
  }

  /* ---------- cleared, and all of it off ---------- */
  await p.click('#logClear');
  if (await p.evaluate(() => M.diary.total()) < 1000) bad.push('按一下「清除」就清掉了');
  await p.click('#logClear');
  await upTo(p, '日誌清不掉', () => M.diary.sessions().length === 1 && M.diary.total() < 2e5, 5000);
  await page(p, 'dev');
  await p.click('#f-on + .seg [data-v=false]');
  if (await p.isVisible('#meter')) bad.push('總開關關了，效能監視還在');

  /* ---------- closed in the ordinary way ----------
     what was said last is there, and the session does not count as crashed. Read from another page of the same address */
  await p.evaluate(async () => { (await import('./src/log.js')).log.note('測試', '最後一句'); });
  await p.close({ runBeforeUnload: true });
  const q = await c.newPage();
  await q.goto(url + 'data/cars.json');
  await q.waitForTimeout(500);
  const end = await q.evaluate(async () => { const d = await import('/src/io/diary.js'); await d.begin({}); const h = d.sessions().at(-2), t = await d.text(h); return { how: Object.values(JSON.parse(localStorage.getItem('powerband-log-open') || '{}')).join(), last: t.map(b => new TextDecoder().decode(b)).join('').includes('最後一句') }; });
  if (end.how !== 'closed' || !end.last) bad.push(`正常關掉以後：${end.how}，最後一句${end.last ? '在' : '不在'}`);
} catch (e) { bad.push(`${e.message.split('\n')[0]}（${e.stack.match(/log\.mjs:\d+:\d+/)?.[0] || ''}）`); }
console.log(bad.length ? bad.join('\n') : `日誌檢查通過：${say.join('，')}（${((Date.now() - T0) / 1e3).toFixed(0)} 秒）`);
await b.close();
server.close();
process.exit(bad.length ? 1 : 0);
