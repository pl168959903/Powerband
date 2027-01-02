/* node dev/studio.mjs job.json   pictures of model files from given cameras, on dark ground under an open sky, without a place. For the tools that make vehicles (powerband-cars/tools/one, sc/fn.js): they use nothing else of the 3D view, so its files may move.
   job = { files: [path…], look, shots: [{ f: index, p, t, fov, key, on, brk, fire, dark, v }], w, h, dir }; picture number i goes to dir/i.png. look: the colours, or { path: colours }
   node dev/studio.mjs try        does it still work? A car and a motorcycle of the site, in front of the camera: is there a vehicle in every picture, and do the lamps and the flame do something
   Drawn with WebGL 2, in a second or two per file. Gives back what went wrong, and 1 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { browser } from './browser.mjs';
import { ROOT, serve } from './server.mjs';

export async function shoot({ files, look = {}, shots, w, h, dir }) {
  const bad = [],
    site = await serve({
      own: { '/': fs.readFileSync(ROOT + '/dev/studio.html', 'utf8') },
      find: u => u.startsWith('/f/') && path.resolve(files[+u.slice(3)])
    }),
    b = await browser();
  try {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', e => bad.push(e.message));
    await p.goto(site.url);
    if (bad.length) return bad;
    await p.evaluate(([w, h]) => setup(w, h), [w, h]);
    for (const f of files.keys()) {
      await p.evaluate(([u, l]) => put(u, l), [`f/${f}?`, look[files[f]] || look]);
      for (const [i, o] of shots.entries()) {
        if (o.f !== f) continue;
        const u = await p.evaluate(o => (pic(o), R.domElement.toDataURL('image/png')), { ...o, w, h });
        fs.writeFileSync(`${dir}/${i}.png`, Buffer.from(u.split(',')[1], 'base64'));
      }
    }
  } catch (e) {
    bad.push(e.message.split('\n')[0]);
  } finally {
    await b.close();
    site.close();
  }
  return bad;
}

/* the same shots that ./one takes: what differs from the first one is counted, in points out of a hundred */
async function attempt() {
  const files = ['mx5', 'jet'].map(id => `${ROOT}/m/${id}.bin`),
    back = { p: [-4.6, 1.3, 1.9], t: [0, 0.6, 0], fov: 30, key: 1 },
    front = { ...back, p: [4.6, 1.3, 1.9] },
    kinds = {
      空: { ...back, t: [-9, 0.6, 3] },
      車: back,
      煞車燈: { ...back, brk: 1 },
      噴火: { ...back, fire: 1 },
      車頭: front,
      頭燈: { ...front, on: 1 }
    },
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-studio-')),
    names = Object.keys(kinds),
    shots = files.flatMap((_, f) => names.map(k => ({ ...kinds[k], f })));
  const bad = await shoot({ files, shots, w: 200, h: 150, dir });
  if (bad.length) return bad;
  const b = await browser(),
    p = await b.newPage(),
    pictures = shots.map((_, i) => 'data:image/png;base64,' + fs.readFileSync(`${dir}/${i}.png`, 'base64'));
  const points = await p.evaluate(
    l =>
      Promise.all(
        l.map(async u => {
          const i = new Image(),
            g = Object.assign(document.createElement('canvas'), { width: 200, height: 150 }).getContext('2d');
          i.src = u;
          await i.decode();
          g.drawImage(i, 0, 0);
          return [...g.getImageData(0, 0, 200, 150).data];
        })
      ),
    pictures
  );
  await b.close();
  fs.rmSync(dir, { recursive: true, force: true });
  const off = (a, b) => a.filter((v, i) => i % 4 === 0 && Math.max(...[0, 1, 2].map(k => Math.abs(a[i + k] - b[i + k]))) > 12).length / 300;
  files.forEach((file, f) => {
    const at = k => points[f * names.length + names.indexOf(k)];
    for (const [a, b, least] of [
      ['車', '空', 3],
      ['車', '煞車燈', 0.03],
      ['車', '噴火', 0.03],
      ['車頭', '頭燈', 0.03]
    ]) {
      const d = off(at(a), at(b));
      if (process.env.TELL) console.log(path.basename(file), b, d.toFixed(2));
      if (d < least) bad.push(`${path.basename(file, '.bin')}：拍不出${b === '空' ? '車' : b}（只差 ${d.toFixed(2)}%）`);
    }
  });
  return bad;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const trying = process.argv[2] === 'try',
    bad = trying ? await attempt() : await shoot(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  if (bad.length) console.log('ERR ' + bad.join('\n'));
  else if (trying) console.log('給模型工具的拍照：通過，車、煞車燈、噴火、頭燈都拍得到');
  process.exit(bad.length ? 1 : 0);
}
