/* only for the trial: what draws here? */
import http from 'http'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright'), s = http.createServer((q, r) => r.end('<!DOCTYPE html>')); await new Promise(ok => s.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: [] }), p = await b.newPage(); await p.goto(`http://localhost:${s.address().port}/`);
console.log(b.version(), await p.evaluate(async () => { const g = document.createElement('canvas').getContext('webgl2'), e = g?.getExtension('WEBGL_debug_renderer_info'), a = await navigator.gpu?.requestAdapter(); return { webgl: g && g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER), webgpu: a && `${a.info.vendor} ${a.info.architecture} ${a.info.device} ${a.info.description}` }; })); await b.close(); s.close();
