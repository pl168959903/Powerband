/* The model next to the published figures of the real vehicle. */
import { Core } from '../../../sim/core.js';
import { S, on, same, units } from '../../../state.js';
import { nf, peak } from '../../../util.js';
import { $ } from '../../frame/dom.js';

function paintReal() {
  const [kt, ut, kp, up] = units(), a = peak(S.curve, 'kw'), b = peak(S.curve, 'tq'), pf = Core.perf(S.curve, S.cfg), R = S.preset.ref, c = S.preset.car, s = same(), dt = b.tq * kt < 40 ? 1 : 0, est = c.est || [], tag = k => est.some(e => k.includes(e)) ? '（估計）' : '', dash = '－', d1 = a.kw < 30 ? 1 : 0;
  const acc = c.acc && c.acc[1] < 98 ? ['0–60 mph', pf.t60] : ['0–100 km/h', pf.t100], rows = [['最大馬力', R[0] ? `${nf(R[0] / 1.35962 * kp, d1)} ${up}` : dash, `${nf(a.kw * kp, d1)} ${up}`], ['馬力轉速', R[1] ? nf(R[1]) : dash, nf(a.rpm)], ['最大扭力', `${nf(R[2] * kt, dt)} ${ut}`, `${nf(b.tq * kt, dt)} ${ut}`], ['扭力轉速', nf(R[3]), nf(b.rpm)],
    [acc[0], c.acc ? `${nf(c.acc[0], 1)} 秒` : dash, acc[1] ? `${nf(acc[1], 1)} 秒` : '到不了'], [c.lim ? '極速（公布值為電子限速）' : '極速', c.vmax ? `${c.vmax} km/h` : dash, `${nf(pf.vmax)} km/h`], ['輪上馬力', dash, `${nf(a.kw * kp * (S.cfg.cvt ? Core.ETA_BELT : Core.ETA), d1)} ${up}`], ['空車重' + tag('車重'), est.includes('車重') ? dash : `${nf(S.preset.cfg.mass)} kg`, `${nf(S.cfg.mass)} kg`]];
  $('real').innerHTML = `<thead><tr><th class="name">${s ? '' : '已修改'}</th><th>公布值</th><th>模擬</th></tr></thead><tbody>` + rows.map(r => `<tr><td class="name">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('') + '</tbody>';
  $('realNote').innerHTML = `<p>${est.length ? `估計值：${est.join('、')}。` : ''}${c.note || ''}加速計入 75 kg 駕駛。</p>` + (c.src || []).map(u => `<a href="${u}" target="_blank" rel="noopener">${new URL(u).hostname.replace(/^www\./, '')}</a>`).join('');
}
export default { id: 'real', name: '實車對照', html: '<h2>和實車對照</h2><table id="real"></table><div id="realNote"></div>', boot() { on('charts', paintReal); } };
