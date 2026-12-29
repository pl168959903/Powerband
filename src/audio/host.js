/* Engine host: the engine runs in the page until sound is on, then on the audio thread. The only part that touches Web Audio. */
import { workletSource } from './threads.js';
import { Core } from '../sim/core.js';
import { S, dist, emit, place } from '../state.js';
import { touch } from '../util.js';

export let sim = null, live = 'page';      // live: page, worklet or script (worklets blocked)
let ac = null, node = null, gain, flat, small, dry, wet, conv, paths = [], ear = null, passer = null, pathKey = '', tPath = 0, boom = 0, gearWait = 0;
export const send = o => { if (live === 'worklet') node.port.postMessage(o); else { if (o.ctl) Object.assign(sim.ctl, o.ctl); if (o.crank) sim.crank(); if (o.park) sim.v = sim.s = 0; if (o.run) sim.launch(...o.run); if (o.road && passer) Object.assign(passer, o.road); } };
export const setCtl = (o, more) => { Object.assign(S.ctl, o); if ('gear' in o) gearWait = performance.now() + 400; send({ ctl: o, ...more }); };
export function beginSound() { sim = new Core.Sim(48000, S.cfg); sim.w = 0; setCtl({ ...S.ctl, ...S.mix }); }

async function audioOn() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: touch ? .05 : 'interactive' });
    gain = ac.createGain(); dry = ac.createGain(); wet = ac.createGain(); conv = ac.createConvolver(); gain.gain.value = 0;
    const lim = ac.createWaveShaper(), half = ac.createGain(), pts = 4097; half.gain.value = .25 * .9; lim.curve = Float32Array.from({ length: pts }, (_, i) => Core.limit((i / (pts - 1) * 2 - 1) * 4));   // rounds off what still gets through
    /* Volume stage. Straight path: louder than the simulation's own scale; the compressor only catches the tops, less of it at the roadside, where a car going by must swell.
       Phone speaker path: such a speaker plays next to nothing below 400 Hz, and an idle has most of its sound there. So the bass is held back to leave room, the rest comes forward,
       and overtones made from the bass itself carry the beat of the engine into what the speaker can play. Nothing but the engine's own sound goes in */
    const G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, F = (type, f, q = .707) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }, comp = (t, k, r, a, l) => { const c = ac.createDynamicsCompressor(); c.threshold.value = t; c.knee.value = k; c.ratio.value = r; c.attack.value = a; c.release.value = l; return c; }, chain = (...n) => n.reduce((a, b) => (a.connect(b), b));
    const sum = G(1), top = comp(-2, 3, 12, .002, .1), bend = ac.createWaveShaper(); flat = G(0); small = G(0); bend.oversample = '2x'; bend.curve = Float32Array.from({ length: pts }, (_, i) => { const y = Math.tanh(5 * (i / (pts - 1) * 2 - 1)); return y + .35 * Math.abs(y); });
    chain(flat, sum, top, half, lim, ac.destination); chain(small, F('lowpass', 260), F('lowpass', 260), comp(-10, 6, 6, .004, .15), G(.6), sum); chain(small, F('highpass', 260), F('highpass', 260), comp(-1, 2, 2, .003, .12), G(1.6), sum);
    chain(small, F('lowpass', 260), F('highpass', 45), comp(-24, 6, 4, .004, .2), bend, F('highpass', 380, .8), F('highpass', 380, .8), F('lowpass', 2200, .6), G(.35), sum);
    gain.connect(dry); gain.connect(conv); conv.connect(wet); for (const g of [dry, wet]) { g.connect(flat); g.connect(small); } setEnv(); setOut(true);
    paths = [0, 1, 2, 3, 4].map(() => { const c = ac.createConvolver(); c.normalize = false; c.connect(gain); return c; });
  }
  await ac.resume();
  const carry = { ...sim.carry(), w: 0, thr: 0 }, opt = { cfg: S.cfg, ctl: { ...sim.ctl, ...S.ctl, ...S.mix, start: 0, ign: 0 }, carry };
  try {
    const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
    if (!ac.engineReady) { await ac.audioWorklet.addModule(url); ac.engineReady = true; }
    node = new AudioWorkletNode(ac, 'engine', { numberOfInputs: 0, numberOfOutputs: 5, outputChannelCount: [1, 1, 1, 1, 1], processorOptions: opt }); node.port.onmessage = e => take(e.data); live = 'worklet'; paths.forEach((c, i) => node.connect(c, i));
    ear = new AudioWorkletNode(ac, 'pass', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 1, channelCountMode: 'explicit' });
  } catch (e) {                       // worklets blocked: same engine, fed from the page
    sim.fs = ac.sampleRate; sim.configure(S.cfg); Object.assign(sim.ctl, { start: 0, ign: 0 }); sim.w = 0;
    const split = ac.createChannelSplitter(5), join = ac.createChannelMerger(2); node = ac.createScriptProcessor(1024, 0, 5); node.onaudioprocess = ev => { const b = i => ev.outputBuffer.getChannelData(i); sim.render(b(0), b(1), 1024, b(2), b(3), b(4)); }; live = 'script';
    passer = new Core.Pass(ac.sampleRate); const by = ac.createScriptProcessor(1024, 2, 2); by.onaudioprocess = ev => { const i = ev.inputBuffer, o = ev.outputBuffer; passer.run(i.getChannelData(0), i.getChannelData(1), o.getChannelData(0), o.getChannelData(1), 1024, sim.s, sim.v, S.cfg.mass >= 400); }; join.connect(by); ear = by; ear.join = join;
    node.connect(split); paths.forEach((c, i) => split.connect(c, i));
  }
  S.ctl.ign = 1; setPath(); setMute(); send({ ctl: { ign: 1 }, crank: 1 });   // only now, with the sound connected: the first second of a start is the best of it
}
/* starts the engine, with sound if there is any to be had */
export async function ignite() {
  try { if (live === 'page') await audioOn(); else { ac.resume(); send({ ctl: { ign: 1 }, crank: 1 }); } } catch (e) { live = 'page'; Object.assign(sim.ctl, S.ctl, S.mix); send({ ctl: { ign: 1 }, crank: 1 }); }
}
export function setCfg() { const lim = S.cfg.redline / 9.5493; if (sim.w > lim) sim.w = lim; sim.configure(S.cfg); if (live === 'worklet') node.port.postMessage({ cfg: S.cfg }); setPath(); }
/* one picture further: the engine in the page is moved on here, the one on the audio thread reports by itself */
export function tick(dt, busy, trace) {
  if (live !== 'worklet') { if (live === 'page' && (busy || sim.v > .01 || !S.snap)) { let n = Math.round(dt * 48000); while (n > 0) { sim.render(null, null, Math.min(n, 512)); n -= 512; } } take(sim.snap(trace)); }
}
function take(s) { S.snap = s; if (s.bang > boom) boom = s.bang; if (s.trace) S.trace = s.trace; if (s.cgear !== S.ctl.gear && performance.now() > gearWait) { S.ctl.gear = s.cgear; emit('gear'); } }
export const takeBang = () => { const b = boom; boom = 0; return b; };      // the strongest backfire since it was last asked for

/* silencer, body, ground and listening place: five filters worked out from this engine's own dimensions (core.js, acoustics) */
export function setPath() {
  if (!ac) return; const key = JSON.stringify([S.cfg.mass >= 400, S.cfg.muffler, S.cfg.sil, S.cfg.mlen, S.cfg.outz, Core.swept(S.cfg), S.cfg.cyl.length, S.cfg.rotors, Core.groups(S.cfg), place()]); if (key === pathKey) return;
  const first = !pathKey, put = () => { const on = place() === 'road'; paths.forEach((c, i) => { c.disconnect(); if (on && ear.join) c.connect(ear.join, 0, i < 2 ? 0 : 1); else if (on) c.connect(ear, 0, i < 2 ? 0 : 1); else c.connect(gain); }); ear.disconnect(); if (on) ear.connect(gain); send({ road: { on, ...on && { d: dist() }, hold: false, key: Math.random() } });
    Core.acoustics(S.cfg, place(), ac.sampleRate).forEach((lr, i) => { const b = ac.createBuffer(2, lr[0].length, ac.sampleRate); b.copyToChannel(lr[0], 0); b.copyToChannel(lr[1], 1); paths[i].buffer = b; }); setOut(); setMute(); };
  pathKey = key; clearTimeout(tPath); if (first) return put(); gain.gain.setTargetAtTime(0, ac.currentTime, .008); tPath = setTimeout(put, 45);   // dip for a moment so the change does not click
}
/* the straight path or the one for a phone's own speaker; less push at the roadside, so that a car going by still swells */
export const setOut = now => { if (!ac) return; const r = place() === 'road'; for (const [g, v] of [[flat, S.spk ? 0 : r ? 2.4 : 3.4], [small, S.spk ? (r ? 1.2 : 2.4) : 0]]) if (now) g.gain.value = v; else g.gain.setTargetAtTime(v, ac.currentTime, .03); };
export const setMute = () => { if (gain) gain.gain.setTargetAtTime(S.muted ? 0 : 1, ac.currentTime, .03); emit('mute'); };
/* no sound from a hidden tab, and wake up again after a phone call or a locked screen */
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { emit('sleep'); ac.suspend(); } else ac.resume(); });
addEventListener('pointerdown', () => { if (ac && ac.state !== 'running' && !document.hidden) ac.resume(); }, true);
/* the room one listens in; the figures are in the file of the place */
export function setEnv() {
  if (!ac) return; const { dry: d, wet: w, tail: T, echo } = (S.places.find(p => p.id === S.env) || S.places[0]).sound, n = Math.round(ac.sampleRate * T), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (.55 - .42 * k) * ((Math.random() * 2 - 1) - y); x[i] = y * Math.pow(1 - k, 2.2) * Math.exp(-3.5 * k); }
    for (const [ms, a] of echo) x[Math.round((ms + c * 1.7) * ac.sampleRate / 1e3)] += a * 3; }
  conv.buffer = b; dry.gain.value = d; wet.gain.value = w;
}
