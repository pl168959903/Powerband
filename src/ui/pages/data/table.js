/* The calculated curve, point by point. */
import { S, on, units } from '../../../state.js';
import { nf, peak } from '../../../util.js';
import { $ } from '../../frame/dom.js';

function paint() {
  if (!S.curve.length) return; const [kt, ut, kp, up, dt] = units(), small = peak(S.curve, 'tq').tq * kt < 40 ? 1 : dt;
  $('tbl').innerHTML = `<thead><tr><th class="name">rpm</th><th>扭力 ${ut}</th><th>馬力 ${up}</th><th>進氣效率 %</th><th>歧管壓力 kPa</th><th>排氣溫度 °C</th><th>最大缸壓 bar</th><th>油耗 g/kWh</th><th>爆震退角 °</th></tr></thead><tbody>` + S.curve.map(p => `<tr><td class="name">${nf(p.rpm)}</td><td>${nf(p.tq * kt, small)}</td><td>${nf(p.kw * kp, 1)}</td><td>${nf(p.ve * 100)}</td><td>${nf(p.map / 1e3)}</td><td>${nf(p.egt - 273)}</td><td>${nf(p.pmax / 1e5)}</td><td>${p.bsfc ? nf(p.bsfc) : '－'}</td><td>${nf(p.ret, 1)}</td></tr>`).join('') + '</tbody>';
}
export default { id: 'tbl', name: '逐點', html: '<h2>逐點數據</h2><div class="scroll"><table id="tbl"></table></div>', boot() { on('charts', paint); } };
