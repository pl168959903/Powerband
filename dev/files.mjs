/* node dev/files.mjs           copies the version and the list of files into sw.js and index.html, then checks the structure of src/
   node dev/files.mjs --check   only checks. The deployment runs this and stops when something is wrong or out of date */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { given, used } from './names.mjs';
process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let note = ''; const only = process.argv.includes('--check'), bad = [], text = f => fs.readFileSync(f, 'utf8'), code = f => text(f).replace(/\/\*[\s\S]*?\*\//g, '');

/* every file the page needs, found by following index.html and the imports from there */
const EXTRA = ['data/cars.json', 'data/notes.json', 'data/keep.json', 'manifest.webmanifest', 'icons/icon-192.png'], found = [], from = {};
const follow = (f, by, found_ = found) => {
  if (!fs.existsSync(f)) return bad.push(`${by} 要用的 ${f} 不存在`); (from[by] ||= []).push(f); if (found_.includes(f)) return; found_.push(f);
  if (f.endsWith('.js')) for (const [, a, b, c] of code(f).matchAll(/(?:^|;)\s*(?:import|export)\b[^'"`;]*?from\s*'(\.[^']+)'|\bimport\s*\(?\s*'(\.[^']+)'|new Worker\(new URL\('(\.[^']+)'/gm)) follow(path.posix.join(path.posix.dirname(f), a || b || c), f, found_);
};
for (const [, a, b] of text('index.html').matchAll(/<script[^>]* src="([^":]+)"|<link rel="stylesheet" href="([^":]+)"/g)) follow(a || b, 'index.html');
for (const f of EXTRA) follow(f, 'dev/files.mjs');
/* the preview page for modellers and its command line stand beside the site: they may use src/, which knows nothing of them. The installed app does not keep them */
const beside = [], CHECK = 'check/'; for (const [, a, b] of text(CHECK + 'index.html').matchAll(/<script[^>]* src="([^":]+)"|<link rel="stylesheet" href="([^":]+)"/g)) follow(a || b, CHECK + 'index.html', beside);
for (const [, f] of code(CHECK + 'page.js').matchAll(/new URL\('\.\/([^']+)'/g)) follow(CHECK + f, CHECK + 'page.js', beside); follow(CHECK + 'cli.mjs', 'dev/files.mjs', beside); for (const [, f] of code(CHECK + 'cli.mjs').matchAll(/from '(\.[^']+)'/g)) follow(path.posix.join(CHECK, f), CHECK + 'cli.mjs', beside);
for (const f of fs.readdirSync(CHECK)) if (!beside.includes(CHECK + f) && f !== 'index.html') bad.push(`${CHECK + f} 沒有任何檔案載入它`); for (const f of found) if (f.startsWith(CHECK)) bad.push(`${from && Object.keys(from).find(k => !k.startsWith(CHECK) && from[k].includes(f))} 不該使用 ${f}`);

/* who may use whom: a layer only knows the ones named here. app.js joins them, start.js is the way in; these two may use everything */
const LAYERS = { sim: ['sim'], io: ['io'], audio: ['audio', 'sim'], view3d: ['view3d', 'sim', 'io'], ui: ['ui', 'audio', 'view3d', 'sim', 'io'] }, STATE = ['audio', 'ui'], layer = f => f.split('/').length > 2 ? f.split('/')[1] : '';
const all = fs.readdirSync('src', { recursive: true }).map(f => 'src/' + f.split(path.sep).join('/')).filter(f => f.endsWith('.js'));
const ids = JSON.parse(text('data/cars.json')).cars.map(c => c.id), OUTSIDE = /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|caches|serviceWorker)\b/;
for (const f of all) {
  const c = code(f), l = layer(f); if (!found.includes(f)) bad.push(`${f} 沒有任何檔案載入它`);
  if (l !== 'io') { const m = c.match(OUTSIDE); if (m) bad.push(`${f} 用到 ${m[1]}，只有 src/io/ 可以碰網路和儲存`); }
  if (l) for (const t of from[f] || []) { const to = layer(t); if (to ? !LAYERS[l]?.includes(to) : /app\.js|start\.js|edit\.js|drive\.js/.test(t) && l !== 'ui' || /state\.js/.test(t) && !STATE.includes(l)) bad.push(`${f} 不該使用 ${t}`); }
  /* the interface is a tree: the frame knows no page, a page no other page, and what belongs to a view is used by nothing outside it */
  if (l === 'ui') for (const t of from[f] || []) { const at = q => q.match(/^src\/ui\/pages\/([^/]+)\//)?.[1], view = q => q.match(/^(src\/ui\/pages\/[^/]+\/views\/[^/]+)\//)?.[1], mine = view(f), its = view(t); if (f.startsWith('src/ui/frame/') && t.startsWith('src/ui/') && !t.startsWith('src/ui/frame/') || at(f) && t.startsWith('src/ui/') && !t.startsWith('src/ui/frame/') && at(t) !== at(f) || its && its !== mine && !/\/views\/index\.js$/.test(f)) bad.push(`${f} 不該使用 ${t}：介面是一層層的，只能用自己這一層和框架`); }
  for (const id of ids) if (new RegExp(`(preset\\.|\\b)id === '${id}'|byId\\('${id}'\\)|m/${id}\\.bin`).test(c)) bad.push(`${f} 寫死了車的代號 ${id}`);
}

/* three.js at the top holds only what is used */
{ const has = given('.'), lost = used('.').filter(n => !has.has(n)); if (lost.length) bad.push(`three.js 裡沒有 ${lost.join(', ')}，請執行 node dev/three.mjs`); }

/* what is generated: the list the installed app keeps, and in the page the modules and vehicle data to fetch at once (otherwise the browser finds them one layer of imports after the other) */
const wrap = list => list.reduce((o, f) => { const l = o[o.length - 1]; if ((l + f).length > 150) o.push(f); else o[o.length - 1] = l ? l + ', ' + f : f; return o; }, ['']).join(',\n  ');
const version = text('src/version.js').match(/VERSION = '([^']+)'/)[1], write = (f, change) => {
  const old = fs.existsSync(f) ? text(f) : '', now = change(old); if (now === old) return; if (only) bad.push(`${f} 的版號或檔案清單過期，請執行 node dev/files.mjs`); else { fs.writeFileSync(f, now); console.log(f + ' 已更新'); }
};
/* what each version has brought: the table in README.md, for the page */
{ const rows = (text('README.md').split('| 版本 | 日期 | 內容 |\n|---|---|---|\n')[1] || '').split('\n\n')[0].split('\n').map(l => l.match(/^\| ([\d.]+) \| ([\d-]+) \| (.*) \|$/)?.slice(1).map(s => s.replace(/`/g, ''))).filter(Boolean); if (!rows.length) bad.push('README.md 找不到版本紀錄的表格');
  write('data/notes.json', () => '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n'); note = rows[0]?.[0] === version ? rows[0][2] : ''; }
/* what the page brings onto the device at its first start (src/io/keep.js): the size of every model, and every sign it can write, for which the letters are fetched */
write('data/keep.json', () => JSON.stringify({ models: Object.fromEntries(fs.readdirSync('m').filter(f => f.endsWith('.bin')).sort().map(f => [f.slice(0, -4), fs.statSync('m/' + f).size])), letters: [...new Set(['index.html', 'data/cars.json', 'data/notes.json', ...all].map(f => f.endsWith('.js') ? code(f) : text(f)).join(''))].filter(c => c.codePointAt(0) > 126).sort().join('') }).replace(/(,"letters")/, '\n$1').replace('{"models":{', '{"models":{\n') + '\n');
write('sw.js', t => t.replace(/VERSION = '[^']*'/, `VERSION = '${version}'`).replace(/(\/\* note \*\/ )'[^']*'/, (_, a) => a + `'${note.replace(/['\\]/g, '')}'`).replace(/(\/\* files \*\/ )\[[\s\S]*?\](?=;)/, (_, a) => a + '[\n  ' + wrap(["'./'", ...found.map(f => `'${f}'`)]) + '\n]'));
write('index.html', t => t.replace(/(<!-- modules[^>]*-->\n)(<link rel="(?:modulepreload|preload)"[^\n]*\n)*/, (_, a) => a + '<link rel="preload" href="data/cars.json" as="fetch" crossorigin>\n' + found.filter(f => f.startsWith('src/') || f === 'three.js').map(f => `<link rel="modulepreload" href="${f}">\n`).join('')));
console.log(bad.length ? bad.join('\n') : `v${version}，${found.length} 個檔案，結構檢查通過`); process.exit(bad.length ? 1 : 0);
