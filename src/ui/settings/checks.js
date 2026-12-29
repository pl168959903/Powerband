/* Design check: what would break, what is odd, and one-tap cures (rules in sim/checks.js). It may stop the engine and refuse a start. A part of the settings, see sections.js; what it finds is told by the event issues. */
import * as DesignCheck from '../../sim/checks.js';
import { cutOff, running, startUp } from '../../drive.js';
import { adopt, ptr } from '../../edit.js';
import { evenOut } from '../../sim/layout.js';
import { S, emit, on } from '../../state.js';
import { $, icon } from '../frame/dom.js';
import { CURABLE } from './fields.js';
import { nf } from '../../util.js';

const html = `
  <div id="gate" role="alert" hidden></div>
  <div id="issues"></div>
  <table id="nums"></table>
  <p class="note">間隙、速度和受力是依幾何尺寸算的<span id="pisNote">，活塞頂避讓坑的深度為假設值</span>。建議範圍是一般經驗值，內建的車都在範圍內。模擬本身不會讓引擎壞掉，所以照樣發動也聽得到聲音。</p>`;
let design = { list: [], m: null };
const now = () => { const l = design.list; return l.length ? l[0].title + (l.length > 1 ? ` 等 ${l.length} 項` : '') : '沒有發現問題'; };
function start() {
  const RANGE = Object.fromEntries(CURABLE.filter(q => !q.options).map(q => [q.key, [q.min / q.scale, q.max / q.scale, q.step / q.scale]])), LABEL = Object.fromEntries(CURABLE.map(q => [q.key, [q.name, (q.unit || '').split(/[ ，]/)[0]]])), ICON = [icon('fine'), icon('warn'), icon('bad')];
  const name = k => { const [n] = LABEL[k]; return typeof n === 'function' ? n(S.cfg) : n; };
  let designPts = null, allowed = '', stopped = false, tFix = 0, tHalt = 0, offers = [];
  const breaks = () => design.list.filter(q => q.lv === 2).map(q => q.id).join();   // the user's "start anyway" holds until this list changes
  function inspect(pts) {
    designPts = pts || null; design = DesignCheck.check(S.cfg, designPts); if (!breaks()) { allowed = ''; stopped = false; } emit('issues', design.list);
    clearTimeout(tFix); tFix = setTimeout(paintIssues, 120); clearTimeout(tHalt); tHalt = setTimeout(halt, 500);
  }
  /* a running engine is switched off once the finger has left a setting that would destroy it */
  function halt() { if (ptr) { tHalt = setTimeout(halt, 200); return; } if (!breaks() || allowed === breaks() || !running()) return; stopped = true; cutOff(); paintIssues(); }
  on('maystart', () => { if (!breaks() || allowed === breaks()) return true; stopped = true; emit('opencfg', 'check'); paintIssues(); return false; });
  function paintIssues() {
    const l = design.list, m = design.m, red = !!breaks() && allowed !== breaks(); offers = [];
    $('pisNote').hidden = !!S.cfg.rotors; $('gate').hidden = !l.length; $('gate').innerHTML = red ? `<p>${stopped ? '引擎已停下。' : ''}紅色項目會讓真的引擎損壞，建議先修正再發動。</p><button type="button" class="primary" data-a="all">${stopped ? '修正並發動' : '全部修正'}</button><button type="button" data-a="go">照樣發動</button>` : l.length ? '<button type="button" data-a="all">全部修正</button>' : '';
    $('issues').innerHTML = l.map(q => { const c = q.act ? [] : DesignCheck.cures(S.cfg, designPts, q, RANGE).slice(0, 3);
      const b = q.act ? [[q.act === 'gears' ? '重新排列齒比' : '改成均勻點火', () => q.act === 'gears' ? DesignCheck.gears(S.cfg) : evenOut(S.cfg)]] : c.map(o => [`${name(o.k)} ${+o.from.toFixed(2)} → ${+o.to.toFixed(2)}${LABEL[o.k][1] === '°' ? '°' : LABEL[o.k][1] ? ' ' + LABEL[o.k][1] : ''}`, () => o.cfg]);
      return `<div class="iss lv${q.lv}">${ICON[q.lv]}<div><b>${q.title}</b><p>${q.why}</p>${b.length ? `<div class="fix">${b.map(([t, f]) => `<button type="button" data-i="${offers.push(f) - 1}">${t}</button>`).join('')}</div>` : ''}</div></div>`; }).join('') || `<p class="fine">${ICON[0]} 沒有發現問題。</p>`;
    const R = (t, v, d, u, lim, bad) => `<tr class="${bad ? 'off' : ''}"><td>${t}</td><td>${nf(v, d)}${u}</td><td>${lim}</td></tr>`;
    $('nums').innerHTML = '<thead><tr><th>項目</th><th>現在</th><th>建議</th></tr></thead><tbody>' + (S.cfg.rotors ? [R('菱封滑動速度', m.seal, 1, ' m/s', '50 以下', m.seal > 50), R('轉子離心加速度', m.load * 1e3 / 9.81, 0, ' G', '1,630 以下', m.load > 16), R('生成半徑與偏心量比', m.K, 1, '', '6 到 9.2', m.K < 6 || m.K > 9.2), R('等效壓縮比', m.ecr, 1, '', `${nf(m.ecrMax, 1)} 以下`, m.ecr > m.ecrMax), R('進排氣口重疊角', m.ov, 0, '°', '75 以下', m.ov > 75)] : [R('進氣門與活塞間隙', m.gi, 1, ' mm', '1 以上', m.gi < .8), R('排氣門與活塞間隙', m.ge, 1, ' mm', '1 以上', m.ge < .8), R('平均活塞速度', m.sp, 1, ' m/s', '27 以下', m.sp > 27), R('活塞加速度', m.acc / 9.81, 0, ' G', '9,400 以下', m.acc > 92e3), R('氣門彈簧負擔', m.spring * 100, 0, '%', '100 以下', m.spring > 1), R('等效壓縮比', m.ecr, 1, '', `${nf(m.ecrMax, 1)} 以下`, m.ecr > m.ecrMax), R('連桿與行程比', m.ratio, 2, '', '1.5 以上', m.ratio < 1.47), R('氣門重疊角', m.overlap, 0, '°', '85 以下', m.overlap > 85)]).join('') + '</tbody>';
  }
  $('issues').onclick = e => { const b = e.target.closest('[data-i]'); if (b) adopt(offers[+b.dataset.i]()); };
  $('gate').onclick = e => { const a = e.target.dataset.a; if (!a) return; if (a === 'go') { allowed = breaks(); stopped = false; paintIssues(); startUp(); return; } const again = stopped; adopt(DesignCheck.repair(S.cfg, designPts, RANGE, S.preset.cfg, evenOut)); if (again && !breaks()) setTimeout(startUp, 80); };
  on('cfg', () => inspect()); on('curve', () => inspect(S.curve));
}
export default { html, now, start };
