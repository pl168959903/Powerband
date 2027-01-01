/* Changes of the settings: what follows from one, undo, reset, another vehicle, and saving. */
import { runCurve } from './audio/curves.js';
import { send, setCfg, setCtl, setEnv, setOut, setPath } from './audio/host.js';
import { comes, cranking, cutOff, running, setThr, shift, startUp, waiting } from './drive.js';
import { write } from './io/store.js';
import { S, SPDS, allSettings, byId, emit, same, setOpt, useCam } from './state.js';
import { clamp, copy } from './util.js';

let tCfg = 0, tCurve = 0, tHist = 0, tStall = 0; const hist = [];
/* everything besides the vehicle that can be set: the sound sliders, and where one listens. Undo and reset cover these as well */
const around = () => ({ mix: { ...S.mix }, env: S.env, seat: S.seat, spk: S.spk, cam: S.cam, opt: { ...S.opt } }), FRESH = JSON.stringify(around());
export const untouched = () => same() && JSON.stringify(around()) === FRESH;
function setAround(o) { Object.assign(S.mix, o.mix); S.env = o.env; S.seat = o.seat; S.spk = o.spk; useCam(o.cam); S.opt = { ...o.opt }; setEnv(); send({ ctl: { ...S.mix } }); setPath(); setOut(); }
/* a setting outside the vehicle was changed */
export function touched() { histSoon(); emit('set'); save(); }
/* another view; and a new value v for the setting q of a view or a place */
export function look(id) { useCam(id); setPath(); emit('ear'); touched(); }
export function adjust(q, v) { setOpt(q, v); touched(); }
export function changed(o = {}) {
  clearTimeout(tStall); if (running() && !cranking()) tStall = setTimeout(() => { if (S.ctl.ign && S.snap && S.snap.rpm < 60) startUp(); }, 900);   // an edit may stall a small engine
  if (!S.cfg.rotors) S.cfg.rod = Math.max(S.cfg.rod, Math.ceil(S.cfg.stroke * 1.2)); S.cfg.vee = S.cfg.layout === 'H' ? 180 : S.cfg.vee;
  clearTimeout(tCfg); tCfg = setTimeout(() => { setCfg(); emit('built'); }, o.now ? 0 : 50);
  clearTimeout(tCurve); tCurve = setTimeout(runCurve, o.now ? 0 : 260); S.pull = [];
  if (!o.noHist) histSoon();
  emit('cfg', o); save();
}
// One undo step per gesture: nothing is recorded while a pointer is down, however slow the drag is.
export let ptr = false;
function histSoon() { clearTimeout(tHist); tHist = setTimeout(() => ptr ? histSoon() : pushHist(), 350); }
addEventListener('pointerdown', () => { if (hist.length) { clearTimeout(tHist); pushHist(); } ptr = true; }, true);
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, e => { if (t !== 'blur' || e.target === window) ptr = false; }, true);
export function pushHist() { const s = JSON.stringify({ id: S.preset.id, cfg: S.cfg, on: around() }); if (hist[hist.length - 1] !== s) hist.push(s); if (hist.length > 60) hist.shift(); emit('hist', hist.length > 1); }
export function undo() { clearTimeout(tHist); pushHist(); if (hist.length < 2) return; hist.pop(); const s = JSON.parse(hist[hist.length - 1]); S.preset = byId(s.id); S.cfg = s.cfg; setAround(s.on); if (S.ctl.gear > S.cfg.gears.length) shift(S.cfg.gears.length); changed({ all: 1, noHist: 1 }); emit('hist', hist.length > 1); }
export function reset() { S.cfg = copy(S.preset.cfg); setAround(JSON.parse(FRESH)); if (S.ctl.gear > S.cfg.gears.length) shift(S.cfg.gears.length); changed({ all: 1 }); }
export function adopt(c) { S.cfg = copy(c); if (S.ctl.gear > S.cfg.gears.length) shift(S.cfg.gears.length); changed({ all: 1 }); }
/* What was set for each vehicle is kept by itself, only where it differs from how the vehicle comes: { id: { cfg: some of its values, opt: the settings of views that go by vehicle } } */
let own = {}; const byCar = () => allSettings().filter(q => q.perCar);
function remember() { const { id, cfg } = S.preset, c = Object.fromEntries(Object.entries(S.cfg).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(cfg[k]))), o = Object.fromEntries(byCar().filter(q => q.key in S.opt).map(q => [q.key, S.opt[q.key]])), full = q => Object.keys(q).length; if (full(c) || full(o)) own[id] = { cfg: c, opt: o }; else delete own[id]; }
function take(id) { S.preset = byId(id) || S.preset; const o = own[S.preset.id] || {}; S.cfg = Object.assign(copy(S.preset.cfg), copy(o.cfg || {})); for (const q of byCar()) { delete S.opt[q.key]; const v = o.opt?.[q.key]; if (typeof v === 'number') setOpt(q, v); } }
/* first: the vehicle the start screen went in with; there is no way back to the one before */
export function loadCar(id, first) {
  if (id === S.preset.id && !first) return; emit('halt'); const was = running() || waiting(), way = { first }; if (was) cutOff(); remember(); if (first) { clearTimeout(tHist); hist.length = 0; } take(id); send({ park: 1, stop: 1 });
  setCtl({ gear: 0, mode: 'free', target: Math.round(S.cfg.redline * .45 / 100) * 100, loadT: Math.round(S.preset.ref[2] * .4), grade: 0, auto: S.cfg.cvt ? 0 : S.auto }); emit('auto'); emit('mode'); changed({ all: 1, now: 1 }); emit('swap', way); comes(way.ready); if (was) startUp();      // the new engine is started afresh, and only when the new vehicle stands there (way.ready, from whoever shows it: ui/pages/listen/picture.js)
}
/* what is kept for the next visit */
const state = () => { remember(); const mine = byCar().map(q => q.key); return { v: 7, id: S.preset.id, own, gfx: S.gfx, look: S.look, dev: S.dev, latch: S.latch, unit: S.unit, spd: S.spd, mix: S.mix, env: S.env, seat: S.seat, spk: S.spk, road: S.road, cam: S.cam, opt: Object.fromEntries(Object.entries(S.opt).filter(([k]) => !mine.includes(k))), auto: S.auto }; };
export const save = () => write(state);
/* s: what io/store.js read, already brought up to date, or nothing at the first visit; id: the vehicle to begin with */
export function restore(s, id) {
  own = s?.own || {}; if (!s) return take(id); S.unit = s.unit || S.unit; if (SPDS.includes(s.spd)) S.spd = s.spd; Object.assign(S.mix, s.mix); S.env = s.env || S.env; S.seat = s.seat === 'in' ? 'in' : 'out'; if (typeof s.spk === 'boolean') S.spk = s.spk; if (['high', 'mid', 'save', 'off'].includes(s.gfx)) S.gfx = s.gfx; for (const k in S.look) if (typeof s.look?.[k] === typeof S.look[k]) S.look[k] = s.look[k]; for (const k in S.dev) if (typeof s.dev?.[k] === typeof S.dev[k]) S.dev[k] = s.dev[k]; S.look.fx = { ...S.look.fx }; if (!s.dev && s.look?.show === true) S.dev.on = true; S.look.fps ||= 60; S.latch = s.latch === true; useCam(s.cam || (s.road !== false ? 'road' : S.seat)); for (const q of allSettings()) { const v = s.opt[q.key], end = x => typeof x === 'number' ? x : v; if (q.kind === 'pick' ? q.options.some(o => o[0] === v) : typeof v === 'number') setOpt(q, q.kind === 'pick' ? v : clamp(v, end(q.min), end(q.max))); } take(id); S.auto = +s.auto || 0; S.ctl.auto = S.cfg.cvt ? 0 : S.auto;
}
/* the first pass over everything, once all panels are there */
export function firstPaint() {
  setCtl({ ...S.ctl, ...S.mix, target: Math.round(S.cfg.redline * .45 / 100) * 100, loadT: Math.round(S.preset.ref[2] * .4) });
  emit('boot'); setThr(0); changed({ now: 1, all: 1, noHist: 1 }); pushHist(); emit('dock');
}
