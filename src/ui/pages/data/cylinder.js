/* The pressure in cylinder 1 over a cycle, and when its valves are open. */
import { sim } from '../../../audio/host.js';
import { S, on } from '../../../state.js';
import { $ } from '../../frame/dom.js';

function paintScope() {
  const svg = $('scope'), W = svg.clientWidth, H = svg.clientHeight; if (!W || !S.trace) return; const L = 40, B = 68, T = 22, X = d => L + (W - L - 8) * d / 720, at = d => (d + 180) % 720; /* start the axis at bottom dead centre so the burn sits inside */
  const v = []; let last = S.trace.find(x => x > 0) || 1e5; for (let d = 0; d < 720; d++) { const p = S.trace[at(d + 180)]; if (p > 0) last = p; v.push(last / 1e5); } const mx = Math.max(10, ...v), st = [5, 10, 20, 50, 100].find(q => mx / q <= 5) || 100, ym = Math.ceil(mx * 1.12 / st) * st, Y = p => H - B - (H - B - T) * p / ym; let s = '';
  for (let q = 0; q <= ym; q += st) s += `<path d="M${L} ${Y(q)}H${W - 8}" stroke="var(--${q ? 'line' : 'base'})"/><text x="${L - 6}" y="${Y(q) + 5}" text-anchor="end">${q}</text>`;
  const org = 360; ['進', '壓', '爆', '排'].forEach((t, i) => { s += `<text x="${X(i * 180 + 90)}" y="${H - 6}" text-anchor="middle" style="font-family:inherit">${t}</text>`; if (i) s += `<path d="M${X(i * 180)} ${T}V${H - 20}" stroke="var(--line)"/>`; });
  s += `<path d="${v.map((p, d) => (d ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(p).toFixed(1)).join('')}" fill="none" stroke="var(--s1)" stroke-width="2"/><text x="${L}" y="14">bar</text>`;
  const bar = (tab, y, c, t) => { let a = -1, r = ''; for (let d = 0; d <= 720; d++) { const on = d < 720 && tab[(d + org) % 720] > .01; if (on && a < 0) a = d; if (!on && a >= 0) { r += `<rect x="${X(a)}" y="${y}" width="${X(d) - X(a)}" height="7" rx="3" fill="${c}"/>`; if (d - a > 150) r += `<text x="${a < 200 ? X(d) + 6 : X(a) - 6}" y="${y + 8}" text-anchor="${a < 200 ? 'start' : 'end'}" style="font-size:13px">${t}</text>`; a = -1; } } return r; };
  s += bar(sim.tLi, H - 58, 'var(--s2)', S.cfg.rotors ? '進氣口開' : '進氣門開') + bar(sim.tLe, H - 40, 'var(--mut)', S.cfg.rotors ? '排氣口開' : '排氣門開'); svg.innerHTML = s;
}
const name = () => S.cfg.rotors ? '第 1 面' : '第 1 缸';
export default {
  id: 'cyl', name, html: '<h2 id="scopeT"></h2><svg id="scope" role="img" aria-label="壓力對軸角度"></svg>',
  boot() { on('refresh', paintScope); on('scope', () => { if (S.view === 'data') paintScope(); }); on('cfg', o => { if (o.all) $('scopeT').textContent = name() + '的工作循環'; }); }
};
