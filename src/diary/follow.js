/* What goes on once the program stands, taken from its state and its events, so that no part has to report what it does:
   every setting that changes, with what it was before; the engine; how fluent the picture is; every so often a line on how things are. With 詳細記錄 also the time of every picture and, several times a second, what the engine does */
import { S, gauge, on } from '../state.js';
import { running } from '../drive.js';
import { log } from '../log.js';
import { room } from './keep.js';

/* ---------- what has been changed ----------
   The names of what is compared, and where each is. A new kind of setting gets a line here */
const WATCHED = {
  車: () => ({ 車: S.preset?.id }),
  調校: () => S.cfg,
  場景: () => ({ 場景: S.env, 視角: S.cam, 畫面: S.view }),
  設定: () => ({ 畫質: S.gfx, 單位: S.unit, 靜音: S.muted, 手機喇叭: S.spk, 自排: S.auto, 油門定住: S.latch, 引擎圖慢放: S.spd }),
  畫面選項: () => S.look,
  開發者選項: () => S.dev,
  聲音: () => S.mix,
  視角和場景的設定: () => S.opt
};
const SETTLE = 400, was = {};
function compare() {
  for (const [name, of] of Object.entries(WATCHED)) {
    const now = Object.fromEntries(Object.entries(of() || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])), old = was[name];
    was[name] = now;
    if (!old) continue;
    /* another vehicle brings all of its own figures: that is no change of them */
    if (name === '調校' && was.車id !== S.preset.id) { was.車id = S.preset.id; continue; }
    const diff = Object.fromEntries([...new Set([...Object.keys(old), ...Object.keys(now)])].filter(k => old[k] !== now[k]).map(k => [k, `${old[k]} → ${now[k]}`]));
    if (Object.keys(diff).length) log.note('改變', name, diff);
  }
}

/* ---------- how fluent it is ---------- */
/* a picture that takes LONG is worth a word; while shaders are made behind the start screen only one that takes HELD */
const LONG = 100, HELD = 1000, WINDOW = 5000, SLOW = .7, BEAT = 10000, MANY = 200;
const MB = n => Math.round(n / 1048576);
const memory = () => performance.memory ? { js: MB(performance.memory.usedJSHeapSize) } : {};
/* of the picture what changes: not the name of the chip, nor where the camera is */
const picture = ({ chip, eye, ...draw } = {}) => draw;
/* in a few figures: what the vehicle does */
const motion = s => ({ rpm: Math.round(s.rpm), kmh: +(s.v * 3.6).toFixed(1), gear: s.gear, thr: +s.thr.toFixed(2), brk: S.ctl.brake, map: Math.round(s.map / 1e3) });

export default function () {
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(compare, SETTLE); };
  for (const e of ['cfg', 'set', 'look', 'dev', 'gfx', 'ear', 'view', 'unit', 'mute', 'auto', 'latch', 'swap']) on(e, later);
  const dev = () => { log.deep = S.dev.on && S.dev.deep; room(S.dev.most); };
  on('dev', dev);
  on('boot', () => { dev(); was.車id = S.preset.id; compare(); log.note('車', S.preset.name, { id: S.preset.id, env: S.env, cam: S.cam, gfx: S.gfx, look: S.look, 改過的設定: S.opt }); });

  /* another vehicle: from being asked for until all of it stands there */
  on('swap', o => { const end = log.span('車', `換成 ${S.preset.id}`); Promise.resolve(o.ready).then(() => end()); });
  on('gear', () => log.fine('駕駛', '檔位', { gear: S.ctl.gear }));
  on('halt', () => log.fine('駕駛', '停止'));

  let ran = false, seen = 0, pics = 0, since = 0, low = 0, beat = 0, hz = 0, rows = { dt: [], cpu: [], gpu: [] }, cost = 0, motions = 0;
  document.addEventListener('visibilitychange', () => { seen = since = 0; });
  /* nobody draws the scene behind the start screen, nor while all small pictures are taken: that is not slow */
  let away = true;
  on('entered', () => { away = false; });
  for (const e of ['prerender', 'trial']) on(e, o => { if (o.done) { away = true; o.done.catch(() => { }).finally(() => { away = false; }); } });
  on('worked', ms => { cost = ms; });
  on('drew', () => { pics++; });
  on('frame', (s, dt, now) => {
    const took = seen && now - seen;
    seen = now;
    if (took > (away ? HELD : LONG)) log.warn('畫面', '有一張特別久', { ms: Math.round(took), 程式: Math.round(cost), 轉速: Math.round(s.rpm), 場景: S.env, 視角: S.cam });
    const runs = running();
    if (runs !== ran) { ran = runs; log.note('引擎', runs ? '發動了' : '停了', motion(s)); }
    /* fewer pictures than wanted, for a long time. What rests is not slow (S.rest) */
    const goal = Math.min(S.look.fps, S.hz);
    if (!since || away || S.rest || S.view !== 'listen' || S.gfx === 'off') { since = now; pics = 0; }
    else if (now - since > WINDOW) {
      hz = Math.round(pics * 1e3 / (now - since));
      const bad = hz < goal * SLOW;
      if (bad && ++low === 3) log.warn('畫面', '幀率一直不夠', { fps: hz, 目標: goal, ...picture(gauge().draw) });
      if (!bad) { if (low >= 3) log.note('畫面', '幀率恢復了', { fps: hz }); low = 0; }
      since = now;
      pics = 0;
    }
    if (now - beat > (S.rest > 1 ? 6 : 1) * BEAT && !document.hidden) {
      beat = now;
      const g = gauge();
      log.note('狀況', runs ? '引擎開著' : '引擎關著', { ...motion(s), fps: S.rest ? undefined : hz, 省電: S.rest, ...memory(), ...picture(g.draw), 聲音: g.sound?.state });
    }
    if (!log.deep) return;
    /* the time of every picture, sixty to a line */
    rows.dt.push(Math.round(took * 10) / 10);
    rows.cpu.push(Math.round(cost * 10) / 10);
    const ms = gauge().draw?.gpu;
    if (ms) rows.gpu.push(Math.round(ms * 10) / 10);
    if (rows.dt.length >= 60) { log.fine('畫面', '每張花的毫秒', { 間隔: rows.dt.join(' '), 程式: rows.cpu.join(' '), 顯示卡: rows.gpu.join(' ') || undefined }); rows = { dt: [], cpu: [], gpu: [] }; }
    if (now - motions > MANY) { motions = now; if (runs || s.v > .01) log.fine('引擎', '', { ...motion(s) }); }
  });
  /* only some browsers say how hard the device has to work */
  try {
    new PressureObserver(l => { const q = l.at(-1); log[/serious|critical/.test(q.state) ? 'warn' : 'note']('裝置', '處理器的壓力', { state: q.state }); }, { sampleInterval: 5000 }).observe('cpu').catch(() => { });
  } catch (e) { }
}
