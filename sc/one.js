// one.js job.json : pictures of several files from given cameras, one browser. job = {files:[path…], look, shots:[{f:index, p, t, fov, …lamps}], w, h, dir}; used by ../one
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), D = __dirname + '/..', P = D + '/site', J = JSON.parse(fs.readFileSync(process.argv[2]));
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = u === '/fnq.html' ? __dirname + u : u.startsWith('/f/') ? J.files[+u.slice(3)] : P + u; fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': /html$/.test(f) ? 'text/html' : /js$/.test(f) ? 'text/javascript' : 'application/octet-stream' }); r.end(b) }) }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: J.w, height: J.h } });
  p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://localhost:${srv.address().port}/fnq.html`); await p.evaluate(([w, h]) => setup(w, h), [J.w, J.h]);
  for (let f = 0; f < J.files.length; f++) {
    await p.evaluate(([u, l]) => put(u, l), [`f/${f}?`, J.look]);
    for (const [i, o] of J.shots.entries()) if (o.f === f) { const u = await p.evaluate(o => { pic(o); return R.domElement.toDataURL('image/png') }, { ...o, w: J.w, h: J.h }); fs.writeFileSync(`${J.dir}/${i}.png`, Buffer.from(u.split(',')[1], 'base64')) }
  }
  await b.close(); srv.close()
})()
