/* What does each effect cost on this device? The same way is gone through the same scene again and again, at the best level, each time with one effect taken back, or the other way round, drawn in full (RUNS). Any app that draws with this renderer can be measured so, and as all of them are measured alike, their figures can be held against each other.
   Every run draws the same pictures: the time in the picture goes on by STEP with each of them, however long it took. They are drawn one right after the other, not in step with the screen, so that the chip is never idle: what counts is how long all of them took. The figure that the chip gives for itself also holds its waiting, and it slows down when it has little to do.
   The unchanged picture is taken several times, as a phone gets slower while it gets warm: each run is compared with what lies between the two around it.
   Before all that it goes its way for a while as it does in use, in step with the screen, and notes every picture that took far too long, with what was different about it */
import { choices, OPTIONS } from './options.js';
import { clamp } from './tools/math.js';
import { steps } from './tools/steps.js';

const RUNS = [{}, { twin: 'high' }, { floor: 'off' }, { pixels: 'mid' }, { mirrors: 'off' }, { corners: 'off' }, { edges: 'low' }, {}, { mirrors: 'off', corners: 'off', edges: 'low' }, { around: 'off' }, { air: 'off' }, { shape: 'low' }, { twin: 'high' }, {}];
/* WARM: pictures before it counts, MANY: those that count.  DRIVE: seconds in step with the screen, the first EASE of them do not count.  PATIENCE: so long it waits for the place or the shapes, ms */
const STEP = 1 / 60, WARM = 40, MANY = 300, DRIVE = 20, EASE = 2, PATIENCE = 120000;
/* a picture is a stutter when it took so many times as long as the usual one, and at least so many ms more */
const LATE = 1.6, MORE = 8, BUSY = 1.5;

/* the same small sum every time: takes longer only when the device itself is slower just then, because its clock is down or something else is at work. It has to stay small: three milliseconds of it in every picture may keep the clock up and hide what is looked for. Single figures are coarse, only the mean of many says something */
function pulse() {
  const t = performance.now();
  let a = 1;
  for (let i = 0; i < 16000; i++) a = Math.imul(a ^ i, 16777619) + (a >>> 13) | 0;
  return pulse.last = a, performance.now() - t;
}
/* the same, but with memory: every step has to wait for what the one before has read, from anywhere in 4 MB. When the program is slower while pulse() is not, this tells whether reading is what has become slow, or whether it is neither: then it waits for something */
const FIELD = 1 << 20;
let way = null;
function reach() {
  if (!way) { way = new Int32Array(FIELD); for (let i = 0; i < FIELD; i++) way[i] = (i * 1664525 + 1013904223) & (FIELD - 1); }
  const t = performance.now();
  let a = reach.last || 0;
  for (let i = 0; i < 1500; i++) a = way[a];
  return reach.last = a, performance.now() - t;
}
const beat = () => new Promise(requestAnimationFrame), mean = l => l.reduce((a, b) => a + b, 0) / l.length, middle = l => [...l].sort((a, b) => a - b)[l.length >> 1], round = (x, n = 1) => +x.toFixed(n);
const called = fx => Object.entries(fx).map(([k, v]) => `${OPTIONS[k].name}：${choices(k).find(o => o[0] === v)[1]}`).join('、') || '原設定';
/* thrown when it ends early */
class Stopped extends Error { stopped = true; }

/* one run, for the log */
const told = r => ({ 每張: round(r.ms, 2), 程式: round(r.cpu, 2), 固定的計算: round(r.same, 3), 固定的讀記憶體: round(r.read, 3), 步驟: Object.fromEntries(Object.entries(r.parts).map(([k, ms]) => [k, round(ms, 2)])), 顯示卡自報: r.gpu && round(r.gpu, 2), 繪製: Math.round(r.calls), 三角形: Math.round(r.tris), 解析度: r.size });
/* what both tests are made of, for the app of trial() */
function bench(app, tell) {
  const go = (part, what) => { if (document.hidden) throw new Stopped('切到別的畫面，測試就停了'); if (tell(part, what) === false) throw new Stopped(''); };
  /* until the place stands, its shaders are there and the shapes have the number of triangles that they are to have */
  async function settle(fx, what, spot) {
    if (spot) app.start(spot);
    app.tune(fx);
    for (let t0 = performance.now(), calm = 0; calm < 20;) {
      go(0, what);
      app.draw(STEP);
      await beat();
      calm = app.ready() ? calm + 1 : 0;
      if (performance.now() - t0 > PATIENCE) throw Error('場景一直沒有準備好');
    }
  }

  /* one way through it with MANY pictures, or as many as it is told */
  async function run(fx, name = called(fx), many = app.many || MANY, spot) {
    const l = { cpu: [], same: [], read: [], gpu: [], calls: [], tris: [] };
    const parts = {};
    await settle(fx, name, spot);
    steps.on = true;
    app.start(spot);
    let t0 = 0;
    for (let i = 0; i < WARM + many;) {
      const cpu = app.draw(STEP);
      await app.room();
      if (cpu === null) { await beat(); continue; }
      if (++i === WARM) t0 = performance.now();
      if (i <= WARM) continue;
      const q = app.stats();
      l.cpu.push(cpu); l.same.push(pulse()); l.read.push(reach()); for (const [k, ms] of Object.entries(steps.of)) parts[k] = (parts[k] || 0) + ms / many; l.calls.push(q.calls); l.tris.push(q.tris);
      if (q.gpu) l.gpu.push(q.gpu);
      if (i % 15 === 0) go(i / (WARM + many), name);
    }
    const ms = (performance.now() - t0) / many;
    return { name, spot: spot?.name, base: !Object.keys(fx).length, ms, cpu: mean(l.cpu), same: mean(l.same), read: mean(l.read), parts, gpu: l.gpu.length ? mean(l.gpu) : null, calls: mean(l.calls), tris: mean(l.tris), size: app.stats().size };
  }
  return { go, settle, run: (...a) => run(...a).finally(() => { steps.on = false; }) };
}

/* app: what is measured:
     start()     back to where the way begins
     draw(dt)    one picture, dt seconds further on. Gives how long the program took for it, ms, or null when there was no room for one more
     tune(own)   the best level, with these effects set by hand: quality.js, set()
     ready()     the scene stands, and nothing is being made any more
     room()      resolves when the chip takes another picture
     stats()     { calls, tris, shaders, textures, geometries, gpu, size } of the last picture
     cap         ms from one picture to the next, at least, as in use: 0, as the screen asks for them
     many        pictures that count in every run, if not MANY
     spots       places that show some effects each, instead of RUNS: [{ name, runs: [effects set by hand, …] }]. start(spot) then goes to the beginning of the way there. Every run there is compared with the unchanged picture of the same spot, taken before and after
     page()      ms that the rest of the page took for the last picture, if it does anything besides
   tell(part, what) answers false when it is to end.  note(what, data) writes it down.  Gives { runs: [{ name, base, ms, saves, cpu, gpu, calls, tris, size }], noise, drive } */
export async function trial(app, tell, note) {
  const page = app.page || (() => 0), plan = app.spots ? app.spots.flatMap(spot => [{}, ...spot.runs, {}].map(fx => ({ fx, spot }))) : RUNS.map(fx => ({ fx })), all = plan.length + 1;
  let n = 0;
  const { go, settle, run } = bench(app, (part, what) => tell((n + part) / all, what));

  /* as in use. Of every picture: how long after the last one it came, and what might tell why */
  async function drive() {
    const what = '記錄卡頓', rows = [], cap = app.cap || 0;
    await settle({}, '準備場景');
    app.start();
    steps.on = true;
    for (let t0 = performance.now(), last = t0, due = 0; ;) {
      const now = await beat();
      if (now < due - 2) continue;
      due = now - due > cap ? now + cap : due + cap;
      const cpu = app.draw(clamp((now - last) / 1e3, .001, .05)), t = (now - t0) / 1e3, same = pulse(), read = reach();
      if (cpu === null) continue;
      const { calls, tris, shaders, textures, geometries, gpu, whole } = app.stats();
      if (t > EASE) rows.push({ parts: { ...steps.of, 網頁其他: page() }, t, took: now - last, cpu: cpu + page(), same, read, calls, tris, whole, shaders, kept: textures + geometries, gpu, heap: performance.memory?.usedJSHeapSize || 0 });
      last = now;
      if (rows.length % 15 === 0) go(Math.min(1, t / DRIVE), what);
      if (t > DRIVE) break;
    }
    steps.on = false;
    const usual = { took: middle(rows.map(r => r.took)), calls: middle(rows.map(r => r.calls)), tris: middle(rows.map(r => r.tris)) };
    /* the picture that was late, and the one before it, which the chip may still have been busy with */
    const why = (r, p) => {
      const most = k => Math.max(r[k], p[k]);
      if (r.shaders !== p.shaders) return '編譯著色器';
      if (most('cpu') > r.took * .6) return '程式忙';
      if (r.heap < p.heap - 2e6) return '清理記憶體';
      if (r.kept !== p.kept) return '傳模型或貼圖到顯示卡';
      if (most('tris') > usual.tris * 1.15 || most('calls') > usual.calls * 1.15) return '重畫陰影或反射';
      return '顯示卡或系統';
    };
    const late = rows.slice(1).flatMap((r, i) => r.took > usual.took * LATE && r.took > usual.took + MORE ? [{ ...r, why: why(r, rows[i]) }] : []), reasons = {};
    for (const q of late) reasons[q.why] = (reasons[q.why] || 0) + 1;
    /* which step takes longer than usual in the pictures with much to do for the program (BUSY times the usual), and how much of the time that is too long it makes up */
    const names = [...new Set(rows.flatMap(r => Object.keys(r.parts)))], calm = Object.fromEntries(names.map(k => [k, middle(rows.map(r => r.parts[k] || 0))]));
    const own = middle(rows.map(r => r.cpu)), slow = rows.filter(r => r.cpu > own * BUSY), over = r => names.map(k => [k, (r.parts[k] || 0) - calm[k]]).sort((a, b) => b[1] - a[1]), most = {}, sum = {};
    for (const r of slow) { const [k] = over(r)[0]; most[k] = (most[k] || 0) + 1; }
    for (const k of names) sum[k] = slow.length ? round(mean(slow.map(r => r.parts[k] || 0)), 2) : 0;
    note('程式的步驟', { 一般: Object.fromEntries(names.map(k => [k, round(calm[k], 2)])), 忙的張數: slow.length, 忙的時候: sum, 多花最多的步驟: most });
    const worst = rows.map(r => r.took).sort((a, b) => b - a).slice(0, Math.max(1, Math.round(rows.length / 100)));
    note('照平常的速度開', { 秒: DRIVE - EASE, 張數: rows.length, fps: round(1e3 / mean(rows.map(r => r.took))), 最慢1百分比fps: round(1e3 / mean(worst)), 一般間隔: round(usual.took), 程式: round(mean(rows.map(r => r.cpu))), 顯示卡: rows.some(r => r.gpu) ? round(mean(rows.map(r => r.gpu || 0))) : undefined, 從開始畫到畫完: rows.some(r => r.whole) ? round(mean(rows.map(r => r.whole || 0))) : undefined, 卡頓: late.length, 原因: reasons });
    const quick = rows.filter(r => r.cpu <= own * BUSY), plain = r => r.calls <= usual.calls * 1.1;
    note('固定的讀記憶體', { 平常: round(mean(quick.map(r => r.read)), 3), 忙的時候: slow.length ? round(mean(slow.map(r => r.read)), 3) : 0 });
    note('固定的計算', { 平常: round(mean(quick.map(r => r.same)), 3), 忙的時候: slow.length ? round(mean(slow.map(r => r.same)), 3) : 0, 忙而且繪製多: slow.filter(r => !plain(r)).length, 忙但繪製照常: slow.filter(plain).length });
    for (const q of late.slice(0, 60)) note('卡頓', { 秒: round(q.t, 2), 間隔: round(q.took), 原因: q.why, 程式: round(q.cpu), 顯示卡: q.gpu ? round(q.gpu) : undefined, 繪製: q.calls, 三角形: q.tris, 步驟: over(q).slice(0, 3).map(([k, ms]) => `${k} +${round(ms)}`).join(' ') });
    for (let i = 0; i < rows.length; i += 60) note('每張間隔的毫秒', { 從第幾張: i, 間隔: rows.slice(i, i + 60).map(r => round(r.took)).join(' '), 程式: rows.slice(i, i + 60).map(r => round(r.cpu)).join(' '), 繪製: rows.slice(i, i + 60).map(r => r.calls).join(' '), 固定的計算: rows.slice(i, i + 60).map(r => round(r.same, 2)).join(' ') });
    return { fps: 1e3 / mean(rows.map(r => r.took)), low: 1e3 / mean(worst), late: late.length, reasons, seconds: DRIVE - EASE };
  }

  const drove = await drive().finally(() => { steps.on = false; }), runs = [];
  for (const { fx, spot } of plan) {
    n++;
    const r = await run(fx, undefined, undefined, spot);
    runs.push(r);
    note(spot ? `${spot.name}：${r.name}` : r.name, told(r));
  }
  /* what the unchanged picture would have taken at the moment of each run */
  const bases = runs.flatMap((r, i) => r.base ? [i] : []), at = i => { const b = bases.find(k => k >= i), a = bases.findLast(k => k <= i); return a === b ? runs[a].ms : runs[a].ms + (runs[b].ms - runs[a].ms) * (i - a) / (b - a); };
  runs.forEach((r, i) => { r.saves = r.base ? 0 : at(i) - r.ms; });
  /* How far the unchanged picture itself goes up and down: less than that is no difference. At a spot it is taken before and after, otherwise three times: how far the one in the middle lies from the line between the others */
  const spread = spot => {
    const [a, b, c] = bases.filter(i => runs[i].spot === spot);
    return Math.max(.3, c === undefined ? Math.abs(runs[b].ms - runs[a].ms) / 2 : Math.abs(runs[b].ms - runs[a].ms - (runs[c].ms - runs[a].ms) * (b - a) / (c - a)));
  };
  for (const r of runs) r.noise = spread(r.spot);
  /* what was taken more than once counts as one, with the mean of what it saves */
  const same = (q, r) => q.name === r.name && q.spot === r.spot, once = runs.filter((r, i) => runs.findIndex(q => same(q, r)) === i);
  for (const r of once) if (!r.base) r.saves = mean(runs.filter(q => same(q, r)).map(q => q.saves));
  const noise = Math.max(...once.map(r => r.noise));
  note('結果', { 誤差: round(noise, 2), 省下的毫秒: Object.fromEntries(once.filter(r => !r.base).map(r => [r.spot ? `${r.spot}：${r.name}` : r.name, round(r.saves, 2)])) });
  return { runs: once, noise, drive: drove };
}

/* How much can be drawn until it is no longer fluent, and what gives in first: the program or the chip. The same way again and again, with more and more in the scene.
   app: as above, and load(i): puts the i-th load into the scene, 0 is none, and gives its name, or nothing when there is no such load.
   Ends after the first one that takes longer than a picture may at 60 a second. Then once more without any load: whether the device has become slower by itself.
   Gives { runs: [{ name, ms, cpu, calls, tris, by, fluent }], after } */
const SHORT = 150, PICTURE = 1e3 / 60;
export async function climb(app, tell, note) {
  const runs = [];
  let part = 0;
  const { run } = bench(app, (p, what) => tell(part + p * .1, what));
  const one = async (i, more = '') => {
    const name = app.load(i);
    if (!name) return null;
    const r = await run({}, name + more, SHORT);
    Object.assign(r, { by: r.cpu > r.ms * .75 ? '程式' : '顯示卡', fluent: r.ms <= PICTURE });
    note('壓力測試 ' + r.name, { ...told(r), 撐不住的是: r.fluent ? '還撐得住' : r.by });
    return r;
  };
  try {
    for (let i = 0; ; i++) {
      const r = await one(i);
      if (!r) break;
      runs.push(r);
      part += (.9 - part) / 4;
      if (!r.fluent) break;
    }
    part = .9;
    const after = await one(0, '，最後再量一次');
    return { runs, after };
  } finally {
    app.load(0);
  }
}
