/* 效能測試: what does each effect cost on this device? The same vehicle goes over the same stretch of the same place again and again, at the best level, each time with one effect taken back, or the other way round, drawn in full (RUNS). The settings of the user are neither read nor changed, and the engine is left alone.
   Every run draws the same pictures: the time in the picture goes on by STEP with each of them, however long it took. They are drawn one right after the other, not in step with the screen, so that the chip is never idle: what counts is how long all of them took. The figure that the chip gives for itself also holds its waiting, and it slows down when it has little to do.
   The unchanged picture is taken several times, as a phone gets slower while it gets warm: each run is compared with what lies between the two around it.
   Before all that it drives for a while as it does in use, in step with the screen, and notes every picture that took far too long, with what was different about it */
import { MOST, S, on } from '../../../state.js';
import { choices, OPTIONS } from '../../../view3d/render/options.js';
import { steps } from '../../../view3d/render/tools/steps.js';
import { clamp } from '../../../util.js';

const WHERE = { place: 'race', air: { time: 'night', weather: 'rain' } };
const RUNS = [{}, { twin: 'high' }, { floor: 'off' }, { pixels: 'mid' }, { mirrors: 'off' }, { corners: 'off' }, { edges: 'low' }, {}, { mirrors: 'off', corners: 'off', edges: 'low' }, { around: 'off' }, { air: 'off' }, { shape: 'low' }, { twin: 'high' }, {}];
/* FROM: metres along the road, SPEED: metres a second, WARM: pictures before it counts, MANY: those that count.  DRIVE: seconds in step with the screen, the first EASE of them do not count.  PATIENCE: so long it waits for the place or the shapes, ms */
const STEP = 1 / 60, FROM = 0, SPEED = 80, WARM = 40, MANY = 300, DRIVE = 20, EASE = 2, PATIENCE = 120000, RING = 600;
/* a picture is a stutter when it took so many times as long as the usual one, and at least so many ms more */
const LATE = 1.6, MORE = 8, BUSY = 1.5;

/* the same small sum every time: takes longer only when the device itself is slower just then, because its clock is down or something else is at work. It has to stay small: three milliseconds of it in every picture may keep the clock up and hide what is looked for. Single figures are coarse, only the mean of many says something */
function pulse() {
  const t = performance.now();
  let a = 1;
  for (let i = 0; i < 16000; i++) a = Math.imul(a ^ i, 16777619) + (a >>> 13) | 0;
  return pulse.last = a, performance.now() - t;
}
const beat = () => new Promise(requestAnimationFrame), mean = l => l.reduce((a, b) => a + b, 0) / l.length, middle = l => [...l].sort((a, b) => a - b)[l.length >> 1], round = (x, n = 1) => +x.toFixed(n);
const called = fx => Object.entries(fx).map(([k, v]) => `${OPTIONS[k].name}：${choices(k).find(o => o[0] === v)[1]}`).join('、') || '原設定';
/* thrown when it ends early */
class Stopped extends Error { stopped = true; }

let app = 0;
on('worked', ms => { app = ms; });

/* scene: view3d/scene.js.  size: { W, H, F }, as for its frame().  tell(part, what) answers false when it is to end.  note(what, data) writes it down.  Gives { runs: [{ name, base, ms, saves, cpu, gpu, calls, tris, size }], noise, drive } */
export async function trial(scene, { W, H, F }, tell, note) {
  const view = S.cams.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part) || S.cams[0], set = Object.fromEntries((view.settings || []).filter(q => 'value' in q && typeof q.value !== 'function').map(q => [q.id, q.value]));
  const { redline, gears, cvt } = S.cfg, still = { ...WHERE, seat: view.id, set, v: SPEED, thr: 1, brk: 0, gear: gears.length, cvt: !!cvt, rpm: redline * .9, boost: 0, on: true, max: Math.ceil(redline * 1.06 / 1000) * 1000, red: redline, bangs: 0, calm: false, easy: false };
  const all = RUNS.length + 1;
  let n = 0, x = FROM;
  const go = (part, what) => { if (document.hidden) throw new Stopped('切到別的畫面，測試就停了'); if (tell((n + part) / all, what) === false) throw new Stopped(''); };
  /* gives how long the program took for it, or null when the scene had no room for one more */
  function draw(dt) {
    const was = scene.drawn, t = performance.now();
    x += SPEED * dt;
    scene.frame({ ...still, s: x - RING * Math.round(x / RING), at: [x, 0, 0] }, dt, W, H, F);
    return scene.drawn > was ? performance.now() - t : null;
  }
  /* until the place stands, its shaders are there and the shapes have the number of triangles that they are to have */
  async function settle(fx, what) {
    scene.tune({ level: 'high', own: fx, goal: () => 60 });
    for (let t0 = performance.now(), calm = 0; calm < 20;) {
      go(0, what);
      draw(STEP);
      await beat();
      calm = scene.busy() || scene.stats().shapes.left ? 0 : calm + 1;
      if (performance.now() - t0 > PATIENCE) throw Error('場景一直沒有準備好');
    }
  }

  async function run(fx) {
    const name = called(fx), l = { cpu: [], same: [], gpu: [], calls: [], tris: [] };
    await settle(fx, name);
    x = FROM;
    let t0 = 0;
    for (let i = 0; i < WARM + MANY;) {
      const cpu = draw(STEP);
      await scene.room();
      if (cpu === null) { await beat(); continue; }
      if (++i === WARM) t0 = performance.now();
      if (i <= WARM) continue;
      const q = scene.stats();
      l.cpu.push(cpu); l.same.push(pulse()); l.calls.push(q.calls); l.tris.push(q.tris);
      if (q.gpu) l.gpu.push(q.gpu);
      if (i % 15 === 0) go(i / (WARM + MANY), name);
    }
    const ms = (performance.now() - t0) / MANY;
    return { name, base: !Object.keys(fx).length, ms, cpu: mean(l.cpu), same: mean(l.same), gpu: l.gpu.length ? mean(l.gpu) : null, calls: mean(l.calls), tris: mean(l.tris), size: scene.stats().size };
  }

  /* as in use. Of every picture: how long after the last one it came, and what might tell why */
  async function drive() {
    const what = '記錄卡頓', rows = [], cap = S.look.fps < MOST ? 1e3 / S.look.fps : 0;
    await settle({}, '準備場景');
    x = FROM;
    steps.on = true;
    for (let t0 = performance.now(), last = t0, due = 0; ;) {
      const now = await beat();
      if (now < due - 2) continue;
      due = now - due > cap ? now + cap : due + cap;
      const cpu = draw(clamp((now - last) / 1e3, .001, .05)), t = (now - t0) / 1e3, same = pulse();
      if (cpu === null) continue;
      const { calls, tris, shaders, textures, geometries, gpu } = scene.stats();
      if (t > EASE) rows.push({ parts: { ...steps.of, 網頁其他: app }, t, took: now - last, cpu: cpu + app, same, calls, tris, shaders, kept: textures + geometries, gpu, heap: performance.memory?.usedJSHeapSize || 0 });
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
    note('照平常的速度開', { 秒: DRIVE - EASE, 張數: rows.length, fps: round(1e3 / mean(rows.map(r => r.took))), 最慢1百分比fps: round(1e3 / mean(worst)), 一般間隔: round(usual.took), 程式: round(mean(rows.map(r => r.cpu))), 卡頓: late.length, 原因: reasons });
    const quick = rows.filter(r => r.cpu <= own * BUSY), plain = r => r.calls <= usual.calls * 1.1;
    note('固定的計算', { 平常: round(mean(quick.map(r => r.same)), 3), 忙的時候: slow.length ? round(mean(slow.map(r => r.same)), 3) : 0, 忙而且繪製多: slow.filter(r => !plain(r)).length, 忙但繪製照常: slow.filter(plain).length });
    for (const q of late.slice(0, 60)) note('卡頓', { 秒: round(q.t, 2), 間隔: round(q.took), 原因: q.why, 程式: round(q.cpu), 顯示卡: q.gpu ? round(q.gpu) : undefined, 繪製: q.calls, 三角形: q.tris, 步驟: over(q).slice(0, 3).map(([k, ms]) => `${k} +${round(ms)}`).join(' ') });
    for (let i = 0; i < rows.length; i += 60) note('每張間隔的毫秒', { 從第幾張: i, 間隔: rows.slice(i, i + 60).map(r => round(r.took)).join(' '), 程式: rows.slice(i, i + 60).map(r => round(r.cpu)).join(' '), 繪製: rows.slice(i, i + 60).map(r => r.calls).join(' '), 固定的計算: rows.slice(i, i + 60).map(r => round(r.same, 2)).join(' ') });
    return { fps: 1e3 / mean(rows.map(r => r.took)), low: 1e3 / mean(worst), late: late.length, reasons, seconds: DRIVE - EASE };
  }

  const drove = await drive().finally(() => { steps.on = false; }), runs = [];
  for (const fx of RUNS) {
    n++;
    const r = await run(fx);
    runs.push(r);
    note(r.name, { 每張: round(r.ms, 2), 程式: round(r.cpu, 2), 固定的計算: round(r.same, 3), 顯示卡自報: r.gpu && round(r.gpu, 2), 繪製: Math.round(r.calls), 三角形: Math.round(r.tris), 解析度: r.size });
  }
  /* what the unchanged picture would have taken at the moment of each run */
  const bases = runs.flatMap((r, i) => r.base ? [i] : []), at = i => { const b = bases.find(k => k >= i), a = bases.findLast(k => k <= i); return a === b ? runs[a].ms : runs[a].ms + (runs[b].ms - runs[a].ms) * (i - a) / (b - a); };
  runs.forEach((r, i) => { r.saves = r.base ? 0 : at(i) - r.ms; });
  /* what was taken more than once counts as one, with the mean of what it saves */
  const once = runs.filter((r, i) => r.base || runs.findIndex(q => q.name === r.name) === i);
  for (const r of once) if (!r.base) r.saves = mean(runs.filter(q => q.name === r.name).map(q => q.saves));
  /* how far the one in the middle lies from the line between the first and the last: less than that is no difference */
  const [a, m, z] = bases, noise = Math.max(.3, Math.abs(runs[m].ms - runs[a].ms - (runs[z].ms - runs[a].ms) * (m - a) / (z - a)));
  note('結果', { 誤差: round(noise, 2), 省下的毫秒: Object.fromEntries(once.filter(r => !r.base).map(r => [r.name, round(r.saves, 2)])) });
  return { runs: once, noise, drive: drove };
}
