#!/usr/bin/env node
/* 檢查車輛模型，和預覽網頁用同一份規則：
     node check/cli.mjs 模型.glb                   新的車
     node check/cli.mjs 模型.glb jet               改現有的車（代號見 data/cars.json），會和現在的尺寸比對
     node check/cli.mjs 整台.glb 後照鏡.glb jet     只改了部分零件：和原本整台的檔案一起檢查，並列出哪些零件不同
     … 作者=名字 授權=CC0 版本=2 out=新檔.glb       把這些資料寫進最後一個檔案，再合併成一個檔存到 out
   有「✗」時結束代碼是 1。規則見《模型標準》。只需要 Node，不用安裝別的東西，也不會上傳 */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { close, open } from '../src/io/glb.js'; import { about } from '../src/io/models.js'; import { examine } from './merge.js'; import { inform, report } from './rules.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv.slice(2), stop = m => { console.log(m); process.exit(1); }, cut = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), cars = JSON.parse(fs.readFileSync(ROOT + '/data/cars.json', 'utf8')).cars;
const more = Object.fromEntries(args.filter(a => /^[^./\\]+=/.test(a)).map(a => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])), names = args.filter(a => !/^[^./\\]+=/.test(a)), files = names.filter(a => /\.glb$/i.test(a)), id = names.find(a => !/\.glb$/i.test(a)), car = cars.find(c => c.id === id);
if (!files.length) stop('用法：node check/cli.mjs 模型.glb [車的代號]'); for (const f of files) if (!fs.existsSync(f)) stop(`找不到 ${f}`); if (id && !car) stop(`沒有代號 ${id}。可以用的：${cars.map(c => c.id).join(' ')}`);
try {
  const L = files.map(f => ({ name: path.basename(f), buf: cut(fs.readFileSync(f)) })), told = { title: more.車名, author: more.作者, license: more.授權, version: more.版本 }; if (Object.values(told).some(Boolean)) { const g = open(L.at(-1).buf); L.at(-1).buf = close(inform(g.G, told), g.bin); }
  const { J, r } = examine(L, car && { name: car.name, ...about(cut(zlib.gunzipSync(fs.readFileSync(`${ROOT}/m/${id}.bin`)))) }); console.log(report(car ? car.name : J.name, r)); if (more.out) { fs.writeFileSync(more.out, new Uint8Array(J.buf)); console.log(`寫到 ${more.out}`); } process.exit(r.list.some(q => q.level === '錯') ? 1 : 0);
} catch (e) { stop(`讀不了：${e.message}`); }
