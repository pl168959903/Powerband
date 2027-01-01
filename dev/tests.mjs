/* Every test there is: what it is called, how it is started and where it runs.
     node dev/tests.mjs                     the list
     node dev/tests.mjs page-phone log      these, on computers of GitHub, side by side, with the folder as it is now, also what is not committed yet.  all: every one
     node dev/tests.mjs here log            these, on this computer, one after the other
   A release (dev/release.mjs) runs all of them on GitHub. A test that has passed is not run again until something it can see has changed: a file of the web site, the test itself, or this file.

   A new test: one row in TESTS, nothing else.
     on     mac: it draws the 3D view, and a Mac has a graphics card.  linux: it does not, or not much.  here: it needs the vehicles' own repository, which is private
     takes  seconds there, about: the long ones are handed out first
     args   what else it is told, from { moved }: the vehicles that are not as they are online */
import { spawn } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { changed, contents, git, isDocs, run, snapshot, stray } from './git.mjs';

const CARS = '../powerband-cars';
/* the seat can only be looked at where the plan of its cockpit is */
const seats = () => (fs.existsSync(CARS + '/cars') ? fs.readdirSync(CARS + '/cars').filter(id => fs.existsSync(`${CARS}/cars/${id}/model/cockpit.json`)) : []);
/* more than this many changed vehicles are not tried one by one in the page; cams and shaders look at all there are anyway */
const some = ({ moved }) => moved.slice(0, 6);

export const TESTS = [
  { id: 'start', name: '開場', file: 'start.mjs', on: 'mac', takes: 150 },
  { id: 'turns', name: '切換場景', file: 'turns.mjs', on: 'mac', takes: 105 },
  { id: 'rest', name: '休息', file: 'rest.mjs', on: 'mac', takes: 75 },
  { id: 'smooth', name: '切換時不停頓', file: 'turns.mjs', args: () => ['smooth'], on: 'mac', takes: 65 },
  { id: 'levels', name: '畫質表', file: 'levels.mjs', on: 'mac', takes: 60 },
  { id: 'log', name: '日誌', file: 'log.mjs', on: 'mac', takes: 60 },
  { id: 'update', name: '更新', file: 'update.mjs', args: () => [online()], on: 'mac', takes: 60 },
  { id: 'model', name: '模型檢查', file: 'check.mjs', on: 'mac', takes: 30 },
  { id: 'page-desk', name: '網頁：電腦', file: 'page.mjs', args: q => ['desk', ...some(q)], on: 'linux', takes: 400 },
  { id: 'page-phone', name: '網頁：手機', file: 'page.mjs', args: q => ['phone', ...some(q)], on: 'linux', takes: 400 },
  { id: 'page-fit', name: '網頁：各種螢幕', file: 'page.mjs', args: () => ['fit'], on: 'linux', takes: 120 },
  { id: 'cams', name: '鏡頭', file: 'cams.mjs', on: 'linux', takes: 155 },
  { id: 'shaders', name: '每台車的著色器', file: 'turns.mjs', args: () => ['all'], on: 'linux', takes: 50 },
  { id: 'pics', name: '選車清單的照片', file: 'pics.mjs', args: () => ['check'], on: 'linux', takes: 50 },
  { id: 'ears', name: '耳朵', file: 'ears.mjs', on: 'linux', takes: 10 },
  { id: 'pops', name: '放炮', file: 'pops.mjs', on: 'linux', takes: 10 },
  { id: 'seat', name: '駕駛座', file: 'seat.mjs', args: seats, on: 'here', takes: 15 }
];
/* More Macs than this at a time are not lent to anyone, and whoever asks for one more waits for minutes. Of the others there are 15 left, and each test gets one */
const MACS = 5;

/* the web site as it is online, without what the test does not need: the copy that users have installed */
function online() {
  const to = path.join(fs.mkdtempSync(path.join(fs.realpathSync(process.env.RUNNER_TEMP || '/tmp'), 'pb-online-')), 'site');
  fs.mkdirSync(to);
  run('sh', ['-c', `git archive origin/main -- . ':!m' ':!lines' ':!check' | tar -x -C '${to}'`]);
  return to;
}

/* ---- what a test can see, and which have passed already ---- */

/* a program in this folder and those that it takes something from */
function family(file, known = new Set()) {
  if (known.has(file)) return known;
  known.add(file);
  for (const [, f] of fs.readFileSync(`dev/${file}`, 'utf8').matchAll(/from '\.\/([^']+\.mjs)'/g)) family(f, known);
  return known;
}
/* A short name for all that a test can see: the whole web site, its own program, the machine it gets. Rather too much than too little: what people only read and the other tests are left out, nothing else is */
function sight(test, { files, moved }) {
  const own = family(test.file),
    seen = [...files].filter(([f]) => !isDocs(f) && (!f.startsWith('dev/') || own.has(f.slice(4)))),
    args = test.id === 'update' ? git('rev-parse', 'origin/main:src') : test.args?.({ moved }) || [];
  return createHash('sha1').update(JSON.stringify([test.file, test.on, args, seen])).digest('hex').slice(0, 16);
}
/* kept beside the history, where git does not look at it: { what it saw: when it passed } */
const MEMORY = path.join(git('rev-parse', '--git-common-dir'), 'tests-passed.json');
const recall = () => { try { return JSON.parse(fs.readFileSync(MEMORY, 'utf8')); } catch (e) { return {}; } };
const remember = key => {
  const all = Object.entries({ ...recall(), [key]: Date.now() }).sort((a, b) => b[1] - a[1]).slice(0, 400);
  fs.writeFileSync(MEMORY, JSON.stringify(Object.fromEntries(all)));
};

/* ---- one computer ---- */

/* runs one; gives back { id, ok, took, said } */
export const one = (test, q) =>
  new Promise(done => {
    const t = Date.now(),
      p = spawn('node', [`dev/${test.file}`, ...(test.args?.(q) || [])], { stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    const end = ok => done({ id: test.id, ok, took: Math.round((Date.now() - t) / 1e3), said: said.replace(/^\(node:\d+\).*\n(Reparsing.*\n|To eliminate.*\n|\(Use `node.*\n)*/gm, '').trim().slice(0, 4000) });
    for (const s of [p.stdout, p.stderr]) s.on('data', d => (said += d));
    p.on('error', e => { said += e.message; end(false); });
    p.on('close', code => end(code === 0));
  });

/* ---- GitHub ---- */

/* Which computer does what: the Macs share their tests, the longest first and each to the one that has least to do; of the others every test has one. [{ name, os, tests }] */
function lanes(tests) {
  const macs = Array.from({ length: MACS }, () => ({ os: 'macos-latest', tests: [], sum: 0 }));
  for (const t of tests.filter(t => t.on === 'mac').sort((a, b) => b.takes - a.takes)) {
    const m = macs.reduce((a, b) => (b.sum < a.sum ? b : a));
    m.tests.push(t);
    m.sum += t.takes;
  }
  const all = [...macs.filter(m => m.tests.length), ...tests.filter(t => t.on === 'linux').map(t => ({ os: 'ubuntu-latest', tests: [t] }))];
  return all.map(l => ({ name: l.tests.map(t => t.name).join('、'), os: l.os, tests: l.tests.map(t => t.id).join(' ') }));
}

const MARK = 'TEST-RESULT ',
  sleep = s => new Promise(ok => setTimeout(ok, s * 1e3)),
  api = (...a) => JSON.parse(run('gh', ['api', ...a]) || 'null');
/* asks again when the network or GitHub has a bad moment */
async function patient(f, times = 5) {
  for (let i = 1; ; i++) try { return f(); } catch (e) { if (i >= times) throw e; await sleep(5 * i); }
}
const REPO = () => git('remote', 'get-url', 'origin').match(/([^/:]+\/[^/]+?)(\.git)?$/)[1];

/* runs them on that commit and tells each result as soon as it is there */
async function away(tests, { commit, moved }, tell) {
  const repo = REPO(),
    tag = `${commit.slice(0, 7)}-${Date.now().toString(36)}`,
    left = new Set(tests.map(t => t.id)),
    told = new Set();
  await patient(() => git('push', '-q', '--force', 'origin', `${commit}:refs/heads/tests`));
  await patient(() => run('gh', ['api', `repos/${repo}/actions/workflows/tests.yml/dispatches`, '-f', 'ref=main', '-f', `inputs[commit]=${commit}`, '-f', `inputs[tag]=${tag}`, '-f', `inputs[lanes]=${JSON.stringify(lanes(tests))}`, '-f', `inputs[moved]=${moved.join(' ')}`]));
  let id;
  for (let i = 0; !id; i++) {
    if (i > 30) throw new Error('GitHub 沒有開始跑測試，請看存放庫的 Actions 頁');
    await sleep(4);
    id = (await patient(() => api(`repos/${repo}/actions/runs?event=workflow_dispatch&per_page=10`))).workflow_runs.find(r => r.name.endsWith(tag) || r.display_title.endsWith(tag))?.id;
  }
  for (let over = false; !over; ) {
    await sleep(10);
    const { jobs } = await patient(() => api(`repos/${repo}/actions/runs/${id}/jobs?per_page=100`));
    over = jobs.length > 0 && jobs.every(j => j.status === 'completed');
    for (const j of jobs.filter(j => j.status === 'completed' && !told.has(j.id))) {
      const said = await patient(() => run('gh', ['api', `repos/${repo}/actions/jobs/${j.id}/logs`])).catch(() => '');
      for (const [, r] of said.matchAll(new RegExp(MARK + '(\\{.*\\})', 'g'))) { const o = JSON.parse(r); if (left.delete(o.id)) tell(o); }
      told.add(j.id);
    }
  }
  /* a computer that broke down, or did not get its browser */
  for (const t of left) tell({ id: t, ok: false, took: 0, said: `沒有跑完，請看 https://github.com/${repo}/actions/runs/${id}` });
}

/* ---- together ---- */

/* Runs what has not passed yet: on GitHub, and meanwhile here what can only run here. tell({ test, ok, took, said }) after each. Gives back those that failed */
export async function check(tests, { commit, moved }, tell = () => { }) {
  const q = { files: contents(commit), moved },
    done = recall(),
    keys = new Map(tests.map(t => [t.id, sight(t, q)])),
    todo = tests.filter(t => !done[keys.get(t.id)]),
    failed = [],
    result = r => {
      const test = TESTS.find(t => t.id === r.id);
      if (r.ok) remember(keys.get(r.id)); else failed.push({ test, ...r });
      tell({ test, ...r });
    };
  for (const test of tests) if (!todo.includes(test)) tell({ test, ok: true, took: 0, said: '', before: true });
  const far = todo.filter(t => t.on !== 'here'),
    near = async () => { for (const t of todo.filter(t => t.on === 'here')) result(await one(t, q)); };
  await Promise.all([far.length ? away(far, { commit, moved }, result) : null, near()]);
  return failed;
}
/* vehicles that are not as they are online */
export function moved(files = changed()) {
  const before = JSON.parse(git('show', 'origin/main:data/cars.json')).cars,
    now = JSON.parse(fs.readFileSync('data/cars.json', 'utf8')).cars;
  return now.filter(c => files.includes(`m/${c.id}.bin`) || JSON.stringify(c) !== JSON.stringify(before.find(x => x.id === c.id))).map(c => c.id);
}
/* those that can run at all: without the vehicles' own repository there is no seat to look at */
export const possible = () => TESTS.filter(t => t.on !== 'here' || t.args().length);
export const line = ({ test, ok, took, said, before }) =>
  before ? `${test.name}：之前已經通過，它用到的檔案都沒有變` : ok ? said.split('\n').filter(Boolean).slice(-2).join('；') || `${test.name}通過（${took} 秒）` : `${test.name}沒有通過（${took} 秒）：\n${said.split('\n').filter(Boolean).slice(0, 24).join('\n')}`;

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const [how, ...rest] = process.argv.slice(2),
    pick = ids => (ids.includes('all') ? possible() : ids.map(id => TESTS.find(t => t.id === id) || (console.log(`沒有「${id}」這項測試`), process.exit(1))));
  if (!how) for (const t of TESTS) console.log(`${t.id.padEnd(11)} ${{ mac: 'Mac', linux: 'Linux', here: '這裡' }[t.on].padEnd(6)} 約 ${String(t.takes).padStart(3)} 秒　${t.name}`);
  else if (how === 'here' || how === 'lane') {
    /* lane: one computer of GitHub at work; away() reads what it says */
    const q = { moved: how === 'lane' ? (process.env.MOVED || '').split(' ').filter(Boolean) : moved() };
    let bad = 0;
    for (const t of pick(rest)) {
      const r = await one(t, q);
      if (!r.ok) bad = 1;
      console.log(line({ test: t, ...r }));
      if (how === 'lane') console.log(MARK + JSON.stringify(r));
    }
    process.exit(bad);
  } else {
    const odd = stray();
    if (odd.length) { console.log('不認得的檔案，請移走或刪除（測試會把這個資料夾放上公開的存放庫）：', odd.slice(0, 10).join('、')); process.exit(1); }
    const t = Date.now(),
      failed = await check(pick([how, ...rest]), { commit: snapshot('測試用的暫時提交'), moved: moved() }, r => console.log(`${((Date.now() - t) / 1e3).toFixed(0).padStart(4)} 秒　${line(r)}`));
    console.log(failed.length ? `${failed.length} 項沒有通過：${failed.map(f => f.test.name).join('、')}` : '全部通過');
    process.exit(failed.length ? 1 : 0);
  }
}
