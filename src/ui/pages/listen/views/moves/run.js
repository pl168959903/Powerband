/* 衝線: the run past the listener. It belongs to the moves beside the road, which have such a line; it ends when they are left. */
import { beside, live, send, setCtl } from '../../../../../audio/host.js';
import { ensureRunning, gearKmh, inSpeed, release } from '../../../../../drive.js';
import { Core } from '../../../../../sim/core.js';
import { S, cam, emit, on } from '../../../../../state.js';
import { clamp } from '../../../../../util.js';

let lastS = 0, tHold = 0;
/* the sound fades out, the vehicle is moved, and after `rest` milliseconds the sound fades in again */
const jump = (f, rest = 0) => { clearTimeout(tHold); send({ road: { hold: true } }); tHold = setTimeout(() => { f(); const back = () => send({ road: { hold: false } }); if (rest) tHold = setTimeout(back, rest); else back(); }, live === 'page' ? 0 : 260); };
function begin() {
  ensureRunning(() => {
    const v = inSpeed() / 3.6; let g = 1; while (g < S.cfg.gears.length && !S.cfg.cvt && gearKmh(g - 1) < inSpeed() * 1.22) g++;
    S.dash = { go: false }; S.linePass = null; emit('ear'); jump(() => { if (!S.dash) return; S.dash.go = true; S.dash.t = performance.now(); const o = { mode: 'road', gear: g, auto: 1, grade: 0, brake: 0, thr: 1 }; setCtl(o, { run: [-clamp(v * 4.6, 60, 230), v, g] }); emit('thr', 1); emit('gear'); emit('mode'); emit('auto'); });
  });
}
/* The throttle shuts while the vehicle is still in gear and rolling away: in neutral with an open throttle the engine would shoot up to the limiter, right before the listener. Then it is put back, and the engine is down at idle by the time it is heard again */
function end(now) {
  if (!S.dash) return; S.dash = null; S.ctl.auto = S.cfg.cvt ? 0 : S.auto; emit('ear'); release();
  const f = () => { setCtl({ auto: S.cfg.cvt ? 0 : S.auto, gear: 0, mode: 'free' }); send({ park: 1, calm: 1 }); emit('gear'); emit('mode'); emit('auto'); }; if (now) { clearTimeout(tHold); f(); send({ road: { hold: false } }); } else jump(f, 320);
}
/* the driver touches a pedal: the car is theirs from here on */
function hand() { if (!S.dash) return; if (!S.dash.go) return end(1); S.dash = null; setCtl({ auto: S.cfg.cvt ? 0 : S.auto }); emit('auto'); emit('ear'); }

export const dash = { id: 'dash', name: '衝線', stop: '停止', main: true, on: () => !!S.dash, run: () => S.dash ? end() : begin() };
const here = () => S.view === 'listen' && !!cam().shot.actions?.includes(dash);
export function boot() {
  on('hands', hand); on('halt', () => end(1)); for (const e of ['view', 'ear', 'cfg']) on(e, () => { if (S.dash && !here()) end(); });
  on('frame', s => {
    if (here() && lastS < 0 && s.s >= 0 && s.s < 30 && s.v > 3) S.linePass = { v: s.v, up: Core.pitch(-60, s.v, beside()), dn: Core.pitch(60, s.v, beside()) }; lastS = s.s;
    if (S.dash && S.dash.go && performance.now() - S.dash.t > 900 && s.s > clamp(s.v * 5, 70, 270)) end();
  });
}
