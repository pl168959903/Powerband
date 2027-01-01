/* node dev/bare.mjs [gpu]   draws the scene of dev/bare/ (no vehicle, no road, only src/view3d/render/) from above, and looks whether each of the things that move there throws its own shadow in the sun, and lights the ground ahead of it at night, whichever way it faces
   gpu: with WebGPU instead of WebGL 2.  OUT=folder: keeps the pictures, and one from the side for each light */
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { browser } from './browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'),
  gpu = process.argv.includes('gpu'),
  { OUT } = process.env,
  TYPE = { js: 'text/javascript', html: 'text/html' },
  SIZE = 360;
const server = http.createServer((q, r) => {
  if (q.url === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<!DOCTYPE html><canvas id="c"></canvas>');
  const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }).end(fs.readFileSync(f));
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));

const bad = [],
  b = await browser({ gpu }),
  p = await b.newPage({ viewport: { width: 320, height: 200 } });
p.on('pageerror', e => bad.push('程式錯誤 ' + e.message));
p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && bad.push(m.text().slice(0, 300)));
await p.goto(`http://127.0.0.1:${server.address().port}/`);

const keep = (name, png) => OUT && fs.writeFileSync(path.join(OUT, `bare-${gpu ? 'gpu' : 'gl'}-${name}.png`), Buffer.from(png, 'base64'));
/* light: day or night, spin: how far round they have come, there: how many of them there are, side: seen from the side instead of from above.  Gives the picture, and how bright it is at the points asked for, each { at: [x, y, z] in the world } */
const shoot = o =>
  p.evaluate(
    async ({ light, spin, there, side, size: n, gpu }) => {
      const { create, LIGHT } = await import('/dev/bare/scene.js'),
        T = await import('/three.js'),
        X = (window.X ||= await create(document.getElementById('c'), { webgl: !gpu })),
        { R } = X;
      if (gpu && !R.backend.isWebGPUBackend) throw Error('這裡沒有 WebGPU');
      const view = side ? {} : { from: [0.01, 24, 0], at: [0, 0, 0] },
        to = new T.RenderTarget(n, n, { depthBuffer: false });
      X.size(n, n);
      X.set(light);
      for (let i = 0; i < 8; i++) {
        await new Promise(requestAnimationFrame);
        R.setOutputRenderTarget(to);
        X.draw(1 / 60, { ...view, spin, there });
      }
      R.setOutputRenderTarget(null);
      const px = await R.readRenderTargetPixelsAsync(to, 0, 0, n, n),
        c = Object.assign(document.createElement('canvas'), { width: n, height: n }),
        g = c.getContext('2d'),
        I = g.createImageData(n, n),
        row = n * 4;
      /* WebGL reads from the bottom */
      for (let y = 0; y < n; y++) I.data.set(px.subarray(y * row, (y + 1) * row), (gpu ? y : n - 1 - y) * row);
      for (let i = 3; i < I.data.length; i += 4) I.data[i] = 255;
      g.putImageData(I, 0, 0);
      const cam = new T.PerspectiveCamera(42, 1, 0.1, 2000);
      cam.position.set(0.01, 24, 0);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld();
      /* the mean around a point of the ground */
      const bright = P => {
        const q = P.clone().project(cam),
          x = Math.round((q.x * 0.5 + 0.5) * n),
          y = Math.round((-q.y * 0.5 + 0.5) * n);
        let sum = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (let k = 0; k < 3; k++) sum += I.data[((y + j) * n + x + i) * 4 + k];
        return sum / 27;
      };
      const sun = new T.Vector3(...LIGHT[light].sun.at),
        points = X.movers.map(({ mover }) => {
          const [long, high, wide] = mover.size.half,
            root = mover.root.matrixWorld,
            within = root.clone().invert(),
            /* whether it stands between the camera and a point of the ground */
            hidden = P =>
              Array.from({ length: 30 }, (_, i) => P.clone().lerp(cam.position, (i * high) / 29 / cam.position.y).applyMatrix4(within)).some(
                q => Math.abs(q.x) < long + 0.1 && Math.abs(q.z) < wide + 0.1
              ),
            /* where the shadow of points high on it falls, as far as that can be seen from above */
            shade = [-0.6, -0.3, 0, 0.3, 0.6]
              .flatMap(x => [-0.6, 0, 0.6].map(z => new T.Vector3(long * x, high * 0.85, wide * z).applyMatrix4(root).addScaledVector(sun, (-high * 0.85) / sun.y)))
              .filter(P => !hidden(P)),
            ahead = new T.Vector3(long + 2.6, 0, 0).applyMatrix4(root);
          return { shade: shade.map(bright), ahead: [bright(ahead)] };
        });
      return { points, png: c.toDataURL('image/png').split(',')[1] };
    },
    { size: SIZE, gpu, ...o }
  );

try {
  for (const light of ['day', 'night']) {
    const what = light === 'day' ? 'shade' : 'ahead';
    for (const spin of [0.03, 0.2]) {
      /* one after the other comes in: what changes where its shadow or its light has to be is its own */
      let before = null;
      for (const there of [0, 1, 2, 3]) {
        const { points, png } = await shoot({ light, spin, there });
        keep(`${light}-${spin}-${there}`, png);
        if (before) {
          const i = there - 1,
            pairs = before[i][what].map((a, j) => [a, points[i][what][j]]).sort(([a, z], [c, y]) => z / a - y / c),
            [a, z] = pairs.at(light === 'day' ? 0 : -1) || [0, 0]; // the point that has changed most
          if (light === 'day' ? !(z < a * 0.75) : !(z > a * 1.25)) bad.push(`${light === 'day' ? '白天' : '晚上'}，第 ${there} 個（轉到 ${spin}）：${light === 'day' ? '影子' : '車燈前面'}沒有變${light === 'day' ? '暗' : '亮'}，${a.toFixed(0)} → ${z.toFixed(0)}`);
        }
        before = points;
      }
    }
    keep(`${light}-side`, (await shoot({ light, spin: 0.1, there: 3, side: true })).png);
  }
} catch (e) {
  bad.push(e.message.split('\n')[0]);
}
await b.close();
server.close();
console.log(bad.length ? [...new Set(bad)].join('\n') : '示範場景檢查通過：沒有車、沒有路，只用 render/ 也畫得出來；每個東西都有自己的影子和燈，轉到哪個方向都對');
process.exit(bad.length ? 1 : 0);
