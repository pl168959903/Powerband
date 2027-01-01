/* node dev/three.mjs [folder]    makes three.js, the 3D library of this page, with just the parts that src/ and dev/ use. To be run when a name is used that is not in it yet (dev/files.mjs says so), or to take a newer version.
   folder: where three, meshoptimizer and esbuild are installed already; without it they are downloaded into a temporary one.
   A name is looked for in three/webgpu, then in three/tsl. What comes from anywhere else stands in EXTRA: to take one more of the ready-made parts that three.js ships beside itself (three/addons/…), add a line there and use the name */
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { used } from './names.mjs';

const VERSIONS = { three: '0.188.0', meshoptimizer: '1.3.0' };
const EXTRA = { MeshoptSimplifier: 'meshoptimizer/simplifier', fxaa: 'three/addons/tsl/display/FXAANode.js' };

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), given = process.argv[2];
const at = given ? path.resolve(given) : fs.mkdtempSync(path.join(os.tmpdir(), 'three-')), mod = path.join(at, 'node_modules');
if (!given) {
  fs.writeFileSync(path.join(at, 'package.json'), '{}');
  execFileSync('npm', ['i', '--silent', ...Object.entries(VERSIONS).map(q => q.join('@')), 'esbuild'], { cwd: at, stdio: 'inherit' });
}
for (const [name, want] of Object.entries(VERSIONS)) {
  const { version } = JSON.parse(fs.readFileSync(path.join(mod, name, 'package.json')));
  if (version !== want) throw new Error(`${name} 是 ${version}，這裡要 ${want}`);
}

/* where each name comes from */
const open = f => import(pathToFileURL(path.join(mod, f))), gpu = await open('three/build/three.webgpu.js'), tsl = await open('three/build/three.tsl.js');
const names = used(ROOT), from = {}, lost = [];
for (const n of names) {
  const source = EXTRA[n] || (n in gpu ? 'three/webgpu' : n in tsl ? 'three/tsl' : '');
  if (source) (from[source] ||= []).push(n); else lost.push(n);
}
if (lost.length) throw new Error('three.js 沒有：' + lost.join(', '));

const entry = path.join(at, 'entry.js'), out = path.join(ROOT, 'three.js');
fs.writeFileSync(entry, Object.entries(from).map(([source, l]) => `export { ${l} } from '${source}';\n`).join(''));
const { build } = await open('esbuild/lib/main.js');
await build({
  entryPoints: [entry], bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'inline', outfile: out,
  plugins: [{ name: 'one three', setup: b => b.onResolve({ filter: /^three$/ }, q => b.resolve('three/webgpu', { kind: q.kind, resolveDir: q.resolveDir })) }],      // the parts beside three.js ask for plain three: there must not be a second one
  banner: { js: `/* three.js ${VERSIONS.three}, only the parts this page uses; made by dev/three.mjs. MIT, see THIRD_PARTY_LICENSES */` }
});
if (!given) fs.rmSync(at, { recursive: true });
console.log(`three.js ${VERSIONS.three}：${names.length} 個名稱，${Math.round(fs.statSync(out).size / 1024)} KB`);
