/* Figures: live, next to the real vehicle, and the pressure in cylinder 1. */
import { sim } from '../audio/host.js';
import { Core } from '../sim/core.js';
import { S, on, same, units } from '../state.js';
import { $, tabs } from './dom.js';
import { nf, peak } from '../util.js';

export default function () {
  tabs('dataTabs', [['live', '即時'], ['real', '實車對照'], ['cyl', '第 1 缸'], ['tbl', '逐點']], $('v-data'), 'live');
  /* the model next to the real vehicle */
  function paintReal() {
    const [kt, ut, kp, up] = units(), a = peak(S.curve, 'kw'), b = peak(S.curve, 'tq'), pf = Core.perf(S.curve, S.cfg), R = S.preset.ref, c = S.preset.car, s = same(), dt = b.tq * kt < 40 ? 1 : 0, est = c.est || [], tag = k => est.some(e => k.includes(e)) ? '（估計）' : '', dash = '－', d1 = a.kw < 30 ? 1 : 0;
    const acc = c.acc && c.acc[1] < 98 ? ['0–60 mph', pf.t60] : ['0–100 km/h', pf.t100], rows = [['最大馬力', R[0] ? `${nf(R[0] / 1.35962 * kp, d1)} ${up}` : dash, `${nf(a.kw * kp, d1)} ${up}`], ['馬力轉速', R[1] ? nf(R[1]) : dash, nf(a.rpm)], ['最大扭力', `${nf(R[2] * kt, dt)} ${ut}`, `${nf(b.tq * kt, dt)} ${ut}`], ['扭力轉速', nf(R[3]), nf(b.rpm)],
      [acc[0], c.acc ? `${nf(c.acc[0], 1)} 秒` : dash, acc[1] ? `${nf(acc[1], 1)} 秒` : '到不了'], [c.lim ? '極速（公布值為電子限速）' : '極速', c.vmax ? `${c.vmax} km/h` : dash, `${nf(pf.vmax)} km/h`], ['輪上馬力', dash, `${nf(a.kw * kp * (S.cfg.cvt ? Core.ETA_BELT : Core.ETA), d1)} ${up}`], ['空車重' + tag('車重'), est.includes('車重') ? dash : `${nf(S.preset.cfg.mass)} kg`, `${nf(S.cfg.mass)} kg`]];
    $('real').innerHTML = `<thead><tr><th class="name">${s ? '' : '已修改'}</th><th>公布值</th><th>模擬</th></tr></thead><tbody>` + rows.map(r => `<tr><td class="name">${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('') + '</tbody>';
    $('realNote').innerHTML = `<p>${est.length ? `估計值：${est.join('、')}。` : ''}${c.note || ''}加速計入 75 kg 駕駛。</p>` + (c.src || []).map(u => `<a href="${u}" target="_blank" rel="noopener">${new URL(u).hostname.replace(/^www\./, '')}</a>`).join('');
  }
  /* cylinder 1 pressure over a cycle */
  function paintScope() {
    const svg = $('scope'), W = svg.clientWidth, H = svg.clientHeight; if (!W || !S.trace) return; const L = 40, B = 68, T = 22, X = d => L + (W - L - 8) * d / 720, at = d => (d + 180) % 720; /* start the axis at bottom dead centre so the burn sits inside */
    const v = []; let last = S.trace.find(x => x > 0) || 1e5; for (let d = 0; d < 720; d++) { const p = S.trace[at(d + 180)]; if (p > 0) last = p; v.push(last / 1e5); } const mx = Math.max(10, ...v), st = [5, 10, 20, 50, 100].find(q => mx / q <= 5) || 100, ym = Math.ceil(mx * 1.12 / st) * st, Y = p => H - B - (H - B - T) * p / ym; let s = '';
    for (let q = 0; q <= ym; q += st) s += `<path d="M${L} ${Y(q)}H${W - 8}" stroke="var(--${q ? 'line' : 'base'})"/><text x="${L - 6}" y="${Y(q) + 5}" text-anchor="end">${q}</text>`;
    const org = 360; ['進', '壓', '爆', '排'].forEach((t, i) => { s += `<text x="${X(i * 180 + 90)}" y="${H - 6}" text-anchor="middle" style="font-family:inherit">${t}</text>`; if (i) s += `<path d="M${X(i * 180)} ${T}V${H - 20}" stroke="var(--line)"/>`; });
    s += `<path d="${v.map((p, d) => (d ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(p).toFixed(1)).join('')}" fill="none" stroke="var(--s1)" stroke-width="2"/><text x="${L}" y="14">bar</text>`;
    const bar = (tab, y, c, t) => { let a = -1, r = ''; for (let d = 0; d <= 720; d++) { const on = d < 720 && tab[(d + org) % 720] > .01; if (on && a < 0) a = d; if (!on && a >= 0) { r += `<rect x="${X(a)}" y="${y}" width="${X(d) - X(a)}" height="7" rx="3" fill="${c}"/>`; if (d - a > 150) r += `<text x="${a < 200 ? X(d) + 6 : X(a) - 6}" y="${y + 8}" text-anchor="${a < 200 ? 'start' : 'end'}" style="font-size:13px">${t}</text>`; a = -1; } } return r; };
    s += bar(sim.tLi, H - 58, 'var(--s2)', S.cfg.rotors ? '進氣口開' : '進氣門開') + bar(sim.tLe, H - 40, 'var(--mut)', S.cfg.rotors ? '排氣口開' : '排氣門開'); svg.innerHTML = s;
  }
  const LIVE = [['tq', '輸出扭力'], ['pw', '輸出馬力'], ['wh', '輪上馬力'], ['ab', '負載機吸收'], ['map', '歧管壓力'], ['ve', '進氣效率'], ['egt', '排氣溫度'], ['pmax', '最大缸壓'], ['bsfc', '油耗率'], ['t100', '0–100 km/h']];
  $('live').innerHTML = LIVE.map(([k, t]) => `<div><dt>${t}</dt><dd id="lv-${k}">0</dd></div>`).join('');
  on('charts', paintReal); on('refresh', paintScope); on('scope', () => { if (S.view === 'data') paintScope(); });
  on('cfg', o => { if (!o.all) return; const r = S.cfg.rotors; $('dataTabs').querySelector('[data-v=cyl]').textContent = r ? '第 1 面' : '第 1 缸'; $('scopeT').textContent = r ? '第 1 面的工作循環' : '第 1 缸的工作循環'; });
  on('slow', s => {
    if (S.view !== 'data') return; const u = units(), sm = u[0] * S.preset.ref[2] < 40 ? 1 : u[4], pd = S.preset.ref[0] < 40 ? 1 : 0, ab = S.ctl.mode === 'free' ? 0 : s.load, on = s.rpm > 60;
    const set = (k, v, un) => $('lv-' + k).innerHTML = `${v}<small>${un}</small>`; set('tq', nf(on ? s.tq * u[0] : 0, sm), u[1]); set('pw', nf(on ? s.kw * u[2] : 0, pd), u[3]); set('wh', nf(s.gear && on ? Math.max(0, s.kw) * (S.cfg.cvt ? Core.ETA_BELT : Core.ETA) * u[2] : 0, pd), u[3]); set('ab', nf(ab * u[0], sm), u[1]); set('map', nf(s.map / 1e3), 'kPa'); set('ve', nf(on ? s.ve * 100 : 0), '%'); set('egt', nf(s.egt - 273), '°C'); set('pmax', nf(on ? s.pmax / 1e5 : 1), 'bar'); set('bsfc', on && s.bsfc > 0 && s.bsfc < 2000 ? nf(s.bsfc) : '－', 'g/kWh'); set('t100', s.t100 ? nf(s.t100, 1) : '－', '秒');
  });
}
