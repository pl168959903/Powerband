/* Page logic: driving controls, views, settings, charts, and moving the engine between page and audio thread. */
const VERSION = '1.12.3', MODELS = '6';   // shown on the page; raise it with every update, the same in sw.js, and add a line to 版本紀錄 in README.md
const Core = EngineCore();
VehicleData.then(({ cars: CARS, first: FIRST }) => {
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), copy = o => JSON.parse(JSON.stringify(o));
const nf = (x, d = 0) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const byId = id => CARS.find(p => p.id === id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, wideMq = matchMedia('(min-width:900px) and (min-height:501px)'), touch = matchMedia('(pointer:coarse)').matches;

let preset = byId(FIRST), cfg = copy(preset.cfg), unit = 'ps', spd = 60, still = calm, visPhi = 0, env = 'open', seat = 'out', spk = touch, road = true, muted = false, view = 'engine', gfx = 'auto';
const mix = { vol: 1, vEx: 1, vIn: .5, vMech: .35, vAir: .5, pops: .4, vTur: 1, bov: 1, vRoll: 1, dyn: 1, bark: 1, vSt: 1, popV: 1 }, pass = { d: 5, v0: 0 };   // pass: metres from the road, km/h on the way in (0 = pick for this car)
const ctl = { thr: 0, ign: 0, mode: 'free', target: 3000, loadT: 150, grade: 0, gear: 0, brake: 0, auto: 0 };
let snap = null, curve = [], kept = null, pull = [], hist = [], hover = -1, gearWait = 0, trace = null;

/* ---------- engine host: runs in the page until sound is on, then on the audio thread ---------- */
const sim = new Core.Sim(48000, cfg); sim.w = 0;
let ac = null, node = null, live = 'page', gain, flat, small, dry, wet, conv, paths = [], ear = null, passer = null, pathKey = '', tPath = 0;
const send = o => { if (live === 'worklet') node.port.postMessage(o); else { if (o.ctl) Object.assign(sim.ctl, o.ctl); if (o.crank) sim.crank(); if (o.park) sim.v = sim.s = 0; if (o.run) sim.launch(...o.run); if (o.road && passer) Object.assign(passer, o.road); } };
const setCtl = o => { Object.assign(ctl, o); if ('gear' in o) gearWait = performance.now() + 400; send({ ctl: o }); };
setCtl({ ...ctl, ...mix });

function workletSource() {
  return `const C=(${EngineCore.toString()})(),car={s:0,v:0,big:true,road:{on:false,d:5,hold:false}},none=new Float32Array(4096);registerProcessor('engine',class extends AudioWorkletProcessor{
constructor(o){super();const p=o.processorOptions;this.s=new C.Sim(sampleRate);this.s.adopt(p.carry);this.s.configure(p.cfg);Object.assign(this.s.ctl,p.ctl);this.n=0;
this.port.onmessage=e=>{const d=e.data,s=this.s;if(d.ctl)Object.assign(s.ctl,d.ctl);if(d.cfg)s.configure(d.cfg);if(d.crank)s.crank();if(d.park)s.v=s.s=0;if(d.run)s.launch(...d.run);if(d.road)Object.assign(car.road,d.road)}}
process(i,o){this.s.render(o[0][0],o[1][0],o[0][0].length,o[2][0],o[3][0],o[4][0]);car.s=this.s.s;car.v=this.s.v;car.big=this.s.cfg.mass>=400;if(++this.n%6===0)this.port.postMessage(this.s.snap(this.n%54===0));return true}});
registerProcessor('pass',class extends AudioWorkletProcessor{constructor(){super();this.p=new C.Pass(sampleRate)}
process(i,o){const[L,R]=o[0];Object.assign(this.p,car.road);this.p.run(i[0][0]||none,i[1][0]||none,L,R,L.length,car.s,car.v,car.big);return true}})`;
}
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
  const carry = { ...sim.carry(), w: 0, thr: 0 }, opt = { cfg, ctl: { ...sim.ctl, ...ctl, ...mix, start: 0, ign: 0 }, carry };
  try {
    const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
    if (!ac.engineReady) { await ac.audioWorklet.addModule(url); ac.engineReady = true; }
    node = new AudioWorkletNode(ac, 'engine', { numberOfInputs: 0, numberOfOutputs: 5, outputChannelCount: [1, 1, 1, 1, 1], processorOptions: opt }); node.port.onmessage = e => take(e.data); live = 'worklet'; paths.forEach((c, i) => node.connect(c, i));
    ear = new AudioWorkletNode(ac, 'pass', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 1, channelCountMode: 'explicit' });
  } catch (e) {                       // worklets blocked: same engine, fed from the page
    sim.fs = ac.sampleRate; sim.configure(cfg); Object.assign(sim.ctl, { start: 0, ign: 0 }); sim.w = 0;
    const split = ac.createChannelSplitter(5), join = ac.createChannelMerger(2); node = ac.createScriptProcessor(1024, 0, 5); node.onaudioprocess = ev => { const b = i => ev.outputBuffer.getChannelData(i); sim.render(b(0), b(1), 1024, b(2), b(3), b(4)); }; live = 'script';
    passer = new Core.Pass(ac.sampleRate); const by = ac.createScriptProcessor(1024, 2, 2); by.onaudioprocess = ev => { const i = ev.inputBuffer, o = ev.outputBuffer; passer.run(i.getChannelData(0), i.getChannelData(1), o.getChannelData(0), o.getChannelData(1), 1024, sim.s, sim.v, cfg.mass >= 400); }; join.connect(by); ear = by; ear.join = join;
    node.connect(split); paths.forEach((c, i) => split.connect(c, i));
  }
  ctl.ign = 1; setPath(); setMute(); send({ ctl: { ign: 1 }, crank: 1 });   // only now, with the sound connected: the first second of a start is the best of it
}
/* where the listener is: behind the vehicle, on board, or (only while that view is open) at the roadside */
const place = () => road && view === 'listen' ? 'road' : seat;
/* silencer, body, ground and listening place: five filters worked out from this engine's own dimensions (core.js, acoustics) */
function setPath() {
  if (!ac) return; const key = JSON.stringify([cfg.mass >= 400, cfg.muffler, cfg.sil, cfg.mlen, cfg.outz, Core.swept(cfg), cfg.cyl.length, cfg.rotors, Core.groups(cfg), place()]); if (key === pathKey) return;
  const first = !pathKey, put = () => { const on = place() === 'road'; paths.forEach((c, i) => { c.disconnect(); if (on && ear.join) c.connect(ear.join, 0, i < 2 ? 0 : 1); else if (on) c.connect(ear, 0, i < 2 ? 0 : 1); else c.connect(gain); }); ear.disconnect(); if (on) ear.connect(gain); send({ road: { on, d: pass.d, hold: false, key: Math.random() } });
    Core.acoustics(cfg, place(), ac.sampleRate).forEach((lr, i) => { const b = ac.createBuffer(2, lr[0].length, ac.sampleRate); b.copyToChannel(lr[0], 0); b.copyToChannel(lr[1], 1); paths[i].buffer = b; }); setOut(); setMute(); };
  pathKey = key; clearTimeout(tPath); if (first) return put(); gain.gain.setTargetAtTime(0, ac.currentTime, .008); tPath = setTimeout(put, 45);   // dip for a moment so the change does not click
}
/* the straight path or the one for a phone's own speaker; less push at the roadside, so that a car going by still swells */
const setOut = now => { if (!ac) return; const r = place() === 'road'; for (const [g, v] of [[flat, spk ? 0 : r ? 2.4 : 3.4], [small, spk ? (r ? 1.2 : 2.4) : 0]]) if (now) g.gain.value = v; else g.gain.setTargetAtTime(v, ac.currentTime, .03); };
const setMute = () => { if (gain) gain.gain.setTargetAtTime(muted ? 0 : 1, ac.currentTime, .03); $('snd').setAttribute('aria-pressed', !muted); };
/* no sound from a hidden tab, and wake up again after a phone call or a locked screen */
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { floor(false); ac.suspend(); } else ac.resume(); });
addEventListener('pointerdown', () => { if (ac && ac.state !== 'running' && !document.hidden) ac.resume(); }, true);
const ENV = { open: [1, 0, .3], garage: [.85, .5, .9], tunnel: [.75, .9, 3.2] };
function setEnv() {
  if (!ac) return; const [d, w, T] = ENV[env], n = Math.round(ac.sampleRate * T), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (.55 - .42 * k) * ((Math.random() * 2 - 1) - y); x[i] = y * Math.pow(1 - k, 2.2) * Math.exp(-3.5 * k); }
    if (env !== 'open') for (const [ms, a] of env === 'garage' ? [[7, .8], [13, .6], [23, .45], [31, .3]] : [[19, .7], [41, .6], [73, .5], [118, .35]]) x[Math.round((ms + c * 1.7) * ac.sampleRate / 1e3)] += a * 3; }
  conv.buffer = b; dry.gain.value = d; wet.gain.value = w;
}
function take(s) { snap = s; if (s.bang > boom) boom = s.bang; if (s.trace) trace = s.trace; if (s.cgear !== ctl.gear && performance.now() > gearWait) { ctl.gear = s.cgear; paintGear(); } }

/* ---------- steady-state curves in a worker, two at a time ---------- */
let jobs = [], jobId = 0, useWorker = true;
function runCurve() {
  const id = ++jobId, rp = Core.curveRpms(cfg), out = Array(rp.length); let left = rp.length; $('charts').classList.add('busy');
  for (const w of jobs) w.terminate(); jobs = [];
  const done = (i, p) => { if (id !== jobId) return; out[i] = p; left--; $('calc').textContent = left ? `計算中 ${rp.length - left}/${rp.length}` : ''; if (!left) { curve = out; inspect(curve); for (const w of jobs) w.terminate(); jobs = []; $('charts').classList.remove('busy'); paintCurves(); } };
  const inPage = async () => { for (let i = 0; i < rp.length && id === jobId; i++) { if (!out[i]) done(i, Core.point(cfg, rp[i])); await new Promise(r => setTimeout(r, 8)); } };
  if (!useWorker) return inPage();
  try {
    const url = URL.createObjectURL(new Blob([`const C=(${EngineCore.toString()})();onmessage=e=>{const{cfg,list}=e.data;for(const[i,r]of list)postMessage([i,C.point(cfg,r)])}`], { type: 'text/javascript' }));
    for (let k = 0; k < 2; k++) { const w = new Worker(url); jobs.push(w); w.onmessage = e => done(...e.data); w.onerror = () => { if (useWorker) { useWorker = false; runCurve(); } }; w.postMessage({ cfg, list: rp.map((r, i) => [i, r]).filter((_, i) => i % 2 === k) }); }
  } catch (e) { useWorker = false; inPage(); }
}

/* ---------- units ---------- */
const U = () => ({ ps: [1, 'N·m', 1.35962, 'PS', 0], hp: [.737562, 'lb-ft', 1.34102, 'hp', 0], kw: [1, 'N·m', 1, 'kW', 0], kg: [.101972, 'kg-m', 1.35962, 'PS', 1] })[unit];
const tqU = x => x * U()[0], pwU = x => x * U()[2];


/* ---------- configuration changes ---------- */
let tCfg = 0, tCurve = 0, tHist = 0, tStall = 0;
const same = () => JSON.stringify(cfg) === JSON.stringify(preset.cfg);
/* everything besides the vehicle that can be set: the sound sliders, and where one listens. Undo and reset cover these as well */
const around = () => ({ mix: { ...mix }, env, seat, spk, road, d: pass.d, v0: pass.v0 }), FRESH = JSON.stringify(around()), untouched = () => same() && JSON.stringify(around()) === FRESH;
function setAround(o) { Object.assign(mix, o.mix); env = o.env; seat = o.seat; spk = o.spk; road = o.road; if (!road) endDash(); pass.d = o.d; pass.v0 = o.v0; setEnv(); send({ ctl: { ...mix }, road: { d: pass.d } }); setPath(); setOut(); }
function touched() { histSoon(); $('reset').disabled = untouched(); save(); }      // a setting outside the vehicle was changed
function changed(o = {}) {
  clearTimeout(tStall); if (running() && !cranking()) tStall = setTimeout(() => { if (ctl.ign && snap && snap.rpm < 60) startUp(); }, 900);   // an edit may stall a small engine
  if (!cfg.rotors) cfg.rod = Math.max(cfg.rod, Math.ceil(cfg.stroke * 1.2)); cfg.vee = cfg.layout === 'H' ? 180 : cfg.vee;
  clearTimeout(tCfg); tCfg = setTimeout(() => { const lim = cfg.redline / 9.5493; if (sim.w > lim) sim.w = lim; sim.configure(cfg); if (live === 'worklet') node.port.postMessage({ cfg }); setPath(); if (stage) stage.build(cfg); dirty = true; }, o.now ? 0 : 50);
  clearTimeout(tCurve); tCurve = setTimeout(runCurve, o.now ? 0 : 260); pull = []; inspect();
  if (!o.noHist) histSoon();
  paintSpec(); paintCrank(); paintEar(); if (o.all) paintFields(); paintGearRows(); paintGear(); paintRev(); save();
}
// One undo step per gesture: nothing is recorded while a pointer is down, however slow the drag is.
let ptr = false;
function histSoon() { clearTimeout(tHist); tHist = setTimeout(() => ptr ? histSoon() : pushHist(), 350); }
addEventListener('pointerdown', () => { if (hist.length) { clearTimeout(tHist); pushHist(); } ptr = true; }, true);
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, e => { if (t !== 'blur' || e.target === window) ptr = false; }, true);
function pushHist() { const s = JSON.stringify({ id: preset.id, cfg, on: around() }); if (hist[hist.length - 1] !== s) hist.push(s); if (hist.length > 60) hist.shift(); $('undo').disabled = hist.length < 2; }
function load(id) {
  endDash(1); pass.v0 = 0; const was = running(); preset = byId(id) || CARS[0]; cfg = copy(preset.cfg); kindTab = preset.kind; send({ park: 1 });
  setCtl({ gear: 0, mode: 'free', target: Math.round(cfg.redline * .45 / 100) * 100, loadT: Math.round(preset.ref[2] * .4), grade: 0, auto: cfg.cvt ? 0 : ctl.auto }); paintAuto(); paintMode(); changed({ all: 1, now: 1 }); if (was) setTimeout(startUp, 40);   // the new engine is started afresh
}
const state = () => ({ v: 6, id: preset.id, gfx, cfg: same() ? null : cfg, unit, spd, mix, env, seat, spk, road, d: pass.d, auto: dash ? dash.auto : ctl.auto });
function save() { try { localStorage.setItem('powerband', JSON.stringify(state())); } catch (e) { } window.claude?.hot?.snapshot(state); }

/* ---------- small builders ---------- */
const fillRange = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
function seg(id, items, get, set) { const box = typeof id === 'string' ? $(id) : id; const paint = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v) === String(get())); };
  box.replaceChildren(...items.map(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.textContent = t; b.onclick = () => { set(v); paint(); }; return b; })); paint(); return paint; }
const painters = [];
function field(box, f, obj, on) {
  const d = document.createElement('div'); d.className = 'fld'; d.dataset.k = f.k; const id = 'f-' + f.k; let paint;
  if (f.opts) { d.innerHTML = `<label id="${id}l">${f.t}</label><div class="seg" role="group" aria-labelledby="${id}l"></div>`; paint = seg(d.lastChild, f.opts, () => obj()[f.k], v => { obj()[f.k] = v; on(f); }); }
  else {
    d.innerHTML = `<label for="${id}">${f.t}${f.u ? `<small>${f.u}</small>` : ''}</label><input type="number" id="${id}n" aria-label="${f.t}" min="${f.a}" max="${f.b}" step="${f.s}"><input type="range" id="${id}" min="${f.a}" max="${f.b}" step="${f.s}">`;
    const [, num, rng] = d.children, m = f.m || 1; paint = () => { if (obj()[f.k] === undefined) return; const v = +(obj()[f.k] * m).toFixed(3); rng.value = v; num.value = v; fillRange(rng); };
    rng.oninput = () => { obj()[f.k] = +(rng.value / m).toFixed(5); num.value = rng.value; fillRange(rng); on(f); };
    num.onchange = () => { if (num.value === '' || !isFinite(num.value)) return paint(); obj()[f.k] = +(clamp(+num.value, f.a, f.b) / m).toFixed(5); paint(); on(f); };
  }
  box.append(d); painters.push(paint); paint();
}
/* some settings only make sense for pistons, others only for a rotary engine */
const PISTON = new Set('bore stroke rod valves inDur exDur inC exC lift xpipe'.split(' ')), ROTARY = new Set('rr ecc wid io ic eo ec portI portE'.split(' ')), SAY = { vvt: ['高角度凸輪切換', '輔助進氣口開啟'], flow: ['汽缸頭流量', '氣口流量'] };
const paintFields = () => {
  const r = cfg.rotors ? 1 : 0, sides = Math.max(...Core.groups(cfg)) > 0; for (const e of $('groups').querySelectorAll('.fld')) { e.hidden = (r ? PISTON : ROTARY).has(e.dataset.k) || e.dataset.k === 'join' && (r || cfg.cyl.length !== 4 || sides) || e.dataset.k === 'xpipe' && !sides; if (SAY[e.dataset.k]) e.querySelector('label').firstChild.data = SAY[e.dataset.k][r]; }
  $('pisNote').hidden = !!r; $('groups').children[0].firstChild.textContent = r ? '轉子' : '缸體'; $('groups').children[1].firstChild.textContent = r ? '氣口' : '氣門與凸輪'; $('cfgTabs').firstChild.textContent = r ? '轉子' : '曲軸'; $('dataTabs').querySelector('[data-v=cyl]').textContent = r ? '第 1 面' : '第 1 缸'; $('scopeT').textContent = r ? '第 1 面的工作循環' : '第 1 缸的工作循環';
  painters.forEach(p => p());
};

const GROUPS = [
  ['缸體', [['bore', '缸徑', 'mm', 40, 130, .5], ['stroke', '行程', 'mm', 28, 130, .1], ['rod', '連桿長度', 'mm', 50, 240, .5], ['rr', '生成半徑', 'mm', 80, 130, .5], ['ecc', '偏心量', 'mm', 9, 20, .1], ['wid', '轉子寬度', 'mm', 50, 100, .5], ['cr', '壓縮比', '', 6, 16, .1], ['inertia', '轉動慣量', 'kg·m²', .005, .6, .001]]],
  ['氣門與凸輪', [['valves', '每缸氣門', [[2, '2'], [4, '4']]], ['inDur', '進氣開啟角度', '°', 200, 320, 1], ['exDur', '排氣開啟角度', '°', 200, 320, 1], ['inC', '進氣中心', '° 上死點後', 90, 125, 1], ['exC', '排氣中心', '° 上死點前', 90, 130, 1], ['lift', '氣門揚程', 'mm', 4, 17, .1], ['io', '進氣口開啟', '° 上死點後', -30, 60, 1], ['ic', '進氣口關閉', '° 下死點後', 20, 110, 1], ['eo', '排氣口開啟', '° 下死點前', 30, 110, 1], ['ec', '排氣口關閉', '° 上死點後', -20, 80, 1], ['portI', '進氣口面積', 'cm²', 6, 34, .1], ['portE', '排氣口面積', 'cm²', 5, 26, .1], ['vvt', '高角度凸輪切換', 'rpm，0 為不切換', 0, 12000, 100]]],
  ['進氣與增壓', [['runner', '進氣歧管長度', 'mm', 80, 600, 5], ['itb', '節流閥', [[false, '共用'], [true, '每缸獨立']]], ['boost', '增壓', 'bar', 0, 2.5, .05], ['spool', '全增壓轉速', 'rpm', 1200, 7000, 100], ['flow', '汽缸頭流量', '倍', .6, 1.5, .01]]],
  ['排氣管', [['primary', '頭段長度', 'mm', 200, 1200, 5], ['uneq', '頭段不等長', '%', 0, 100, 1], ['join', '頭段匯合', [[false, '4-1'], [true, '4-2-1']]], ['tail', '後段總長', 'm', .4, 5, .1], ['xpipe', '兩側互通', [[false, '獨立'], [true, 'X 管']]], ['outz', '排氣口高度', 'cm', 15, 110, 1, 100]]],
  ['消音器與回火', [['sil', '型式', [['cham', '多腔'], ['twin', '兩段'], ['str', '直通'], ['short', '短筒']]], ['mlen', '消音器長度', 'm', .15, 1.2, .01], ['muffler', '消音程度', '%', 0, 100, 1, 100], ['flap', '閥門開啟轉速', 'rpm，0 為沒有', 0, 12000, 100], ['pop', '這台車的回火程度', '%', 0, 100, 1, 100]]],
  ['點火與供油', [['spark', '點火提前修正', '° 相對最佳', -20, 15, 1], ['lambda', '空燃比 λ', '', .7, 1.2, .01]]],
  ['轉速', [['redline', '斷油轉速', 'rpm', 3000, 20000, 100], ['idle', '怠速', 'rpm', 500, 2500, 50]]]
];
for (const [t, fs] of GROUPS) { const g = document.createElement('details'); g.name = 'spec'; g.innerHTML = `<summary>${t}</summary>`; g.open = t === '缸體'; $('groups').append(g);
  for (const [k, n, u, a, b, s, m] of fs) field(g, Array.isArray(u) ? { k, t: n, opts: u } : { k, t: n, u, a, b, s, m }, () => cfg, () => changed()); }
const SND = [['vol', '總音量', '%', 0, 150, 1, 100], ['vEx', '排氣', '%', 0, 150, 1, 100], ['vIn', '進氣', '%', 0, 150, 1, 100], ['vMech', '機械', '%', 0, 150, 1, 100], ['vTur', '渦輪', '%', 0, 200, 1, 100], ['vSt', '啟動馬達', '%', 0, 200, 5, 100], ['bark', '啟動聲浪', '%', 0, 150, 5, 100], ['popV', '回火音量', '%', 0, 250, 5, 100], ['pops', '回火次數', '%', 0, 200, 5, 250], ['vAir', '氣流聲', '%', 0, 100, 1, 100], ['vRoll', '胎噪與風切', '%', 0, 200, 1, 100]];
field($('soundGroups'), { k: 'spk', t: '喇叭', opts: [['1', '手機喇叭'], ['0', '耳機、音響']] }, () => ({ get spk() { return +spk; }, set spk(v) { spk = !!+v; } }), () => { setOut(); touched(); });
field($('soundGroups'), { k: 'dyn', t: '各車音量', opts: [['1', '有差別'], ['0', '一樣大']] }, () => ({ get dyn() { return mix.dyn; }, set dyn(v) { mix.dyn = +v; } }), () => { send({ ctl: { dyn: mix.dyn } }); touched(); });
field($('soundGroups'), { k: 'bov', t: '洩氣閥', opts: [['1', '外洩'], ['0', '原廠回流'], ['2', '沒有裝']] }, () => ({ get bov() { return mix.bov; }, set bov(v) { mix.bov = +v; } }), () => { send({ ctl: { bov: mix.bov } }); touched(); });
const turboRows = [$('soundGroups').lastChild];
for (const [k, n, u, a, b, s, m] of SND) field($('soundGroups'), { k, t: n, u, a, b, s, m }, () => mix, f => { send({ ctl: { [f.k]: mix[f.k] } }); touched(); });
for (const [k, n, u, a, b, s, m] of [['final', '終傳比', '', 2, 12, .001], ['tyre', '輪胎直徑', 'mm', 400, 800, 1, 2000], ['mass', '車重', 'kg', 80, 3000, 1], ['cda', '風阻面積 CdA', 'm²', .2, 1.2, .01]]) field($('carRows'), { k, t: n, u, a, b, s, m }, () => cfg, () => changed());

/* ---------- car name, rev bar, gear ---------- */
const litres = () => (cfg.rotors || cfg.cyl.length) * Core.swept(cfg) / 1e3;      // a rotary is counted by one chamber per rotor, as its makers do
const layName = () => cfg.rotors ? ['單', '雙', '三', '四'][cfg.rotors - 1] + '轉子' : cfg.layout === 'I' ? (cfg.cyl.length === 1 ? '單缸' : `直列 ${cfg.cyl.length} 缸`) : cfg.layout === 'V' ? `V${cfg.cyl.length} ${cfg.vee}°` : `水平對臥 ${cfg.cyl.length} 缸`;
function paintSpec() { const s = same(); $('carName').textContent = preset.name; $('carEng').textContent = s ? preset.eng : `已修改：${layName()}，${nf(litres() * 1000)} cc`; $('reset').disabled = untouched(); }
let revMax = 8000;
function paintRev() {
  const svg = $('revTicks'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return; const fine = cfg.redline > 9500 ? 1000 : 500, big = cfg.redline > 9500 || W < 460 ? 2000 : 1000; revMax = Math.ceil(cfg.redline * 1.04 / 500) * 500;
  const X = r => r / revMax * W, bar = $('revFill').clientHeight; let s = `<rect x="${X(cfg.redline)}" width="${W}" height="${bar}" fill="#a11f24"/><path d="M0 ${bar - .5}H${W}" stroke="var(--line)"/>`;
  for (let r = fine; r < revMax; r += fine) s += `<path d="M${X(r)} 0V${bar}" stroke="#000" stroke-width="${r % big ? 1 : 3}"/><path d="M${X(r)} ${bar}v${r % big ? 0 : 4}" stroke="var(--mut)"/>`;
  for (let r = 0; r < revMax; r += big) s += `<text x="${clamp(X(r), 5, W - 8)}" y="${H - 2}" text-anchor="middle" style="${r >= cfg.redline ? 'fill:#ff6b66' : ''}">${r / 1000}</text>`;
  svg.innerHTML = s;
}
const gearText = () => !ctl.gear ? 'N' : cfg.cvt ? 'D' : ctl.gear;
function paintGear() { $('gearOut').textContent = gearText(); $('up').disabled = ctl.gear >= cfg.gears.length; $('dn').disabled = !ctl.gear; $('neutral').disabled = !ctl.gear; }
function shift(g) { g = clamp(g, 0, cfg.gears.length); if (g === ctl.gear) return; const o = { gear: g }; if (g && ctl.mode !== 'road') o.mode = 'road'; setCtl(o); if (touch) try { navigator.vibrate?.(8); } catch (e) { } paintGear(); paintMode(); }
const paintAuto = seg('autoSeg', [[0, '手排'], [1, '自排']], () => ctl.auto, v => { setCtl({ auto: +v }); save(); });

/* ---------- views and panes ---------- */
const VIEWS = [['engine', '引擎'], ['listen', '聽聲'], ['load', '負載'], ['curve', '曲線'], ['data', '數據']];
const refresh = () => { paintCurves(); paintScope(); };
const paintNav = seg('nav', VIEWS, () => view, v => { view = v; for (const [k] of VIEWS) $('v-' + k).hidden = k !== v; if (v !== 'listen') endDash(); dirty = true; setPath(); paintEar(); refresh(); });
const tabs = (id, items, root, first) => { let cur = first; const show = () => { for (const e of root.querySelectorAll(':scope > [data-p]')) e.classList.toggle('on', e.dataset.p === cur); }; seg(id, items, () => cur, v => { cur = v; show(); root.scrollTop = 0; refresh(); }); show(); };
tabs('curveTabs', [['t', '扭力'], ['p', '馬力']], $('charts'), 't'); tabs('dataTabs', [['live', '即時'], ['real', '實車對照'], ['cyl', '第 1 缸'], ['tbl', '逐點']], $('v-data'), 'live');
tabs('cfgTabs', [['crank', '曲軸'], ['spec', '規格'], ['car', '車身'], ['check', '檢查'], ['sound', '聲音'], ['misc', '說明']], $('cfgBody'), 'crank');

/* ---------- settings panel and car picker; the phone's back button closes them ---------- */
let pushed = false;
const enter = () => { if (!wideMq.matches) try { history.pushState({ panel: 1 }, ''); pushed = true; } catch (e) { } };
const leave = () => { if (pushed) { pushed = false; try { history.back(); } catch (e) { } } };
function openCfg(on) { if ($('cfg').hidden === !on) return; $('cfg').hidden = !on; $('cfgOpen').setAttribute('aria-expanded', on); if (on) { enter(); if (!wideMq.matches) $('cfgClose').focus(); } else { leave(); $('cfgOpen').focus(); } }
$('cfgOpen').onclick = () => openCfg($('cfg').hidden); $('cfgClose').onclick = () => openCfg(false);
addEventListener('popstate', () => { pushed = false; if ($('picker').open) $('picker').close(); else openCfg(false); });
let kindTab = 'car', brandTab = '';
const paintKind = seg('kindSeg', [['moto', '機車'], ['bike', '重機'], ['car', '汽車']], () => kindTab, v => { kindTab = v; brandTab = ''; paintList(); });
const FROM = { 台灣: 'KYMCO SYM', 印度: 'Royal', 美國: 'Harley-Davidson Indian Chevrolet Ford', 歐洲: 'BMW Ducati KTM Triumph Aprilia MV Moto Vespa Audi VW Porsche Ferrari Lamborghini' }, home = p => Object.keys(FROM).find(k => FROM[k].split(' ').includes(p.name.split(' ')[0])) || '日本';
const brand = p => p.brand;
function paintList() {       // by country, weakest first; one make at a time if wanted
  const kin = CARS.filter(p => p.kind === kindTab), all = kin.filter(p => !brandTab || brand(p) === brandTab).sort((a, b) => a.ref[0] - b.ref[0]), n = {}; for (const p of kin) n[brand(p)] = (n[brand(p)] || 0) + 1;
  const bar = $('brandBar'); bar.hidden = kin.length < 15; bar.innerHTML = [['', '全部', kin.length], ...Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b)).map(b => [b, b, n[b]])].map(([v, t, k]) => `<button type="button" data-b="${v}" aria-pressed="${v === brandTab}">${t}<small>${k}</small></button>`).join(''); bar.querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  $('pickList').innerHTML = ['台灣', '日本', '歐洲', '美國', '印度'].map(g => { const l = all.filter(p => home(p) === g); return l.length ? `<h3>${g}</h3>` + l.map(p => `<button type="button" data-id="${p.id}" aria-pressed="${p.id === preset.id}"><b>${p.name}</b><span>${p.ref[0]} PS</span><small>${p.eng}</small><small>${p.ref[2]} N·m，${nf(p.cfg.mass)} kg</small></button>`).join('') : ''; }).join(''); $('pickList').scrollTop = 0; $('pickList').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
}
$('brandBar').onclick = e => { const b = e.target.closest('[data-b]'); if (b) { brandTab = b.dataset.b; paintList(); } };
$('car').onclick = () => { brandTab = ''; kindTab = preset.kind; paintKind(); $('picker').showModal(); paintList(); enter(); };
$('pickClose').onclick = () => $('picker').close(); $('picker').addEventListener('close', leave); $('picker').addEventListener('click', e => { if (e.target === $('picker')) $('picker').close(); });
$('pickList').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; load(b.dataset.id); $('picker').close(); };

/* ---------- load machine ---------- */
const MODES = { free: ['空轉', '沒有負載，只有引擎自己的慣性和摩擦。'], hold: ['定轉速', '負載機鎖住轉速。踩油門就能讀出這個轉速的扭力。', '目標轉速', 'rpm'], torque: ['定扭力', '施加固定阻力。油門給不夠，引擎會被拖到熄火。', '阻力', 'N·m'], road: ['道路', '接上變速箱，負載來自車重、風阻和坡度。', '坡度', '%'] };
let paintModeSeg;
const manual = () => ctl.mode in MODES ? ctl.mode : 'free';
function setMode(m) { const o = { mode: m }; if (m === 'road') { if (!ctl.gear) o.gear = 1; } else if (ctl.gear) o.gear = 0; if (m === 'sweep') { pull = []; paintCurves(); } setCtl(o); paintGear(); paintMode(); }
function paintMode() {
  const m = manual(), d = MODES[m], r = $('loadVal'), pk = curve.length ? peak(curve, 'tq').tq : preset.ref[2]; paintModeSeg && paintModeSeg(); $('modeHelp').textContent = d[1]; $('sweep').textContent = ctl.mode === 'sweep' ? '停止' : '拉馬力'; r.parentElement.classList.toggle('off', m === 'free'); r.disabled = m === 'free';
  [r.min, r.max, r.step] = m === 'hold' ? [Math.ceil(cfg.idle * 1.2 / 50) * 50, cfg.redline, 50] : m === 'torque' ? [0, +(pk * 1.1).toPrecision(2), pk < 40 ? .5 : 1] : m === 'road' ? [-10, 30, 1] : [0, 1, 1];
  r.value = m === 'hold' ? ctl.target : m === 'torque' ? ctl.loadT : ctl.grade; $('loadLbl').textContent = d[2] || '負載'; $('loadOut').textContent = m === 'free' ? '無' : m === 'torque' ? `${nf(tqU(r.value), pk < 40 ? 1 : U()[4])} ${U()[1]}` : `${nf(+r.value)} ${d[3]}`; fillRange(r);
}
paintModeSeg = seg('modeSeg', Object.entries(MODES).map(([k, v]) => [k, v[0]]), manual, m => { if (m !== 'free') ensureRunning(); setMode(m); });
$('loadVal').oninput = e => { const v = +e.target.value; setCtl(ctl.mode === 'hold' ? { target: v } : ctl.mode === 'torque' ? { loadT: v } : { grade: v }); paintMode(); };
$('sweep').onclick = () => { if (ctl.mode === 'sweep') return setMode('free'); ensureRunning(() => setMode('sweep')); };

/* ---------- curves ---------- */
const peak = (a, k) => a.reduce((x, y) => y[k] > x[k] ? y : x);
const geo = {};
function drawChart(id, key, ku, un, refI, dec) {
  const svg = $(id), W = svg.clientWidth, H = svg.clientHeight; if (!W || H < 60 || !curve.length) return; const L = 46, B = 26, T = 24, Rr = 14, xm = Math.max(cfg.redline, kept ? kept.cfg.redline : 0) * 1.02;
  const ref = same() && preset.ref && preset.ref[refI] ? preset.ref : null; let ym = 0; for (const a of [curve, kept ? kept.pts : [], pull]) for (const p of a) ym = Math.max(ym, p[key] * ku); if (ref) ym = Math.max(ym, ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku);
  const st = [.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find(s => ym * 1.14 / s <= clamp(H / 34, 2.5, 6)) || 1000; ym *= 1.14;
  const X = r => L + (W - L - Rr) * r / xm, Y = v => H - B - (H - B - T) * Math.max(0, v) / ym, path = a => a.map((p, i) => (i ? 'L' : 'M') + X(p.rpm).toFixed(1) + ' ' + Y(p[key] * ku).toFixed(1)).join('');
  let s = ''; for (let v = 0; v <= ym + 1e-6; v += st) s += `<path d="M${L} ${Y(v)}H${W - Rr}" stroke="var(--${v ? 'grid' : 'base'})"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${nf(v, st < 1 ? 1 : 0)}</text>`;
  const xs = [500, 1000, 2000, 2500, 5000].find(q => xm / q <= (W < 420 ? 5 : 8)); for (let r = xs; r <= xm; r += xs) s += `<text x="${X(r)}" y="${H - 5}" text-anchor="middle">${nf(r)}</text>`;
  if (kept) s += `<path d="${path(kept.pts)}" fill="none" stroke="var(--base)" stroke-width="2" stroke-linejoin="round"/>`;
  s += `<path d="${path(curve)}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round"/>`; if (pull.length > 1) s += `<path d="${path(pull)}" fill="none" stroke="var(--s2)" stroke-width="2.5" stroke-linejoin="round"/>`;
  if (ref) s += `<circle cx="${X(ref[refI + 1])}" cy="${Y(ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku)}" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.5"/>`;
  const p = peak(curve, key), x = X(p.rpm); s += `<circle cx="${x}" cy="${Y(p[key] * ku)}" r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/><text class="k" x="${clamp(x, L + 60, W - 66)}" y="${(ref && Math.abs(X(ref[refI + 1]) - x) < 60 ? Math.min(Y(p[key] * ku), Y(ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku)) : Y(p[key] * ku)) - 13}" text-anchor="middle">${nf(p[key] * ku, dec)} ${un}</text>`;
  s += `<g class="cross" visibility="hidden"><path d="M0 ${T - 8}V${H - B}" stroke="var(--mut)"/><circle r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/></g><circle class="now" r="6" fill="var(--ink)" stroke="var(--bg)" stroke-width="2" cx="-20" cy="-20"/>`; svg.innerHTML = s; geo[id] = { X, Y, key, ku, xm, L, W, Rr, now: svg.querySelector('.now'), cross: svg.querySelector('.cross') };
}
function paintCurves() {
  if (!curve.length) return; const [kt, ut, kp, up, dt] = U(); for (const e of document.querySelectorAll('.uT')) e.textContent = ut; for (const e of document.querySelectorAll('.uP')) e.textContent = up;
  const small = peak(curve, 'tq').tq * kt < 40 ? 1 : dt; drawChart('chT', 'tq', kt, ut, 2, small); drawChart('chP', 'kw', kp, up, 0, peak(curve, 'kw').kw < 30 ? 1 : 0); const a = peak(curve, 'kw'), b = peak(curve, 'tq'), V = litres(), old = kept && [peak(kept.pts, 'kw'), peak(kept.pts, 'tq')];
  const df = (x, d) => { const v = +x.toFixed(d); return `（${v >= 0 ? '+' : '−'}${nf(Math.abs(v), d)}）`; }, d2 = b.tq * kt < 40 ? 1 : dt;
  $('peaks').innerHTML = [[nf(a.kw * kp, a.kw < 30 ? 1 : 0), `${up}${old ? df((a.kw - old[0].kw) * kp, 0) : ''} / ${nf(a.rpm)} rpm`], [nf(b.tq * kt, d2), `${ut}${old ? df((b.tq - old[1].tq) * kt, d2) : ''} / ${nf(b.rpm)} rpm`], [nf(a.kw * kp / V), up + '/L']].map(q => `<span><b>${q[0]}</b>${q[1]}</span>`).join('');
  $('legend').innerHTML = `<span><i style="color:var(--s1)"></i>目前設定</span>` + (pull.length ? `<span><i style="color:var(--s2)"></i>實測拉轉</span>` : '') + (kept ? `<span><i style="color:var(--base)"></i>對照：<span id="kName"></span></span>` : '') + (same() && preset.ref ? `<span><i class="o"></i>公布值</span>` : '') + `<span><i class="o" style="background:var(--ink)"></i>現在</span>`; if (kept) $('kName').textContent = kept.name;
  $('tbl').innerHTML = `<thead><tr><th class="name">rpm</th><th>扭力 ${ut}</th><th>馬力 ${up}</th><th>進氣效率 %</th><th>歧管壓力 kPa</th><th>排氣溫度 °C</th><th>最大缸壓 bar</th><th>油耗 g/kWh</th><th>爆震退角 °</th></tr></thead><tbody>` + curve.map(p => `<tr><td class="name">${nf(p.rpm)}</td><td>${nf(p.tq * kt, small)}</td><td>${nf(p.kw * kp, 1)}</td><td>${nf(p.ve * 100)}</td><td>${nf(p.map / 1e3)}</td><td>${nf(p.egt - 273)}</td><td>${nf(p.pmax / 1e5)}</td><td>${p.bsfc ? nf(p.bsfc) : '－'}</td><td>${nf(p.ret, 1)}</td></tr>`).join('') + '</tbody>'; setHover(hover); paintReal(); if (ctl.mode === 'torque') paintMode();
}
function setHover(i, at) {
  hover = i; const tip = $('tip'); for (const id of ['chT', 'chP']) { const g = geo[id]; if (!g) continue; if (i < 0 || !curve[i]) { g.cross.setAttribute('visibility', 'hidden'); continue; } g.cross.setAttribute('visibility', 'visible'); g.cross.setAttribute('transform', `translate(${g.X(curve[i].rpm)} 0)`); g.cross.lastChild.setAttribute('cy', g.Y(curve[i][g.key] * g.ku)); }
  if (i < 0 || !curve[i]) { tip.hidden = true; return; } const p = curve[i], [kt, ut, kp, up, dt] = U(), near = a => a && a.length ? a.reduce((x, y) => Math.abs(y.rpm - p.rpm) < Math.abs(x.rpm - p.rpm) ? y : x) : null;
  const line = (c, q) => q && Math.abs(q.rpm - p.rpm) < cfg.redline * .04 ? `<div><i style="color:var(--${c})"></i><b>${nf(q.tq * kt, dt)}</b>${ut}　<b>${nf(q.kw * kp)}</b>${up}</div>` : '';
  tip.innerHTML = `<div><b>${nf(p.rpm)}</b>rpm，進氣效率 ${nf(p.ve * 100)}%</div>` + line('s1', p) + line('s2', near(pull)) + line('base', near(kept && kept.pts)); tip.hidden = false;
  const id = at || 'chT', g = geo[id], sv = $(id), box = $('charts').getBoundingClientRect(), r = sv.getBoundingClientRect(), x = r.left - box.left + g.X(p.rpm); tip.style.left = clamp(x + (x > box.width - 250 ? -tip.offsetWidth - 14 : 14), 0, Math.max(0, box.width - tip.offsetWidth)) + 'px'; tip.style.top = r.top - box.top + 34 + 'px';
}
for (const id of ['chT', 'chP']) { const s = $(id); s.addEventListener('pointermove', e => { const g = geo[id]; if (!g) return; const r = (e.clientX - s.getBoundingClientRect().left - g.L) / (g.W - g.L - g.Rr) * g.xm; let b = 0; curve.forEach((p, i) => { if (Math.abs(p.rpm - r) < Math.abs(curve[b].rpm - r)) b = i; }); setHover(b, id); }); s.addEventListener('pointerleave', () => setHover(-1)); s.addEventListener('blur', () => setHover(-1));
  s.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); setHover(clamp((hover < 0 ? 0 : hover) + (e.key === 'ArrowRight' ? 1 : -1), 0, curve.length - 1), id); } }); }
$('keep').onclick = () => { if (!curve.length) return; kept = { pts: curve, cfg: copy(cfg), name: preset.name + (same() ? '' : '（已修改）') }; $('clearKeep').hidden = false; paintCurves(); };
$('clearKeep').onclick = () => { kept = null; $('clearKeep').hidden = true; paintCurves(); };
$('unit').onchange = e => { unit = e.target.value; paintCurves(); paintMode(); save(); };

/* ---------- the model next to the real vehicle ---------- */
function paintReal() {
  const [kt, ut, kp, up] = U(), a = peak(curve, 'kw'), b = peak(curve, 'tq'), pf = Core.perf(curve, cfg), R = preset.ref, c = preset.car, s = same(), dt = b.tq * kt < 40 ? 1 : 0, est = c.est || [], tag = k => est.some(e => k.includes(e)) ? '（估計）' : '', dash = '－', d1 = a.kw < 30 ? 1 : 0;
  const acc = c.acc && c.acc[1] < 98 ? ['0–60 mph', pf.t60] : ['0–100 km/h', pf.t100], rows = [['最大馬力', R[0] ? `${nf(R[0] / 1.35962 * kp, d1)} ${up}` : dash, `${nf(a.kw * kp, d1)} ${up}`], ['馬力轉速', R[1] ? nf(R[1]) : dash, nf(a.rpm)], ['最大扭力', `${nf(R[2] * kt, dt)} ${ut}`, `${nf(b.tq * kt, dt)} ${ut}`], ['扭力轉速', nf(R[3]), nf(b.rpm)],
    [acc[0], c.acc ? `${nf(c.acc[0], 1)} 秒` : dash, acc[1] ? `${nf(acc[1], 1)} 秒` : '到不了'], [c.lim ? '極速（公布值為電子限速）' : '極速', c.vmax ? `${c.vmax} km/h` : dash, `${nf(pf.vmax)} km/h`], ['輪上馬力', dash, `${nf(a.kw * kp * (cfg.cvt ? Core.ETA_BELT : Core.ETA), d1)} ${up}`], ['空車重' + tag('車重'), est.includes('車重') ? dash : `${nf(preset.cfg.mass)} kg`, `${nf(cfg.mass)} kg`]];
  $('real').innerHTML = `<thead><tr><th class="name">${s ? '' : '已修改'}</th><th>公布值</th><th>模擬</th></tr></thead><tbody>` + rows.map(r => `<tr><td class="name">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('') + '</tbody>';
  $('realNote').innerHTML = `<p>${est.length ? `估計值：${est.join('、')}。` : ''}${c.note || ''}加速計入 75 kg 駕駛。</p>` + (c.src || []).map(u => `<a href="${u}" target="_blank" rel="noopener">${new URL(u).hostname.replace(/^www\./, '')}</a>`).join('');
}

/* ---------- crank editor ---------- */
const n360 = a => ((Math.round(a) % 360) + 360) % 360, side = c => cfg.layout === 'I' ? '' : c.b ? '右' : '左';
const ORD = { 1: [1], 2: [1, 2], 3: [1, 3, 2], 4: [1, 3, 4, 2], 5: [1, 2, 4, 5, 3], 6: [1, 5, 3, 6, 2, 4], 7: [1, 3, 5, 7, 2, 4, 6], 8: [1, 6, 2, 5, 8, 3, 7, 4] };
const ordOf = m => ORD[m] || Array.from({ length: m }, (_, i) => i + 1);
function fromFire(fire, banks) { return fire.map((f, i) => { const b = banks[i], bank = cfg.layout === 'I' ? 0 : b ? cfg.vee / 2 : -cfg.vee / 2, d = (((bank - f) % 720) + 720) % 720; return { b, bank, pin: +(d % 360).toFixed(1), k: d >= 360 ? 1 : 0 }; }); }
function evenCyl(n) {
  const f = Array(n), I = cfg.layout === 'I', bk = cfg.cyl.length === n && !I && cfg.cyl.filter(c => c.b).length === n / 2 ? cfg.cyl.map(c => c.b) : Array.from({ length: n }, (_, i) => I ? 0 : i % 2);
  if (I) ordOf(n).forEach((c, i) => f[c - 1] = i * 720 / n); else { const L = bk.map((b, i) => i).filter(i => !bk[i]), R = bk.map((b, i) => i).filter(i => bk[i]), o = ordOf(n / 2); o.forEach((c, i) => { f[L[c - 1]] = i * 1440 / n; f[R[c - 1]] = (i + .5) * 1440 / n; }); }
  return fromFire(f, bk);
}
function sharedPins() {           // same pin for each left/right pair, with the cycle phases that spread the firings best
  const L = cfg.cyl.filter(c => !c.b), R = cfg.cyl.filter(c => c.b); let best = null;
  R.forEach((c, j) => c.pin = L[j].pin);
  for (let m = 0; m < 1 << cfg.cyl.length; m++) { cfg.cyl.forEach((c, i) => c.k = m >> i & 1); const f = Core.fireAngles(cfg).sort((a, b) => a - b), e = f.reduce((s, x, i) => s + (i < f.length - 1 ? f[i + 1] - x : 720 - x + f[0]) ** 2, 0); if (!best || e < best.e - .01) best = { e, m }; }
  cfg.cyl.forEach((c, i) => c.k = best.m >> i & 1);
}
/* cross-plane crankshafts: a four in line and a V8 of 90 degrees */
const CROSS = { I: [{ b: 0, bank: 0, pin: 0, k: 0 }, { b: 0, bank: 0, pin: 270, k: 0 }, { b: 0, bank: 0, pin: 90, k: 1 }, { b: 0, bank: 0, pin: 180, k: 0 }],
  V: [{ b: 0, bank: -45, pin: 315, k: 1 }, { b: 1, bank: 45, pin: 135, k: 1 }, { b: 0, bank: -45, pin: 45, k: 0 }, { b: 1, bank: 45, pin: 225, k: 0 }, { b: 0, bank: -45, pin: 225, k: 0 }, { b: 1, bank: 45, pin: 45, k: 1 }, { b: 0, bank: -45, pin: 135, k: 1 }, { b: 1, bank: 45, pin: 315, k: 1 }] };
function crossPlane() { cfg.cyl = copy(CROSS[cfg.layout === 'I' ? 'I' : 'V']); if (cfg.layout !== 'I') setVee(cfg.vee); }
function setVee(v) { cfg.vee = v; for (const c of cfg.cyl) c.bank = cfg.layout === 'I' ? 0 : c.b ? v / 2 : -v / 2; }
function setLayout(l) { let n = cfg.cyl.length; if (l !== 'I' && n % 2) n = Math.min(12, n + 1); if (l === cfg.layout) return; cfg.layout = l; cfg.vee = l === 'H' ? 180 : l === 'V' ? (n === 6 || n === 12 ? 60 : n === 10 ? 72 : 90) : 0; cfg.cyl = evenCyl(n); changed({ all: 1 }); }
function setRotors(n) { n = clamp(n, 1, 4); if (n === cfg.rotors) return; cfg.inertia = +(cfg.inertia * (n + 1.5) / (cfg.rotors + 1.5)).toFixed(3); cfg.rotors = n; cfg.cyl = Core.chambers(n); changed({ all: 1 }); }
function setN(n) { if (cfg.rotors) return setRotors(n); const st = cfg.layout === 'I' ? 1 : 2; n = clamp(n, st, 12); if (n === cfg.cyl.length) return; cfg.inertia = +Math.max(cfg.inertia * (n + 2) / (cfg.cyl.length + 2), .22 * litres() / cfg.cyl.length * (1 + .12 * n)).toFixed(3); if (n < 3) cfg.idle = Math.max(cfg.idle, 1100); cfg.cyl = evenCyl(n); changed({ all: 1 }); }
const paintLay = seg('laySeg', [['I', '直列'], ['V', 'V 型'], ['H', '水平對臥']], () => cfg.layout, setLayout);
{ const by = d => () => cfg.rotors ? setN(cfg.rotors + d) : setN(cfg.cyl.length + d * (cfg.layout === 'I' ? 1 : 2)); $('cylM').onclick = by(-1); $('cylP').onclick = by(1); }
$('vee').oninput = e => { setVee(+e.target.value); changed(); };
function balance() {              // reciprocating force summed over the bank directions, one cylinder = 100 %
  const P = 72, n = cfg.cyl.length, vee = cfg.layout !== 'I', cnt = [0, 0], pos = cfg.cyl.map(c => cnt[vee ? c.b : 0]++), m = Math.max(...cnt), D = Math.PI / 180, mx = [0, 0, 0], lam = cfg.stroke / 2 / cfg.rod;
  for (let q = 0; q < P; q++) { const S = [[0, 0], [0, 0], [0, 0]]; for (let i = 0; i < n; i++) { const c = cfg.cyl[i], a = (q * 5 + c.pin - c.bank) * D, ux = Math.sin(c.bank * D), uy = Math.cos(c.bank * D), f = Math.cos(a), g = Math.cos(2 * a) * lam, z = pos[i] - (m - 1) / 2; S[0][0] += f * ux; S[0][1] += f * uy; S[1][0] += g * ux; S[1][1] += g * uy; S[2][0] += f * z * ux; S[2][1] += f * z * uy; } S.forEach((v, j) => mx[j] = Math.max(mx[j], Math.hypot(...v))); }
  return mx;
}
/* the rotor housing seen from the front, with every rotor where it stands when chamber 1 fires */
function paintRotors() {
  const n = cfg.rotors, D = Math.PI / 180, q = 128 / (cfg.rr + cfg.ecc), R = cfg.rr * q, e = cfg.ecc * q, at = (a, r) => [Math.sin(a * D) * r, -Math.cos(a * D) * r], P = l => 'M' + l.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + 'Z', ring = [];
  for (let t = 0; t < 360; t += 4) { const a = at(t, R), b = at(3 * t, e); ring.push([a[0] + b[0], a[1] + b[1]]); }
  let s = `<path d="${P(ring)}" fill="var(--p2)" stroke="var(--mut)" stroke-width="5"/>`; const ph = Core.PHASE[n - 1], ink = ['var(--ink)', 'var(--s2)', 'var(--s1)', 'var(--mut)'];
  for (let j = n - 1; j >= 0; j--) { const th = 90 + ph[j], c = at(th, e), L = []; for (let f = 0; f < 3; f++) for (let i = 0; i < 12; i++) { const u = i / 12, a = th / 3 + 120 * f + 120 * u, p = at(a, Core.flank(R, e, 120 * u - 60)); L.push([c[0] + p[0], c[1] + p[1]]); } s += `<path d="${P(L)}" fill="${ink[j]}" fill-opacity="${j ? 0 : .16}" stroke="${ink[j]}" stroke-width="2.5"/>`; }
  s += '<circle r="7" fill="var(--mut)"/>'; for (let j = n - 1; j >= 0; j--) { const c = at(90 + ph[j], n > 1 ? 40 : e); s += `<circle cx="${c[0]}" cy="${c[1]}" r="13" fill="${ink[j]}" stroke="var(--bg)" stroke-width="2"/><text x="${c[0]}" y="${c[1] + 6}" text-anchor="middle" style="font-size:16px;font-weight:700;fill:#000">${j + 1}</text>`; }
  $('star').innerHTML = s;
  const fire = Core.fireAngles(cfg).map((f, i) => [f * 1.5, i]).sort((a, b) => a[0] - b[0]), gap = 1080 / fire.length;
  $('fireTitle').textContent = `每 ${nf(gap)}° 點火一次，間隔均勻`; $('strip').innerHTML = fire.map(([, i]) => `<div class="${(i / 3 | 0) === 1 ? 'r' : ''}" style="flex:1 1 0"><b>${i + 1}</b><small>${gap > 80 ? nf(gap) + '°' : ''}</small></div>`).join('') + '<i id="head"></i>';
  $('starNote').textContent = '每個轉子有三個工作面，編號 1 到 3 在轉子 1，4 到 6 在轉子 2，以此類推。偏心軸轉三圈，每一面各點火一次。';
}
function paintCrank() {
  const r = !!cfg.rotors; $('laySeg').closest('.field').hidden = $('quick').hidden = $('pinBox').hidden = $('balBox').hidden = r; $('cylLbl').textContent = r ? '轉子數' : '汽缸數'; $('ticks').innerHTML = [0, 1, 2, 3, 4].map(i => `<span>${i * (r ? 270 : 180)}°</span>`).join('');
  $('cylM').setAttribute('aria-label', r ? '減少轉子' : '減少汽缸'); $('cylP').setAttribute('aria-label', r ? '增加轉子' : '增加汽缸');
  if (r) { $('veeRow').hidden = true; $('cylN').textContent = cfg.rotors; $('cylM').disabled = cfg.rotors <= 1; $('cylP').disabled = cfg.rotors >= 4; return paintRotors(); }
  $('starNote').textContent = '拖動編號改曲柄銷角度，每格 15°。';
  const n = cfg.cyl.length, vee = cfg.layout !== 'I', D = Math.PI / 180; paintLay(); $('cylN').textContent = n; $('cylM').disabled = n <= (vee ? 2 : 1); $('cylP').disabled = n >= 12; $('veeRow').hidden = cfg.layout !== 'V'; $('vee').value = cfg.vee; $('veeOut').textContent = cfg.vee + '°'; fillRange($('vee'));
  let s = '<circle r="142" fill="var(--p2)" stroke="var(--line)"/>'; for (let a = 0; a < 360; a += 15) { const x = Math.sin(a * D), y = -Math.cos(a * D), M = a % 90 === 0; s += `<path d="M${x * 142} ${y * 142}L${x * (M ? 128 : 135)} ${y * (M ? 128 : 135)}" stroke="var(--mut)" stroke-width="${M ? 2 : 1}"/>`; if (M) s += `<text x="${x * 113}" y="${y * 113 + 5}" text-anchor="middle">${a}°</text>`; }
  const used = {}; cfg.cyl.forEach((c, i) => { const q = Math.round(c.pin), h = used[q] = (used[q] || 0) + 1, x = Math.sin(c.pin * D), y = -Math.cos(c.pin * D), row = Math.floor((h - 1) / 3), R = 82 - (h - 1) % 3 * 26, tw = row * (row % 2 ? 1 : -1) * 20 * D, fx = Math.sin(c.pin * D + tw), fy = -Math.cos(c.pin * D + tw); if (h === 1) s += `<path d="M0 0L${x * 72} ${y * 72}" stroke="var(--mut)" stroke-width="15" stroke-linecap="round"/>`; used['r' + i] = [fx * R, fy * R]; });
  s += '<circle r="24" fill="var(--mut)"/><circle r="9" fill="var(--p2)"/>';
  cfg.cyl.forEach((c, i) => { const [x, y] = used['r' + i]; s += `<g class="pin" data-i="${i}" transform="translate(${x} ${y})"><circle r="20" fill="transparent"/><circle r="14" fill="var(--${c.b && vee ? 's2' : 'ink'})" stroke="var(--bg)" stroke-width="2"/><text y="6" text-anchor="middle" style="font-size:16px;font-weight:700;fill:#000">${i + 1}</text></g>`; }); $('star').innerHTML = s;
  const fire = Core.fireAngles(cfg), ord = fire.map((f, i) => [f % 720, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), gaps = ord.map(([f], j) => j < n - 1 ? ord[j + 1][0] - f : 720 - f + ord[0][0]); const even = gaps.every(g => Math.abs(g - 720 / n) < .6);
  $('fireTitle').textContent = `點火順序 ${ord.map(o => o[1] + 1).join('-')}，${even ? `每 ${nf(720 / n)}° 一次，間隔均勻` : `間隔 ${gaps.map(g => nf(g)).join('、')}°`}`;
  let off = ord[0][0], h = off > .5 ? `<div style="flex:0 0 ${off / 7.2}%;background:none"></div>` : ''; ord.forEach(([f, i], j) => { const g = j < n - 1 ? gaps[j] : 720 - f; h += `<div class="${cfg.cyl[i].b && vee ? 'r' : ''}" style="flex:${Math.max(g, 1)} 1 0"><b>${i + 1}</b><small>${g > 40 ? nf(gaps[j]) + '°' : ''}</small></div>`; }); $('strip').innerHTML = h + '<i id="head"></i>';
  $('pins').innerHTML = cfg.cyl.map((c, i) => `<div><b>${i + 1} <small>${side(c)}</small></b><input type="number" id="pin${i}" min="0" max="359" step="1" value="${+c.pin.toFixed(1)}" aria-label="第 ${i + 1} 缸曲柄銷角度"><small>點火 ${nf(fire[i])}°</small><button type="button" data-k="${i}" aria-label="第 ${i + 1} 缸點火相位差一圈">差一圈</button></div>`).join('');
  const b = balance(); $('bal').innerHTML = [['一次慣性力', b[0]], ['二次慣性力', b[1]], ['一次搖擺力矩', b[2]]].map(([t, v]) => `<div>${t}<em><span style="width:${Math.min(100, v / 4 * 100)}%"></span></em><b>${nf(v * 100)}%</b></div>`).join('') + '<p class="note" style="margin:0">單缸活塞的一次慣性力為 100%，未計入曲軸配重與平衡軸。</p>';
  const q = [['even', '均勻點火'], ...(vee ? [['share', '左右共用曲柄銷']] : []), ...((cfg.layout === 'I' && n === 4) || (cfg.layout === 'V' && n === 8) ? [['cross', '十字曲軸']] : []), ...(n > 1 ? [['bang', '全缸同爆']] : [])]; $('quick').innerHTML = q.map(([k, t]) => `<button type="button" data-q="${k}">${t}</button>`).join('');
}
$('quick').onclick = e => { const k = e.target.dataset.q; if (!k) return; if (k === 'even') cfg.cyl = evenCyl(cfg.cyl.length); else if (k === 'share') sharedPins(); else if (k === 'cross') crossPlane(); else cfg.cyl.forEach(c => { c.pin = n360(c.bank); c.k = 0; }); changed(); };
$('pins').onclick = e => { const k = e.target.dataset.k; if (k === undefined) return; cfg.cyl[k].k ^= 1; changed(); $('pins').querySelector(`[data-k="${k}"]`).focus(); };
$('pins').onchange = e => { const i = +e.target.id.slice(3); if (isFinite(e.target.value) && e.target.value !== '') { cfg.cyl[i].pin = ((+e.target.value % 360) + 360) % 360; } changed(); };
{ const st = $('star'); let d = null; const ang = e => { const r = st.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180 / Math.PI; };
  st.addEventListener('pointerdown', e => { const g = e.target.closest('.pin'); if (!g) return; d = +g.dataset.i; st.setPointerCapture(e.pointerId); });
  st.addEventListener('pointermove', e => { if (d === null) return; const q = e.shiftKey ? 1 : 15, a = n360(Math.round(ang(e) / q) * q); if (a !== cfg.cyl[d].pin) { cfg.cyl[d].pin = a; changed(); } }); for (const t of ['pointerup', 'pointercancel']) st.addEventListener(t, () => d = null); }

/* cylinder 1 pressure over a cycle */
function paintScope() {
  const svg = $('scope'), W = svg.clientWidth, H = svg.clientHeight; if (!W || !trace) return; const L = 40, B = 68, T = 22, X = d => L + (W - L - 8) * d / 720, at = d => (d + 180) % 720; /* start the axis at bottom dead centre so the burn sits inside */
  const v = []; let last = trace.find(x => x > 0) || 1e5; for (let d = 0; d < 720; d++) { const p = trace[at(d + 180)]; if (p > 0) last = p; v.push(last / 1e5); } const mx = Math.max(10, ...v), st = [5, 10, 20, 50, 100].find(q => mx / q <= 5) || 100, ym = Math.ceil(mx * 1.12 / st) * st, Y = p => H - B - (H - B - T) * p / ym; let s = '';
  for (let q = 0; q <= ym; q += st) s += `<path d="M${L} ${Y(q)}H${W - 8}" stroke="var(--${q ? 'line' : 'base'})"/><text x="${L - 6}" y="${Y(q) + 5}" text-anchor="end">${q}</text>`;
  const org = 360; ['進', '壓', '爆', '排'].forEach((t, i) => { s += `<text x="${X(i * 180 + 90)}" y="${H - 6}" text-anchor="middle" style="font-family:inherit">${t}</text>`; if (i) s += `<path d="M${X(i * 180)} ${T}V${H - 20}" stroke="var(--line)"/>`; });
  s += `<path d="${v.map((p, d) => (d ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(p).toFixed(1)).join('')}" fill="none" stroke="var(--s1)" stroke-width="2"/><text x="${L}" y="14">bar</text>`;
  const bar = (tab, y, c, t) => { let a = -1, r = ''; for (let d = 0; d <= 720; d++) { const on = d < 720 && tab[(d + org) % 720] > .01; if (on && a < 0) a = d; if (!on && a >= 0) { r += `<rect x="${X(a)}" y="${y}" width="${X(d) - X(a)}" height="7" rx="3" fill="${c}"/>`; if (d - a > 150) r += `<text x="${a < 200 ? X(d) + 6 : X(a) - 6}" y="${y + 8}" text-anchor="${a < 200 ? 'start' : 'end'}" style="font-size:13px">${t}</text>`; a = -1; } } return r; };
  s += bar(sim.tLi, H - 58, 'var(--s2)', cfg.rotors ? '進氣口開' : '進氣門開') + bar(sim.tLe, H - 40, 'var(--mut)', cfg.rotors ? '排氣口開' : '排氣門開'); svg.innerHTML = s;
}

/* ---------- gearbox rows ---------- */
function paintGearRows() {
  const box = $('gearRows'), n = cfg.gears.length, kmh = q => cfg.redline / 9.5493 / (q * cfg.final) * cfg.tyre * 3.6, act = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : 0;
  if (cfg.cvt) {
    const F = [['最大變速比', cfg.gears[0], v => cfg.gears[0] = v, .01, 1, 5], ['最小變速比', cfg.cvt[0], v => cfg.cvt[0] = v, .01, .4, 1.5], ['全油門維持轉速', cfg.cvt[1], v => cfg.cvt[1] = v, 100, 3000, cfg.redline]];
    box.innerHTML = `<p class="note">無段變速：比值會自己滑動，讓引擎待在有力的轉速。</p>` + F.map(([t, v, , s, a, b], i) => `<div class="fld"><label for="cv${i}">${t}</label><input type="number" id="cv${i}" step="${s}" min="${a}" max="${b}" value="${v}"></div>`).join(''); F.forEach(([, v, f, , a, b], i) => $('cv' + i).onchange = e => { f(clamp(+e.target.value || v, a, b)); changed(); });
  } else {
    const top = kmh(cfg.gears[n - 1]); box.innerHTML = `<div class="field"><span>檔位數</span><div class="step"><button type="button" id="gM" aria-label="減少檔位">−</button><output>${n}</output><button type="button" id="gP" aria-label="增加檔位">+</button></div></div>` + cfg.gears.map((r, i) => `<div class="gr"><b>${i + 1}</b><input type="number" id="gear${i}" step="0.001" min="0.4" max="6" value="${r}" aria-label="${i + 1} 檔齒比"><div><i style="width:${kmh(r) / top * 100}%"></i></div><span>${nf(kmh(r))} km/h</span></div>`).join('') + '<p class="note">右側是各檔拉到斷油時的車速，沒有計入風阻。</p>';
    $('gM').disabled = n <= 3; $('gP').disabled = n >= 8; $('gM').onclick = () => { cfg.gears.pop(); if (ctl.gear > n - 1) shift(n - 1); changed({ all: 1 }); }; $('gP').onclick = () => { cfg.gears.push(+(cfg.gears[n - 1] * .84).toFixed(3)); changed({ all: 1 }); };
    cfg.gears.forEach((_, i) => $('gear' + i).onchange = e => { cfg.gears[i] = clamp(+e.target.value || cfg.gears[i], .4, 6); changed(); });
  }
  if (act && $(act)) $(act).focus();
}

/* ---------- design check: what would break, what is odd, and one-tap cures (rules in checks.js) ---------- */
const RANGE = { vee: [15, 170, 1], final: [2, 12, .001], mass: [80, 3000, 1] }, LABEL = { vee: ['V 型夾角', '°'], final: ['終傳比', ''], mass: ['車重', 'kg'] };
for (const [, fs] of GROUPS) for (const [k, n, u, a, b, s, m = 1] of fs) if (!Array.isArray(u)) { RANGE[k] = [a / m, b / m, s / m]; LABEL[k] = [n, u.split(/[ ，]/)[0]]; }
const ICON = { 2: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/><path d="M8 8l8 8M16 8l-8 8"/></svg>', 1: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5L23 21.5H1z"/><path d="M12 9v6M12 17.2v2"/></svg>', 0: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.5 3.5L17 9"/></svg>' };
let design = { list: [], m: null }, designPts = null, allowed = '', stopped = false, tFix = 0, tHalt = 0, offers = [];
const breaks = () => design.list.filter(q => q.lv === 2).map(q => q.id).join();   // the user's "start anyway" holds until this list changes
const evenOut = c => { if (c.rotors) return { ...c, cyl: Core.chambers(c.rotors) }; const keep = cfg; cfg = c; const cyl = evenCyl(c.cyl.length); cfg = keep; return { ...c, cyl }; };
function inspect(pts) {
  designPts = pts || null; design = DesignCheck.check(cfg, designPts); const l = design.list, top = l[0]; if (!breaks()) { allowed = ''; stopped = false; }
  $('chk').className = 'lv' + (top ? top.lv : 0); $('chk').innerHTML = `${ICON[top ? top.lv : 0]}<span>${top ? top.title : '設計檢查沒有發現問題'}</span>${l.length > 1 ? `<small>共 ${l.length} 項</small>` : ''}`;
  $('cfgOpen').dataset.lv = top ? top.lv : 0; $('cfgOpen').setAttribute('aria-label', top ? `設定，設計檢查有 ${l.length} 項問題` : '設定');
  for (const e of $('cfgBody').querySelectorAll('[data-lv]')) { delete e.dataset.lv; e.querySelector('.why')?.remove(); }
  for (const q of l) for (const k of q.f) { const e = ($('f-' + k) || $(k))?.closest('.fld,.gr,.row'); if (!e || e.dataset.lv) continue; e.dataset.lv = q.lv; if (!e.matches('.gr')) e.insertAdjacentHTML('beforeend', `<p class="why">${q.title}</p>`); }
  clearTimeout(tFix); tFix = setTimeout(paintIssues, 120); clearTimeout(tHalt); tHalt = setTimeout(halt, 500);
}
/* a running engine is switched off once the finger has left a setting that would destroy it */
function halt() { if (ptr) { tHalt = setTimeout(halt, 200); return; } if (!breaks() || allowed === breaks() || !running()) return; stopped = true; if (ctl.mode === 'sweep') setMode('free'); crankT = 0; setCtl({ ign: 0 }); paintDock(); paintIssues(); }
function mayStart() { if (!breaks() || allowed === breaks()) return true; stopped = true; openCfg(true); showChecks(); paintIssues(); return false; }
const showChecks = () => $('cfgTabs').querySelector('[data-v=check]').click();
$('chk').onclick = showChecks;
function paintIssues() {
  const l = design.list, m = design.m, red = !!breaks() && allowed !== breaks(); offers = [];
  $('gate').hidden = !l.length; $('gate').innerHTML = red ? `<p>${stopped ? '引擎已停下。' : ''}紅色項目會讓真的引擎損壞，建議先修正再發動。</p><button type="button" class="primary" data-a="all">${stopped ? '修正並發動' : '全部修正'}</button><button type="button" data-a="go">照樣發動</button>` : l.length ? '<button type="button" data-a="all">全部修正</button>' : '';
  $('issues').innerHTML = l.map(q => { const c = q.act ? [] : DesignCheck.cures(cfg, designPts, q, RANGE).slice(0, 3);
    const b = q.act ? [[q.act === 'gears' ? '重新排列齒比' : '改成均勻點火', () => q.act === 'gears' ? DesignCheck.gears(cfg) : evenOut(cfg)]] : c.map(o => [`${LABEL[o.k][0]} ${+o.from.toFixed(2)} → ${+o.to.toFixed(2)}${LABEL[o.k][1] === '°' ? '°' : LABEL[o.k][1] ? ' ' + LABEL[o.k][1] : ''}`, () => o.cfg]);
    return `<div class="iss lv${q.lv}">${ICON[q.lv]}<div><b>${q.title}</b><p>${q.why}</p>${b.length ? `<div class="fix">${b.map(([t, f]) => `<button type="button" data-i="${offers.push(f) - 1}">${t}</button>`).join('')}</div>` : ''}</div></div>`; }).join('') || `<p class="fine">${ICON[0]} 沒有發現問題。</p>`;
  const R = (t, v, d, u, lim, bad) => `<tr class="${bad ? 'off' : ''}"><td>${t}</td><td>${nf(v, d)}${u}</td><td>${lim}</td></tr>`;
  $('nums').innerHTML = '<thead><tr><th>項目</th><th>現在</th><th>建議</th></tr></thead><tbody>' + (cfg.rotors ? [R('菱封滑動速度', m.seal, 1, ' m/s', '50 以下', m.seal > 50), R('轉子離心加速度', m.load * 1e3 / 9.81, 0, ' G', '1,630 以下', m.load > 16), R('生成半徑與偏心量比', m.K, 1, '', '6 到 9.2', m.K < 6 || m.K > 9.2), R('等效壓縮比', m.ecr, 1, '', `${nf(m.ecrMax, 1)} 以下`, m.ecr > m.ecrMax), R('進排氣口重疊角', m.ov, 0, '°', '75 以下', m.ov > 75)] : [R('進氣門與活塞間隙', m.gi, 1, ' mm', '1 以上', m.gi < .8), R('排氣門與活塞間隙', m.ge, 1, ' mm', '1 以上', m.ge < .8), R('平均活塞速度', m.sp, 1, ' m/s', '27 以下', m.sp > 27), R('活塞加速度', m.acc / 9.81, 0, ' G', '9,400 以下', m.acc > 92e3), R('氣門彈簧負擔', m.spring * 100, 0, '%', '100 以下', m.spring > 1), R('等效壓縮比', m.ecr, 1, '', `${nf(m.ecrMax, 1)} 以下`, m.ecr > m.ecrMax), R('連桿與行程比', m.ratio, 2, '', '1.5 以上', m.ratio < 1.47), R('氣門重疊角', m.overlap, 0, '°', '85 以下', m.overlap > 85)]).join('') + '</tbody>';
}
function adopt(c) { cfg = copy(c); if (ctl.gear > cfg.gears.length) shift(cfg.gears.length); changed({ all: 1 }); }
$('issues').onclick = e => { const b = e.target.closest('[data-i]'); if (b) adopt(offers[+b.dataset.i]()); };
$('gate').onclick = e => { const a = e.target.dataset.a; if (!a) return; if (a === 'go') { allowed = breaks(); stopped = false; paintIssues(); startUp(); return; } const again = stopped; adopt(DesignCheck.repair(cfg, designPts, RANGE, preset.cfg, evenOut)); if (again && !breaks()) setTimeout(startUp, 80); };

/* ---------- driving controls ---------- */
let crankT = 0, starting = false, after = null, latched = false, held = 0, foot = false;
const cranking = () => performance.now() < crankT, running = () => !!ctl.ign && (cranking() || !!(snap && snap.rpm > 60));
const paintDock = () => { const on = running(); $('ign').textContent = on ? '熄火' : '發動'; $('ign').classList.toggle('primary', !on); };
async function startUp() {
  if (starting) return; starting = true; crankT = performance.now() + 2500; ctl.ign = 1;
  try { if (live === 'page') await audioOn(); else { ac.resume(); send({ ctl: { ign: 1 }, crank: 1 }); } } catch (e) { live = 'page'; Object.assign(sim.ctl, ctl, mix); send({ ctl: { ign: 1 }, crank: 1 }); }
  crankT = performance.now() + 2500; starting = false; paintDock();
}
const ensureRunning = f => { if (running() && !cranking()) return f && f(); after = f || null; if (running()) return; if (mayStart()) startUp(); else after = null; };
$('ign').onclick = () => { if (running()) { after = null; crankT = 0; endDash(1); if (ctl.mode === 'sweep') setMode('free'); setCtl({ ign: 0 }); paintDock(); } else if (mayStart()) startUp(); };
$('snd').onclick = () => { muted = !muted; setMute(); };
let shownThr = -1;
function setThr(v) { setCtl({ thr: v }); paintThr(v); }
function paintThr(v) { v = Math.round(v * 100); if (v === shownThr) return; shownThr = v; $('thr').style.setProperty('--v', v / 100); $('thrOut').textContent = v + '%'; }
const setBrk = v => { setCtl({ brake: v }); $('brk').style.setProperty('--v', v); };
/* pedal pads: the higher the finger, the harder the push; three quarters of the way up is already 100 % */
function pad(id, set, up) {
  const b = $(id); let p = null; const at = e => { const r = b.getBoundingClientRect(); return clamp((r.bottom - e.clientY) / (r.height * .75), .05, 1); };
  b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); p = e.pointerId; try { b.setPointerCapture(p); } catch (x) { } set(at(e)); });
  b.addEventListener('pointermove', e => { if (e.pointerId === p) set(at(e)); }); const end = e => { if (e.pointerId !== p) return; p = null; up(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
  b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); set(1); } }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
}
const thrUp = () => { foot = false; if (!latched) held = 0; setThr(held); };
pad('thr', v => { takeOver(); foot = true; if (latched) held = v; setThr(v); }, thrUp); pad('brk', v => { takeOver(); setBrk(v); }, () => setBrk(0));
$('latch').onclick = () => { latched = !latched; $('latch').setAttribute('aria-pressed', latched); held = latched ? ctl.thr : 0; if (!foot) setThr(held); };
const floor = on => { if (on) { takeOver(); foot = true; setThr(1); } else if (foot) thrUp(); };
function tap(id, f) { const b = $(id); b.addEventListener('pointerdown', e => { if (e.button || b.disabled) return; e.preventDefault(); f(); }); b.addEventListener('click', e => { if (e.detail === 0) f(); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
const step = d => { takeOver(); if (d > 0 && !running()) { if (!mayStart()) return; startUp(); } shift(ctl.gear + d); };
tap('up', () => step(1)); tap('dn', () => step(-1)); tap('neutral', () => { takeOver(); shift(0); });
{ const b = $('rev2'); const on = v => { b.classList.toggle('held', v); if (v) ensureRunning(); floor(v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); on(true); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => on(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }

/* ---------- listening place: behind, on board, or at the roadside while the vehicle rushes past the line ---------- */
let dash = null, linePass = null, lastS = 0, tHold = 0;
const app3 = () => $('app').classList.contains('scene');
const EAR = { out: '車尾 3 公尺', in: '駕駛的位置', road: '' }, EAR3 = { out: '，拖曳畫面可以繞著車看，點兩下回正。', in: '，拖曳畫面可以轉頭看，點兩下回正。', road: '' };
const topSpeed = () => curve.length ? Core.perf(curve, cfg).vmax : 160, gearKmh = g => cfg.redline / 9.5493 / (cfg.gears[g] * cfg.final) * cfg.tyre * 3.6;
const inSpeed = () => pass.v0 || Math.round((cfg.cvt ? 45 : clamp(gearKmh(Math.min(2, cfg.gears.length - 1)) * .72, 50, 160)) / 5) * 5;
$('envSel').onchange = e => { env = e.target.value; setEnv(); touched(); };
const paintSeat = seg('earSeg', [['road', '路邊'], ['out', '車尾'], ['in', '駕駛']], () => road ? 'road' : seat, v => { if (v !== 'road') endDash(); road = v === 'road'; if (!road) seat = v; setPath(); paintEar(); touched(); });
function paintIn() { const v = $('passV'); v.max = Math.round(clamp(topSpeed() * .85, 60, 300) / 5) * 5; v.value = inSpeed(); $('passVo').innerHTML = v.value + ' <small>km/h</small>'; fillRange(v); }
function paintEar() {
  paintSeat(); $('envSel').value = env; $('roadRows').hidden = !road; $('earHelp').hidden = road; $('earHelp').textContent = EAR[seat] + (app3() ? EAR3[seat] : '。');
  paintIn(); $('passD').value = pass.d; $('passDo').innerHTML = pass.d + ' <small>m</small>'; fillRange($('passD')); $('dash').textContent = dash ? '停止' : '衝線'; turboRows.forEach(e => e.hidden = !(cfg.boost > 0) || !!cfg.blower); const t = $('f-vTur'); if (t) t.closest('.fld').hidden = !(cfg.boost > 0);
}
$('passD').oninput = e => { pass.d = +e.target.value; send({ road: { d: pass.d } }); paintEar(); touched(); }; $('passV').oninput = e => { pass.v0 = +e.target.value; paintIn(); touched(); };
/* the sound fades out, the vehicle is moved, and the sound fades in again */
const jump = f => { clearTimeout(tHold); send({ road: { hold: true } }); tHold = setTimeout(() => { f(); send({ road: { hold: false } }); }, live === 'page' ? 0 : 260); };
$('dash').onclick = () => {
  if (dash) return endDash(); ensureRunning(() => {
    const v = inSpeed() / 3.6; let g = 1; while (g < cfg.gears.length && !cfg.cvt && gearKmh(g - 1) < inSpeed() * 1.22) g++;
    dash = { auto: ctl.auto, go: false }; linePass = null; paintEar(); jump(() => { if (!dash) return; dash.go = true; dash.t = performance.now(); const o = { mode: 'road', gear: g, auto: 1, grade: 0, brake: 0, thr: 1 }; Object.assign(ctl, o); gearWait = performance.now() + 400; send({ ctl: o, run: [-clamp(v * 4.6, 60, 230), v, g] }); paintThr(1); paintGear(); paintMode(); paintAuto(); });
  });
};
function endDash(now) { if (!dash) return; const a = dash.auto; dash = null; paintEar(); const f = () => { setCtl({ auto: a, gear: 0, mode: 'free', thr: held }); send({ park: 1 }); paintThr(held); paintGear(); paintMode(); paintAuto(); }; if (now) { clearTimeout(tHold); f(); send({ road: { hold: false } }); } else jump(f); }
function takeOver() { if (!dash) return; if (!dash.go) return endDash(1); const a = dash.auto; dash = null; setCtl({ auto: a }); paintAuto(); paintEar(); }   // the driver touches a pedal: the car is theirs from here on
function watchDash(s) { if (lastS < 0 && s.s >= 0 && s.s < 30 && s.v > 3) linePass = { v: s.v, up: Core.Pass.pitch(-60, s.v, pass.d), dn: Core.Pass.pitch(60, s.v, pass.d) }; lastS = s.s; if (dash && dash.go && performance.now() - dash.t > 900 && s.s > clamp(s.v * 5, 70, 270)) endDash(); }
const roadCv = $('roadCv'), g2 = roadCv.getContext('2d'), CSS = getComputedStyle(document.documentElement), ink = k => CSS.getPropertyValue('--' + k).trim();
const C1 = { ink: ink('ink'), mut: ink('mut'), line: ink('line'), p2: ink('p2'), s1: ink('s1'), s2: ink('s2'), grid: ink('grid') };
function vehicle(x, y, len, two, rev) {   // seen from above, pointing right
  g2.save(); g2.translate(x, y); g2.fillStyle = C1.ink; const w = two ? len * .26 : len * .42; g2.beginPath(); g2.roundRect(-len / 2, -w / 2, len, w, two ? [w / 2] : [len * .1, len * .2, len * .2, len * .1]); g2.fill();
  if (two) { g2.fillRect(len * .2, -len * .22, len * .07, len * .44); g2.fillStyle = C1.s1; g2.beginPath(); g2.arc(-len * .05, 0, len * .15, 0, 7); g2.fill(); } else { g2.fillStyle = '#000'; g2.fillRect(len * .1, -w * .38, len * .13, w * .76); g2.fillRect(-len * .34, -w * .34, len * .09, w * .68); }
  g2.restore();
}
function drawRoad(s) {
  const W = roadCv.clientWidth, H = roadCv.clientHeight, k = Math.min(3, devicePixelRatio || 1); if (!W || H < 20) return; if (roadCv.width !== Math.round(W * k) || roadCv.height !== Math.round(H * k)) { roadCv.width = Math.round(W * k); roadCv.height = Math.round(H * k); } g2.setTransform(k, 0, 0, k, 0, 0); g2.clearRect(0, 0, W, H);
  const two = cfg.mass < 400, num = '600 14px "Barlow Semi Condensed","Noto Sans TC",sans-serif', small = H < 190, bare = H < 100, tiny = H < 56; g2.font = num; g2.textBaseline = 'middle';
  if (!road) {                                       // close-up with the listener marked
    const len = Math.min(W * .34, H * .9, 230), cx = W * .56, cy = H * .5; g2.fillStyle = C1.p2; g2.fillRect(0, cy - len * .34, W, len * .68); vehicle(cx, cy, len, two); const lx = seat === 'in' ? cx + (two ? -len * .05 : len * .02) : cx - len * 1.05, r = Math.max(7, len * .05);
    g2.fillStyle = C1.s2; g2.beginPath(); g2.arc(Math.max(20, lx), cy - (seat === 'in' && !two ? len * .1 : 0), r, 0, 7); g2.fill(); g2.fillStyle = C1.ink; g2.textAlign = 'center'; g2.fillText('你', Math.max(20, lx), Math.min(H - 8, cy + (seat === 'in' ? len * (two ? .28 : .21) + 10 : r + 12))); return;
  }
  const span = W < 520 ? 75 : 130, X = x => W / 2 + x / span * W / 2, rw = tiny ? 18 : small ? 30 : 46, ry = tiny ? 10 : small ? 26 : H * .2, dy = tiny ? (pass.d - 2) / 14 : bare ? (pass.d - 2) / 5 : 3 + Math.max(4, H * .5 - ry - rw / 2 - 18) * (pass.d - 2) / 28, ly = ry + rw / 2 + (tiny ? 7 : 8) + dy;
  g2.fillStyle = C1.p2; g2.fillRect(0, ry - rw / 2, W, rw); g2.strokeStyle = C1.line; g2.setLineDash([14, 12]); g2.beginPath(); g2.moveTo(0, ry); g2.lineTo(W, ry); g2.stroke(); g2.setLineDash([]);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 2; i++) { g2.fillStyle = (i + j) % 2 ? '#000' : C1.ink; g2.fillRect(W / 2 - 6 + i * 6, ry - rw / 2 + j * rw / 8, 6, rw / 8); }
  /* pitch heard along the road: the drop gets sharper the closer you stand and the faster it goes */
  const v = dash || s.v > 3 ? s.v : inSpeed() / 3.6, y0 = Math.max(ly + 14, H * .5), y1 = H - 5, ym = (y0 + y1) / 2, f = x => Core.Pass.pitch(x, v, Math.hypot(pass.d, 1.3)), top = Math.max(.08, f(-span) - 1) * 1.05, Y = q => ym - (q - 1) / top * (y1 - y0) / 2;
  const pc = q => (q >= 1 ? '+' : '−') + Math.abs((q - 1) * 100).toFixed(0) + '%';
  if (!bare) { g2.strokeStyle = C1.grid; g2.lineWidth = 1; g2.beginPath(); g2.moveTo(0, ym); g2.lineTo(W, ym); g2.stroke(); g2.strokeStyle = C1.s1; g2.lineWidth = 2.5; g2.beginPath(); for (let i = 0; i <= 240; i++) { const x = -span + i / 240 * 2 * span; g2[i ? 'lineTo' : 'moveTo'](X(x), Y(f(x))); } g2.stroke();
  g2.fillStyle = C1.mut; g2.textAlign = 'left'; g2.fillText('聽到的音高 ' + pc(f(-span)), 8, Y(f(-span)) + 13); g2.textAlign = 'right'; g2.fillText(pc(f(span)), W - 8, Y(f(span)) - 11); }
  g2.strokeStyle = C1.line; g2.beginPath(); g2.moveTo(W / 2, ry + rw / 2); g2.lineTo(W / 2, ly - 8); g2.stroke(); g2.fillStyle = C1.s2; g2.beginPath(); g2.arc(W / 2, ly, 7, 0, 7); g2.fill(); g2.fillStyle = C1.ink; g2.textAlign = 'left'; g2.fillText('你', W / 2 + 13, ly);
  if (linePass) { g2.textAlign = 'right'; g2.fillText(`衝線 ${nf(linePass.v * 3.6)} km/h`, W - 8, ly); }
  const len = tiny ? 20 : small ? 30 : 44, x = X(s.s); if (x > -len && x < W + len) { vehicle(x, ry, len, two); g2.fillStyle = C1.s1; const yy = Y(f(clamp(s.s, -span, span))); if (s.v > 1 && !bare) { g2.beginPath(); g2.arc(clamp(x, 5, W - 5), yy, 5, 0, 7); g2.fill(); } }
  else { g2.fillStyle = C1.ink; g2.textAlign = x < 0 ? 'left' : 'right'; g2.fillText(x < 0 ? `◀ ${nf(-s.s)} m` : `${nf(s.s)} m ▶`, x < 0 ? 10 : W - 10, ry); }
  const t = linePass ? `衝線 ${nf(linePass.v * 3.6)} km/h，音高 ${pc(linePass.up)} → ${pc(linePass.dn)}` : ''; if ($('lineOut').textContent !== t) $('lineOut').textContent = t;
}

/* ---------- the same place in 3D: scene.js draws it, the map above steps in when that is not possible ---------- */
let scene3 = null, noScene = false, boom = 0, badId = '', retry = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 };
const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
function setScene(on) { if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); paintEar(); } app.classList.toggle('trk', road); app.classList.toggle('go', !!(dash && dash.go && road)); }
function drawScene(s, dt, now) {
  if (gfx === 'off' || noScene || view !== 'listen') { setScene(false); return false; }
  if (!scene3) { try { scene3 = Scene3D.create(sceneCv, MODELS); } catch (e) { console.warn('3D', e); } if (!scene3) { noScene = true; setScene(false); return false; } scene3.cap(gfx === 'save' ? .6 : 1); }
  const id = preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
  if (badId === id || scene3.state() === 'none') { setScene(false); return false; } setScene(true); const wait = scene3.state() !== 'ready'; if ($('sceneMsg').hidden === wait) $('sceneMsg').hidden = !wait;
  if (now > tBox) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), b = $('sceneGap').getBoundingClientRect(); gap = { W: a.width, H: a.height, F: { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) } }; }
  /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
  rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = s.s; rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
  const max = Math.ceil(cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; boom = 0; if (!gap || gap.W < 20) return true;
  scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: ctl.brake, gear: s.gear, cvt: !!cfg.cvt, rpm: s.rpm, on: running() && s.rpm > 60, max, red: cfg.redline, seat: road ? 'road' : seat, d: pass.d, place: env, bangs: f, calm }, dt, gap.W, gap.H, gap.F); if (road) drawStrip(s); return true;
}
/* how the pitch falls as it goes by, and where it is now */
function drawStrip(s) {
  const W = roadCv.clientWidth, H = roadCv.clientHeight, k = Math.min(3, devicePixelRatio || 1); if (!W || H < 20) return; if (roadCv.width !== Math.round(W * k) || roadCv.height !== Math.round(H * k)) { roadCv.width = Math.round(W * k); roadCv.height = Math.round(H * k); } g2.setTransform(k, 0, 0, k, 0, 0); g2.clearRect(0, 0, W, H);
  const v = dash || s.v > 3 ? s.v : inSpeed() / 3.6, span = W < 520 ? 75 : 130, f = x => Core.Pass.pitch(x, v, Math.hypot(pass.d, 1.3)), top = Math.max(.05, f(-span) - 1) * 1.05, X = x => W / 2 + x / span * W / 2, Y = q => H / 2 - (q - 1) / top * (H / 2 - 7), pc = q => (q >= 1 ? '+' : '−') + Math.abs((q - 1) * 100).toFixed(0) + '%';
  g2.shadowColor = 'rgba(0,0,0,.8)'; g2.shadowBlur = 4; g2.strokeStyle = C1.s1; g2.lineWidth = 2.5; g2.beginPath(); for (let i = 0; i <= 160; i++) { const x = -span + i / 160 * 2 * span; g2[i ? 'lineTo' : 'moveTo'](X(x), Y(f(x))); } g2.stroke();
  g2.font = '600 14px "Barlow Semi Condensed","Noto Sans TC",sans-serif'; g2.textBaseline = 'middle'; g2.fillStyle = C1.ink; g2.textAlign = 'left'; g2.fillText('聽到的音高 ' + pc(f(-span)), 2, Y(f(-span)) + 17); g2.textAlign = 'right'; { const w = g2.measureText('聽到的音高 ' + pc(f(-span))).width, v = linePass && '衝線 ' + nf(linePass.v * 3.6), t = [v && v + ' km/h　', v && v + '　', ''].find(q => q === '' || q && w + g2.measureText(q + pc(f(span))).width + 14 < W); g2.fillText(t + pc(f(span)), W - 2, Y(f(span)) - 16); }
  g2.beginPath(); g2.arc(clamp(X(s.s), 6, W - 6), Y(f(clamp(s.s, -span, span))), 6, 0, 7); g2.fill(); g2.shadowBlur = 0;
  const t = linePass ? `衝線 ${nf(linePass.v * 3.6)} km/h，音高 ${pc(linePass.up)} → ${pc(linePass.dn)}` : ''; if ($('lineOut').textContent !== t) $('lineOut').textContent = t;
}
{ let p = null; sceneCv.addEventListener('pointerdown', e => { if (road || p) return; p = { id: e.pointerId, x: e.clientX, y: e.clientY }; sceneCv.setPointerCapture(e.pointerId); }); sceneCv.addEventListener('pointermove', e => { if (!p || e.pointerId !== p.id) return; const k = seat === 'in' ? -.0035 : .0075; scene3.turn((e.clientX - p.x) * k, (e.clientY - p.y) * (seat === 'in' ? .003 : .006)); p.x = e.clientX; p.y = e.clientY; });
  const up = e => { if (p && e.pointerId === p.id) p = null; }; sceneCv.addEventListener('pointerup', up); sceneCv.addEventListener('pointercancel', up); sceneCv.addEventListener('dblclick', () => scene3 && scene3.home()); }
$('gfx').onchange = e => { gfx = e.target.value; if (scene3) scene3.cap(gfx === 'save' ? .6 : 1); save(); };

const typing = e => /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.target.tagName) || $('picker').open;
addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (k === 'Escape' && !$('cfg').hidden) return openCfg(false); if (k === 'ArrowUp') { e.preventDefault(); if (!e.repeat) floor(true); } else if (k === 'ArrowDown') { e.preventDefault(); if (!e.repeat) setBrk(1); } else if (e.repeat) return; else if (k === 'ArrowRight') step(1); else if (k === 'ArrowLeft') step(-1); else if (/^e$/i.test(k)) $('ign').click(); else if (/^m$/i.test(k)) $('snd').click(); });
addEventListener('keyup', e => { if (e.key === 'ArrowUp') floor(false); if (e.key === 'ArrowDown') setBrk(0); }); addEventListener('blur', () => { floor(false); setBrk(0); });

$('undo').onclick = () => { clearTimeout(tHist); pushHist(); if (hist.length < 2) return; hist.pop(); const s = JSON.parse(hist[hist.length - 1]); preset = byId(s.id); cfg = s.cfg; setAround(s.on); if (ctl.gear > cfg.gears.length) shift(cfg.gears.length); changed({ all: 1, noHist: 1 }); $('undo').disabled = hist.length < 2; };
$('reset').onclick = () => { cfg = copy(preset.cfg); setAround(JSON.parse(FRESH)); if (ctl.gear > cfg.gears.length) shift(cfg.gears.length); changed({ all: 1 }); };
/* the animation runs at the true engine speed divided by spd; 1 = not slowed down at all */
const SPDS = [1, 2, 5, 10, 30, 60, 200], paintFreeze = () => { $('freeze').setAttribute('aria-pressed', still); $('spd').value = spd; dirty = true; };
$('spd').innerHTML = SPDS.map(k => `<option value="${k}">${k > 1 ? '1/' + k + ' 速' : '不減速'}</option>`).join('');
$('spd').onchange = e => { spd = +e.target.value; still = false; paintFreeze(); save(); };
$('freeze').onclick = () => { still = !still; paintFreeze(); }; $('crankAt').oninput = e => { still = true; paintFreeze(); visPhi = +e.target.value; };

/* ---------- frame loop ---------- */
const LIVE = [['tq', '輸出扭力'], ['pw', '輸出馬力'], ['wh', '輪上馬力'], ['ab', '負載機吸收'], ['map', '歧管壓力'], ['ve', '進氣效率'], ['egt', '排氣溫度'], ['pmax', '最大缸壓'], ['bsfc', '油耗率'], ['t100', '0–100 km/h']];
$('live').innerHTML = LIVE.map(([k, t]) => `<div><dt>${t}</dt><dd id="lv-${k}">0</dd></div>`).join('');
let stage = null, last = performance.now(), tSlow = 0, tScope = 0, dirty = true;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1e3); last = now;
  if (live !== 'worklet') { if (live === 'page' && (running() || sim.v > .01 || !snap)) { let n = Math.round(dt * 48000); while (n > 0) { sim.render(null, null, Math.min(n, 512)); n -= 512; } } take(sim.snap(now - tScope > 200)); }
  const s = snap; if (!s) return; if (after && ctl.ign && s.rpm > cfg.idle * .7) { const f = after; after = null; crankT = 0; f(); }
  const turns = !still && s.rpm > 20, rate = turns ? s.rpm * 6 / spd * sim.q : 0, whirl = rate > QUIET;      // whirl: too fast for the angle read-outs to be of use
  if (turns) { visPhi = (visPhi + rate * dt) % 720; if (!whirl && document.activeElement !== $('crankAt')) $('crankAt').value = visPhi; dirty = true; }
  if (view === 'engine') { $('crankOut').textContent = whirl ? '–' : Math.round(visPhi / sim.q) + '°'; fillRange($('crankAt')); if (stage && (wideMq.matches || $('cfg').hidden) && (dirty || stage.moving())) { dirty = false; stage.frame(visPhi, sim, clamp(s.kw / (curve.length ? peak(curve, 'kw').kw : 300), 0, 1) ** 1.5, rate * dt, rate); } }
  const h = $('head'); if (h) { h.hidden = whirl; h.style.left = visPhi / 7.2 + '%'; } const near = s.rpm > cfg.redline * .985; $('revFill').style.transform = `scaleX(${clamp(s.rpm / revMax, 0, 1)})`; $('revFill').classList.toggle('red', near);
  $('up').classList.toggle('hint', !ctl.auto && s.gear > 0 && s.gear < cfg.gears.length && s.rpm > cfg.redline * .93); if (ctl.mode === 'sweep') paintThr(s.thr); else if (shownThr !== Math.round(ctl.thr * 100)) paintThr(ctl.thr);
  if (view === 'curve') for (const [id, y] of [['chT', s.tq], ['chP', s.kw]]) { const g = geo[id]; if (g) { g.now.setAttribute('cx', g.X(Math.min(s.rpm, g.xm))); g.now.setAttribute('cy', g.Y(y * g.ku)); } }
  if (ctl.mode === 'sweep') { const q = pull[pull.length - 1]; if (s.sweep > 1.3 && s.rpm > (q ? q.rpm : 0) + cfg.redline / 90) { pull.push({ rpm: s.rpm, tq: s.tq, kw: s.tq * s.rpm / 9549.3 }); if (pull.length % 3 === 0) paintCurves(); } if (s.done) { setMode('free'); paintCurves(); } }
  if (now - tSlow > 100) { tSlow = now; const u = U(), sm = u[0] * preset.ref[2] < 40 ? 1 : u[4], pd = preset.ref[0] < 40 ? 1 : 0; $('rpm').textContent = nf(Math.round(s.rpm / 10) * 10); $('kmh').textContent = nf(s.v * 3.6); const ab = ctl.mode === 'free' ? 0 : s.load, on = s.rpm > 60;
    if (view === 'data') { const set = (k, v, un) => $('lv-' + k).innerHTML = `${v}<small>${un}</small>`; set('tq', nf(on ? s.tq * u[0] : 0, sm), u[1]); set('pw', nf(on ? s.kw * u[2] : 0, pd), u[3]); set('wh', nf(s.gear && on ? Math.max(0, s.kw) * (cfg.cvt ? Core.ETA_BELT : Core.ETA) * u[2] : 0, pd), u[3]); set('ab', nf(ab * u[0], sm), u[1]); set('map', nf(s.map / 1e3), 'kPa'); set('ve', nf(on ? s.ve * 100 : 0), '%'); set('egt', nf(s.egt - 273), '°C'); set('pmax', nf(on ? s.pmax / 1e5 : 1), 'bar'); set('bsfc', on && s.bsfc > 0 && s.bsfc < 2000 ? nf(s.bsfc) : '－', 'g/kWh'); set('t100', s.t100 ? nf(s.t100, 1) : '－', '秒'); }
    if (view === 'load') { $('absTq').textContent = `${nf(ab * u[0], sm)} ${u[1]}　${nf(ab * s.rpm / 9549.3 * u[2], pd)} ${u[3]}`; $('absBar').style.width = clamp(ab / (curve.length ? peak(curve, 'tq').tq : 400) * 100, 0, 100) + '%'; } paintDock(); }
  if (view === 'listen') { watchDash(s); if (!drawScene(s, dt, now)) drawRoad(s); } else if (app.classList.contains('scene')) setScene(false);
  if (now - tScope > 200) { tScope = now; if (view === 'data') paintScope(); }
}
const ro = new ResizeObserver(() => { dirty = true; refresh(); paintRev(); }); for (const id of ['view', 'charts', 'scope', 'revTicks']) ro.observe($(id));

function boot(d) {   // d: state kept across a republish
  let s = d && d.v === 2 ? d : null; if (!s) try { s = JSON.parse(localStorage.getItem('powerband')); } catch (e) { }
  if (s && s.v === 2) { s.v = 3; if (s.mix) delete s.mix.vAir; }   // the old airflow slider was a constant hiss
  if (s && s.v === 3) { s.v = 4; s.road = true; }
  if (s && s.v === 4) {                                            // before 1.6 the full data were saved. If nothing differs but what 1.6 itself corrected, the vehicle was stock
    s.v = 5; const p = byId(s.id), c = s.cfg; if (p && c) { const own = Object.keys(c).some(k => JSON.stringify(c[k]) !== JSON.stringify(p.cfg[k]) && !(k === 'uneq' && !c.uneq) && !(k === 'primary' && c.primary / p.cfg.primary > .9 && c.primary / p.cfg.primary < 1.3)); if (!own) s.cfg = null; }
  }
  if (s && s.v === 5) { s.v = 6; if (s.mix && s.mix.vol === .7) s.mix.vol = 1; }      // the old starting volume
  if (s && s.v === 6 && byId(s.id) && (!s.cfg || s.cfg.cyl)) { preset = byId(s.id); cfg = Object.assign(copy(preset.cfg), s.cfg); unit = s.unit || unit; if (SPDS.includes(s.spd)) spd = s.spd; Object.assign(mix, s.mix); env = s.env || env; seat = s.seat === 'in' ? 'in' : 'out'; if (typeof s.spk === 'boolean') spk = s.spk; if (['save', 'off'].includes(s.gfx)) gfx = s.gfx; road = s.road !== false; pass.d = clamp(+s.d || 5, 2, 30); ctl.auto = cfg.cvt ? 0 : +s.auto || 0; }
  for (const e of document.querySelectorAll('.ver')) e.textContent = 'v' + VERSION;
  kindTab = preset.kind; $('unit').value = unit; $('gfx').value = gfx; setCtl({ ...ctl, ...mix, target: Math.round(cfg.redline * .45 / 100) * 100, loadT: Math.round(preset.ref[2] * .4) });
  stage = createStage($('gl'), $('cylLabels')); $('noGl').hidden = !!stage; paintAuto(); paintEar(); paintFreeze(); paintMode(); paintNav(); setThr(0); changed({ now: 1, all: 1, noHist: 1 }); pushHist(); paintDock(); requestAnimationFrame(loop);
}
/* ---------- the page as an installed app (PWA). sw.js keeps the files on the device ---------- */
function asApp() {
  if (!/^https?:$/.test(location.protocol) || top !== self || window.claude) return;
  const alone = matchMedia('(display-mode:standalone)').matches || navigator.standalone === true, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), KEY = 'powerband-app';
  let ask = null, seen = false; try { seen = !!localStorage.getItem(KEY); } catch (e) { }
  const paint = () => {
    $('appBox').hidden = alone; $('appGo').hidden = !ask; $('appChip').hidden = alone || seen || !touch || !(ask || ios);
    $('appHow').textContent = '裝到主畫面後會全螢幕開啟，沒有網路也能用。' + (ask ? '' : ios ? '用 Safari 開這一頁，按「分享」，再選「加入主畫面」。' : '用 Chrome 開這一頁，按右上角的選單，再選「安裝應用程式」或「加到主畫面」。如果已經裝好，從主畫面開啟就行。');
  };
  const go = async () => { seen = true; try { localStorage.setItem(KEY, 1); } catch (e) { } if (ask) { const a = ask; ask = null; a.prompt(); await a.userChoice.catch(() => { }); } else { openCfg(true); $('cfgTabs').querySelector('[data-v=misc]').click(); } paint(); };
  $('appChip').onclick = $('appGo').onclick = go; addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); }); addEventListener('appinstalled', () => { ask = null; seen = true; paint(); }); paint();
  const sw = navigator.serviceWorker; if (!sw) return;
  /* a new version is taken at once while nothing has been touched yet; otherwise a button offers it, so a running engine is never cut off */
  let busy = false, asked = false; addEventListener('pointerdown', () => busy = true, { once: true, capture: true });
  const take = w => { asked = true; w.postMessage('go'); }, offer = w => { if (!sw.controller) return; if (!busy && !ctl.ign && performance.now() < 15e3) return take(w); $('newVer').hidden = false; $('newVer').onclick = () => take(w); };
  sw.addEventListener('controllerchange', () => { if (asked) { asked = false; location.reload(); } });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => {
    const watch = w => w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    if (r.waiting) offer(r.waiting); watch(r.installing); r.addEventListener('updatefound', () => watch(r.installing)); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => { }); });
  }).catch(() => { });
}
asApp();
const hot = window.claude?.hot; if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}, () => { });      // cars.js says so on the page when the data cannot be read
