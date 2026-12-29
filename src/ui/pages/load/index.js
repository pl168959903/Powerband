/* 負載: the load machine. Each way of loading the engine brings its own setting. */
import { setCtl } from '../../../audio/host.js';
import { ensureRunning, setMode } from '../../../drive.js';
import { S, on, tqU, units } from '../../../state.js';
import { clamp, nf, peak } from '../../../util.js';
import { $ } from '../../frame/dom.js';

const most = () => S.curve.length ? peak(S.curve, 'tq').tq : S.preset.ref[2], fine = () => most() < 40, slide = o => ({ kind: 'slide', inline: true, text: v => nf(+v), ...o });
const MODES = [
  { id: 'free', name: '空轉', note: '沒有負載，只有引擎自己的慣性和摩擦。' },
  { id: 'hold', name: '定轉速', note: '負載機鎖住轉速。踩油門就能讀出這個轉速的扭力。', settings: [slide({ id: 'rpm', name: '目標轉速', unit: 'rpm', min: () => Math.ceil(S.cfg.idle * 1.2 / 50) * 50, max: () => S.cfg.redline, step: 50, get: () => S.ctl.target, set: v => setCtl({ target: v }) })] },
  { id: 'torque', name: '定扭力', note: '施加固定阻力。油門給不夠，引擎會被拖到熄火。', settings: [slide({ id: 'tq', name: '阻力', unit: () => units()[1], min: 0, max: () => +(most() * 1.1).toPrecision(2), step: () => fine() ? .5 : 1, get: () => S.ctl.loadT, set: v => setCtl({ loadT: v }), text: v => nf(tqU(v), fine() ? 1 : units()[4]) })] },
  { id: 'road', name: '道路', note: '接上變速箱，負載來自車重、風阻和坡度。', settings: [slide({ id: 'grade', name: '坡度', unit: '%', min: -10, max: 30, step: 1, get: () => S.ctl.grade, set: v => setCtl({ grade: v }) })] }
], mode = () => MODES.some(m => m.id === S.ctl.mode) ? S.ctl.mode : 'free';

export default {
  id: 'load', name: '負載',
  html: `<div class="kit top"></div><div class="absorb"><span>負載機吸收</span><strong id="absTq">0</strong><div class="meter"><i id="absBar"></i></div></div><p class="note" id="modeHelp"></p>`,
  below: [{ id: 'mode', name: '負載模式', show: 'tabs', of: MODES, now: mode, go(m) { if (m !== 'free') ensureRunning(); setMode(m); } }],
  boot() {
    for (const e of ['mode', 'boot']) on(e, () => $('modeHelp').textContent = MODES.find(m => m.id === mode()).note);
    on('slow', s => {
      if (S.view !== 'load') return; const u = units(), sm = u[0] * S.preset.ref[2] < 40 ? 1 : u[4], pd = S.preset.ref[0] < 40 ? 1 : 0, ab = S.ctl.mode === 'free' ? 0 : s.load;
      $('absTq').textContent = `${nf(ab * u[0], sm)} ${u[1]}　${nf(ab * s.rpm / 9549.3 * u[2], pd)} ${u[3]}`; $('absBar').style.width = clamp(ab / (S.curve.length ? peak(S.curve, 'tq').tq : 400) * 100, 0, 100) + '%';
    });
  }
};
