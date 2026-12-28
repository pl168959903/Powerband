/* The load machine. */
import { setCtl } from '../audio/host.js';
import { ensureRunning, setMode } from '../drive.js';
import { S, on, tqU, units } from '../state.js';
import { $, fillRange, seg } from './dom.js';
import { clamp, nf, peak } from '../util.js';

const MODES = { free: ['空轉', '沒有負載，只有引擎自己的慣性和摩擦。'], hold: ['定轉速', '負載機鎖住轉速。踩油門就能讀出這個轉速的扭力。', '目標轉速', 'rpm'], torque: ['定扭力', '施加固定阻力。油門給不夠，引擎會被拖到熄火。', '阻力', 'N·m'], road: ['道路', '接上變速箱，負載來自車重、風阻和坡度。', '坡度', '%'] };
export default function () {
  let paintModeSeg;
  const manual = () => S.ctl.mode in MODES ? S.ctl.mode : 'free';
  function paintMode() {
    const m = manual(), d = MODES[m], r = $('loadVal'), pk = S.curve.length ? peak(S.curve, 'tq').tq : S.preset.ref[2]; paintModeSeg && paintModeSeg(); $('modeHelp').textContent = d[1]; $('sweep').textContent = S.ctl.mode === 'sweep' ? '停止' : '拉馬力'; r.parentElement.classList.toggle('off', m === 'free'); r.disabled = m === 'free';
    [r.min, r.max, r.step] = m === 'hold' ? [Math.ceil(S.cfg.idle * 1.2 / 50) * 50, S.cfg.redline, 50] : m === 'torque' ? [0, +(pk * 1.1).toPrecision(2), pk < 40 ? .5 : 1] : m === 'road' ? [-10, 30, 1] : [0, 1, 1];
    r.value = m === 'hold' ? S.ctl.target : m === 'torque' ? S.ctl.loadT : S.ctl.grade; $('loadLbl').textContent = d[2] || '負載'; $('loadOut').textContent = m === 'free' ? '無' : m === 'torque' ? `${nf(tqU(r.value), pk < 40 ? 1 : units()[4])} ${units()[1]}` : `${nf(+r.value)} ${d[3]}`; fillRange(r);
  }
  paintModeSeg = seg('modeSeg', Object.entries(MODES).map(([k, v]) => [k, v[0]]), manual, m => { if (m !== 'free') ensureRunning(); setMode(m); });
  $('loadVal').oninput = e => { const v = +e.target.value; setCtl(S.ctl.mode === 'hold' ? { target: v } : S.ctl.mode === 'torque' ? { loadT: v } : { grade: v }); paintMode(); };
  $('sweep').onclick = () => { if (S.ctl.mode === 'sweep') return setMode('free'); ensureRunning(() => setMode('sweep')); };
  on('mode', paintMode); on('boot', paintMode); on('unit', paintMode); on('charts', () => { if (S.ctl.mode === 'torque') paintMode(); });
  on('slow', s => {
    if (S.view !== 'load') return; const u = units(), sm = u[0] * S.preset.ref[2] < 40 ? 1 : u[4], pd = S.preset.ref[0] < 40 ? 1 : 0, ab = S.ctl.mode === 'free' ? 0 : s.load;
    $('absTq').textContent = `${nf(ab * u[0], sm)} ${u[1]}　${nf(ab * s.rpm / 9549.3 * u[2], pd)} ${u[3]}`; $('absBar').style.width = clamp(ab / (S.curve.length ? peak(S.curve, 'tq').tq : 400) * 100, 0, 100) + '%';
  });
}
