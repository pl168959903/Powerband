/* The settings: opening and closing them, the fields of the engine and of the sound. */
import { send, setOut } from '../audio/host.js';
import { changed, save, touched } from '../edit.js';
import { Core } from '../sim/core.js';
import { S, emit, on } from '../state.js';
import { $, enter, field, leave, painters, tabs } from './dom.js';
import { GROUPS, SND } from './groups.js';
import { show } from './sheets.js';
import { wideMq } from '../util.js';

/* some settings only make sense for pistons, others only for a rotary engine */
const PISTON = new Set('bore stroke rod valves inDur exDur inC exC lift xpipe'.split(' ')), ROTARY = new Set('rr ecc wid io ic eo ec portI portE'.split(' ')), SAY = { vvt: ['高角度凸輪切換', '輔助進氣口開啟'], flow: ['汽缸頭流量', '氣口流量'] };
export default function () {
  const paintFields = () => {
    const r = S.cfg.rotors ? 1 : 0, sides = Math.max(...Core.groups(S.cfg)) > 0; for (const e of $('groups').querySelectorAll('.fld')) { e.hidden = (r ? PISTON : ROTARY).has(e.dataset.k) || e.dataset.k === 'join' && (r || S.cfg.cyl.length !== 4 || sides) || e.dataset.k === 'xpipe' && !sides; if (SAY[e.dataset.k]) e.querySelector('label').firstChild.data = SAY[e.dataset.k][r]; }
    $('pisNote').hidden = !!r; $('groups').children[0].firstChild.textContent = r ? '轉子' : '缸體'; $('groups').children[1].firstChild.textContent = r ? '氣口' : '氣門與凸輪'; $('cfgTabs').firstChild.textContent = r ? '轉子' : '曲軸';
    painters.forEach(p => p());
  };
  for (const [t, fs] of GROUPS) { const g = document.createElement('details'); g.name = 'spec'; g.innerHTML = `<summary>${t}</summary>`; g.open = t === '缸體'; $('groups').append(g);
    for (const [k, n, u, a, b, s, m] of fs) field(g, Array.isArray(u) ? { k, t: n, opts: u } : { k, t: n, u, a, b, s, m }, () => S.cfg, () => changed()); }
  field($('soundGroups'), { k: 'spk', t: '喇叭', opts: [['1', '手機喇叭'], ['0', '耳機、音響']] }, () => ({ get spk() { return +S.spk; }, set spk(v) { S.spk = !!+v; } }), () => { setOut(); touched(); });
  field($('soundGroups'), { k: 'dyn', t: '各車音量', opts: [['1', '有差別'], ['0', '一樣大']] }, () => ({ get dyn() { return S.mix.dyn; }, set dyn(v) { S.mix.dyn = +v; } }), () => { send({ ctl: { dyn: S.mix.dyn } }); touched(); });
  field($('soundGroups'), { k: 'bov', t: '洩氣閥', opts: [['1', '外洩'], ['0', '原廠回流'], ['2', '沒有裝']] }, () => ({ get bov() { return S.mix.bov; }, set bov(v) { S.mix.bov = +v; } }), () => { send({ ctl: { bov: S.mix.bov } }); touched(); });
  const turboRows = [$('soundGroups').lastChild];
  for (const [k, n, u, a, b, s, m] of SND) field($('soundGroups'), { k, t: n, u, a, b, s, m }, () => S.mix, f => { send({ ctl: { [f.k]: S.mix[f.k] } }); touched(); });
  tabs('cfgTabs', [['crank', '曲軸'], ['spec', '規格'], ['car', '車身'], ['check', '檢查'], ['sound', '聲音'], ['misc', '說明']], $('cfgBody'), 'crank');
  function openCfg(on) { if ($('cfg').hidden === !on) return; $('cfg').hidden = !on; $('cfgOpen').setAttribute('aria-expanded', on); if (on) { show(); enter(); if (!wideMq.matches) $('cfgClose').focus(); } else { leave(); $('cfgOpen').focus(); } }
  $('cfgOpen').onclick = () => openCfg($('cfg').hidden); $('cfgClose').onclick = () => openCfg(false);
  on('opencfg', tab => { openCfg(tab !== false); if (tab) $('cfgTabs').querySelector(`[data-v=${tab}]`).click(); });
  on('back', () => { if ($('picker').open) $('picker').close(); else openCfg(false); });
  $('unit').onchange = e => { S.unit = e.target.value; emit('unit'); save(); };
  $('gfx').onchange = e => { S.gfx = e.target.value; emit('gfx'); save(); };
  on('cfg', o => { turboRows.forEach(e => e.hidden = !(S.cfg.boost > 0) || !!S.cfg.blower); const t = $('f-vTur'); if (t) t.closest('.fld').hidden = !(S.cfg.boost > 0); if (o.all) paintFields(); });
  on('boot', () => { $('unit').value = S.unit; $('gfx').value = S.gfx; });
}
