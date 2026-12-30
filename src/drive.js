/* What the driver does: start, stop, pedals, gears and load. Changes S.ctl, draws nothing.
   Events for whatever drives by itself, such as a run in one of the views: hands, the driver touches the controls; halt, the engine is turned off or the vehicle changed. */
import { ignite, send, setCtl, wake } from './audio/host.js';
import { Core } from './sim/core.js';
import { S, emit, on, setting, valueOf } from './state.js';
import { clamp, touch } from './util.js';

let crankT = 0, starting = false, after = null, held = 0, foot = false;
export const cranking = () => performance.now() < crankT, running = () => !!S.ctl.ign && (cranking() || !!(S.snap && S.snap.rpm > 60));
/* Another vehicle is on its way into the picture (ready resolves when all of it stands there, src/edit.js): until then the engine is not started, but whoever asks for it gets it then. Only the last one counts */
let coming = null, wish = false;
export const waiting = () => wish;
export function comes(ready) { const mine = coming = ready ? {} : null; if (ready) ready.catch(() => { }).then(() => { if (coming !== mine) return; coming = null; if (wish) startUp(); }); }
export async function startUp() {
  if (coming) { wish = true; wake(); return emit('dock'); } wish = false; if (starting) return; starting = true; crankT = performance.now() + 2500; S.ctl.ign = 1; await ignite();
  crankT = performance.now() + 2500; starting = false; emit('dock');
}
/* the design check may say no */
export const mayStart = () => emit('maystart');
export const ensureRunning = f => { if (running() && !cranking()) return f && f(); after = f || null; if (running() || wish) return; if (mayStart()) startUp(); else after = null; };
export function cutOff() { if (S.ctl.mode === 'sweep') setMode('free'); crankT = 0; setCtl({ ign: 0 }); emit('dock'); }
export function ignition() { if (wish) { wish = false; after = null; emit('dock'); } else if (running()) { after = null; emit('halt'); cutOff(); } else if (mayStart()) startUp(); }
/* what was waiting for the engine to run */
export function runAfter(s) { if (after && S.ctl.ign && s.rpm > S.cfg.idle * .7) { const f = after; after = null; crankT = 0; f(); } }

export function setThr(v) { setCtl({ thr: v }); emit('thr', v); }
export const setBrk = v => { setCtl({ brake: v }); emit('brk', v); };
export const pressThr = v => { emit('hands'); foot = true; if (S.latch) held = v; setThr(v); }, pressBrk = v => { emit('hands'); setBrk(v); };
export const thrUp = () => { foot = false; if (!S.latch) held = 0; setThr(held); };
export function latch(on) { S.latch = !!on; held = on ? S.ctl.thr : 0; if (!foot) setThr(held); emit('latch'); }
export const floor = on => { if (on) { emit('hands'); foot = true; setThr(1); } else if (foot) thrUp(); };
on('sleep', () => floor(false));
/* another vehicle, the engine turned off, the end of a run: a throttle that was left open does not stay so, or the engine would roar in neutral. That the pedal stays where it is left (latch) remains set */
export function release() { held = 0; foot = false; setThr(0); }
on('halt', release);

export function shift(g) { g = clamp(g, 0, S.cfg.gears.length); if (g === S.ctl.gear) return; const o = { gear: g }; if (g && S.ctl.mode !== 'road') o.mode = 'road'; setCtl(o); if (S.ctl.auto) send({ ctl: { hold: 8 } }); if (touch) try { navigator.vibrate?.(8); } catch (e) { } emit('gear'); emit('mode'); }
export const step = d => { emit('hands'); if (d > 0 && !running() && !wish) { if (!mayStart()) return; startUp(); } shift(S.ctl.gear + d); };
export function setAuto(on) { S.auto = +on; if (!S.dash) setCtl({ auto: S.auto }); emit('auto'); emit('gear'); }
export function setMode(m) { const o = { mode: m }; if (m === 'road') { if (!S.ctl.gear) o.gear = 1; } else if (S.ctl.gear) o.gear = 0; if (m === 'sweep') { S.pull = []; emit('pull'); } setCtl(o); emit('gear'); emit('mode'); }
/* a pull on the load machine is drawn point by point */
export function sweeping(s) { if (S.ctl.mode === 'sweep') { const q = S.pull[S.pull.length - 1]; if (s.sweep > 1.3 && s.rpm > (q ? q.rpm : 0) + S.cfg.redline / 90) { S.pull.push({ rpm: s.rpm, tq: s.tq, kw: s.tq * s.rpm / 9549.3 }); if (S.pull.length % 3 === 0) emit('pull'); } if (s.done) { setMode('free'); emit('pull'); } } }

export const topSpeed = () => S.curve.length ? Core.perf(S.curve, S.cfg).vmax : 160, gearKmh = g => S.cfg.redline / 9.5493 / (S.cfg.gears[g] * S.cfg.final) * S.cfg.tyre * 3.6;
/* what the settings of a view may need to know about the vehicle, in km/h. top: how fast it can go. brisk: a good speed to come in at */
export const car = { get top() { return topSpeed(); }, get brisk() { return Math.round((S.cfg.cvt ? 45 : clamp(gearKmh(Math.min(2, S.cfg.gears.length - 1)) * .72, 50, 160)) / 5) * 5; } };
export const inSpeed = () => { const q = setting('v0'); return q ? valueOf(q, car) : car.brisk; };
