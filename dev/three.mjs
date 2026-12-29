/* node dev/three.mjs [folder]    makes three.js, the 3D library of this page, with just the parts that src/ and dev/ use. To be run when a name is used that is not in it yet (dev/files.mjs says so), or to take a newer version.
   folder: where three and esbuild are installed already; without it they are downloaded into a temporary one */
import { execFileSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { used } from './names.mjs';
const VERSION = '0.188.0', ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), at = process.argv[2] ? path.resolve(process.argv[2]) : fs.mkdtempSync(path.join(os.tmpdir(), 'three-'));
if (!process.argv[2]) { fs.writeFileSync(path.join(at, 'package.json'), '{}'); execFileSync('npm', ['i', '--silent', `three@${VERSION}`, 'esbuild'], { cwd: at, stdio: 'inherit' }); }
const mod = path.join(at, 'node_modules'), v = JSON.parse(fs.readFileSync(path.join(mod, 'three/package.json'))).version; if (v !== VERSION) throw new Error(`three 是 ${v}，這裡要 ${VERSION}`);
const gpu = await import(pathToFileURL(path.join(mod, 'three/build/three.webgpu.js'))), tsl = await import(pathToFileURL(path.join(mod, 'three/build/three.tsl.js'))), names = used(ROOT), lost = names.filter(n => !(n in gpu) && !(n in tsl)); if (lost.length) throw new Error('three.js 沒有：' + lost.join(', '));
const a = names.filter(n => n in gpu), b = names.filter(n => !(n in gpu)), entry = path.join(at, 'entry.js'); fs.writeFileSync(entry, `export { ${a} } from 'three/webgpu';\nexport { ${b} } from 'three/tsl';\n`);
const { build } = await import(pathToFileURL(path.join(mod, 'esbuild/lib/main.js')));
await build({ entryPoints: [entry], bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'inline', banner: { js: `/* three.js ${VERSION}, only the parts this page uses; made by dev/three.mjs. MIT, see THIRD_PARTY_LICENSES */` }, outfile: path.join(ROOT, 'three.js') });
if (!process.argv[2]) fs.rmSync(at, { recursive: true }); console.log(`three.js ${VERSION}：${names.length} 個名稱，${Math.round(fs.statSync(path.join(ROOT, 'three.js')).size / 1024)} KB`);
