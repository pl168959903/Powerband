/* node dev/files.mjs --signs   prints every sign that the page writes, for dev/fonts.py
   node dev/files.mjs           copies the version and the list of files into sw.js and index.html, then checks the structure of src/
   node dev/files.mjs --check   only checks. The deployment runs this and stops when something is wrong or out of date */
import fs from 'fs'; import path from 'path'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url';
import { fresh as drawn, group, held } from './lines.mjs'; import { given, used } from './names.mjs'; import { stale } from './pics.mjs'; import { small } from './small.mjs';
process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
let note = ''; const only = process.argv.includes('--check'), bad = [], text = f => fs.readFileSync(f, 'utf8'), code = f => text(f).replace(/\/\*[\s\S]*?\*\//g, '');

/* what there is for each vehicle: its 3D model, itself as lines, its photograph for the list (data/cards.bin). They have to be there and belong together; the size and the edition of each file go into src/io/made.js. LOOK: what the pictures look like that the device takes of them itself (src/io/pictures.js): it changes with the program of the scenes and views, and then they are taken anew */
{ const cars = fs.readdirSync('m').filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).sort(), groups = [...new Set(cars.map(group))].sort(), packs = Object.fromEntries(groups.map(g => [g, held(g)])), names = l => `${l.slice(0, 8).join(' ')}${l.length > 8 ? ` … 共 ${l.length} 台` : ''}`, say = (l, m) => { if (l.length) bad.push(`${m}：${names(l)}`); };
  say(cars.filter(id => !drawn(id, packs[group(id)][id] || null)), '線條檔不是由現在的模型做的，請執行 node dev/lines.mjs'); say(stale(), '選車清單的照片不是由現在的模型拍的，請執行 node dev/pics.mjs'); say(cars.filter(id => small(fs.readFileSync(`m/${id}.bin`))), '模型檔沒有壓縮，請執行 node dev/small.mjs'); say([...Object.values(packs).flatMap(Object.keys).filter(id => !cars.includes(id)), ...fs.readdirSync('lines').filter(f => !groups.includes(f.slice(0, -4)))], 'lines/ 裡有多的車或檔案，請執行 node dev/lines.mjs');
  const look = createHash('sha1').update(['src/render', 'src/view3d', 'src/ui/pages/listen'].flatMap(d => fs.readdirSync(d, { recursive: true }).map(f => path.posix.join(d, f.split(path.sep).join('/')))).filter(f => /\/(render|view3d|views|places|previews)[/.].*js$/.test(f)).sort().map(code).join('\n')).digest('hex').slice(0, 7);
  const edition = b => createHash('sha1').update(b).digest('hex').slice(0, 7), f = 'src/io/made.js', now = '/* Written by dev/files.mjs: the files of each vehicle, by kind, as [bytes, edition], and for the lines, which share files, [part of the bytes, edition, file]. The edition comes from the content, so a file is fetched again only when it has changed */\nexport const MADE = {\n' + Object.entries({ m: id => { const b = fs.readFileSync(`m/${id}.bin`); return `[${b.length}, '${edition(b)}']`; }, lines: id => { const g = group(id), b = fs.readFileSync(`lines/${g}.bin`), all = Object.values(packs[g]).reduce((n, q) => n + q.length, 0); return `[${Math.round(b.length * packs[g][id].length / all)}, '${edition(b)}', '${g}']`; } }).map(([k, of]) => `  ${k}: { ${cars.map(id => `${/^[a-z]/.test(id) ? id : `'${id}'`}: ${of(id)}`).join(', ')} }`).join(',\n') + '\n};\n' + `export const LOOK = '${look}';\n`;
  if (!fs.existsSync(f) || text(f) !== now) { if (only) bad.push(`${f} 過期，請執行 node dev/files.mjs`); else { fs.writeFileSync(f, now); console.log(f + ' 已更新'); } } }

/* every file the page needs, found by following index.html and the imports from there */
const EXTRA = ['data/cars.json', 'data/cards.bin', 'data/notes.json', 'manifest.webmanifest', 'icons/icon-192.png', ...fs.readdirSync('fonts').map(f => 'fonts/' + f)], found = [], from = {};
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

/* who may use whom: a layer only knows the ones named here. sim/ and view3d/ do not know the log either: they work without this page, and are handed a function to say things with. app.js joins them, start.js is the way in; these two may use everything */
const LAYERS = { sim: ['sim'], io: ['io'], audio: ['audio', 'sim'], render: ['render'], physics: ['physics'], view3d: ['view3d', 'render', 'physics', 'sim', 'io'], diary: ['diary', 'audio', 'io'], ui: ['ui', 'diary', 'audio', 'view3d', 'render', 'sim', 'io'] }, STATE = ['audio', 'diary', 'ui'], layer = f => f.split('/').length > 2 ? f.split('/')[1] : '';
const all = fs.readdirSync('src', { recursive: true }).map(f => 'src/' + f.split(path.sep).join('/')).filter(f => f.endsWith('.js'));
const DOORS = ['index.js', 'parts.js', 'options.js', 'figures.js'];
const INPUTS = [...fs.readdirSync('src/render/inputs').map(f => 'src/render/inputs/' + f), 'src/view3d/kit/mood.js'].flatMap(f => [...code(f).matchAll(/^export const ([A-Z][a-z]\w*) = \{/gm)].map(m => [m[1], f]));
const ids = JSON.parse(text('data/cars.json')).cars.map(c => c.id), OUTSIDE = /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|caches|serviceWorker)\b/;
for (const f of all) {
  const c = code(f), l = layer(f); if (!found.includes(f)) bad.push(`${f} 沒有任何檔案載入它`);
  if (f === 'src/io/made.js') continue; if (l !== 'io') { const m = c.match(OUTSIDE); if (m) bad.push(`${f} 用到 ${m[1]}，只有 src/io/ 可以碰網路和儲存`); }
  if (l) for (const t of from[f] || []) { const to = layer(t); if (to ? !LAYERS[l]?.includes(to) : /app\.js|start\.js|edit\.js|drive\.js/.test(t) && l !== 'ui' && !(l === 'diary' && /drive\.js/.test(t)) || /^src\/log\.js$/.test(t) && ['sim', 'render', 'view3d'].includes(l) || /state\.js/.test(t) && !STATE.includes(l)) bad.push(`${f} 不該使用 ${t}`); }
  /* the interface is a tree: the frame knows no page, a page no other page, and what belongs to a view is used by nothing outside it */
  if (l === 'ui') for (const t of from[f] || []) { const at = q => q.match(/^src\/ui\/pages\/([^/]+)\//)?.[1], view = q => q.match(/^(src\/ui\/pages\/[^/]+\/views\/[^/]+)\//)?.[1], mine = view(f), its = view(t); if (f.startsWith('src/ui/frame/') && t.startsWith('src/ui/') && !t.startsWith('src/ui/frame/') || at(f) && t.startsWith('src/ui/') && !t.startsWith('src/ui/frame/') && at(t) !== at(f) || its && its !== mine && !/\/views\/index\.js$/.test(f)) bad.push(`${f} 不該使用 ${t}：介面是一層層的，只能用自己這一層和框架`); }
  /* the drawing can be taken to another page: what lies in render/ uses nothing outside it but three.js */
  const DRAW = 'src/render/'; if (f.startsWith(DRAW)) { for (const t of from[f] || []) if (!t.startsWith(DRAW) && t !== 'three.js') bad.push(`${f} 不可以使用 ${t}：render/ 只能使用自己裡面的檔案和 three.js`); }
  /* and whoever uses it comes in by one of its three doors */
  else for (const t of from[f] || []) if (t.startsWith(DRAW) && !DOORS.includes(t.slice(DRAW.length))) bad.push(`${f} 不可以直接使用 ${t}：外面只能用 render/ 的 ${DOORS.join('、')}`);
  /* figures that every shader reads (render/inputs/, kit/mood.js) are changed by the file that holds them and by nobody else */
  for (const [name, home] of INPUTS) if (f !== home && new RegExp(`\\b${name}\\.\\w+\\.value(\\.\\w+)?\\s*([-+*/]?=[^=]|\\+\\+|--|\\.(set\\w*|copy|add\\w*|sub\\w*|multiply\\w*|normalize|lerp\\w*)\\()`).test(c)) bad.push(`${f} 直接改了 ${name} 的數字，只有 ${home} 可以改`);
  for (const id of ids) if (new RegExp(`(preset\\.|\\b)id === '${id}'|byId\\('${id}'\\)|m/${id}\\.bin`).test(c)) bad.push(`${f} 寫死了車的代號 ${id}`);
}

/* the renderer and the springs are copies of a version from the repositories render-engine and physics-engine: nobody changes them here (take.mjs there puts another one in its place, and writes sum.txt) */
for (const [dir, home] of [['src/render', 'render-engine'], ['src/physics', 'physics-engine']]) { const h = createHash('sha256'); for (const f of fs.readdirSync(dir, { recursive: true }).map(f => f.split(path.sep).join('/')).sort()) if (f !== 'sum.txt' && fs.statSync(path.join(dir, f)).isFile()) h.update(f + '\n').update(fs.readFileSync(path.join(dir, f))); const [v, was] = text(dir + '/sum.txt').trim().split(' '); if (h.digest('hex') !== was || v === 'now') bad.push(`${dir}/ 不是 ${v} 原來的樣子：請改在 ${home}，編一個版號，再用那裡的 take.mjs 拿過來`); }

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
/* the letters: the fonts hold only the signs the page can write */
/* what the deployment copies (.github/workflows/pages.yml) must be there, or it fails after the push */
for (const f of (text('.github/workflows/pages.yml').match(/cp -r (.*) _site/)?.[1] || '').split(' ')) if (!f.includes('*') && !fs.existsSync(f)) bad.push(`部署設定 pages.yml 要複製「${f}」，但沒有這個檔案或資料夾`);
{ const signs = [...new Set(['index.html', 'data/cars.json', 'data/notes.json', ...all, ...beside.filter(f => f.startsWith(CHECK))].map(f => f.endsWith('.js') ? code(f) : text(f)).join(''))].filter(c => c.codePointAt(0) > 126).sort().join(''); if (process.argv.includes('--signs')) { process.stdout.write(signs); process.exit(); }
  const has = new Set(text('dev/signs.txt')), lost = [...signs].filter(c => !has.has(c)); if (lost.length) bad.push(`字型檔裡沒有這些字：${lost.slice(0, 30).join('')}，請執行 python3 dev/fonts.py`); }
write('sw.js', t => t.replace(/VERSION = '[^']*'/, `VERSION = '${version}'`).replace(/(\/\* note \*\/ )'[^']*'/, (_, a) => a + `'${note.replace(/['\\]/g, '')}'`).replace(/(\/\* files \*\/ )\[[\s\S]*?\](?=;)/, (_, a) => a + '[\n  ' + wrap(["'./'", ...found.map(f => `'${f}'`)]) + '\n]'));
write('index.html', t => t.replace(/(<!-- modules[^>]*-->\n)(<link rel="(?:modulepreload|preload)"[^\n]*\n)*/, (_, a) => a + '<link rel="preload" href="data/cars.json" as="fetch" crossorigin>\n' + found.filter(f => f.startsWith('src/') || f === 'three.js').map(f => `<link rel="modulepreload" href="${f}">\n`).join('')));
/* a fingerprint of every file, for the private page (src/io/sums.js), but for what only an installed app needs: it holds 512 files at most, so those stay away. Last of all: nothing may be written after it. The page itself is known by what stands in it, as the place that shows it may add to it */
{ const sum = b => createHash('sha256').update(b).digest('hex'), blank = t => t.replace(/(<meta name="edition" content=")[^"]*/, '$1'), page = sum(blank(text('index.html'))).slice(0, 12); write('index.html', t => t.replace(/(<meta name="edition" content=")[^"]*/, (_, a) => a + page));
  const name = `v${version}`; write('data/sums.json', () => JSON.stringify({ name, page, files: Object.fromEntries(found.filter(f => !/^icons\/|^manifest/.test(f)).sort().map(f => [f, sum(fs.readFileSync(f))])) }, null, 1) + '\n'); }
/* this is run after every change and after every merge, so here it says which tests to try now; a release finds out much later */
if (!only && !bad.length) { const { needed } = await import('./tests.mjs'), ids = needed().picked.map(q => q.test.id); if (ids.length) console.log(`和線上不同的地方要跑 ${ids.length} 支測試：${ids.join(' ')}。用 node dev/tests.mjs need run，通過過的不會重跑`); }
console.log(bad.length ? bad.join('\n') : `v${version}，${found.length} 個檔案，結構檢查通過`); process.exit(bad.length ? 1 : 0);
