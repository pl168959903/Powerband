/* Engine host: the engine runs in the page until sound is on, then on the audio thread. The only part that touches Web Audio. */
import { Tape } from './tape.js';
import { tapeSource, workletSource } from './threads.js';
import { log } from '../log.js';
import { Core } from '../sim/core.js';
import { S, dist, emit, on } from '../state.js';
import { touch } from '../util.js';

export let sim = null, live = 'page';      // live: page, worklet or script (worklets blocked)
let ac = null, node = null, lim = null, gain, walls, flat, small, dry, wet, conv, paths = [], ears = null, pathKey = '', filled = '', tPath = 0, spot = null, wait = 0, told = '', boom = 0, gearWait = 0;      // ears: only when worklets are blocked
export const send = o => { if (live === 'worklet') node.port.postMessage(o); else { if (o.ctl) Object.assign(sim.ctl, o.ctl); if (o.crank) sim.crank(); if (o.park) sim.v = sim.s = 0; if (o.stop) sim.halt(); if (o.calm) sim.calm = 1; if (o.run) sim.launch(...o.run); if (o.road && ears) Object.assign(ears, o.road); } };
export const setCtl = (o, more) => { Object.assign(S.ctl, o); if ('gear' in o) gearWait = performance.now() + 400; send({ ctl: o, ...more }); };
export function beginSound() { sim = new Core.Sim(48000, S.cfg); sim.w = 0; setCtl({ ...S.ctl, ...S.mix }); }

/* the sounds of the vehicle (core.js, SOUNDS) go through one filter each, then into the ears (core.js, Ears). What the surroundings scatter has a filter of its own; what goes to the walls of a tunnel or garage goes to its echo (conv) */
const fill = (c, l) => { const b = ac.createBuffer(l.length, l[0].length, ac.sampleRate); l.forEach((h, i) => b.copyToChannel(h, i)); c.buffer = b; };
const K = Core.SOUNDS, around = () => { const c = ac.createConvolver(); c.normalize = false; fill(c, Core.scatter(ac.sampleRate)); c.connect(gain); return c; };
/* a phone only lets sound begin at a touch. When the engine is to start a little later, this is called at the touch */
export function wake() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: touch ? .05 : 'interactive' }); ac.onstatechange = () => log.note('聲音', '狀態', { state: ac.state }); } up(); } catch (e) { log.error('聲音', '打不開', e); } }
/* With the engine off for some seconds and nothing left to hear, all of the sound is switched off: otherwise the engine, the filters and the ears would go on being worked out, silent, and warm the phone. Whatever is changed meanwhile still reaches the engine, which then reports once (threads.js, rest) */
const QUIET = 4; let quiet = 0, resting = false;
let upAt = 0; function up() { quiet = 0; upAt = performance.now(); if (resting) { resting = false; told = ''; } return ac.resume(); }
function rest(dt, busy) { if (busy || S.ctl.ign || S.snap?.rpm > 1 || S.snap?.v > .01) quiet = 0; else if (!resting && (quiet += dt) > QUIET && ac.state === 'running') { resting = true; send({ rest: 1 }); ac.suspend(); } }
async function audioOn() {
  wake(); if (!gain) {
    gain = ac.createGain(); walls = ac.createGain(); dry = ac.createGain(); wet = ac.createGain(); conv = ac.createConvolver(); gain.gain.value = walls.gain.value = 0;
    lim = ac.createWaveShaper(); const half = ac.createGain(), pts = 4097; half.gain.value = .25 * .9; lim.curve = Float32Array.from({ length: pts }, (_, i) => Core.limit((i / (pts - 1) * 2 - 1) * 4));   // rounds off what still gets through
    /* Volume stage. Straight path: louder than the simulation's own scale; the compressor only catches the tops.
       Phone speaker path: such a speaker plays next to nothing below 400 Hz, and an idle has most of its sound there. So the bass is held back to leave room, the rest comes forward,
       and overtones made from the bass itself carry the beat of the engine into what the speaker can play. Nothing but the engine's own sound goes in */
    const G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, F = (type, f, q = .707) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }, comp = (t, k, r, a, l) => { const c = ac.createDynamicsCompressor(); c.threshold.value = t; c.knee.value = k; c.ratio.value = r; c.attack.value = a; c.release.value = l; return c; }, chain = (...n) => n.reduce((a, b) => (a.connect(b), b));
    const sum = G(1), top = comp(-2, 3, 12, .002, .1), bend = ac.createWaveShaper(); flat = G(0); small = G(0); bend.oversample = '2x'; bend.curve = Float32Array.from({ length: pts }, (_, i) => { const y = Math.tanh(5 * (i / (pts - 1) * 2 - 1)); return y + .35 * Math.abs(y); });
    chain(flat, sum, top, half, lim, ac.destination); chain(small, F('lowpass', 260), F('lowpass', 260), comp(-10, 6, 6, .004, .15), G(.6), sum); chain(small, F('highpass', 260), F('highpass', 260), comp(-1, 2, 2, .003, .12), G(1.6), sum);
    chain(small, F('lowpass', 260), F('highpass', 45), comp(-24, 6, 4, .004, .2), bend, F('highpass', 380, .8), F('highpass', 380, .8), F('lowpass', 2200, .6), G(.35), sum);
    gain.connect(dry); walls.connect(conv); conv.connect(wet); for (const g of [dry, wet]) { g.connect(flat); g.connect(small); } setEnv(); setOut(true);
    paths = Array.from({ length: K }, () => { const c = ac.createConvolver(); c.normalize = false; return c; });
  }
  await up();
  const carry = { ...sim.carry(), w: 0, thr: 0 }, opt = { cfg: S.cfg, ctl: { ...sim.ctl, ...S.ctl, ...S.mix, start: 0, ign: 0 }, carry };
  try {
    const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
    if (!ac.engineReady) { await ac.audioWorklet.addModule(url); ac.engineReady = true; }
    node = new AudioWorkletNode(ac, 'engine', { numberOfInputs: 0, numberOfOutputs: K, outputChannelCount: Array(K).fill(1), processorOptions: opt }); node.port.onmessage = e => { heardAt = performance.now(); take(e.data); }; node.onprocessorerror = e => log.error('聲音', '引擎的執行緒出錯停掉了', { message: e.message }); live = 'worklet';
    const ear = new AudioWorkletNode(ac, 'ears', { numberOfInputs: K, numberOfOutputs: 3, outputChannelCount: [2, 1, 1], channelCount: 1, channelCountMode: 'explicit' }); ear.onprocessorerror = e => log.error('聲音', '耳朵的執行緒出錯停掉了', { message: e.message }); paths.forEach((c, i) => { node.connect(c, i); c.connect(ear, 0, i); }); ear.connect(gain); ear.connect(around(), 1); ear.connect(walls, 2);
  } catch (e) {                       // worklets blocked: same engine, fed from the page
    log.warn('聲音', '不能用聲音執行緒，改由網頁自己算', e);
    sim.fs = ac.sampleRate; sim.configure(S.cfg); Object.assign(sim.ctl, { start: 0, ign: 0 }); sim.w = 0;
    const split = ac.createChannelSplitter(K), join = ac.createChannelMerger(K); node = ac.createScriptProcessor(1024, 0, K); node.onaudioprocess = ev => { const [a, b, ...more] = paths.map((_, i) => ev.outputBuffer.getChannelData(i)); sim.render(a, b, 1024, ...more); }; live = 'script';
    ears = new Core.Ears(ac.sampleRate); const by = ac.createScriptProcessor(1024, K, 4), out = ac.createChannelSplitter(4), two = ac.createChannelMerger(2); by.onaudioprocess = ev => { const i = k => ev.inputBuffer.getChannelData(k), o = k => ev.outputBuffer.getChannelData(k); ears.run(paths.map((_, n) => i(n)), o(0), o(1), o(2), 1024, sim.s, sim.v, sim.cfg, o(3)); };
    node.connect(split); paths.forEach((c, i) => { split.connect(c, i); c.connect(join, 0, i); }); join.connect(by); by.connect(out); out.connect(two, 0, 0); out.connect(two, 1, 1); two.connect(gain); out.connect(around(), 2); out.connect(walls, 3);
  }
  record(wanted); log.note('聲音', '接好了', { 方式: live, 取樣率: ac.sampleRate, 延遲毫秒: Math.round(1e3 * (ac.baseLatency + (ac.outputLatency || 0))) });
  S.ctl.ign = 1; setPath(); setMute(); send({ ctl: { ign: 1 }, crank: 1 });   // only now, with the sound connected: the first second of a start is the best of it
}
/* starts the engine, with sound if there is any to be had */
export async function ignite() {
  try { if (live === 'page') await audioOn(); else { up(); send({ ctl: { ign: 1 }, crank: 1 }); } } catch (e) { log.error('聲音', '接不起來，引擎只有畫面沒有聲音', e); live = 'page'; Object.assign(sim.ctl, S.ctl, S.mix); send({ ctl: { ign: 1 }, crank: 1 }); }
}
export function setCfg() { const lim = S.cfg.redline / 9.5493; if (sim.w > lim) sim.w = lim; sim.configure(S.cfg); if (live === 'worklet') node.port.postMessage({ cfg: S.cfg }); setPath(); }
/* one picture further: the engine in the page is moved on here, the one on the audio thread reports by itself */
export function tick(dt, busy, trace, soon) {      // soon: the engine is about to be started
  if (live === 'worklet') { alive(busy); return rest(dt, busy || soon); }
  { if (live === 'page' && (busy || sim.v > .01 || !S.snap)) { let n = Math.round(dt * 48000); while (n > 0) { sim.render(null, null, Math.min(n, 512)); n -= 512; } } take(sim.snap(trace)); }
}
/* The thread of the engine reports some sixty times a second. Silence from it while the engine runs: it hangs */
const DEAD = 2000; let heardAt = 0, hangs = false;
function alive(busy) {
  const now = performance.now(), lost = busy && ac.state === 'running' && !resting && !document.hidden && now - Math.max(heardAt, upAt) > DEAD;
  if (lost !== hangs) { hangs = lost; if (lost) log.error('聲音', '聲音執行緒停住了', { 毫秒: Math.round(now - heardAt) }); else if (busy) log.note('聲音', '聲音執行緒又動了'); }
}
function take(s) { S.snap = s; if (s.bang > boom) boom = s.bang; if (s.trace) S.trace = s.trace; if (s.cgear !== S.ctl.gear && performance.now() > gearWait) { S.ctl.gear = s.cgear; emit('gear'); } }
export const takeBang = () => { const b = boom; boom = 0; return b; };      // the strongest backfire since it was last asked for

/* What the ears hear: silencer and body come from this engine's own dimensions (core.js, acoustics). Another engine, or another shot, which stands elsewhere: dip for a moment so that the change does not click, and wait for the first picture, which says where the ear is */
export function setPath() {
  if (!gain) return; const key = JSON.stringify([S.cfg.mass >= 400, S.cfg.muffler, S.cfg.sil, S.cfg.mlen, S.cfg.outz, S.cfg.ahead, S.cfg.pipes, S.cfg.axles, S.cfg.eye, Core.swept(S.cfg), S.cfg.cyl.length, S.cfg.rotors, Core.groups(S.cfg), S.cam, S.road && S.view !== 'listen']); if (key === pathKey) return;
  const first = !pathKey; pathKey = key; if (first) return put(); spot = undefined; wait = 12; dip();
}
const dip = () => { clearTimeout(tPath); fade(0, .008); tPath = setTimeout(put, 45); }, bank = e => e && e.cabin ? 'in' : 'out';
function put() {
  if (spot === undefined && wait-- > 0) { tPath = setTimeout(put, 30); return; } tPath = 0; const ear = spot || usual(), by = bank(ear), sound = by + JSON.stringify(S.cfg); if (sound !== filled) Core.acoustics(S.cfg, by, ac.sampleRate).forEach((h, i) => fill(paths[i], [h]));
  filled = sound; told = name(ear); send({ road: { ear, hold: false, key: Math.random(), sides: heard().sides || null } }); setMute();
}
/* Where the ear is, picture by picture: where the camera is (view3d/camera.js, ear). Everything else follows from that in core.js, Ears. Without a picture: beside the road, on board, or null, the usual place behind the vehicle */
const usual = () => S.view === 'listen' && S.road ? { x: 0, y: 1.6, z: dist(), rx: 1, rz: 0, road: true } : S.seat !== 'in' ? null : S.cfg.mass >= 400 ? Core.SEAT : { x: -.1, y: 1.45, z: 0, rx: 0, rz: 1 }, name = e => e ? ['x', 'y', 'z', 'rx', 'rz'].map(k => e[k].toFixed(3)).join() + !!e.road + !!e.cabin + !!e.hand : '';
/* metres between the road and whoever stands beside it */
export const beside = () => spot?.road ? Math.abs(spot.z) : dist();
export function listen(e) { spot = e; if (!gain || tPath) return; const ear = e || usual(); if (!filled.startsWith(bank(ear))) return dip(); const n = name(ear); if (n !== told && !resting) { told = n; send({ road: { ear } }); } }
/* What the wheels roll over, picture by picture (view3d/chassis.js, way): nothing without a picture. HIT: softer knocks are left out, m/s */
const HIT = 1.2; let loose = 0;
export function rolls({ loose: l = 0, hit: [f, r] = [0, 0] } = {}) { if (!gain || l === loose && !l && f < HIT && r < HIT) return; loose = l; send({ ctl: { loose: l, ...(f >= HIT && { hitF: f }), ...(r >= HIT && { hitR: r }) } }); }
/* the straight path or the one for a phone's own speaker */
export const setOut = now => { if (!gain) return; for (const [g, v] of [[flat, S.spk ? 0 : 3.4], [small, S.spk ? 2.4 : 0]]) if (now) g.gain.value = v; else g.gain.setTargetAtTime(v, ac.currentTime, .03); };
/* the direct sound and what goes to the walls */
const fade = (to, s) => { for (const g of [gain, walls]) g.gain.setTargetAtTime(to, ac.currentTime, s); };
export const setMute = () => { if (gain) fade(S.muted ? 0 : 1, .03); emit('mute'); };
/* no sound from a hidden tab, and wake up again after a phone call or a locked screen */
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { emit('sleep'); ac.suspend(); } else if (!resting) ac.resume(); });
addEventListener('pointerdown', () => { if (ac && ac.state !== 'running' && !document.hidden && !resting) ac.resume(); }, true);
/* the room one listens in; the figures are in the file of the place */
const heard = () => (S.places.find(p => p.id === S.env) || S.places[0]).sound;
export function setEnv() {
  if (!gain) return; const { dry: d, wet: w, tail: T, echo, sides = null } = heard(), n = Math.round(ac.sampleRate * T), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (.55 - .42 * k) * ((Math.random() * 2 - 1) - y); x[i] = y * Math.pow(1 - k, 2.2) * Math.exp(-3.5 * k); }
    for (const [ms, a] of echo) x[Math.round((ms + c * 1.7) * ac.sampleRate / 1e3)] += a * 3; }
  conv.buffer = b; dry.gain.value = d; wet.gain.value = w; send({ road: { sides } });
}

/* ---------- for the log ----------
   what the ear hears right now: where it is and in which room, and how the sound is made */
on('gauge', o => { const { dry: d, wet: w, tail } = heard(); o.sound = { how: live, state: ac?.state || 'none', rate: ac?.sampleRate, late: ac ? 1e3 * (ac.baseLatency + (ac.outputLatency || 0)) : null, ear: spot || usual(), room: { env: S.env, dry: d, wet: w, tail } }; });
/* keep: whether the last TAPE seconds are to be kept at any time. It costs some memory and a little work, so only when it is asked for */
export const TAPE = 20; let wanted = false, tape = null;
export async function record(keep) {
  wanted = keep; if (!lim || !!tape === keep) return; if (!keep) { tape.stop(); tape = null; return; }
  const mine = tape = { stop() { }, cut: async () => null };
  try {
    if (live !== 'worklet') {
      const t = new Tape(ac.sampleRate, TAPE, 0), p = ac.createScriptProcessor(4096, 2, 1); p.onaudioprocess = e => t.run([0, 1].map(i => e.inputBuffer.getChannelData(i)), [], 4096); lim.connect(p); p.connect(ac.destination);
      return void Object.assign(mine, { cut: async () => t.cut(), stop() { lim.disconnect(p); p.disconnect(); } });
    }
    if (!ac.tapeReady) { await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([tapeSource()], { type: 'text/javascript' }))); ac.tapeReady = true; } if (tape !== mine) return;
    const t = new AudioWorkletNode(ac, 'tape', { numberOfInputs: K + 1, numberOfOutputs: 1, processorOptions: { seconds: TAPE, sounds: K } }); lim.connect(t, 0, 0); paths.forEach((c, i) => c.connect(t, 0, i + 1)); t.connect(ac.destination);      // silent, but some browsers only run what leads to the loudspeaker
    Object.assign(mine, { cut: () => new Promise(ok => { t.port.onmessage = e => ok(e.data); t.port.postMessage('cut'); setTimeout(ok, 3000, null); }), stop() { lim.disconnect(t); paths.forEach(c => c.disconnect(t)); t.disconnect(); t.port.postMessage('stop'); } });
  } catch (e) { log.warn('聲音', '不能錄下聲音', e); if (tape === mine) tape = null; }
}
/* { rate, sides: [left, right], levels }, or null where there is none (core.js, SOUNDS, for the order of the levels) */
export const lastSound = () => tape?.cut() ?? Promise.resolve(null);
