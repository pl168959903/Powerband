/* What the engine is doing right now, in figures. */
import { Core } from '../../../sim/core.js';
import { S, on, units } from '../../../state.js';
import { nf } from '../../../util.js';
import { $ } from '../../frame/dom.js';

const LIVE = [['tq', '輸出扭力'], ['pw', '輸出馬力'], ['wh', '輪上馬力'], ['ab', '負載機吸收'], ['map', '歧管壓力'], ['ve', '進氣效率'], ['egt', '排氣溫度'], ['pmax', '最大缸壓'], ['bsfc', '油耗率'], ['t100', '0–100 km/h']];
export default {
  id: 'live', name: '即時', html: `<h2>即時數據</h2><dl class="live" id="live">${LIVE.map(([k, t]) => `<div><dt>${t}</dt><dd id="lv-${k}">0</dd></div>`).join('')}</dl>`,
  boot() {
    on('slow', s => {
      if (S.view !== 'data') return; const u = units(), sm = u[0] * S.preset.ref[2] < 40 ? 1 : u[4], pd = S.preset.ref[0] < 40 ? 1 : 0, ab = S.ctl.mode === 'free' ? 0 : s.load, on = s.rpm > 60;
      const set = (k, v, un) => $('lv-' + k).innerHTML = `${v}<small>${un}</small>`; set('tq', nf(on ? s.tq * u[0] : 0, sm), u[1]); set('pw', nf(on ? s.kw * u[2] : 0, pd), u[3]); set('wh', nf(s.gear && on ? Math.max(0, s.kw) * (S.cfg.cvt ? Core.ETA_BELT : Core.ETA) * u[2] : 0, pd), u[3]); set('ab', nf(ab * u[0], sm), u[1]); set('map', nf(s.map / 1e3), 'kPa'); set('ve', nf(on ? s.ve * 100 : 0), '%'); set('egt', nf(s.egt - 273), '°C'); set('pmax', nf(on ? s.pmax / 1e5 : 1), 'bar'); set('bsfc', on && s.bsfc > 0 && s.bsfc < 2000 ? nf(s.bsfc) : '－', 'g/kWh'); set('t100', s.t100 ? nf(s.t100, 1) : '－', '秒');
    });
  }
};
