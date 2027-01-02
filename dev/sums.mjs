/* node dev/sums.mjs   does the private page notice a file of an older version that the browser has kept, and take the right one by itself (src/io/sums.js)? The page stands in a frame, as on the private page. The 3D view is off. About 30 seconds */
import fs from 'fs';
import { PATIENCE, browser } from './browser.mjs';
import { ROOT, serve } from './server.mjs';

const bad = [],
  said = [],
  is = (ok, what) => {
    said.push(`${ok ? '對' : '錯'}　${what}`);
    if (!ok) bad.push(what);
  };
const now = f => fs.readFileSync(`${ROOT}/${f}`, 'utf8'),
  all = Object.keys(JSON.parse(now('data/sums.json')).files).length;
const VERSION = now('src/version.js').replace(/NAME = `v/, 'NAME = `OLD v'),
  SUN = now('src/view3d/render/bounce/row.js') + '\n/* old */',
  PAGE = now('index.html').replace(/(name="edition" content=")[^"]*/, '$1before');
const b = await browser({ flat: true });

/* opens the page until it lets one in. Gives what it says about the files, the version it runs as, and how often it was loaded */
async function open(c, home) {
  const p = await c.newPage();
  let loads = 0;
  p.on('framenavigated', f => {
    if (f.url().endsWith('/index.html')) loads++;
  });
  await p.goto(home);
  for (let t = Date.now(); ;) {
    const q = await p
      .frames()[1]
      ?.evaluate(() => ({
        done: !!document.querySelector('#start.done'),
        text: document.querySelector('#start .say')?.textContent,
        as: document.querySelector('#start .ver')?.textContent
      }))
      .catch(() => null);
    if (q?.done || Date.now() - t > 6e4 * PATIENCE) {
      await p.close();
      return { ...q, loads };
    }
    await new Promise(ok => setTimeout(ok, 200));
  }
}
/* A browser of its own and a server of its own, which lets everything be kept for an hour. put(files): these are older there from now on */
async function visitor(test) {
  let old = {};
  const c = await b.newContext({ serviceWorkers: 'block' }),
    site = await serve({
      own: { '/': '<iframe src="/index.html" style="width:380px;height:700px;border:0"></iframe>' },
      headers: { 'cache-control': 'max-age=3600' },
      change: (u, was) => old[u.slice(1)] ?? was
    });
  await c.addInitScript(() => localStorage.setItem('powerband', JSON.stringify({ v: 7, own: {}, opt: {}, gfx: 'off' })));
  await test(
    () => open(c, site.url),
    files => (old = files)
  );
  await c.close();
  site.close();
}
const right = q => q.text?.includes('全部正確');

const fresh = visitor(async look => {
  const q = await look();
  is(right(q) && q.text.includes(`${all} 個`) && q.loads === 1, `都是新的：${q.text}（開了 ${q.loads} 次）`);
});
const kept = (what, was) =>
  visitor(async (look, put) => {
    put(was);
    const first = await look();
    is(
      !right(first) && Object.keys(was).every(f => first.text?.includes(f)) && first.loads <= 2,
      `${what}，伺服器也還是舊的，不會一直重開：${first.text}（開了 ${first.loads} 次）`
    );
    put({});
    const s = await look();
    is(
      right(s) && s.loads === 2 && !s.as.includes('OLD'),
      `${what}留在瀏覽器裡，伺服器已經是新的：${s.text}，執行的是 ${s.as}（開了 ${s.loads} 次）`
    );
  });
await Promise.all([
  fresh,
  kept('舊的程式檔', { 'src/version.js': VERSION, 'src/view3d/render/bounce/row.js': SUN }),
  kept('舊的網頁', { 'index.html': PAGE })
]);
await b.close();
console.log([...said, bad.length ? `${bad.length} 項不對` : '核對檔案：通過'].join('\n'));
process.exit(bad.length ? 1 : 0);
