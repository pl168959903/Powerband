/* node dev/sums.mjs   does the private page notice a file of an older version that the browser has kept, and take the right one by itself (src/io/sums.js)? With a server of its own that lets everything be kept for an hour, and the page in a frame, as on the private page. The 3D view is off. About 30 seconds */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PATIENCE, browser } from './browser.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'),
  TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png' },
  bad = [],
  is = (ok, what) => { console.log(`${ok ? '對' : '錯'}　${what}`); if (!ok) bad.push(what); };
/* old: { file: what it was before }, served instead */
let old = {};
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/frame') return r.writeHead(200, { 'content-type': 'text/html' }).end('<iframe src="/index.html" style="width:380px;height:700px;border:0"></iframe>');
  const f = u.slice(1), at = path.join(ROOT, path.normalize(u));
  if (!fs.existsSync(at) || fs.statSync(at).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'max-age=3600' }).end(old[f] ?? fs.readFileSync(at));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const home = `http://127.0.0.1:${server.address().port}/`, b = await browser(), now = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), list = JSON.parse(now('data/sums.json'));
const VERSION = now('src/version.js').replace(/NAME = `v/, 'NAME = `OLD v'), SUN = now('src/view3d/render/bounce/row.js') + '\n/* old */', PAGE = now('index.html').replace(/(name="edition" content=")[^"]*/, '$1before');

/* opens the page until it lets one in. Gives what it says about the files, the version it runs as, and how often it was loaded */
async function open(c) {
  const p = await c.newPage(); let loads = 0;
  p.on('framenavigated', f => { if (f.url().endsWith('/index.html')) loads++; });
  await p.goto(home + 'frame');
  for (let t = Date.now(); ;) {
    const q = await p.frames()[1]?.evaluate(() => ({ done: !!document.querySelector('#start.done'), text: document.querySelector('#start .say')?.textContent, as: document.querySelector('#start .ver')?.textContent })).catch(() => null);
    if (q?.done || Date.now() - t > 6e4 * PATIENCE) { await p.close(); return { ...q, loads }; }
    await new Promise(ok => setTimeout(ok, 200));
  }
}
async function visitor() {
  const c = await b.newContext({ serviceWorkers: 'block' });
  await c.addInitScript(() => localStorage.setItem('powerband', JSON.stringify({ v: 7, own: {}, opt: {}, gfx: 'off' })));
  return c;
}
const right = q => q.text?.includes('全部正確'), all = Object.keys(list.files).length;

{ const c = await visitor(), q = await open(c); is(right(q) && q.text.includes(`${all} 個`) && q.loads === 1, `都是新的：${q.text}（開了 ${q.loads} 次）`); await c.close(); }
for (const [what, was] of [['舊的程式檔', { 'src/version.js': VERSION, 'src/view3d/render/bounce/row.js': SUN }], ['舊的網頁', { 'index.html': PAGE }]]) {
  const c = await visitor();
  old = was;
  const first = await open(c);
  is(!right(first) && Object.keys(was).every(f => first.text.includes(f)) && first.loads <= 2, `${what}，伺服器也還是舊的，不會一直重開：${first.text}（開了 ${first.loads} 次）`);
  old = {};
  const s = await open(c);
  is(right(s) && s.loads === 2 && !s.as.includes('OLD'), `${what}留在瀏覽器裡，伺服器已經是新的：${s.text}，執行的是 ${s.as}（開了 ${s.loads} 次）`);
  await c.close();
}
await b.close();
server.close();
console.log(bad.length ? `${bad.length} 項不對` : '核對檔案：通過');
process.exit(bad.length ? 1 : 0);
