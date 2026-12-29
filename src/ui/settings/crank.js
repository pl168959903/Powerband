/* The crank editor: layout, number of cylinders, crank pins and firing order. A part of the settings, see sections.js. */
import { changed } from '../../edit.js';
import { Core } from '../../sim/core.js';
import { balance, crossPlane, evenCyl, n360, setVee, sharedPins } from '../../sim/layout.js';
import { S, litres, on } from '../../state.js';
import { $, fillRange, seg } from '../frame/dom.js';
import { clamp, nf } from '../../util.js';

const html = `
  <div class="row" id="layRow"><span id="layLbl">排列</span><div class="seg" id="laySeg" role="group" aria-labelledby="layLbl"></div></div>
  <div class="row"><span id="cylLbl">汽缸數</span><div class="step"><button type="button" id="cylM">−</button><output id="cylN"></output><button type="button" id="cylP">+</button></div></div>
  <div class="row" id="veeRow"><label for="vee">V 型夾角</label><input type="range" id="vee" min="15" max="170" step="1"><output id="veeOut"></output></div>
  <svg id="star" viewBox="-150 -150 300 300" role="img" aria-label="曲柄銷位置，從引擎前方看"></svg>
  <p class="note" id="starNote"></p>
  <div class="fix" id="quick"></div>
  <h4 id="fireTitle"></h4>
  <div class="strip" id="strip"></div>
  <div class="ticks" id="ticks"></div>
  <div id="pinBox"><h4>逐缸角度</h4><div class="pins" id="pins"></div></div>
  <div id="balBox"><h4>殘餘震動</h4><div class="bal" id="bal"></div></div>`;
const now = c => c.rotors ? `${c.rotors} 轉子` : c.cyl.length === 1 ? '單缸' : c.layout === 'I' ? `直列 ${c.cyl.length} 缸` : c.layout === 'H' ? `水平對臥 ${c.cyl.length} 缸` : `V${c.cyl.length}，夾角 ${c.vee}°`;
function start() {
  const side = c => S.cfg.layout === 'I' ? '' : c.b ? '右' : '左';
  function setLayout(l) { let n = S.cfg.cyl.length; if (l !== 'I' && n % 2) n = Math.min(12, n + 1); if (l === S.cfg.layout) return; S.cfg.layout = l; S.cfg.vee = l === 'H' ? 180 : l === 'V' ? (n === 6 || n === 12 ? 60 : n === 10 ? 72 : 90) : 0; S.cfg.cyl = evenCyl(S.cfg, n); changed({ all: 1 }); }
  function setRotors(n) { n = clamp(n, 1, 4); if (n === S.cfg.rotors) return; S.cfg.inertia = +(S.cfg.inertia * (n + 1.5) / (S.cfg.rotors + 1.5)).toFixed(3); S.cfg.rotors = n; S.cfg.cyl = Core.chambers(n); changed({ all: 1 }); }
  function setN(n) { if (S.cfg.rotors) return setRotors(n); const st = S.cfg.layout === 'I' ? 1 : 2; n = clamp(n, st, 12); if (n === S.cfg.cyl.length) return; S.cfg.inertia = +Math.max(S.cfg.inertia * (n + 2) / (S.cfg.cyl.length + 2), .22 * litres() / S.cfg.cyl.length * (1 + .12 * n)).toFixed(3); if (n < 3) S.cfg.idle = Math.max(S.cfg.idle, 1100); S.cfg.cyl = evenCyl(S.cfg, n); changed({ all: 1 }); }
  const paintLay = seg('laySeg', [['I', '直列'], ['V', 'V 型'], ['H', '水平對臥']], () => S.cfg.layout, setLayout);
  { const by = d => () => S.cfg.rotors ? setN(S.cfg.rotors + d) : setN(S.cfg.cyl.length + d * (S.cfg.layout === 'I' ? 1 : 2)); $('cylM').onclick = by(-1); $('cylP').onclick = by(1); }
  $('vee').oninput = e => { setVee(S.cfg, +e.target.value); changed(); };
  /* the rotor housing seen from the front, with every rotor where it stands when chamber 1 fires */
  function paintRotors() {
    const n = S.cfg.rotors, D = Math.PI / 180, q = 128 / (S.cfg.rr + S.cfg.ecc), R = S.cfg.rr * q, e = S.cfg.ecc * q, at = (a, r) => [Math.sin(a * D) * r, -Math.cos(a * D) * r], P = l => 'M' + l.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L') + 'Z', ring = [];
    for (let t = 0; t < 360; t += 4) { const a = at(t, R), b = at(3 * t, e); ring.push([a[0] + b[0], a[1] + b[1]]); }
    let s = `<path d="${P(ring)}" fill="var(--p2)" stroke="var(--mut)" stroke-width="5"/>`; const ph = Core.PHASE[n - 1], ink = ['var(--ink)', 'var(--s2)', 'var(--s1)', 'var(--mut)'];
    for (let j = n - 1; j >= 0; j--) { const th = 90 + ph[j], c = at(th, e), L = []; for (let f = 0; f < 3; f++) for (let i = 0; i < 12; i++) { const u = i / 12, a = th / 3 + 120 * f + 120 * u, p = at(a, Core.flank(R, e, 120 * u - 60)); L.push([c[0] + p[0], c[1] + p[1]]); } s += `<path d="${P(L)}" fill="${ink[j]}" fill-opacity="${j ? 0 : .16}" stroke="${ink[j]}" stroke-width="2.5"/>`; }
    s += '<circle r="7" fill="var(--mut)"/>'; for (let j = n - 1; j >= 0; j--) { const c = at(90 + ph[j], n > 1 ? 40 : e); s += `<circle cx="${c[0]}" cy="${c[1]}" r="13" fill="${ink[j]}" stroke="var(--bg)" stroke-width="2"/><text x="${c[0]}" y="${c[1] + 6}" text-anchor="middle" style="font-size:16px;font-weight:700;fill:#000">${j + 1}</text>`; }
    $('star').innerHTML = s;
    const fire = Core.fireAngles(S.cfg).map((f, i) => [f * 1.5, i]).sort((a, b) => a[0] - b[0]), gap = 1080 / fire.length;
    $('fireTitle').textContent = `每 ${nf(gap)}° 點火一次，間隔均勻`; $('strip').innerHTML = fire.map(([, i]) => `<div class="${(i / 3 | 0) === 1 ? 'r' : ''}" style="flex:1 1 0"><b>${i + 1}</b><small>${gap > 80 ? nf(gap) + '°' : ''}</small></div>`).join('') + '<i id="head"></i>';
    $('starNote').textContent = '每個轉子有三個工作面，編號 1 到 3 在轉子 1，4 到 6 在轉子 2，以此類推。偏心軸轉三圈，每一面各點火一次。';
  }
  function paintCrank() {
    const r = !!S.cfg.rotors; $('layRow').hidden = $('quick').hidden = $('pinBox').hidden = $('balBox').hidden = r; $('cylLbl').textContent = r ? '轉子數' : '汽缸數'; $('ticks').innerHTML = [0, 1, 2, 3, 4].map(i => `<span>${i * (r ? 270 : 180)}°</span>`).join('');
    $('cylM').setAttribute('aria-label', r ? '減少轉子' : '減少汽缸'); $('cylP').setAttribute('aria-label', r ? '增加轉子' : '增加汽缸');
    if (r) { $('veeRow').hidden = true; $('cylN').textContent = S.cfg.rotors; $('cylM').disabled = S.cfg.rotors <= 1; $('cylP').disabled = S.cfg.rotors >= 4; return paintRotors(); }
    $('starNote').textContent = '拖動編號改曲柄銷角度，每格 15°。';
    const n = S.cfg.cyl.length, vee = S.cfg.layout !== 'I', D = Math.PI / 180; paintLay(); $('cylN').textContent = n; $('cylM').disabled = n <= (vee ? 2 : 1); $('cylP').disabled = n >= 12; $('veeRow').hidden = S.cfg.layout !== 'V'; $('vee').value = S.cfg.vee; $('veeOut').textContent = S.cfg.vee + '°'; fillRange($('vee'));
    let s = '<circle r="142" fill="var(--p2)" stroke="var(--line)"/>'; for (let a = 0; a < 360; a += 15) { const x = Math.sin(a * D), y = -Math.cos(a * D), M = a % 90 === 0; s += `<path d="M${x * 142} ${y * 142}L${x * (M ? 128 : 135)} ${y * (M ? 128 : 135)}" stroke="var(--mut)" stroke-width="${M ? 2 : 1}"/>`; if (M) s += `<text x="${x * 113}" y="${y * 113 + 5}" text-anchor="middle">${a}°</text>`; }
    const used = {}; S.cfg.cyl.forEach((c, i) => { const q = Math.round(c.pin), h = used[q] = (used[q] || 0) + 1, x = Math.sin(c.pin * D), y = -Math.cos(c.pin * D), row = Math.floor((h - 1) / 3), R = 82 - (h - 1) % 3 * 26, tw = row * (row % 2 ? 1 : -1) * 20 * D, fx = Math.sin(c.pin * D + tw), fy = -Math.cos(c.pin * D + tw); if (h === 1) s += `<path d="M0 0L${x * 72} ${y * 72}" stroke="var(--mut)" stroke-width="15" stroke-linecap="round"/>`; used['r' + i] = [fx * R, fy * R]; });
    s += '<circle r="24" fill="var(--mut)"/><circle r="9" fill="var(--p2)"/>';
    S.cfg.cyl.forEach((c, i) => { const [x, y] = used['r' + i]; s += `<g class="pin" data-i="${i}" transform="translate(${x} ${y})"><circle r="20" fill="transparent"/><circle r="14" fill="var(--${c.b && vee ? 's2' : 'ink'})" stroke="var(--bg)" stroke-width="2"/><text y="6" text-anchor="middle" style="font-size:16px;font-weight:700;fill:#000">${i + 1}</text></g>`; }); $('star').innerHTML = s;
    const fire = Core.fireAngles(S.cfg), ord = fire.map((f, i) => [f % 720, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), gaps = ord.map(([f], j) => j < n - 1 ? ord[j + 1][0] - f : 720 - f + ord[0][0]); const even = gaps.every(g => Math.abs(g - 720 / n) < .6);
    $('fireTitle').textContent = `點火順序 ${ord.map(o => o[1] + 1).join('-')}，${even ? `每 ${nf(720 / n)}° 一次，間隔均勻` : `間隔 ${gaps.map(g => nf(g)).join('、')}°`}`;
    let off = ord[0][0], h = off > .5 ? `<div style="flex:0 0 ${off / 7.2}%;background:none"></div>` : ''; ord.forEach(([f, i], j) => { const g = j < n - 1 ? gaps[j] : 720 - f; h += `<div class="${S.cfg.cyl[i].b && vee ? 'r' : ''}" style="flex:${Math.max(g, 1)} 1 0"><b>${i + 1}</b><small>${g > 40 ? nf(gaps[j]) + '°' : ''}</small></div>`; }); $('strip').innerHTML = h + '<i id="head"></i>';
    $('pins').innerHTML = S.cfg.cyl.map((c, i) => `<div><b>${i + 1} <small>${side(c)}</small></b><input type="number" id="pin${i}" min="0" max="359" step="1" value="${+c.pin.toFixed(1)}" aria-label="第 ${i + 1} 缸曲柄銷角度"><small>點火 ${nf(fire[i])}°</small><button type="button" data-k="${i}" aria-label="第 ${i + 1} 缸點火相位差一圈">差一圈</button></div>`).join('');
    const b = balance(S.cfg); $('bal').innerHTML = [['一次慣性力', b[0]], ['二次慣性力', b[1]], ['一次搖擺力矩', b[2]]].map(([t, v]) => `<div>${t}<em><span style="width:${Math.min(100, v / 4 * 100)}%"></span></em><b>${nf(v * 100)}%</b></div>`).join('') + '<p class="note" style="margin:0">單缸活塞的一次慣性力為 100%，未計入曲軸配重與平衡軸。</p>';
    const q = [['even', '均勻點火'], ...(vee ? [['share', '左右共用曲柄銷']] : []), ...((S.cfg.layout === 'I' && n === 4) || (S.cfg.layout === 'V' && n === 8) ? [['cross', '十字曲軸']] : []), ...(n > 1 ? [['bang', '全缸同爆']] : [])]; $('quick').innerHTML = q.map(([k, t]) => `<button type="button" data-q="${k}">${t}</button>`).join('');
  }
  $('quick').onclick = e => { const k = e.target.dataset.q; if (!k) return; if (k === 'even') S.cfg.cyl = evenCyl(S.cfg, S.cfg.cyl.length); else if (k === 'share') sharedPins(S.cfg); else if (k === 'cross') crossPlane(S.cfg); else S.cfg.cyl.forEach(c => { c.pin = n360(c.bank); c.k = 0; }); changed(); };
  $('pins').onclick = e => { const k = e.target.dataset.k; if (k === undefined) return; S.cfg.cyl[k].k ^= 1; changed(); $('pins').querySelector(`[data-k="${k}"]`).focus(); };
  $('pins').onchange = e => { const i = +e.target.id.slice(3); if (isFinite(e.target.value) && e.target.value !== '') { S.cfg.cyl[i].pin = ((+e.target.value % 360) + 360) % 360; } changed(); };
  { const st = $('star'); let d = null; const ang = e => { const r = st.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180 / Math.PI; };
    st.addEventListener('pointerdown', e => { const g = e.target.closest('.pin'); if (!g) return; d = +g.dataset.i; st.setPointerCapture(e.pointerId); });
    st.addEventListener('pointermove', e => { if (d === null) return; const q = e.shiftKey ? 1 : 15, a = n360(Math.round(ang(e) / q) * q); if (a !== S.cfg.cyl[d].pin) { S.cfg.cyl[d].pin = a; changed(); } }); for (const t of ['pointerup', 'pointercancel']) st.addEventListener(t, () => d = null); }
  on('cfg', paintCrank); on('frame', () => { const h = $('head'); if (h) { h.hidden = S.whirl; h.style.left = S.visPhi / 7.2 + '%'; } });
}
export default { html, now, start };
