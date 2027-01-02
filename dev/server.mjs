/* The web site on an address of its own, for every test and tool in this folder:  const site = await serve(); … site.url … site.close()
     own     what is not a file: { '/': BLANK } gives an empty page instead of the web site
     root    another folder than this one
     find    (u) => the file for the address u, where it is not simply the one of that name
     change  (u, body) => what is handed out instead of what the file holds; may take its time
     before  (q, r, u) => true when it has answered by itself
     headers more of them, for every file
     host    localhost: there sw.js asks the server first
   Nothing here needs Playwright: the deployment reads some of the files that use it */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/* a page with nothing on it, and one with something to draw on */
export const EMPTY = '<!DOCTYPE html><link rel="icon" href="data:,">';
export const BLANK = EMPTY + '<canvas id="c"></canvas>';

const TYPE = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png'
};

export async function serve({ own = {}, root = ROOT, find, change, before, headers, host = '127.0.0.1' } = {}) {
  const server = http.createServer(async (q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (before?.(q, r, u)) return;
    if (u in own) return r.writeHead(200, typeof own[u] === 'string' ? { 'content-type': 'text/html' } : {}).end(own[u]);
    const at = path.resolve(root),
      told = find?.(u),
      f = told || path.join(at, u.endsWith('/') ? u + 'index.html' : u);
    if ((!told && !f.startsWith(at + path.sep)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end();
    let body = fs.readFileSync(f);
    if (change) body = await change(u, body);
    r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', ...headers }).end(body);
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  return { url: `http://${host}:${server.address().port}/`, close: () => server.close() };
}
