/* Design check: what would break, what is odd, and one-tap cures (rules in sim/checks.js). It may stop the engine and refuse a start. */
import * as DesignCheck from '../sim/checks.js';
import { cutOff, running, startUp } from '../drive.js';
import { adopt, ptr } from '../edit.js';
import { evenOut } from '../sim/layout.js';
import { S, emit, on } from '../state.js';
import { $ } from './dom.js';
import { GROUPS } from './groups.js';
import { nf } from '../util.js';

export default function () {
  const RANGE = { vee: [15, 170, 1], final: [2, 12, .001], mass: [80, 3000, 1] }, LABEL = { vee: ['V 型夾角', '°'], final: ['終傳比', ''], mass: ['車重', 'kg'] };
  for (const [, fs] of GROUPS) for (const [k, n, u, a, b, s, m = 1] of fs) if (!Array.isArray(u)) { RANGE[k] = [a / m, b / m, s / m]; LABEL[k] = [n, u.split(/[ ，]/)[0]]; }
  const ICON = { 2: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z"/><path d="M8 8l8 8M16 8l-8 8"/></svg>', 1: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5L23 21.5H1z"/><path d="M12 9v6M12 17.2v2"/></svg>', 0: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.5 3.5L17 9"/></svg>' };
  let design = { list: [], m: null }, designPts = null, allowed = '', stopped = false, tFix = 0, tHalt = 0, offers = [];
  const breaks = () => design.list.filter(q => q.lv === 2).map(q => q.id).join();   // the user's "start anyway" holds until this list changes
  function inspect(pts) {
    designPts = pts || null; design = DesignCheck.check(S.cfg, designPts); const l = design.list, top = l[0]; if (!breaks()) { allowed = ''; stopped = false; }
    $('chk').className = 'lv' + (top ? top.lv : 0); $('chk').innerHTML = `${ICON[top ? top.lv : 0]}<span>${top ? top.title : '設計檢查沒有發現問題'}</span>${l.length > 1 ? `<small>共 ${l.length} 項</small>` : ''}`;
    $('cfgOpen').dataset.lv = top ? top.lv : 0; $('cfgOpen').setAttribute('aria-label', top ? `設定，設計檢查有 ${l.length} 項問題` : '設定');
    for (const e of $('cfgBody').querySelectorAll('[data-lv]')) { delete e.dataset.lv; e.querySelector('.why')?.remove(); }
    for (const q of l) for (const k of q.f) { const e = ($('f-' + k) || $(k))?.closest('.fld,.gr,.row'); if (!e || e.dataset.lv) continue; e.dataset.lv = q.lv; if (!e.matches('.gr')) e.insertAdjacentHTML('beforeend', `<p class="why">${q.title}</p>`); }
    clearTimeout(tFix); tFix = setTimeout(paintIssues, 120); clearTimeout(tHalt); tHalt = setTimeout(halt, 500);
  }
  /* a running engine is switched off once the finger has left a setting that would destroy it */
  function halt() { if (ptr) { tHalt = setTimeout(halt, 200); return; } if (!breaks() || allowed === breaks() || !running()) return; stopped = true; cutOff(); paintIssues(); }
  on('maystart', () => { if (!breaks() || allowed === breaks()) return true; stopped = true; emit('opencfg', 'check'); paintIssues(); return false; });
  $('chk').onclick = () => emit('opencfg', 'check');
  function paintIssues() {
    const l = design.list, m = design.m, red = !!breaks() && allowed !== breaks(); offers = [];
    $('gate').hidden = !l.length; $('gate').innerHTML = red ? `<p>${stopped ? '引擎已停下。' : ''}紅色項目會讓真的引擎損壞，建議先修正再發動。</p><button type="button" class="primary" data-a="all">${stopped ? '修正並發動' : '全部修正'}</button><button type="button" data-a="go">照樣發動</button>` : l.length ? '<button type="button" data-a="all">全部修正</button>' : '';
    $('issues').innerHTML = l.map(q => { const c = q.act ? [] : DesignCheck.cures(S.cfg, designPts, q, RANGE).slice(0, 3);
      const b = q.act ? [[q.act === 'gears' ? '重新排列齒比' : '改成均勻點火', () => q.act === 'gears' ? DesignCheck.gears(S.cfg) : evenOut(S.cfg)]] : c.map(o => [`${LABEL[o.k][0]} ${+o.from.toFixed(2)} → ${+o.to.toFixed(2)}${LABEL[o.k][1] === '°' ? '°' : LABEL[o.k][1] ? ' ' + LABEL[o.k][1] : ''}`, () => o.cfg]);
      return `<div class="iss lv${q.lv}">${ICON[q.lv]}<div><b>${q.title}</b><p>${q.why}</p>${b.length ? `<div class="fix">${b.map(([t, f]) => `<button type="button" data-i="${offers.push(f) - 1}">${t}</button>`).join('')}</div>` : ''}</div></div>`; }).join('') || `<p class="fine">${ICON[0]} 沒有發現問題。</p>`;
    const R = (t, v, d, u, lim, bad) => `<tr class="${bad ? 'off' : ''}"><td>${t}</td><td>${nf(v, d)}${u}</td><td>${lim}</td></tr>`;
    $('nums').innerHTML = '<thead><tr><th>項目</th><th>現在</th><th>建議</th></tr></thead><tbody>' + (S.cfg.rotors ? [R('菱封滑動速度', m.seal, 1, ' m/s', '50 以下', m.seal > 50), R('轉子離心加速度', m.load * 1e3 / 9.81, 0, ' G', '1,630 以下', m.load > 16), R('生成半徑與偏心量比', m.K, 1, '', '6 到 9.2', m.K < 6 || m.K > 9.2), R('等效壓縮比', m.ecr, 1, '', `${nf(m.ecrMax, 1)} 以下`, m.ecr > m.ecrMax), R('進排氣口重疊角', m.ov, 0, '°', '75 以下', m.ov > 75)] : [R('進氣門與活塞間隙', m.gi, 1, ' mm', '1 以上', m.gi < .8), R('排氣門與活塞間隙', m.ge, 1, ' mm', '1 以上', m.ge < .8), R('平均活塞速度', m.sp, 1, ' m/s', '27 以下', m.sp > 27), R('活塞加速度', m.acc / 9.81, 0, ' G', '9,400 以下', m.acc > 92e3), R('氣門彈簧負擔', m.spring * 100, 0, '%', '100 以下', m.spring > 1), R('等效壓縮比', m.ecr, 1, '', `${nf(m.ecrMax, 1)} 以下`, m.ecr > m.ecrMax), R('連桿與行程比', m.ratio, 2, '', '1.5 以上', m.ratio < 1.47), R('氣門重疊角', m.overlap, 0, '°', '85 以下', m.overlap > 85)]).join('') + '</tbody>';
  }
  $('issues').onclick = e => { const b = e.target.closest('[data-i]'); if (b) adopt(offers[+b.dataset.i]()); };
  $('gate').onclick = e => { const a = e.target.dataset.a; if (!a) return; if (a === 'go') { allowed = breaks(); stopped = false; paintIssues(); startUp(); return; } const again = stopped; adopt(DesignCheck.repair(S.cfg, designPts, RANGE, S.preset.cfg, evenOut)); if (again && !breaks()) setTimeout(startUp, 80); };
  on('cfg', () => inspect()); on('curve', () => inspect(S.curve));
}
