/* The vehicle around the engine: gear ratios, tyres, weight. */
import { shift } from '../drive.js';
import { changed } from '../edit.js';
import { S, on } from '../state.js';
import { $, field } from './dom.js';
import { clamp, nf } from '../util.js';

export default function () {
  for (const [k, n, u, a, b, s, m] of [['final', '終傳比', '', 2, 12, .001], ['tyre', '輪胎直徑', 'mm', 400, 800, 1, 2000], ['mass', '車重', 'kg', 80, 3000, 1], ['cda', '風阻面積 CdA', 'm²', .2, 1.2, .01]]) field($('carRows'), { k, t: n, u, a, b, s, m }, () => S.cfg, () => changed());
  function paintGearRows() {
    const box = $('gearRows'), n = S.cfg.gears.length, kmh = q => S.cfg.redline / 9.5493 / (q * S.cfg.final) * S.cfg.tyre * 3.6, act = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : 0;
    if (S.cfg.cvt) {
      const F = [['最大變速比', S.cfg.gears[0], v => S.cfg.gears[0] = v, .01, 1, 5], ['最小變速比', S.cfg.cvt[0], v => S.cfg.cvt[0] = v, .01, .4, 1.5], ['全油門維持轉速', S.cfg.cvt[1], v => S.cfg.cvt[1] = v, 100, 3000, S.cfg.redline]];
      box.innerHTML = `<p class="note">無段變速：比值會自己滑動，讓引擎待在有力的轉速。</p>` + F.map(([t, v, , s, a, b], i) => `<div class="fld"><label for="cv${i}">${t}</label><input type="number" id="cv${i}" step="${s}" min="${a}" max="${b}" value="${v}"></div>`).join(''); F.forEach(([, v, f, , a, b], i) => $('cv' + i).onchange = e => { f(clamp(+e.target.value || v, a, b)); changed(); });
    } else {
      const top = kmh(S.cfg.gears[n - 1]); box.innerHTML = `<div class="field"><span>檔位數</span><div class="step"><button type="button" id="gM" aria-label="減少檔位">−</button><output>${n}</output><button type="button" id="gP" aria-label="增加檔位">+</button></div></div>` + S.cfg.gears.map((r, i) => `<div class="gr"><b>${i + 1}</b><input type="number" id="gear${i}" step="0.001" min="0.4" max="6" value="${r}" aria-label="${i + 1} 檔齒比"><div><i style="width:${kmh(r) / top * 100}%"></i></div><span>${nf(kmh(r))} km/h</span></div>`).join('') + '<p class="note">右側是各檔拉到斷油時的車速，沒有計入風阻。</p>';
      $('gM').disabled = n <= 3; $('gP').disabled = n >= 8; $('gM').onclick = () => { S.cfg.gears.pop(); if (S.ctl.gear > n - 1) shift(n - 1); changed({ all: 1 }); }; $('gP').onclick = () => { S.cfg.gears.push(+(S.cfg.gears[n - 1] * .84).toFixed(3)); changed({ all: 1 }); };
      S.cfg.gears.forEach((_, i) => $('gear' + i).onchange = e => { S.cfg.gears[i] = clamp(+e.target.value || S.cfg.gears[i], .4, 6); changed(); });
    }
    if (act && $(act)) $(act).focus();
  }
  on('cfg', paintGearRows);
}
