/* What the driver does: start, stop, pedals, gears, load, and the run past the listener. Changes S.ctl, draws nothing. */
import { ignite, live, send, setCtl } from './audio/host.js';
import { Core } from './sim/core.js';
import { S, dist, emit, on, setting, valueOf } from './state.js';
import { clamp, touch } from './util.js';

let crankT = 0, starting = false, after = null, latched = false, held = 0, foot = false, rest = false, lastS = 0, tHold = 0;
export const cranking = () => performance.now() < crankT, running = () => !!S.ctl.ign && (cranking() || !!(S.snap && S.snap.rpm > 60));
export async function startUp() {
  if (starting) return; starting = true; crankT = performance.now() + 2500; S.ctl.ign = 1; await ignite();
  crankT = performance.now() + 2500; starting = false; emit('dock');
}
/* the design check may say no */
export const mayStart = () => emit('maystart');
export const ensureRunning = f => { if (running() && !cranking()) return f && f(); after = f || null; if (running()) return; if (mayStart()) startUp(); else after = null; };
export function cutOff() { if (S.ctl.mode === 'sweep') setMode('free'); crankT = 0; setCtl({ ign: 0 }); emit('dock'); }
export function ignition() { if (running()) { after = null; endDash(1); cutOff(); } else if (mayStart()) startUp(); }
/* what was waiting for the engine to run */
export function runAfter(s) { if (after && S.ctl.ign && s.rpm > S.cfg.idle * .7) { const f = after; after = null; crankT = 0; f(); } }

export function setThr(v) { setCtl({ thr: v }); emit('thr', v); }
export const setBrk = v => { setCtl({ brake: v }); emit('brk', v); };
/* an automatic drives off when the throttle is pressed, unless the driver has chosen neutral (rest) or the load machine is at work */
const driveOff = () => { if (S.ctl.auto && !S.ctl.gear && !rest && S.ctl.mode === 'free' && running()) shift(1); };
export const pressThr = v => { takeOver(); driveOff(); foot = true; if (latched) held = v; setThr(v); }, pressBrk = v => { takeOver(); setBrk(v); };
export const thrUp = () => { foot = false; if (!latched) held = 0; setThr(held); };
export function latch() { latched = !latched; held = latched ? S.ctl.thr : 0; if (!foot) setThr(held); return latched; }
/* stay: only to hear it, without driving off */
export const floor = (on, stay) => { if (on) { takeOver(); if (!stay) driveOff(); foot = true; setThr(1); } else if (foot) thrUp(); };
on('sleep', () => floor(false));

export function shift(g) { g = clamp(g, 0, S.cfg.gears.length); rest = !g; if (g === S.ctl.gear) return; const o = { gear: g }; if (g && S.ctl.mode !== 'road') o.mode = 'road'; setCtl(o); if (touch) try { navigator.vibrate?.(8); } catch (e) { } emit('gear'); emit('mode'); }
export const step = d => { takeOver(); if (d > 0 && !running()) { if (!mayStart()) return; startUp(); } shift(S.ctl.gear + d); };
/* pressing neutral again gives an automatic its gears back */
export const neutral = () => { takeOver(); if (S.ctl.auto && inNeutral()) rest = false; else shift(0); emit('gear'); }, inNeutral = () => !S.ctl.gear && (!S.ctl.auto || rest);
export function setAuto(on) { rest = false; setCtl({ auto: +on }); emit('auto'); emit('gear'); }
export function setMode(m) { rest = m === 'free'; const o = { mode: m }; if (m === 'road') { if (!S.ctl.gear) o.gear = 1; } else if (S.ctl.gear) o.gear = 0; if (m === 'sweep') { S.pull = []; emit('pull'); } setCtl(o); emit('gear'); emit('mode'); }
/* a pull on the load machine is drawn point by point */
export function sweeping(s) { if (S.ctl.mode === 'sweep') { const q = S.pull[S.pull.length - 1]; if (s.sweep > 1.3 && s.rpm > (q ? q.rpm : 0) + S.cfg.redline / 90) { S.pull.push({ rpm: s.rpm, tq: s.tq, kw: s.tq * s.rpm / 9549.3 }); if (S.pull.length % 3 === 0) emit('pull'); } if (s.done) { setMode('free'); emit('pull'); } } }

/* at the roadside the vehicle rushes past the line */
export const topSpeed = () => S.curve.length ? Core.perf(S.curve, S.cfg).vmax : 160, gearKmh = g => S.cfg.redline / 9.5493 / (S.cfg.gears[g] * S.cfg.final) * S.cfg.tyre * 3.6;
/* what the settings of a view may need to know about the vehicle, in km/h. top: how fast it can go. brisk: a good speed to come in at */
export const car = { get top() { return topSpeed(); }, get brisk() { return Math.round((S.cfg.cvt ? 45 : clamp(gearKmh(Math.min(2, S.cfg.gears.length - 1)) * .72, 50, 160)) / 5) * 5; } };
export const inSpeed = () => { const q = setting('v0'); return q ? valueOf(q, car) : car.brisk; };
/* the sound fades out, the vehicle is moved, and the sound fades in again */
const jump = f => { clearTimeout(tHold); send({ road: { hold: true } }); tHold = setTimeout(() => { f(); send({ road: { hold: false } }); }, live === 'page' ? 0 : 260); };
export function startDash() {
  if (S.dash) return endDash(); ensureRunning(() => {
    const v = inSpeed() / 3.6; let g = 1; while (g < S.cfg.gears.length && !S.cfg.cvt && gearKmh(g - 1) < inSpeed() * 1.22) g++;
    S.dash = { auto: S.ctl.auto, go: false }; S.linePass = null; emit('ear'); jump(() => { if (!S.dash) return; S.dash.go = true; S.dash.t = performance.now(); const o = { mode: 'road', gear: g, auto: 1, grade: 0, brake: 0, thr: 1 }; setCtl(o, { run: [-clamp(v * 4.6, 60, 230), v, g] }); emit('thr', 1); emit('gear'); emit('mode'); emit('auto'); });
  });
}
export function endDash(now) { if (!S.dash) return; const a = S.dash.auto; S.dash = null; emit('ear'); const f = () => { setCtl({ auto: a, gear: 0, mode: 'free', thr: held }); send({ park: 1 }); emit('thr', held); emit('gear'); emit('mode'); emit('auto'); }; if (now) { clearTimeout(tHold); f(); send({ road: { hold: false } }); } else jump(f); }
export function takeOver() { if (!S.dash) return; if (!S.dash.go) return endDash(1); const a = S.dash.auto; S.dash = null; setCtl({ auto: a }); emit('auto'); emit('ear'); }   // the driver touches a pedal: the car is theirs from here on
export function watchDash(s) { if (S.road && lastS < 0 && s.s >= 0 && s.s < 30 && s.v > 3) S.linePass = { v: s.v, up: Core.Pass.pitch(-60, s.v, dist()), dn: Core.Pass.pitch(60, s.v, dist()) }; lastS = s.s; if (S.dash && S.dash.go && performance.now() - S.dash.t > 900 && s.s > clamp(s.v * 5, 70, 270)) endDash(); }
/* what a button among the settings of a view can do: `does` names one of these. on: it is under way, and pressing again stops it */
export const DOES = { dash: { press: startDash, on: () => !!S.dash } };
