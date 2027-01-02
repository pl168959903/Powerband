/* Every test there is: what it is called, how it is started and where it runs.
     node dev/tests.mjs                     the list
     node dev/tests.mjs page-phone log      these, on computers of GitHub, side by side, with the folder as it is now, also what is not committed yet.  all: every one
     node dev/tests.mjs here log            these, on this computer, one after the other
   A release (dev/release.mjs) runs all of them on GitHub. While a computer is not there yet, this one starts with its tests; so a release gets through without GitHub too, only slower. A test that has passed is not run again until something it can see has changed: a file of the web site, the test itself, or this file.

   A new test: one row in TESTS, nothing else.
     on     mac: it draws the 3D view, and a Mac has a graphics card.  linux: it does not, or not much.  here: it needs the vehicles' own repository, which is private, or this computer does it sooner than one of GitHub
     takes  seconds there, about: the long ones are handed out first
     args   what else it is told, from { moved }: the vehicles that are not as they are online */
import { spawn } from 'child_process';
import { createHash } from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { changed, contents, git, isDocs, run, snapshot, stray } from './git.mjs';

const CARS = '../powerband-cars';
/* the seat can only be looked at where the plan of its cockpit is */
const seats = () =>
  fs.existsSync(CARS + '/cars') ? fs.readdirSync(CARS + '/cars').filter(id => fs.existsSync(`${CARS}/cars/${id}/model/cockpit.json`)) : [];
/* more than this many changed vehicles are not tried one by one in the page; cams and shaders look at all there are anyway */
const some = ({ moved }) => moved.slice(0, 6);

export const TESTS = [
  { id: 'start', name: '開場', file: 'start.mjs', on: 'mac', takes: 150 },
  { id: 'turns', name: '切換場景', file: 'turns.mjs', on: 'mac', takes: 105 },
  { id: 'rest', name: '休息', file: 'rest.mjs', on: 'mac', takes: 75 },
  { id: 'smooth', name: '切換時不停頓', file: 'turns.mjs', args: () => ['smooth'], on: 'mac', takes: 65 },
  { id: 'levels', name: '畫質表', file: 'levels.mjs', on: 'mac', takes: 60 },
  { id: 'log', name: '日誌', file: 'log.mjs', on: 'mac', takes: 60 },
  { id: 'bare', name: '沒有車和路的示範場景', file: 'bare.mjs', on: 'mac', takes: 30 },
  { id: 'update', name: '更新', file: 'update.mjs', args: () => [online()], on: 'mac', takes: 60 },
  { id: 'sums', name: '核對檔案', file: 'sums.mjs', on: 'linux', takes: 60 },
  { id: 'model', name: '模型檢查', file: 'check.mjs', on: 'mac', takes: 30 },
  { id: 'page-desk', name: '網頁：電腦', file: 'page.mjs', args: q => ['desk', ...some(q)], on: 'mac', takes: 200 },
  { id: 'page-phone', name: '網頁：手機', file: 'page.mjs', args: q => ['phone', ...some(q)], on: 'mac', takes: 200 },
  { id: 'page-fit', name: '網頁：各種螢幕', file: 'page.mjs', args: () => ['fit'], on: 'here', takes: 55 },
  { id: 'cams', name: '鏡頭', file: 'cams.mjs', on: 'linux', takes: 155 },
  { id: 'shaders', name: '每台車的著色器', file: 'turns.mjs', args: () => ['all'], on: 'linux', takes: 50 },
  { id: 'pics', name: '選車清單的照片', file: 'pics.mjs', args: () => ['check'], on: 'linux', takes: 50 },
  { id: 'ears', name: '耳朵', file: 'ears.mjs', on: 'linux', takes: 10 },
  { id: 'pops', name: '放炮', file: 'pops.mjs', on: 'linux', takes: 10 },
  { id: 'seat', name: '駕駛座', file: 'seat.mjs', args: seats, on: 'here', takes: 15 }
];
/* More Macs than this at a time are not lent to anyone, and whoever asks for one more waits for minutes. Of the others there are 15 left, and each test gets one */
const MACS = 5;
/* Seconds after which a Mac that has not come is asked for anew. GitHub looks for one when it is asked, and if there is none at that moment, only five minutes later again (measured 2027-01-01); whoever asks again has one in about a minute */
const AGAIN = 20;
/* seconds after which this computer takes over tests that still wait for one */
const WAIT = 60;

/* the web site as it is online, without what the test does not need: the copy that users have installed */
function online() {
  const to = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pb-online-')), 'site');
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
  return createHash('sha1')
    .update(JSON.stringify([test.file, test.on, args, seen]))
    .digest('hex')
    .slice(0, 16);
}
/* kept beside the history, where git does not look at it: { what it saw: when it passed } */
const MEMORY = path.join(git('rev-parse', '--git-common-dir'), 'tests-passed.json');
const recall = () => {
  try {
    return JSON.parse(fs.readFileSync(MEMORY, 'utf8'));
  } catch (e) {
    return {};
  }
};
const remember = key => {
  const all = Object.entries({ ...recall(), [key]: Date.now() })
    .sort((a, b) => b[1] - a[1])
    .slice(0, 400);
  fs.writeFileSync(MEMORY, JSON.stringify(Object.fromEntries(all)));
};

/* ---- one computer ---- */

/* runs one, in the folder given, until signal says stop; gives back { id, ok, took, said } */
const one = (test, q, cwd = '.', signal) =>
  new Promise(done => {
    const t = Date.now(),
      p = spawn('node', [`dev/${test.file}`, ...(test.args?.(q) || [])], { cwd, signal, stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    const end = ok =>
      done({
        id: test.id,
        ok,
        took: Math.round((Date.now() - t) / 1e3),
        said: said
          .replace(/^\(node:\d+\).*\n(Reparsing.*\n|To eliminate.*\n|\(Use `node.*\n)*/gm, '')
          .trim()
          .slice(0, 4000)
      });
    for (const s of [p.stdout, p.stderr]) s.on('data', d => (said += d));
    p.on('error', e => {
      said += e.message;
      end(false);
    });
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
  for (let i = 1; ; i++)
    try {
      return f();
    } catch (e) {
      if (i >= times) throw e;
      await sleep(5 * i);
    }
}
const REPO = () => git('remote', 'get-url', 'origin').match(/([^/:]+\/[^/]+?)(\.git)?$/)[1];

/* Runs them on that commit. open: those without a result yet, by name; waiting: of these, the ones whose computer has not come. tell(result) as soon as there is one.
   The Macs are asked for one by one, so that each can be asked for anew; the others come at once, all together */
async function away({ commit, moved }, open, waiting, tell) {
  const actions = `repos/${REPO()}/actions`,
    plan = lanes([...open.values()]),
    since = Date.now();
  await patient(() => git('push', '-q', '--force', 'origin', `${commit}:refs/heads/tests`));
  const ask = lanes =>
    patient(() => {
      const input = {
        commit,
        tag: `${commit.slice(0, 7)} ${lanes.map(l => l.tests).join(' ')}`.slice(0, 80),
        lanes: JSON.stringify(lanes),
        moved: moved.join(' ')
      };
      return api(
        `${actions}/workflows/tests.yml/dispatches`,
        ...['-f', 'ref=main', '-F', 'return_run_details=true'],
        ...Object.entries(input).flatMap(([k, v]) => ['-f', `inputs[${k}]=${v}`])
      ).workflow_run_id;
    });
  const cancel = id => {
    try {
      run('gh', ['api', '-X', 'POST', `${actions}/runs/${id}/cancel`]);
    } catch (e) {
      /* it was over */
    }
  };
  const left = lanes => lanes.map(l => ({ ...l, tests: l.tests.split(' ').filter(n => open.has(n)) })).filter(l => l.tests.length);
  /* gives back whether the computers came; if not, they are to be asked for anew */
  const come = async (lanes, again) => {
    const id = await ask(lanes),
      t = Date.now(),
      read = new Set();
    for (;;) {
      await sleep(6);
      if (!left(lanes).length) return (cancel(id), true);
      const { jobs } = await patient(() => api(`${actions}/runs/${id}/jobs?per_page=100`));
      for (const j of jobs) {
        const names = (lanes.find(l => l.name === j.name)?.tests || '').split(' ').filter(n => open.has(n));
        if (j.status === 'in_progress') for (const n of names) waiting.delete(n);
        if (j.status !== 'completed' || read.has(j.id)) continue;
        read.add(j.id);
        const said = await patient(() => run('gh', ['api', `${actions}/jobs/${j.id}/logs`])).catch(() => '');
        for (const [, r] of said.matchAll(new RegExp(MARK + '(\\{.*\\})', 'g'))) tell(JSON.parse(r));
        /* a computer that broke down, or did not get its browser */
        for (const n of names) if (open.has(n)) waiting.add(n);
      }
      if (jobs.length && jobs.every(j => j.status === 'completed')) return true;
      if (!jobs.every(j => j.status === 'queued')) continue;
      if (Date.now() - since > WAIT * 1e3) for (const l of left(lanes)) for (const n of l.tests) waiting.add(n);
      if (again && Date.now() - t > AGAIN * 1e3) return (cancel(id), false);
    }
  };
  const lot = async (lanes, again) => {
    for (let now = lanes; now.length; now = left(lanes).map(l => ({ ...l, tests: l.tests.join(' ') }))) if (await come(now, again)) return;
  };
  const mac = l => l.os.startsWith('mac');
  await Promise.all([
    lot(
      plan.filter(l => !mac(l)),
      false
    ),
    ...plan.filter(mac).map(l => lot([l], true))
  ]);
}

/* ---- together ---- */

/* Runs what has not passed yet, on GitHub and here. tell({ test, ok, took, said }) after each. Gives back those that failed */
export async function check(tests, { commit, moved }, tell = () => {}) {
  const q = { files: contents(commit), moved },
    done = recall(),
    keys = new Map(tests.map(t => [t.id, sight(t, q)])),
    todo = tests.filter(t => !done[keys.get(t.id)]),
    open = new Map(todo.map(t => [t.id, t])),
    waiting = new Set(todo.filter(t => t.on === 'here').map(t => t.id)),
    failed = [];
  /* what this computer is at: { id, stop } */
  let busy = null;
  for (const test of tests) if (!open.has(test.id)) tell({ test, ok: true, took: 0, said: '', before: true });
  /* the first one to say something about a test is believed */
  const result = r => {
    const test = open.get(r.id);
    if (!open.delete(r.id)) return;
    waiting.delete(r.id);
    if (busy?.id === r.id) busy.stop.abort();
    if (r.ok) remember(keys.get(r.id));
    else failed.push({ test, ...r });
    tell({ test, ...r });
  };
  const far = new Map(todo.filter(t => t.on !== 'here').map(t => [t.id, t]));
  const there = async () => {
    try {
      if (far.size)
        await away({ commit, moved }, far, waiting, r => {
          far.delete(r.id);
          result(r);
        });
    } catch (e) {
      tell({ trouble: `GitHub 幫不上忙（${(e.stderr || e.message).trim().split('\n').pop()}），剩下的在這裡跑` });
    }
    for (const id of far.keys()) waiting.add(id);
  };
  /* in a copy of that commit: what is done in the folder meanwhile is not looked at */
  const here = async () => {
    let folder;
    try {
      while (open.size) {
        /* the short ones first: a Mac may still come for the long ones */
        const id = [...waiting].filter(id => open.has(id)).sort((a, b) => open.get(a).takes - open.get(b).takes)[0];
        if (!id) {
          await sleep(3);
          continue;
        }
        if (!folder) {
          folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-tests-')) + '/Powerband';
          git('worktree', 'add', '-q', '--detach', folder, commit);
        }
        busy = { id, stop: new AbortController() };
        far.delete(id);
        const r = await one(open.get(id), q, folder, busy.stop.signal);
        busy = null;
        result(r);
      }
    } finally {
      if (folder) git('worktree', 'remove', '--force', folder);
    }
  };
  await Promise.all([there(), here()]);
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
export const line = ({ test, ok, took, said, before, trouble }) =>
  trouble ||
  (before
    ? `${test.name}：之前已經通過，它用到的檔案都沒有變`
    : ok
      ? said.split('\n').filter(Boolean).slice(-2).join('；') || `${test.name}通過（${took} 秒）`
      : `${test.name}沒有通過（${took} 秒）：\n${said.split('\n').filter(Boolean).slice(0, 24).join('\n')}`);

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.chdir(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const [how, ...rest] = process.argv.slice(2),
    pick = ids =>
      ids.includes('all') ? possible() : ids.map(id => TESTS.find(t => t.id === id) || (console.log(`沒有「${id}」這項測試`), process.exit(1)));
  if (!how)
    for (const t of TESTS)
      console.log(
        `${t.id.padEnd(11)} ${{ mac: 'Mac', linux: 'Linux', here: '這裡' }[t.on].padEnd(6)} 約 ${String(t.takes).padStart(3)} 秒　${t.name}`
      );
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
    if (odd.length) {
      console.log('不認得的檔案，請移走或刪除（測試會把這個資料夾放上公開的存放庫）：', odd.slice(0, 10).join('、'));
      process.exit(1);
    }
    const t = Date.now(),
      failed = await check(pick([how, ...rest]), { commit: snapshot('測試用的暫時提交'), moved: moved() }, r =>
        console.log(`${((Date.now() - t) / 1e3).toFixed(0).padStart(4)} 秒　${line(r)}`)
      );
    console.log(failed.length ? `${failed.length} 項沒有通過：${failed.map(f => f.test.name).join('、')}` : '全部通過');
    process.exit(failed.length ? 1 : 0);
  }
}
