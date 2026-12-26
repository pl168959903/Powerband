/* Page logic: controls, charts, crank editor, and moving the engine between page and audio thread. */
const Core = EngineCore();
{
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), copy = o => JSON.parse(JSON.stringify(o));
const nf = (x, d = 0) => (Math.abs(x) < .5 * 10 ** -d ? 0 : x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const byId = id => PRESETS.find(p => p.id === id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

let preset = byId('v8x'), cfg = copy(preset.cfg), unit = 'ps', slow = calm ? 0 : 60, visPhi = 0, env = 'open';
const mix = { vol: .7, vEx: 1, vIn: .5, vMech: .35, pops: .5 };
const ctl = { thr: 0, ign: 1, mode: 'free', target: 3000, loadT: 150, grade: 0, gear: 0, brake: 0, auto: 0 };
let snap = null, curve = [], kept = null, pull = [], hist = [], hover = -1, held = 0, gearWait = 0, trace = null;

/* ---------- engine host: runs in the page until sound is on, then on the audio thread ---------- */
const sim = new Core.Sim(48000, cfg); sim.w = 75;
let ac = null, node = null, live = 'page', gain, dry, wet, conv;
const send = o => { if (live === 'worklet') node.port.postMessage(o); else { if (o.ctl) Object.assign(sim.ctl, o.ctl); if (o.crank) { sim.w = 0; sim.thr = 0; sim.ctl.ign = 1; sim.ctl.start = 1; } } };
const setCtl = o => { Object.assign(ctl, o); if ('gear' in o) gearWait = performance.now() + 400; send({ ctl: o }); };
setCtl({ ...ctl, ...mix });

function workletSource() {
  return `const C=(${EngineCore.toString()})();registerProcessor('engine',class extends AudioWorkletProcessor{
constructor(o){super();const p=o.processorOptions;this.s=new C.Sim(sampleRate);this.s.adopt(p.carry);this.s.configure(p.cfg);Object.assign(this.s.ctl,p.ctl);this.n=0;
this.port.onmessage=e=>{const d=e.data,s=this.s;if(d.ctl)Object.assign(s.ctl,d.ctl);if(d.cfg)s.configure(d.cfg);if(d.crank){s.w=0;s.thr=0;s.ctl.ign=1;s.ctl.start=1}}}
process(i,o){const L=o[0][0],R=o[0][1]||new Float32Array(L.length);this.s.render(L,R,L.length);if(++this.n%6===0)this.port.postMessage(this.s.snap(this.n%54===0));return true}})`;
}
async function audioOn() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    gain = ac.createGain(); dry = ac.createGain(); wet = ac.createGain(); conv = ac.createConvolver(); gain.gain.value = 0; gain.connect(dry); gain.connect(conv); conv.connect(wet); dry.connect(ac.destination); wet.connect(ac.destination); setEnv();
  }
  await ac.resume();
  const carry = { ...sim.carry(), w: 0, v: sim.v, thr: 0 }, opt = { cfg, ctl: { ...sim.ctl, ...ctl, ...mix, start: 1, ign: 1 }, carry };
  try {
    const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
    if (!ac.engineReady) { await ac.audioWorklet.addModule(url); ac.engineReady = true; }
    node = new AudioWorkletNode(ac, 'engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: opt }); node.port.onmessage = e => take(e.data); live = 'worklet';
  } catch (e) {                       // worklets blocked: same engine, fed from the page
    sim.fs = ac.sampleRate; sim.w = 0; sim.configure(cfg); sim.ctl.start = 1; sim.ctl.ign = 1;
    node = ac.createScriptProcessor(1024, 0, 2); node.onaudioprocess = ev => { sim.render(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), 1024); }; live = 'script';
  }
  ctl.ign = 1; node.connect(gain); gain.gain.setTargetAtTime(1, ac.currentTime, .04);
}
function audioOff() {
  if (snap) { sim.fs = 48000; sim.w = snap.rpm / 9.5493; sim.v = snap.v; sim.gear = sim.reqGear = snap.gear; } sim.configure(cfg);
  if (node) { node.disconnect(); if (node.port) node.port.onmessage = null; node.onaudioprocess = null; node = null; }
  live = 'page'; Object.assign(sim.ctl, ctl, mix, { start: 0 }); ac && ac.suspend();
}
const ENV = { open: [1, 0, .3], garage: [.85, .5, .9], tunnel: [.75, .9, 3.2] };
function setEnv() {
  if (!ac) return; const [d, w, T] = ENV[env], n = Math.round(ac.sampleRate * T), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (.55 - .42 * k) * ((Math.random() * 2 - 1) - y); x[i] = y * Math.pow(1 - k, 2.2) * Math.exp(-3.5 * k); }
    if (env !== 'open') for (const [ms, a] of env === 'garage' ? [[7, .8], [13, .6], [23, .45], [31, .3]] : [[19, .7], [41, .6], [73, .5], [118, .35]]) x[Math.round((ms + c * 1.7) * ac.sampleRate / 1e3)] += a * 3; }
  conv.buffer = b; dry.gain.value = d; wet.gain.value = w;
}
function take(s) { snap = s; if (s.trace) trace = s.trace; if (s.cgear !== ctl.gear && performance.now() > gearWait) { ctl.gear = s.cgear; paintGate(); } }

/* ---------- steady-state curves in a worker, two at a time ---------- */
let jobs = [], jobId = 0, useWorker = true;
function runCurve() {
  const id = ++jobId, rp = Core.curveRpms(cfg), out = Array(rp.length); let left = rp.length; $('charts').classList.add('busy');
  for (const w of jobs) w.terminate(); jobs = [];
  const done = (i, p) => { if (id !== jobId) return; out[i] = p; left--; $('calc').textContent = left ? `計算中 ${rp.length - left}/${rp.length}` : ''; if (!left) { curve = out; for (const w of jobs) w.terminate(); jobs = []; $('charts').classList.remove('busy'); paintCurves(); } };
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
let tCfg = 0, tCurve = 0, tHist = 0;
const same = () => JSON.stringify(cfg) === JSON.stringify(preset.cfg);
function changed(o = {}) {
  cfg.rod = Math.max(cfg.rod, Math.ceil(cfg.stroke * 1.2)); cfg.vee = cfg.layout === 'H' ? 180 : cfg.vee;
  clearTimeout(tCfg); tCfg = setTimeout(() => { const lim = cfg.redline / 9.5493; if (sim.w > lim) sim.w = lim; sim.configure(cfg); if (live === 'worklet') node.port.postMessage({ cfg }); if (stage) stage.build(cfg); }, o.now ? 0 : 50);
  clearTimeout(tCurve); tCurve = setTimeout(runCurve, o.now ? 0 : 260); pull = [];
  if (!o.noHist) histSoon();
  paintSpec(); paintCrank(); if (o.all) paintFields(); paintGearRows(); if (o.all) paintGate(); paintTach(); save();
}
// One undo step per gesture: nothing is recorded while a pointer is down, however slow the drag is.
let ptr = false;
function histSoon() { clearTimeout(tHist); tHist = setTimeout(() => ptr ? histSoon() : pushHist(), 350); }
addEventListener('pointerdown', () => { if (hist.length) { clearTimeout(tHist); pushHist(); } ptr = true; }, true);
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, e => { if (t !== 'blur' || e.target === window) ptr = false; }, true);
function pushHist() { const s = JSON.stringify({ id: preset.id, cfg }); if (hist[hist.length - 1] !== s) hist.push(s); if (hist.length > 60) hist.shift(); $('undo').disabled = hist.length < 2; }
function load(id) { preset = byId(id) || PRESETS[0]; cfg = copy(preset.cfg); setCtl({ gear: 0, mode: ctl.mode === 'road' ? 'free' : ctl.mode === 'sweep' ? 'free' : ctl.mode, target: Math.round(cfg.redline * .45 / 100) * 100, loadT: Math.round((preset.ref ? preset.ref[2] : 200) * .4) }); $('preset').value = preset.id; paintMode(); changed({ all: 1 }); }
const state = () => ({ id: preset.id, cfg, unit, mix, env, slow });
function save() { try { localStorage.setItem('engine-bench', JSON.stringify(state())); } catch (e) { } window.claude?.hot?.snapshot(state); }

/* ---------- small builders ---------- */
const fillRange = r => r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min) * 100 + '%');
function seg(id, items, get, set) { const box = typeof id === 'string' ? $(id) : id; const paint = () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v) === String(get())); };
  box.replaceChildren(...items.map(([v, t]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.textContent = t; b.onclick = () => { set(v); paint(); }; return b; })); paint(); return paint; }
const painters = [];
function field(box, f, obj, on) {
  const d = document.createElement('div'); d.className = 'fld'; const id = 'f-' + f.k; let paint;
  if (f.opts) { d.innerHTML = `<label id="${id}l">${f.t}</label><div class="seg" role="group" aria-labelledby="${id}l"></div>`; paint = seg(d.lastChild, f.opts, () => obj()[f.k], v => { obj()[f.k] = v; on(f); }); }
  else {
    d.innerHTML = `<label for="${id}">${f.t}${f.u ? `<small>${f.u}</small>` : ''}</label><input type="number" id="${id}n" aria-label="${f.t}" min="${f.a}" max="${f.b}" step="${f.s}"><input type="range" id="${id}" min="${f.a}" max="${f.b}" step="${f.s}">`;
    const [, num, rng] = d.children, m = f.m || 1; paint = () => { const v = +(obj()[f.k] * m).toFixed(3); rng.value = v; num.value = v; fillRange(rng); };
    rng.oninput = () => { obj()[f.k] = +(rng.value / m).toFixed(5); num.value = rng.value; fillRange(rng); on(f); };
    num.onchange = () => { if (num.value === '' || !isFinite(num.value)) return paint(); obj()[f.k] = +(clamp(+num.value, f.a, f.b) / m).toFixed(5); paint(); on(f); };
  }
  box.append(d); painters.push(paint); paint();
}
const paintFields = () => painters.forEach(p => p());

const GROUPS = [
  ['缸體', [['bore', '缸徑', 'mm', 40, 130, .5], ['stroke', '行程', 'mm', 30, 130, .1], ['rod', '連桿長度', 'mm', 70, 240, .5], ['cr', '壓縮比', '', 6, 16, .1], ['inertia', '轉動慣量', 'kg·m²', .015, .6, .005]]],
  ['氣門與凸輪', [['valves', '每缸氣門', [[2, '2'], [4, '4']]], ['inDur', '進氣開啟角度', '°', 200, 320, 1], ['exDur', '排氣開啟角度', '°', 200, 320, 1], ['inC', '進氣中心', '° 上死點後', 90, 125, 1], ['exC', '排氣中心', '° 上死點前', 90, 130, 1], ['lift', '氣門揚程', 'mm', 5, 17, .1], ['vvt', '高角度凸輪切換', 'rpm，0 為不切換', 0, 12000, 100]]],
  ['進氣與增壓', [['runner', '進氣歧管長度', 'mm', 80, 600, 5], ['boost', '渦輪增壓', 'bar', 0, 2.5, .05], ['spool', '全增壓轉速', 'rpm', 1200, 7000, 100], ['flow', '汽缸頭流量', '倍', .6, 1.3, .01]]],
  ['排氣', [['primary', '排氣頭段長度', 'mm', 200, 1200, 5], ['uneq', '頭段不等長', '%', 0, 100, 1], ['tail', '後段總長', 'm', .4, 5, .1], ['muffler', '消音程度', '%', 0, 100, 1, 100], ['xpipe', '兩側互通', [[false, '獨立'], [true, 'X 管']]]]],
  ['點火與供油', [['spark', '點火提前修正', '° 相對最佳', -20, 15, 1], ['lambda', '空燃比 λ', '', .7, 1.2, .01]]],
  ['轉速', [['redline', '斷油轉速', 'rpm', 3000, 20000, 100], ['idle', '怠速', 'rpm', 500, 2500, 50]]]
];
for (const [t, fs] of GROUPS) { const g = document.createElement('div'); g.innerHTML = `<h3>${t}</h3>`; $('groups').append(g);
  for (const [k, n, u, a, b, s, m] of fs) field(g, Array.isArray(u) ? { k, t: n, opts: u } : { k, t: n, u, a, b, s, m }, () => cfg, () => changed()); }
const SND = [['音量與混音', [['vol', '總音量', '%', 0, 100, 1, 100], ['vEx', '排氣', '%', 0, 150, 1, 100]]], ['引擎室', [['vIn', '進氣', '%', 0, 150, 1, 100], ['vMech', '機械', '%', 0, 150, 1, 100]]], ['回火與空間', [['pops', '收油回火', '%', 0, 100, 1, 100]]]];
for (const [t, fs] of SND) { const g = document.createElement('div'); g.innerHTML = `<h3>${t}</h3>`; $('soundGroups').append(g); for (const [k, n, u, a, b, s, m] of fs) field(g, { k, t: n, u, a, b, s, m }, () => mix, f => { send({ ctl: { [f.k]: mix[f.k] } }); save(); });
  if (t === '回火與空間') field(g, { k: 'env', t: '環境', opts: [['open', '空曠'], ['garage', '車庫'], ['tunnel', '隧道']] }, () => ({ get env() { return env; }, set env(v) { env = v; } }), () => { setEnv(); save(); }); }
for (const [k, n, u, a, b, s, m] of [['final', '終傳比', '', 2, 7, .01], ['tyre', '輪胎直徑', 'mm', 400, 800, 5, 2000], ['mass', '車重', 'kg', 120, 3000, 10], ['cda', '風阻面積 CdA', 'm²', .2, 1.2, .01]]) field($('carRows'), { k, t: n, u, a, b, s, m }, () => cfg, () => changed());

/* ---------- header and tachometer ---------- */
const litres = () => cfg.cyl.length * Math.PI / 4 * cfg.bore ** 2 * cfg.stroke / 1e6;
const layName = () => cfg.layout === 'I' ? (cfg.cyl.length === 1 ? '單缸' : `直列 ${cfg.cyl.length} 缸`) : cfg.layout === 'V' ? `V${cfg.cyl.length} ${cfg.vee}°` : `水平對臥 ${cfg.cyl.length} 缸`;
function paintSpec() { $('specLine').textContent = `${layName()}，${nf(litres() * 1000)} cc，${cfg.bore} × ${cfg.stroke} mm，壓縮比 ${nf(cfg.cr, 1)}${cfg.boost ? `，增壓 ${cfg.boost} bar` : ''}`; const o = $('preset').selectedOptions[0]; if (o) o.textContent = preset.name + (same() ? '' : '（已修改）'); }
let tMax = 8000;
function paintTach() {
  const step = cfg.redline > 9500 ? 2000 : 1000; tMax = Math.ceil(cfg.redline * 1.08 / step) * step; const an = r => (-130 + 260 * r / tMax) * Math.PI / 180, P = (r, R) => `${(120 + Math.sin(an(r)) * R).toFixed(1)} ${(120 - Math.cos(an(r)) * R).toFixed(1)}`; let s = '';
  for (let r = 0; r <= tMax; r += step / 5) { const M = r % step === 0; s += `<path d="M${P(r, 106)}L${P(r, M ? 91 : 98)}" stroke="${r >= cfg.redline ? '#b3131b' : '#191717'}" stroke-width="${M ? 3 : 1.3}"/>`; if (M) { const [x, y] = P(r, 75).split(' '); s += `<text x="${x}" y="${+y + 7}" text-anchor="middle" style="font-size:21px;font-weight:700;fill:${r >= cfg.redline ? '#b3131b' : '#191717'}">${r / 1000}</text>`; } }
  $('tach').innerHTML = `<circle cx="120" cy="120" r="118" fill="#2a2726"/><circle cx="120" cy="120" r="112" fill="#fbfaf7"/><path d="M${P(cfg.redline, 102)}A102 102 0 0 1 ${P(tMax, 102)}" fill="none" stroke="#b3131b" stroke-width="8"/>${s}<text x="120" y="172" text-anchor="middle" style="font-size:12px;fill:#625c5a">×1000 rpm</text><text id="tRpm" x="120" y="201" text-anchor="middle" style="font-size:28px;font-weight:700;fill:#191717">0</text><g id="needle" transform="rotate(-130 120 120)"><path d="M117 134L119 26h2L123 134z" fill="#d4171e"/></g><circle cx="120" cy="120" r="11" fill="#2a2726"/>`;
}

/* ---------- shifter ---------- */
let knobT = 0;
const slot = g => { const cols = Math.ceil(cfg.gears.length / 2), c = Math.floor((g - 1) / 2); return [(c + 1) / (cols + 1) * 100, g % 2 ? 24 : 76]; };
function paintGate() {
  const n = cfg.gears.length, cols = Math.ceil(n / 2), box = $('gate'); if (box.dataset.n !== String(n)) { box.dataset.n = n; let h = ''; const x0 = 100 / (cols + 1), x1 = cols * 100 / (cols + 1); h += `<i style="left:calc(${x0}% - 9px);right:calc(${100 - x1}% - 9px);top:calc(50% - 9px);height:18px"></i>`;
    for (let c = 0; c < cols; c++) h += `<i style="left:calc(${(c + 1) / (cols + 1) * 100}% - 9px);width:18px;top:24%;bottom:${2 * c + 2 > n ? 50 : 24}%"></i>`;
    for (let g = 1; g <= n; g++) { const [x, y] = slot(g); h += `<button type="button" data-g="${g}" style="left:${x}%;top:calc(${y}% ${g % 2 ? '- 28px' : '+ 28px'})" aria-label="${g} 檔">${g}</button>`; }
    h += `<button type="button" data-g="0" style="left:${50 / (cols + 1)}%;top:50%" aria-label="空檔">N</button><b></b>`; box.innerHTML = h; for (const b of box.querySelectorAll('button')) b.onclick = () => shift(+b.dataset.g); }
  const k = box.querySelector('b'), [x, y] = ctl.gear ? slot(ctl.gear) : [50, 50]; clearTimeout(knobT); const cur = k.style.left; k.textContent = ctl.gear || 'N'; $('gearOut').textContent = ctl.gear || 'N';
  if (cur && cur !== x + '%') { k.style.top = '50%'; knobT = setTimeout(() => { k.style.left = x + '%'; knobT = setTimeout(() => k.style.top = y + '%', 90); }, 90); } else { k.style.left = x + '%'; k.style.top = y + '%'; }
}
function shift(g) { g = clamp(g, 0, cfg.gears.length); if (g === ctl.gear) return; const o = { gear: g }; if (g && ctl.mode !== 'road') o.mode = 'road'; setCtl(o); paintGate(); paintMode(); }
seg('autoSeg', [[0, '手排'], [1, '自動換檔']], () => ctl.auto, v => setCtl({ auto: v }));

/* ---------- load machine ---------- */
const MODES = { free: ['空轉', '沒有負載，只有引擎自身的慣性與摩擦。', '', 0, 1, 1], hold: ['定轉速', '負載機把轉速鎖住，直接讀出該轉速的扭力。', '目標轉速', 0, 0, 50, 'rpm'], torque: ['定扭力', '施加固定阻力。油門給不夠就會被拖熄火。', '阻力', 0, 0, 1, 'N·m'], road: ['道路', '接上變速箱與車身，負載來自車重、風阻與坡度。', '坡度', -10, 30, 1, '%'] };
let paintModeSeg;
function setMode(m) { const o = { mode: m }; if (m === 'road') { if (!ctl.gear) o.gear = 1; } else if (ctl.gear) o.gear = 0; if (m === 'sweep') { pull = []; paintCurves(); } setCtl(o); paintGate(); paintMode(); }
function paintMode() {
  const m = ctl.mode === 'sweep' ? 'hold' : ctl.mode, d = MODES[m], r = $('loadVal'); $('modeHelp').textContent = ctl.mode === 'sweep' ? '全油門從低轉一路拉到斷油轉速，藍線就是這次的實測。' : d[1]; paintModeSeg && paintModeSeg(); $('sweep').textContent = ctl.mode === 'sweep' ? '停止拉轉' : '自動拉馬力（15 秒）';
  r.parentElement.classList.toggle('off', m === 'free'); r.disabled = ctl.mode === 'sweep' || m === 'free'; const pk = curve.length ? Math.max(...curve.map(p => p.tq)) : 400;
  [r.min, r.max, r.step] = m === 'hold' ? [Math.ceil(cfg.idle * 1.2 / 50) * 50, cfg.redline, 50] : m === 'torque' ? [0, Math.ceil(pk * 1.1), 1] : m === 'road' ? [-10, 30, 1] : [0, 1, 1];
  r.value = m === 'hold' ? ctl.target : m === 'torque' ? ctl.loadT : ctl.grade; $('loadLbl').textContent = d[2] || '負載'; $('loadOut').textContent = m === 'free' ? '無' : m === 'torque' ? `${nf(tqU(r.value), U()[4])} ${U()[1]}` : `${nf(+r.value)} ${d[6] || ''}`; fillRange(r);
}
paintModeSeg = seg('modeSeg', Object.entries(MODES).map(([k, v]) => [k, v[0]]), () => ctl.mode === 'sweep' ? 'hold' : ctl.mode, setMode);
$('loadVal').oninput = e => { const v = +e.target.value; setCtl(ctl.mode === 'hold' ? { target: v } : ctl.mode === 'torque' ? { loadT: v } : { grade: v }); paintMode(); };
$('sweep').onclick = () => { if (ctl.mode === 'sweep') return setMode('free'); ensureRunning(); setMode('sweep'); };

/* ---------- curves ---------- */
const peak = (a, k) => a.reduce((x, y) => y[k] > x[k] ? y : x);
const geo = {};
function drawChart(id, key, ku, un, refI, dec) {
  const svg = $(id), W = svg.clientWidth, H = svg.clientHeight; if (!W || !curve.length) return; const L = 46, B = 30, T = 26, Rr = 14, xm = Math.max(cfg.redline, kept ? kept.cfg.redline : 0) * 1.02;
  const ref = same() && preset.ref && preset.ref[refI] ? preset.ref : null; let ym = 0; for (const a of [curve, kept ? kept.pts : [], pull]) for (const p of a) ym = Math.max(ym, p[key] * ku); if (ref) ym = Math.max(ym, ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku);
  const st = [.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find(s => ym * 1.1 / s <= 6) || 1000; ym = Math.ceil(ym * 1.1 / st) * st;
  const X = r => L + (W - L - Rr) * r / xm, Y = v => H - B - (H - B - T) * Math.max(0, v) / ym, path = a => a.map((p, i) => (i ? 'L' : 'M') + X(p.rpm).toFixed(1) + ' ' + Y(p[key] * ku).toFixed(1)).join('');
  let s = ''; for (let v = 0; v <= ym + 1e-6; v += st) s += `<path d="M${L} ${Y(v)}H${W - Rr}" stroke="var(--${v ? 'grid' : 'base'})"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${nf(v, st < 1 ? 1 : 0)}</text>`;
  const xs = [500, 1000, 2000, 2500, 5000].find(q => xm / q <= (W < 420 ? 5 : 8)); for (let r = xs; r <= xm; r += xs) s += `<text x="${X(r)}" y="${H - 8}" text-anchor="middle">${nf(r)}</text>`;
  if (kept) s += `<path d="${path(kept.pts)}" fill="none" stroke="var(--base)" stroke-width="2" stroke-linejoin="round"/>`;
  s += `<path d="${path(curve)}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round"/>`; if (pull.length > 1) s += `<path d="${path(pull)}" fill="none" stroke="var(--s2)" stroke-width="2.5" stroke-linejoin="round"/>`;
  if (ref) s += `<circle cx="${X(ref[refI + 1])}" cy="${Y(ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku)}" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.5"/>`;
  const p = peak(curve, key), x = X(p.rpm); s += `<circle cx="${x}" cy="${Y(p[key] * ku)}" r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/><text class="k" x="${clamp(x, L + 60, W - 66)}" y="${Y(p[key] * ku) - 13}" text-anchor="middle">${nf(p[key] * ku, dec)} ${un}</text>`;
  s += `<g class="cross" visibility="hidden"><path d="M0 ${T - 8}V${H - B}" stroke="var(--mut)"/><circle r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/></g><circle class="now" r="6" fill="var(--ink)" stroke="var(--bg)" stroke-width="2" cx="-20" cy="-20"/>`; svg.innerHTML = s; geo[id] = { X, Y, key, ku, xm, L, W, Rr, now: svg.querySelector('.now'), cross: svg.querySelector('.cross') };
}
function paintCurves() {
  if (!curve.length) return; const [kt, ut, kp, up, dt] = U(); for (const e of document.querySelectorAll('.uT')) e.textContent = ut; for (const e of document.querySelectorAll('.uP')) e.textContent = up;
  drawChart('chT', 'tq', kt, ut, 2, dt); drawChart('chP', 'kw', kp, up, 0, 0); const a = peak(curve, 'kw'), b = peak(curve, 'tq'), V = litres(), old = kept && [peak(kept.pts, 'kw'), peak(kept.pts, 'tq')];
  const df = (x, d, u) => { const v = +x.toFixed(d); return `${v >= 0 ? '+' : '−'}${nf(Math.abs(v), d)} ${u}（對照）`; };
  $('peaks').innerHTML = [['最大馬力', nf(a.kw * kp), up, `${nf(a.rpm)} rpm`, old && df((a.kw - old[0].kw) * kp, 0, up)], ['最大扭力', nf(b.tq * kt, dt), ut, `${nf(b.rpm)} rpm`, old && df((b.tq - old[1].tq) * kt, dt, ut)], ['升馬力', nf(a.kw * kp / V), up + '/L', `排氣量 ${nf(V, 2)} L`], ['最高進氣效率', nf(peak(curve, 've').ve * 100), '%', `${nf(peak(curve, 've').rpm)} rpm`]].map(q => `<div><span>${q[0]}</span><b>${q[1]}<small>${q[2]}</small></b><em>${q[3]}${q[4] ? '<br>' + q[4] : ''}</em></div>`).join('');
  $('legend').innerHTML = `<span><i style="color:var(--s1)"></i>目前設定，全油門</span>` + (pull.length ? `<span><i style="color:var(--s2)"></i>實測拉轉</span>` : '') + (kept ? `<span><i style="color:var(--base)"></i>對照：<span id="kName"></span></span>` : '') + (same() && preset.ref ? `<span><i class="o"></i>實車公布值：${preset.ref[4]}</span>` : '') + `<span><i class="o" style="background:var(--ink)"></i>引擎現在的位置</span>`; if (kept) $('kName').textContent = kept.name;
  $('tbl').innerHTML = `<thead><tr><th class="name">rpm</th><th>扭力 ${ut}</th><th>馬力 ${up}</th><th>進氣效率 %</th><th>歧管壓力 kPa</th><th>排氣溫度 °C</th><th>最大缸壓 bar</th><th>油耗 g/kWh</th><th>爆震退角 °</th></tr></thead><tbody>` + curve.map(p => `<tr><td class="name">${nf(p.rpm)}</td><td>${nf(p.tq * kt, dt)}</td><td>${nf(p.kw * kp)}</td><td>${nf(p.ve * 100)}</td><td>${nf(p.map / 1e3)}</td><td>${nf(p.egt - 273)}</td><td>${nf(p.pmax / 1e5)}</td><td>${p.bsfc ? nf(p.bsfc) : '－'}</td><td>${nf(p.ret, 1)}</td></tr>`).join('') + '</tbody>'; setHover(hover); if (ctl.mode === 'torque') paintMode();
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
function crossPlane() { const src = byId(cfg.layout === 'I' ? 'x4' : 'v8x').cfg; cfg.cyl = copy(src.cyl); if (cfg.layout !== 'I') setVee(cfg.vee); }
function setVee(v) { cfg.vee = v; for (const c of cfg.cyl) c.bank = cfg.layout === 'I' ? 0 : c.b ? v / 2 : -v / 2; }
function setLayout(l) { let n = cfg.cyl.length; if (l !== 'I' && n % 2) n = Math.min(12, n + 1); if (l === cfg.layout) return; cfg.layout = l; cfg.vee = l === 'H' ? 180 : l === 'V' ? (n === 6 || n === 12 ? 60 : n === 10 ? 72 : 90) : 0; cfg.cyl = evenCyl(n); changed({ all: 1 }); }
function setN(n) { const st = cfg.layout === 'I' ? 1 : 2; n = clamp(n, st, 12); if (n === cfg.cyl.length) return; cfg.inertia = +Math.max(cfg.inertia * (n + 2) / (cfg.cyl.length + 2), .22 * litres() / cfg.cyl.length * (1 + .12 * n)).toFixed(3); if (n < 3) cfg.idle = Math.max(cfg.idle, 1100); cfg.cyl = evenCyl(n); changed({ all: 1 }); }
const paintLay = seg('laySeg', [['I', '直列'], ['V', 'V 型'], ['H', '水平對臥']], () => cfg.layout, setLayout);
$('cylM').onclick = () => setN(cfg.cyl.length - (cfg.layout === 'I' ? 1 : 2)); $('cylP').onclick = () => setN(cfg.cyl.length + (cfg.layout === 'I' ? 1 : 2));
$('vee').oninput = e => { setVee(+e.target.value); changed(); };
function balance() {              // reciprocating force summed over the bank directions, one cylinder = 100 %
  const P = 72, n = cfg.cyl.length, vee = cfg.layout !== 'I', cnt = [0, 0], pos = cfg.cyl.map(c => cnt[vee ? c.b : 0]++), m = Math.max(...cnt), D = Math.PI / 180, mx = [0, 0, 0], lam = cfg.stroke / 2 / cfg.rod;
  for (let q = 0; q < P; q++) { const S = [[0, 0], [0, 0], [0, 0]]; for (let i = 0; i < n; i++) { const c = cfg.cyl[i], a = (q * 5 + c.pin - c.bank) * D, ux = Math.sin(c.bank * D), uy = Math.cos(c.bank * D), f = Math.cos(a), g = Math.cos(2 * a) * lam, z = pos[i] - (m - 1) / 2; S[0][0] += f * ux; S[0][1] += f * uy; S[1][0] += g * ux; S[1][1] += g * uy; S[2][0] += f * z * ux; S[2][1] += f * z * uy; } S.forEach((v, j) => mx[j] = Math.max(mx[j], Math.hypot(...v))); }
  return mx;
}
function paintCrank() {
  const n = cfg.cyl.length, vee = cfg.layout !== 'I', D = Math.PI / 180; paintLay(); $('cylN').textContent = n; $('cylM').disabled = n <= (vee ? 2 : 1); $('cylP').disabled = n >= 12; $('veeRow').hidden = cfg.layout !== 'V'; $('vee').value = cfg.vee; $('veeOut').textContent = cfg.vee + '°'; fillRange($('vee'));
  let s = '<circle r="142" fill="var(--bg)" stroke="var(--line)"/>'; for (let a = 0; a < 360; a += 15) { const x = Math.sin(a * D), y = -Math.cos(a * D), M = a % 90 === 0; s += `<path d="M${x * 142} ${y * 142}L${x * (M ? 128 : 135)} ${y * (M ? 128 : 135)}" stroke="var(--mut)" stroke-width="${M ? 2 : 1}"/>`; if (M) s += `<text x="${x * 113}" y="${y * 113 + 5}" text-anchor="middle">${a}°</text>`; }
  const used = {}; cfg.cyl.forEach((c, i) => { const q = Math.round(c.pin), h = used[q] = (used[q] || 0) + 1, x = Math.sin(c.pin * D), y = -Math.cos(c.pin * D), row = Math.floor((h - 1) / 3), R = 82 - (h - 1) % 3 * 26, tw = row * (row % 2 ? 1 : -1) * 20 * D, fx = Math.sin(c.pin * D + tw), fy = -Math.cos(c.pin * D + tw); if (h === 1) s += `<path d="M0 0L${x * 72} ${y * 72}" stroke="var(--mut)" stroke-width="15" stroke-linecap="round"/>`; used['r' + i] = [fx * R, fy * R]; });
  s += '<circle r="24" fill="var(--mut)"/><circle r="9" fill="var(--bg)"/>';
  cfg.cyl.forEach((c, i) => { const [x, y] = used['r' + i]; s += `<g class="pin" data-i="${i}" transform="translate(${x} ${y})"><circle r="20" fill="transparent"/><circle r="14" fill="var(--${c.b && vee ? 'red' : 'key'})" stroke="var(--bg)" stroke-width="2"/><text y="6" text-anchor="middle" style="font-size:16px;font-weight:700;fill:${c.b && vee ? '#fff' : 'var(--onkey)'}">${i + 1}</text></g>`; }); $('star').innerHTML = s;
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
  s += bar(sim.tLi, H - 58, 'var(--s2)', '進氣門開') + bar(sim.tLe, H - 40, 'var(--mut)', '排氣門開'); svg.innerHTML = s;
}

/* ---------- gearbox rows ---------- */
function paintGearRows() {
  const box = $('gearRows'), n = cfg.gears.length, kmh = g => cfg.redline / 9.5493 / (cfg.gears[g] * cfg.final) * cfg.tyre * 3.6, top = kmh(n - 1), act = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : 0;
  box.innerHTML = `<div class="field"><span>檔位數</span><div class="step"><button type="button" id="gM" aria-label="減少檔位">−</button><output>${n}</output><button type="button" id="gP" aria-label="增加檔位">+</button></div></div>` + cfg.gears.map((r, i) => `<div class="gr"><b>${i + 1}</b><input type="number" id="gear${i}" step="0.01" min="0.4" max="6" value="${r}" aria-label="${i + 1} 檔齒比"><div><i style="left:0;width:${kmh(i) / top * 78}%"></i><span>${nf(kmh(i))} km/h</span></div></div>`).join('') + '<p class="note">右側是各檔拉到斷油轉速時的車速。</p>';
  $('gM').disabled = n <= 3; $('gP').disabled = n >= 8; $('gM').onclick = () => { cfg.gears.pop(); if (ctl.gear > n - 1) shift(n - 1); changed({ all: 1 }); }; $('gP').onclick = () => { cfg.gears.push(+(cfg.gears[n - 1] * .84).toFixed(2)); changed({ all: 1 }); };
  cfg.gears.forEach((_, i) => $('gear' + i).onchange = e => { cfg.gears[i] = clamp(+e.target.value || cfg.gears[i], .4, 6); changed(); }); if (act && $(act)) $(act).focus();
}

/* ---------- dock ---------- */
let sounding = false, wot = false;
const paintDock = () => { $('snd').textContent = sounding ? '關聲音' : '發動並開聲音'; $('snd').classList.toggle('go', !sounding); $('ign').textContent = ctl.ign && !(snap && snap.rpm < 60 && !cranking()) ? '熄火' : '發動'; };
let crankT = 0; const cranking = () => performance.now() < crankT; const startUp = () => { crankT = performance.now() + 2500; ctl.ign = 1; send({ ctl: { ign: 1 }, crank: 1 }); paintDock(); };
const ensureRunning = () => { if (!ctl.ign || (snap && snap.rpm < 60)) startUp(); };
$('snd').onclick = async () => { $('snd').disabled = true; sounding = !sounding; try { if (sounding) { if (ctl.mode === 'sweep') setMode('free'); crankT = performance.now() + 2500; await audioOn(); } else audioOff(); } catch (e) { sounding = false; } $('snd').disabled = false; paintDock(); };
$('ign').onclick = () => { if (ctl.ign && snap && snap.rpm > 60) { setCtl({ ign: 0 }); paintDock(); } else startUp(); };
const setThr = v => { $('thr').value = v; $('thrOut').textContent = Math.round(v) + '%'; fillRange($('thr')); setCtl({ thr: v / 100 }); };
$('thr').oninput = e => setThr(+e.target.value);
const press = (on, src) => { if (on === wot) return; wot = on; $('wot').classList.toggle('held', on); if (on) { held = +$('thr').value; setCtl({ thr: 1 }); $('thrOut').textContent = '100%'; } else setThr(held); };
const brake = on => { $('brk').classList.toggle('held', on); setCtl({ brake: on ? 1 : 0 }); };
for (const [id, f] of [['wot', press], ['brk', brake]]) { const b = $(id); b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); f(true); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(t, () => f(false)); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) f(true); } }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') f(false); }); }
$('up').onclick = () => shift(ctl.gear + 1); $('dn').onclick = () => shift(ctl.gear - 1);
const typing = e => /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.target.tagName);
addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (k === ' ' && e.target.tagName === 'BUTTON') return; if (k === 'ArrowUp' || k === ' ') { e.preventDefault(); if (!e.repeat) press(true); } else if (k === 'ArrowDown') { e.preventDefault(); if (!e.repeat) brake(true); } else if (!e.repeat && k === 'ArrowRight') shift(ctl.gear + 1); else if (!e.repeat && k === 'ArrowLeft') shift(ctl.gear - 1); else if (!e.repeat && /^e$/i.test(k)) $('ign').click(); else if (!e.repeat && /^m$/i.test(k)) $('snd').click(); });
addEventListener('keyup', e => { if (e.key === 'ArrowUp' || e.key === ' ') press(false); if (e.key === 'ArrowDown') brake(false); }); addEventListener('blur', () => { press(false); brake(false); });

$('undo').onclick = () => { clearTimeout(tHist); pushHist(); if (hist.length < 2) return; hist.pop(); const s = JSON.parse(hist[hist.length - 1]); preset = byId(s.id); cfg = s.cfg; $('preset').value = s.id; if (ctl.gear > cfg.gears.length) shift(cfg.gears.length); changed({ all: 1, noHist: 1 }); $('undo').disabled = hist.length < 2; };
$('reset').onclick = () => load(preset.id); $('preset').onchange = e => { const o = [...e.target.options].find(q => q.value === preset.id); o.textContent = preset.name; load(e.target.value); };
const paintSlow = seg('slow', [[20, '1/20'], [60, '1/60'], [200, '1/200'], [0, '停格']], () => slow, v => { slow = +v; $('crankAt').disabled = false; save(); });
$('crankAt').oninput = e => { slow = 0; paintSlow(); visPhi = +e.target.value; };

/* ---------- frame loop ---------- */
const LIVE = [['tq', '輸出扭力'], ['pw', '輸出馬力'], ['map', '歧管壓力'], ['ve', '進氣效率'], ['egt', '排氣溫度'], ['pmax', '最大缸壓'], ['bsfc', '油耗率'], ['thr', '節氣門']];
$('live').innerHTML = LIVE.map(([k, t]) => `<div><dt>${t}</dt><dd id="lv-${k}">0</dd></div>`).join('');
let stage = null, last = performance.now(), tSlow = 0, tScope = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1e3); last = now;
  if (live !== 'worklet') { if (live === 'page') { let n = Math.round(dt * 48000); while (n > 0) { sim.render(null, null, Math.min(n, 512)); n -= 512; } } const full = now - tScope > 200; take(sim.snap(full)); }
  const s = snap; if (!s) return; if (slow) { visPhi = (visPhi + s.rpm * 6 * dt / slow) % 720; if (document.activeElement !== $('crankAt')) $('crankAt').value = visPhi; } $('crankOut').textContent = Math.round(visPhi) + '°'; fillRange($('crankAt'));
  if (stage) stage.frame(visPhi, sim, clamp(s.kw / (curve.length ? peak(curve, 'kw').kw : 300), 0, 1) ** 1.5); const h = $('head'); if (h) h.style.left = visPhi / 7.2 + '%';
  $('needle').setAttribute('transform', `rotate(${-130 + 260 * clamp(s.rpm / tMax, 0, 1.02)} 120 120)`);
  for (const [id, y] of [['chT', s.tq], ['chP', s.kw]]) { const g = geo[id]; if (g) { g.now.setAttribute('cx', g.X(Math.min(s.rpm, g.xm))); g.now.setAttribute('cy', g.Y(y * g.ku)); } }
  if (ctl.mode === 'sweep') { const q = pull[pull.length - 1]; if (s.sweep > 1.3 && s.rpm > (q ? q.rpm : 0) + cfg.redline / 90) { pull.push({ rpm: s.rpm, tq: s.tq, kw: s.tq * s.rpm / 9549.3 }); if (pull.length % 3 === 0) paintCurves(); } if (s.done) { setMode('free'); paintCurves(); } }
  if (now - tSlow > 110) { tSlow = now; const u = U(), rp = Math.round(s.rpm / 10) * 10; $('tRpm').textContent = nf(rp); $('dockRpm').textContent = nf(rp);
    const set = (k, v, un) => $('lv-' + k).innerHTML = `${v}<small>${un}</small>`; set('tq', nf(s.tq * u[0], u[4]), u[1]); set('pw', nf(s.kw * u[2]), u[3]); set('map', nf(s.map / 1e3), 'kPa'); set('ve', nf(s.ve * 100), '%'); set('egt', nf(s.egt - 273), '°C'); set('pmax', nf(s.pmax / 1e5), 'bar'); set('bsfc', s.bsfc > 0 && s.bsfc < 2000 ? nf(s.bsfc) : '－', 'g/kWh'); set('thr', nf(s.thr * 100), '%');
    const ab = ctl.mode === 'free' ? 0 : s.load; $('absTq').textContent = `${nf(ab * u[0], u[4])} ${u[1]}　${nf(ab * s.rpm / 9549.3 * u[2])} ${u[3]}`; const pk = curve.length ? peak(curve, 'tq').tq : 400; $('absBar').style.width = clamp(ab / pk * 100, 0, 100) + '%';
    $('speedLine').textContent = ctl.mode === 'road' || s.v > .3 ? `車速 ${nf(s.v * 3.6)} km/h${s.t100 ? `，0 到 100 km/h ${nf(s.t100, 1)} 秒` : ''}` : '點檔位入檔，離合器會自動接合。踩全油門起步可測 0 到 100 km/h。'; paintDock(); }
  if (now - tScope > 200) { tScope = now; paintScope(); }
}
const ro = new ResizeObserver(() => paintCurves()); ro.observe($('charts'));

function boot(d) {
  let s = d && d.cfg ? d : null; if (!s) try { s = JSON.parse(localStorage.getItem('engine-bench')); } catch (e) { }
  $('preset').replaceChildren(...PRESETS.map(p => new Option(p.name, p.id)));
  if (s && s.cfg && byId(s.id) && s.cfg.cyl) { preset = byId(s.id); cfg = Object.assign(copy(preset.cfg), s.cfg); unit = s.unit || unit; Object.assign(mix, s.mix); env = s.env || env; slow = s.slow ?? slow; }
  $('preset').value = preset.id; $('unit').value = unit; setCtl(mix); ctl.target = Math.round(cfg.redline * .45 / 100) * 100; setCtl({ target: ctl.target });
  stage = createStage($('gl'), $('cylLabels')); $('noGl').hidden = !!stage; paintSlow(); paintMode(); paintGate(); setThr(0); changed({ now: 1, all: 1, noHist: 1 }); pushHist(); paintDock(); requestAnimationFrame(loop);
}
const hot = window.claude?.hot; if (hot?.ready) hot.ready(boot); else boot(hot?.data);
}
