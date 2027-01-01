/* 拍選車清單的照片，用網站自己的 3D 場景：每台車一張，全部存成一個檔 data/cards.bin。其他選單的預覽圖由使用者的裝置自己渲染（src/ui/pages/listen/previews.js），這裡不拍。
     node dev/pics.mjs            只重拍模型改過的車（全部約一分半鐘）
     node dev/pics.mjs jet h2     這幾台有改才拍
     node dev/pics.mjs check      用現在的程式重拍四台和存著的比對。場景、光線或視角改了就會不同，這時把下面的 SCENE 加 1，全部重拍 */
import fs from 'fs'; import http from 'http'; import path from 'path'; import { createHash } from 'crypto'; import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import { sign } from './figure.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), FILE = ROOT + '/data/cards.bin', SCENE = 5, W = 360, H = 202, SHOT = { shot: 'reel', place: 'open', air: { time: 'dusk', weather: 'clear' } }, SIDE = 4, T0 = Date.now();      // 斜前方、黃昏的公路
const bike = Object.fromEntries(JSON.parse(fs.readFileSync(ROOT + '/data/cars.json')).cars.map(c => [c.id, c.kind !== 'car'])), NEAR = [1.4, .228, .105], near = id => bike[id] ? NEAR : [1, 0, 0];      // 兩輪比較小，拍大一點再裁：放大幾倍，左、上從哪裡開始
const mark = id => createHash('sha1').update(`${SCENE} ${W} ${H} ${JSON.stringify(SHOT)} ${bike[id] ? NEAR + ' ' : ''}`).update(fs.readFileSync(`${ROOT}/m/${id}.bin`)).update(sign(id)).digest('hex').slice(0, 12), ids = () => fs.readdirSync(ROOT + '/m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).sort();
const read = () => { if (!fs.existsSync(FILE)) return new Map(); const b = fs.readFileSync(FILE), n = b.readUInt32LE(0); let o = 4 + n; return new Map(JSON.parse(b.subarray(4, o)).list.map(([id, size, of]) => { const q = { of, b: b.subarray(o, o + size) }; o += size; return [id, q]; })); };
const write = m => { const l = ids().filter(id => m.has(id)), head = Buffer.from(JSON.stringify({ list: l.map(id => [id, m.get(id).b.length, m.get(id).of]) })), size = Buffer.alloc(4); size.writeUInt32LE(head.length); fs.writeFileSync(FILE, Buffer.concat([size, head, ...l.map(id => m.get(id).b)])); };
/* 哪些車的照片不是由現在的模型拍的，或是多出來的 */
export const stale = () => { const m = read(), l = ids(); return [...l.filter(id => m.get(id)?.of !== mark(id)), ...[...m.keys()].filter(id => !l.includes(id))]; };

async function take([id, W, H, q, [k, x, y]]) {
  const { create } = await import('./src/view3d/scene.js'), { SHOTS } = await import('./src/ui/pages/listen/views/index.js'), { PLACES } = await import('./src/view3d/places/index.js'), X = self.X ||= await create(document.getElementById('c'), SHOTS, { webgl: true }), text = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); });
  X.fix(1); if (!await X.load(id)) throw Error(id + ' 讀不到模型'); X.frame({ s: 0, v: 0, thr: 0, brk: 0, gear: 0, rpm: 0, on: false, max: 9000, red: 8000, seat: SHOTS[0].id, set: {}, place: PLACES[0].id, air: {} }, 1 / 60, 64, 40, { x: 2, y: 2, w: 60, h: 36 });
  let bits; const w = Math.round(W * k), h = Math.round(H * k); for (const again of [0, 1]) bits = await X.snap(q.shot, q.place, w, h, q.air);      // what a body mirrors is still that of the frame before in the very first one
  if (!bits) throw Error(id + ' 拍不到'); const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.putImageData(new ImageData(bits, w, h), -Math.round(x * w), -Math.round(y * h)); return [await text(new Blob([g.getImageData(0, 0, W, H).data])), await text(await new Promise(ok => c.toBlob(ok, 'image/webp', .78)))];
}
async function look([b64, W, H]) { const p = await createImageBitmap(await (await fetch('data:image/webp;base64,' + b64)).blob()), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(p, 0, 0); return [...g.getImageData(0, 0, W, H).data]; }

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = createRequire(import.meta.url)('playwright'), server = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, path.normalize(u)); if (u === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html><canvas id="c"></canvas>'); if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(fs.readFileSync(f)); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const open = async () => { const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', e => console.log(e.message)); await p.goto(`http://127.0.0.1:${server.address().port}/`); return p; };
  const args = process.argv.slice(2), have = read(), sec = () => ((Date.now() - T0) / 1e3).toFixed(0) + ' 秒'; let code = 0;
  if (args[0] === 'check') {
    const l = ids().filter(id => have.has(id)), some = [0, 1, 2, 3].map(i => l[Math.floor((i + .5) * l.length / 4)]).filter(Boolean), p = await open(), far = []; if (!some.length) { console.log('沒有可以比對的照片，先執行 node dev/pics.mjs'); process.exit(1); }
    for (const id of some) { const a = Buffer.from((await p.evaluate(take, [id, W, H, SHOT, near(id)]))[0], 'base64'), s = await p.evaluate(look, [have.get(id).b.toString('base64'), W, H]); let d = 0; for (let i = 0; i < a.length; i++) if (i % 4 < 3) d += Math.abs(a[i] - s[i]); far.push([id, d / a.length * 4 / 3]); }
    const bad = far.filter(q => q[1] > 4); code = bad.length ? 1 : 0; console.log(bad.length ? `選車清單的照片和現在的場景不同（${bad.map(([k, d]) => `${k} 平均差 ${d.toFixed(1)}`).join('、')}）。看過沒問題的話，把 dev/pics.mjs 的 SCENE 加 1，執行 node dev/pics.mjs` : `選車清單的照片檢查通過：${far.length} 台和現在的場景相同（平均差最大 ${Math.max(...far.map(q => q[1])).toFixed(1)}／255，${sec()}）`);
  } else {
    const todo = stale().filter(id => ids().includes(id) && (!args.length || args.includes(id))), n = todo.length; let i = 0;
    await Promise.all(Array(Math.min(SIDE, n)).fill(0).map(async () => { let p = await open(), k = 0; while (todo.length) { const id = todo.shift(); if (++k % 12 === 0) { await p.context().browser().close(); p = await open(); } const b = Buffer.from((await p.evaluate(take, [id, W, H, SHOT, near(id)]))[1], 'base64'); have.set(id, { of: mark(id), b }); write(have); if (++i % 10 === 0 || i === n) console.log(`${i}／${n}（${sec()}）`); } }));
    write(have); console.log(n ? `拍好 ${n} 台車，${FILE.slice(ROOT.length + 1)} 共 ${(fs.statSync(FILE).size / 1024).toFixed(0)} KB` : '每台車的照片都是新的');
  } process.exit(code);
}
