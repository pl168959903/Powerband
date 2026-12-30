/* 拍選單按鈕上的小圖，用網站自己的 3D 場景：每台車、每個場景、每種天氣時間、每個視角各一張，存成 pics/<車>.bin。
     node dev/pics.mjs            只重拍模型改過的車（每台約四秒，全部約六分鐘；做好一台存一台，中斷了再跑一次就接著做）
     node dev/pics.mjs jet h2     只看這幾台
     node dev/pics.mjs check      用現在的程式重拍幾張和存著的比對。場景、光線或視角改了就會不同，這時把下面的 SCENE 加 1，全部重拍 */
import fs from 'fs'; import http from 'http'; import path from 'path'; import { createHash } from 'crypto'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), SCENE = 3, W = 240, H = 152, SIDE = 4, T0 = Date.now(), DRAWN = ['auto', 'tail', 'crane', 'reel', 'street', 'fpv', 'board'];      // DRAWN：這幾個運鏡不拍，由裝置用線條畫（src/ui/outline.js 的 sketch）。要改成拍的就從這裡拿掉，SCENE 加 1，全部重拍
const mark = id => createHash('sha1').update(`${SCENE} ${W} ${H} `).update(fs.readFileSync(`${ROOT}/m/${id}.bin`)).digest('hex').slice(0, 12), file = id => `${ROOT}/pics/${id}.bin`;
export const headOf = b => { const n = b.readUInt32LE(0); return { ...JSON.parse(b.subarray(4, 4 + n)), at: 4 + n }; }, fresh = id => fs.existsSync(file(id)) && headOf(fs.readFileSync(file(id))).of === mark(id);

async function take([id, W, H, some, DRAWN]) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), { PLACES } = await import('./src/view3d/places/index.js'), { every, nameOf } = await import('./src/ui/frame/thumbs.js');
  const X = self.X ||= await create(document.getElementById('c'), SHOTS, { webgl: true }), text = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); }); X.fix(1); if (!await X.load(id)) throw Error(id + ' 讀不到模型'); X.frame({ s: 0, v: 0, thr: 0, brk: 0, gear: 0, rpm: 0, on: false, max: 9000, red: 8000, seat: SHOTS[0].id, set: {}, place: PLACES[0].id, air: {} }, 1 / 60, 64, 40, { x: 2, y: 2, w: 60, h: 36 });
  const all = [...new Map(every(PLACES, SHOTS.filter(c => !DRAWN.includes(c.id))).map(q => [nameOf(q), q])).values()], out = []; for (const k of [0, 0]) { const q = all[k]; await X.snap(q.shot, q.place, W, H, q.air); }      // what a body mirrors is still that of the frame before in the very first one
  for (const q of some ? all.filter((_, i) => i % some === 3) : all) {
    const bits = await X.snap(q.shot, q.place, W, H, q.air); if (!bits) throw Error(`${id} ${nameOf(q)} 拍不到`); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.putImageData(new ImageData(bits, W, H), 0, 0);
    if (some) out.push([nameOf(q), await text(new Blob([bits]))]); else out.push([nameOf(q), await text(await new Promise(ok => c.toBlob(ok, 'image/webp', .76)))]);
  } return out;
}
async function look([b64, W, H]) { const p = await createImageBitmap(await (await fetch('data:image/webp;base64,' + b64)).blob()), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(p, 0, 0); return [...g.getImageData(0, 0, W, H).data]; }

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = createRequire(import.meta.url)('playwright'), server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, path.normalize(u)); if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html><canvas id="c"></canvas>'); if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(f)); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const open = async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', e => console.log(e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/`); return p; };
  const args = process.argv.slice(2), all = fs.readdirSync(ROOT + '/m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)), sec = () => ((Date.now() - T0) / 1e3).toFixed(0) + ' 秒'; let code = 0; fs.mkdirSync(ROOT + '/pics', { recursive: true });
  if (args[0] === 'check') {
    const p = await open(), id = ['i4', 'pv4'].find(fresh) || all.find(fresh), b = id && fs.readFileSync(file(id)), h = b && headOf(b), far = []; if (!id) { console.log('沒有可以比對的小圖，先執行 node dev/pics.mjs'); process.exit(1); } for (const [name, raw] of await p.evaluate(take, [id, W, H, 9, DRAWN])) { const a = Buffer.from(raw, 'base64'); let o = h.at; const hit = h.list.find(([k, n]) => k === name || (o += n, false)); if (!hit) { far.push([name, 99]); continue; } const s = await p.evaluate(look, [b.subarray(o, o + hit[1]).toString('base64'), W, H]); let d = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) d += Math.abs(a[i] - s[i]); far.push([name, d / a.length * 4 / 3]); }
    const bad = far.filter(q => q[1] > 4); code = bad.length ? 1 : 0; console.log(bad.length ? `選單小圖和現在的場景不同（${id}：${bad.map(([k, d]) => `${k} 平均差 ${d.toFixed(1)}`).join('、')}）。看過沒問題的話，把 dev/pics.mjs 的 SCENE 加 1，執行 node dev/pics.mjs` : `選單小圖檢查通過：${far.length} 張和現在的場景相同（平均差最大 ${Math.max(...far.map(q => q[1])).toFixed(1)}／255，${sec()}）`);
  } else {
    for (const f of fs.readdirSync(ROOT + '/pics')) if (!all.includes(f.slice(0, -4))) fs.unlinkSync(`${ROOT}/pics/${f}`); const todo = (args.length ? args : all).filter(id => !fresh(id)), n = todo.length; let i = 0, sum = 0, count = 0;
    await Promise.all(Array(Math.min(SIDE, n)).fill(0).map(async () => { let p = await open(), k = 0; while (todo.length) { const id = todo.shift(); if (++k % 12 === 0) { await p.context().browser().close(); p = await open(); } const l = (await p.evaluate(take, [id, W, H, 0, DRAWN])).map(([a, s]) => [a, Buffer.from(s, 'base64')]), head = Buffer.from(JSON.stringify({ of: mark(id), list: l.map(([a, b]) => [a, b.length]) })), size = Buffer.alloc(4); size.writeUInt32LE(head.length); const o = Buffer.concat([size, head, ...l.map(q => q[1])]); fs.writeFileSync(file(id), o); sum += o.length; count = l.length; console.log(`${++i}／${n} ${id} ${(o.length / 1024).toFixed(0)} KB（${sec()}）`); } }));
    console.log(n ? `拍好 ${n} 台車，每台 ${count} 張，共 ${(sum / 1048576).toFixed(1)} MB` : '每台車的小圖都是新的');
  } process.exit(code);
}
