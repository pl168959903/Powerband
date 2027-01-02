/* 發版，一個指令做完：
     node dev/release.mjs 1.13.1 "一句說明"  [提交訊息的附加行 …]
     node dev/release.mjs try                 只檢查和測試，什麼都不改、不推送
   順序：確認沒有落後線上版 → 確認車輛資料和模型都編譯過、私人存放庫都推送了 → 改版號、離線清單（每台車的檔案各有自己的版次，手機只重新下載改過的）、README 版本紀錄、PROGRESS 的線上版本
   → 把這時候的資料夾存成一份提交，所有測試都測這一份（dev/tests.mjs，在 GitHub 的機器上同時跑）；引擎有改才在這裡量每台車的聲音
   → 推送那一份 → 等線上版號更新並核對檔案 → 列出私人頁面要更新的檔案。
   版號改好之後，資料夾裡可以繼續做別的事：發布的是存起來的那一份。有一步不對就停下來說明，修好後用同樣的指令再跑一次即可，已經通過、又沒被改到的測試不會重跑 */
import fs from 'fs'; import path from 'path'; import { execFile, spawn } from 'child_process'; import { createRequire } from 'module'; import { createHash } from 'crypto'; import { fileURLToPath } from 'url';
import { changed, contents, git, isLive, lines, run, snapshot, stray } from './git.mjs'; import { check, line, moved, possible } from './tests.mjs';
process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..')); const [next, note, ...trailer] = process.argv.slice(2), dry = next === 'try', stop = (...m) => { console.log('停止：' + m.join('\n')); process.exit(1); }, T0 = Date.now(), log = m => console.log(`${((Date.now() - T0) / 1e3).toFixed(0).padStart(4)} 秒　${m}`);
if (!dry && (!/^\d+\.\d+\.\d+$/.test(next || '') || !note)) stop('用法：node dev/release.mjs 1.13.1 "一句說明"，或 node dev/release.mjs try');
const sleep = s => new Promise(ok => setTimeout(ok, s * 1e3));
const text = f => fs.readFileSync(f, 'utf8'), CARS = '../powerband-cars', SITE = process.env.SITE || 'https://pl168959903.github.io/Powerband/';

/* 1. what is new against the version that is online */
try { git('fetch', '-q', 'origin', 'main'); } catch (e) { stop('連不到 GitHub，' + e.stderr); }
try { git('merge-base', '--is-ancestor', 'origin/main', 'HEAD'); } catch (e) { stop('線上的 main 有這裡沒有的提交，先合併：git rebase origin/main'); }
const was = git('rev-parse', 'origin/main'), old = git('show', 'origin/main:src/version.js'), at = (t, k) => t.match(new RegExp(k + " = '([^']+)'"))[1], oldV = at(old, 'VERSION');
const live = () => changed().filter(isLive), odd = stray();
if (odd.length) stop('不認得的檔案，請移走或刪除（公開存放庫不能放參考素材）：', ...odd.slice(0, 10));
const files = live(); if (!dry && !files.length) stop('網站的檔案都沒有改，不用發版。只改說明文件時直接提交就好'); const num = v => v.split('.').reduce((s, x) => s * 1000 + +x, 0); if (!dry && num(next) <= num(oldV)) stop(`線上已經是 v${oldV}，新版號要比它大`);
log(`線上是 v${oldV}，網站檔案改了 ${files.length} 個${files.length ? '：' + files.slice(0, 8).join('、') + (files.length > 8 ? ' …' : '') : ''}`);

/* 2. nothing forgotten in the vehicles' repository */
if (fs.existsSync(CARS + '/tools/compile.js')) {
  const need = createRequire(import.meta.url), C = need('../' + CARS + '/tools/compile.js'); let r; try { r = C.compile(); } catch (e) { stop('車輛資料有錯：', e.message); }
  if (path.resolve(fs.realpathSync(CARS + '/tools/site')) !== process.cwd()) stop(`${CARS}/tools/site 連到別的資料夾，先執行 ./car.sh <車>`);
  if (C.text(r) !== text('data/cars.json')) { const now = JSON.parse(text('data/cars.json')).cars; stop('data/cars.json 是舊的，先在 powerband-cars/tools 執行 node compile.js。不同的車：' + (r.out.filter(c => JSON.stringify(c) !== JSON.stringify(now.find(x => x.id === c.id))).map(c => c.id).join(' ') || '只有順序或數量不同')); }
  const m = need('../' + CARS + '/tools/made.js').check(); if (m.forgot.length) stop('模型改過，還沒放進網站：' + m.forgot.join(' ') + '。先在 powerband-cars/tools 執行 ./one <車>，看過再 ./one <車> save'); if (m.foreign.length) stop('網站的模型不是 ./one <車> save 放進去的：' + m.foreign.join(' ')); if (m.unknown.length) log('注意：無法判斷網站的模型是不是最新：' + m.unknown.join(' '));
  const g = (...a) => run('git', ['-C', CARS, ...a]).trim(); if (g('status', '--porcelain')) (dry ? log : stop)('powerband-cars 有還沒提交的改動，要先提交並推送，不然資料會遺失'); else { let n = '0'; try { n = g('rev-list', '--count', '@{u}..HEAD'); } catch (e) { } if (n !== '0') (dry ? log : stop)(`powerband-cars 有 ${n} 個提交還沒推送`); }
  log(`車輛資料是最新的（${r.dirs.length} 台核對過）`);
} else { if (files.some(f => /^(m\/|data\/(cars\.json|rider\.bin)$)/.test(f))) stop('模型或車輛資料有改，但這裡沒有 powerband-cars，無法核對。先執行 ./car.sh <車>'); log('沒有下載 powerband-cars，車輛資料也沒有改，略過核對'); }

/* 3. version, list of files, notes */
if (!dry) {
  const fresh = files.map(f => f.match(/^m\/(.+)\.bin$/)?.[1]).filter(id => id && fs.existsSync(`m/${id}.bin`));
  const day = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10), row = `| ${next} | ${day} | ${note} |`, head = '| 版本 | 日期 | 內容 |\n|---|---|---|\n';
  fs.writeFileSync('src/version.js', text('src/version.js').replace(/VERSION = '[^']*'/, `VERSION = '${next}'`).replace(/TRIAL = \d+/, 'TRIAL = 0'));
  const R = lines(text('README.md').split(head)[1] || '').length ? text('README.md').split('\n').filter(l => !l.startsWith(`| ${next} |`)).join('\n') : stop('README.md 找不到版本紀錄的表格'); fs.writeFileSync('README.md', R.replace(head, () => head + row + '\n'));
  fs.writeFileSync('PROGRESS.md', text('PROGRESS.md').replace(/更新：[\d-]+｜線上版本：\*\*v[\d.]+\*\*/, `更新：${day}｜線上版本：**v${next}**`)); log(`版號 v${next}${fresh.length ? `，有新模型的車：${fresh.length > 12 ? fresh.length + ' 台' : fresh.join(' ')}` : ''}`);
}
try { log(run('node', ['dev/files.mjs', ...(dry ? ['--check'] : [])]).trim().split('\n').pop()); } catch (e) { stop('結構檢查沒有通過：', e.stdout); }

/* 4. From here on everything is about one commit: the folder as it is now. Nothing that is changed afterwards gets into it. All tests (tests.mjs) at the same time; those that only need looking at the engine's sound are measured here */
const commit = snapshot(`v${next} ${note}`, ...(trailer.length ? [trailer.join('\n')] : [])), out = live(), head = git('rev-parse', 'HEAD'), cars = moved(files);
const sound = files.some(f => /^src\/sim\/core\.js$|^data\/cars\.json$/.test(f)); if (sound && !fs.existsSync(CARS + '/tools/snd')) stop('引擎程式有改，要量聲音，但這裡沒有 powerband-cars。先執行 ./car.sh <車>');
const heard = () => new Promise(ok => { let o = ''; const p = spawn('./snd', ['all'], { cwd: CARS + '/tools', stdio: ['ignore', 'pipe', 'pipe'] }); p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('error', e => ok([1, e.message])); p.on('close', n => ok([n, o])); });
let failed, noise; try { [failed, noise] = await Promise.all([check(possible(), { commit, moved: cars }, r => log(line(r))), sound ? heard() : [0, '']]); } catch (e) { stop('測試沒有跑起來：', e.stderr || e.message, '網站沒有更新。GitHub 一時不能用的話，過一會用同樣的指令再跑一次'); }
if (sound) log(noise[0] ? '聲音沒有通過' : lines(noise[1]).slice(-1)[0] || '聲音通過'); if (cars.length > 6) log(`改了 ${cars.length} 台車，網頁只試了前 6 台`);
if (failed.length || noise[0]) stop(failed.map(f => f.test.name).concat(noise[0] ? '聲音' : []).join('、') + '沒有通過，網站沒有更新', ...(noise[0] ? [lines(noise[1]).slice(0, 24).join('\n'), '聲音是使用者同意的新樣子時，先執行 ./snd base <車>，提交後再發版'] : [])); if (dry) { log('檢查都通過，沒有改任何檔案'); process.exit(); }

/* 5. online. The branch that is checked out here moves on to what was released, and what has been changed in the folder meanwhile stays as it is */
for (let i = 0; ; i++) try { git('push', '-q', 'origin', `${commit}:main`); break; } catch (e) { if (i >= 4 || /rejected|denied|403/.test(e.stderr)) stop('推送失敗，網站沒有更新：', e.stderr); await sleep(2 ** (i + 1)); } if (git('rev-parse', 'HEAD') === head) git('reset', '-q', commit); else log('注意：測試時這裡有新的提交，請執行 git rebase origin/main'); log('已推送，等 GitHub 更新網站');
const load = f => { try { return run('curl', ['-fsSL', '--compressed', '--max-time', '30', `${SITE}${f}?r=${Date.now()}`], { encoding: 'buffer' }); } catch (e) { return Buffer.alloc(0); } }, sha = b => createHash('sha1').update(b).digest('hex');
for (let i = 0; !load('src/version.js').toString().includes(`'${next}'`); i++) { if (i > 40) stop('推送成功，但 7 分鐘後線上還是舊版，請看 GitHub 的 Actions 頁'); await sleep(10); }
const there = contents(commit), mine = f => run('git', ['cat-file', 'blob', there.get(f)], { encoding: 'buffer' }), gone = out.filter(f => !there.has(f)), put = out.filter(f => there.has(f)), diff = [], q = [...put]; await Promise.all(Array(8).fill(0).map(async () => { while (q.length) { const f = q.shift(), b = await new Promise(ok => execFile('curl', ['-fsSL', '--compressed', '--retry', '3', '--max-time', '60', `${SITE}${f}?r=${Date.now()}`], { encoding: 'buffer', maxBuffer: 1 << 28 }, (e, o) => ok(e ? Buffer.alloc(0) : o))); if (sha(b) !== sha(mine(f))) diff.push(f); } })); log(`線上已經是 v${next}，` + (diff.length ? `但這些檔案不同：${diff.join('、')}` : `改過的 ${put.length} 個檔案都和這裡相同`));
const page = put.filter(f => f !== 'sw.js' && !/^icons\/|^manifest|\.md$/.test(f)); console.log(`私人頁面要更新的檔案（${page.length} 個，路徑相同）：${page.filter(f => !/^(m|lines)\//.test(f)).join(' ')}${['m', 'lines'].map(k => [k, page.filter(f => f.startsWith(k + '/')).map(f => f.slice(k.length + 1, -4))]).filter(q => q[1].length).map(([k, l]) => `\n${k}/（${l.length} 台）：${l.length > 60 ? '全部' : l.join(' ')}`).join('')}` + (gone.length ? `\n要移除：${gone.join(' ')}` : '')); console.log(`要復原這一版：git restore --source=${was.slice(0, 7)} --staged --worktree . 再提交、推送到 main`); process.exit(diff.length ? 1 : 0);
