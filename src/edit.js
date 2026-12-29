/* Changes of the settings: what follows from one, undo, reset, another vehicle, and saving. */
import { runCurve } from './audio/curves.js';
import { send, setCfg, setCtl, setEnv, setOut, setPath } from './audio/host.js';
import { cranking, endDash, running, setThr, shift, startUp } from './drive.js';
import { write } from './io/store.js';
import { S, SPDS, allSettings, byId, dist, emit, same, setOpt, useCam } from './state.js';
import { clamp, copy } from './util.js';

let tCfg = 0, tCurve = 0, tHist = 0, tStall = 0; const hist = [];
/* everything besides the vehicle that can be set: the sound sliders, and where one listens. Undo and reset cover these as well */
const around = () => ({ mix: { ...S.mix }, env: S.env, seat: S.seat, spk: S.spk, cam: S.cam, opt: { ...S.opt } }), FRESH = JSON.stringify(around());
export const untouched = () => same() && JSON.stringify(around()) === FRESH;
function setAround(o) { Object.assign(S.mix, o.mix); S.env = o.env; S.seat = o.seat; S.spk = o.spk; useCam(o.cam); if (!S.road) endDash(); S.opt = { ...o.opt }; setEnv(); send({ ctl: { ...S.mix } }); tellDist(); setPath(); setOut(); }
const tellDist = () => { if (S.road) send({ road: { d: dist() } }); };
/* a setting outside the vehicle was changed */
export function touched() { histSoon(); emit('set'); save(); }
/* another view; and a new value v for the setting q of a view */
export function look(id) { useCam(id); if (!S.road) endDash(); tellDist(); setPath(); emit('ear'); touched(); }
export function adjust(q, v) { setOpt(q, v); tellDist(); touched(); }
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
export function loadCar(id) {
  endDash(1); for (const q of allSettings()) if (q.perCar) delete S.opt[q.key]; const was = running(); S.preset = byId(id) || S.cars[0]; S.cfg = copy(S.preset.cfg); send({ park: 1 });
  setCtl({ gear: 0, mode: 'free', target: Math.round(S.cfg.redline * .45 / 100) * 100, loadT: Math.round(S.preset.ref[2] * .4), grade: 0, auto: S.cfg.cvt ? 0 : S.ctl.auto }); emit('auto'); emit('mode'); changed({ all: 1, now: 1 }); if (was) setTimeout(startUp, 40);   // the new engine is started afresh
}
/* what is kept for the next visit */
const state = () => ({ v: 6, id: S.preset.id, gfx: S.gfx, cfg: same() ? null : S.cfg, unit: S.unit, spd: S.spd, mix: S.mix, env: S.env, seat: S.seat, spk: S.spk, road: S.road, cam: S.cam, opt: S.opt, auto: S.dash ? S.dash.auto : S.ctl.auto });
export const save = () => write(state);
/* s: what io/store.js read, already brought up to date */
export function restore(s) {
  S.preset = byId(s.id); S.cfg = Object.assign(copy(S.preset.cfg), s.cfg); S.unit = s.unit || S.unit; if (SPDS.includes(s.spd)) S.spd = s.spd; Object.assign(S.mix, s.mix); S.env = s.env || S.env; S.seat = s.seat === 'in' ? 'in' : 'out'; if (typeof s.spk === 'boolean') S.spk = s.spk; if (['save', 'off'].includes(s.gfx)) S.gfx = s.gfx; useCam(s.cam || (s.road !== false ? 'road' : S.seat)); for (const q of allSettings()) { const v = s.opt[q.key]; if (typeof v === 'number') setOpt(q, clamp(v, q.min, typeof q.max === 'number' ? q.max : v)); } S.ctl.auto = S.cfg.cvt ? 0 : +s.auto || 0;
}
/* the first pass over everything, once all panels are there */
export function firstPaint() {
  setCtl({ ...S.ctl, ...S.mix, target: Math.round(S.cfg.redline * .45 / 100) * 100, loadT: Math.round(S.preset.ref[2] * .4) });
  emit('boot'); setThr(0); changed({ now: 1, all: 1, noHist: 1 }); pushHist(); emit('dock');
}
