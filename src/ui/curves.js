/* The torque and power curves. */
import { S, emit, litres, on, same, units } from '../state.js';
import { $, tabs } from './dom.js';
import { clamp, copy, nf, peak } from '../util.js';

export default function () {
  let kept = null, hover = -1;
  tabs('curveTabs', [['t', '扭力'], ['p', '馬力']], $('charts'), 't');
  const geo = {};
  function drawChart(id, key, ku, un, refI, dec) {
    const svg = $(id), W = svg.clientWidth, H = svg.clientHeight; if (!W || H < 60 || !S.curve.length) return; const L = 46, B = 26, T = 24, Rr = 14, xm = Math.max(S.cfg.redline, kept ? kept.cfg.redline : 0) * 1.02;
    const ref = same() && S.preset.ref && S.preset.ref[refI] ? S.preset.ref : null; let ym = 0; for (const a of [S.curve, kept ? kept.pts : [], S.pull]) for (const p of a) ym = Math.max(ym, p[key] * ku); if (ref) ym = Math.max(ym, ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku);
    const st = [.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find(s => ym * 1.14 / s <= clamp(H / 34, 2.5, 6)) || 1000; ym *= 1.14;
    const X = r => L + (W - L - Rr) * r / xm, Y = v => H - B - (H - B - T) * Math.max(0, v) / ym, path = a => a.map((p, i) => (i ? 'L' : 'M') + X(p.rpm).toFixed(1) + ' ' + Y(p[key] * ku).toFixed(1)).join('');
    let s = ''; for (let v = 0; v <= ym + 1e-6; v += st) s += `<path d="M${L} ${Y(v)}H${W - Rr}" stroke="var(--${v ? 'grid' : 'base'})"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${nf(v, st < 1 ? 1 : 0)}</text>`;
    const xs = [500, 1000, 2000, 2500, 5000].find(q => xm / q <= (W < 420 ? 5 : 8)); for (let r = xs; r <= xm; r += xs) s += `<text x="${X(r)}" y="${H - 5}" text-anchor="middle">${nf(r)}</text>`;
    if (kept) s += `<path d="${path(kept.pts)}" fill="none" stroke="var(--base)" stroke-width="2" stroke-linejoin="round"/>`;
    s += `<path d="${path(S.curve)}" fill="none" stroke="var(--s1)" stroke-width="2.5" stroke-linejoin="round"/>`; if (S.pull.length > 1) s += `<path d="${path(S.pull)}" fill="none" stroke="var(--s2)" stroke-width="2.5" stroke-linejoin="round"/>`;
    if (ref) s += `<circle cx="${X(ref[refI + 1])}" cy="${Y(ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku)}" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.5"/>`;
    const p = peak(S.curve, key), x = X(p.rpm); s += `<circle cx="${x}" cy="${Y(p[key] * ku)}" r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/><text class="k" x="${clamp(x, L + 60, W - 66)}" y="${(ref && Math.abs(X(ref[refI + 1]) - x) < 60 ? Math.min(Y(p[key] * ku), Y(ref[refI] / (key === 'kw' ? 1.35962 : 1) * ku)) : Y(p[key] * ku)) - 13}" text-anchor="middle">${nf(p[key] * ku, dec)} ${un}</text>`;
    s += `<g class="cross" visibility="hidden"><path d="M0 ${T - 8}V${H - B}" stroke="var(--mut)"/><circle r="5" fill="var(--s1)" stroke="var(--bg)" stroke-width="2"/></g><circle class="now" r="6" fill="var(--ink)" stroke="var(--bg)" stroke-width="2" cx="-20" cy="-20"/>`; svg.innerHTML = s; geo[id] = { X, Y, key, ku, xm, L, W, Rr, now: svg.querySelector('.now'), cross: svg.querySelector('.cross') };
  }
  function paintCurves() {
    if (!S.curve.length) return; const [kt, ut, kp, up, dt] = units(); for (const e of document.querySelectorAll('.uT')) e.textContent = ut; for (const e of document.querySelectorAll('.uP')) e.textContent = up;
    const small = peak(S.curve, 'tq').tq * kt < 40 ? 1 : dt; drawChart('chT', 'tq', kt, ut, 2, small); drawChart('chP', 'kw', kp, up, 0, peak(S.curve, 'kw').kw < 30 ? 1 : 0); const a = peak(S.curve, 'kw'), b = peak(S.curve, 'tq'), V = litres(), old = kept && [peak(kept.pts, 'kw'), peak(kept.pts, 'tq')];
    const df = (x, d) => { const v = +x.toFixed(d); return `（${v >= 0 ? '+' : '−'}${nf(Math.abs(v), d)}）`; }, d2 = b.tq * kt < 40 ? 1 : dt;
    $('peaks').innerHTML = [[nf(a.kw * kp, a.kw < 30 ? 1 : 0), `${up}${old ? df((a.kw - old[0].kw) * kp, 0) : ''} / ${nf(a.rpm)} rpm`], [nf(b.tq * kt, d2), `${ut}${old ? df((b.tq - old[1].tq) * kt, d2) : ''} / ${nf(b.rpm)} rpm`], [nf(a.kw * kp / V), up + '/L']].map(q => `<span><b>${q[0]}</b>${q[1]}</span>`).join('');
    $('legend').innerHTML = `<span><i style="color:var(--s1)"></i>目前設定</span>` + (S.pull.length ? `<span><i style="color:var(--s2)"></i>實測拉轉</span>` : '') + (kept ? `<span><i style="color:var(--base)"></i>對照：<span id="kName"></span></span>` : '') + (same() && S.preset.ref ? `<span><i class="o"></i>公布值</span>` : '') + `<span><i class="o" style="background:var(--ink)"></i>現在</span>`; if (kept) $('kName').textContent = kept.name;
    $('tbl').innerHTML = `<thead><tr><th class="name">rpm</th><th>扭力 ${ut}</th><th>馬力 ${up}</th><th>進氣效率 %</th><th>歧管壓力 kPa</th><th>排氣溫度 °C</th><th>最大缸壓 bar</th><th>油耗 g/kWh</th><th>爆震退角 °</th></tr></thead><tbody>` + S.curve.map(p => `<tr><td class="name">${nf(p.rpm)}</td><td>${nf(p.tq * kt, small)}</td><td>${nf(p.kw * kp, 1)}</td><td>${nf(p.ve * 100)}</td><td>${nf(p.map / 1e3)}</td><td>${nf(p.egt - 273)}</td><td>${nf(p.pmax / 1e5)}</td><td>${p.bsfc ? nf(p.bsfc) : '－'}</td><td>${nf(p.ret, 1)}</td></tr>`).join('') + '</tbody>'; setHover(hover); emit('charts');
  }
  function setHover(i, at) {
    hover = i; const tip = $('tip'); for (const id of ['chT', 'chP']) { const g = geo[id]; if (!g) continue; if (i < 0 || !S.curve[i]) { g.cross.setAttribute('visibility', 'hidden'); continue; } g.cross.setAttribute('visibility', 'visible'); g.cross.setAttribute('transform', `translate(${g.X(S.curve[i].rpm)} 0)`); g.cross.lastChild.setAttribute('cy', g.Y(S.curve[i][g.key] * g.ku)); }
    if (i < 0 || !S.curve[i]) { tip.hidden = true; return; } const p = S.curve[i], [kt, ut, kp, up, dt] = units(), near = a => a && a.length ? a.reduce((x, y) => Math.abs(y.rpm - p.rpm) < Math.abs(x.rpm - p.rpm) ? y : x) : null;
    const line = (c, q) => q && Math.abs(q.rpm - p.rpm) < S.cfg.redline * .04 ? `<div><i style="color:var(--${c})"></i><b>${nf(q.tq * kt, dt)}</b>${ut}　<b>${nf(q.kw * kp)}</b>${up}</div>` : '';
    tip.innerHTML = `<div><b>${nf(p.rpm)}</b>rpm，進氣效率 ${nf(p.ve * 100)}%</div>` + line('s1', p) + line('s2', near(S.pull)) + line('base', near(kept && kept.pts)); tip.hidden = false;
    const id = at || 'chT', g = geo[id], sv = $(id), box = $('charts').getBoundingClientRect(), r = sv.getBoundingClientRect(), x = r.left - box.left + g.X(p.rpm); tip.style.left = clamp(x + (x > box.width - 250 ? -tip.offsetWidth - 14 : 14), 0, Math.max(0, box.width - tip.offsetWidth)) + 'px'; tip.style.top = r.top - box.top + 34 + 'px';
  }
  for (const id of ['chT', 'chP']) { const s = $(id); s.addEventListener('pointermove', e => { const g = geo[id]; if (!g) return; const r = (e.clientX - s.getBoundingClientRect().left - g.L) / (g.W - g.L - g.Rr) * g.xm; let b = 0; S.curve.forEach((p, i) => { if (Math.abs(p.rpm - r) < Math.abs(S.curve[b].rpm - r)) b = i; }); setHover(b, id); }); s.addEventListener('pointerleave', () => setHover(-1)); s.addEventListener('blur', () => setHover(-1));
    s.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); setHover(clamp((hover < 0 ? 0 : hover) + (e.key === 'ArrowRight' ? 1 : -1), 0, S.curve.length - 1), id); } }); }
  $('keep').onclick = () => { if (!S.curve.length) return; kept = { pts: S.curve, cfg: copy(S.cfg), name: S.preset.name + (same() ? '' : '（已修改）') }; $('clearKeep').hidden = false; paintCurves(); };
  $('clearKeep').onclick = () => { kept = null; $('clearKeep').hidden = true; paintCurves(); };
  on('calc', (n, all) => { if (n) $('calc').textContent = n < all ? `計算中 ${n}/${all}` : ''; else $('charts').classList.add('busy'); });
  on('curve', () => { $('charts').classList.remove('busy'); paintCurves(); }); on('refresh', paintCurves); on('pull', paintCurves); on('unit', paintCurves);
  on('frame', s => { if (S.view === 'curve') for (const [id, y] of [['chT', s.tq], ['chP', s.kw]]) { const g = geo[id]; if (g) { g.now.setAttribute('cx', g.X(Math.min(s.rpm, g.xm))); g.now.setAttribute('cy', g.Y(y * g.ku)); } } });
}
