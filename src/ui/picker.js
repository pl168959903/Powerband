/* Choosing a vehicle. */
import { loadCar } from '../edit.js';
import { S, on } from '../state.js';
import { $, enter, leave, seg } from './frame/dom.js';
import { show } from './frame/menus.js';
import { drawAll, outlines } from './outline.js';
import { find } from './find.js';
import { nf } from '../util.js';

export default function () {
  let kindTab = 'car', brandTab = '';
  const paintKind = seg('kindSeg', [['moto', '機車'], ['bike', '重機'], ['car', '汽車']], () => kindTab, v => { kindTab = v; brandTab = ''; paintList(); });
  const FROM = { 台灣: 'KYMCO SYM', 印度: 'Royal', 美國: 'Harley-Davidson Indian Chevrolet Ford', 歐洲: 'BMW Ducati KTM Triumph Aprilia MV Moto Vespa Audi VW Porsche Ferrari Lamborghini' }, home = p => Object.keys(FROM).find(k => FROM[k].split(' ').includes(p.name.split(' ')[0])) || '日本';
  const brand = p => p.brand, draw = outlines($('pickList'));
  const card = p => `<button type="button" data-id="${p.id}" aria-pressed="${p.id === S.preset.id}"><canvas data-id="${p.id}" aria-hidden="true"></canvas><b>${p.name}</b><span>${p.ref[0]} PS</span><small>${p.eng}</small><small>${p.ref[2]} N·m，${nf(p.cfg.mass)} kg</small></button>`;
  /* what is typed looks through all vehicles; otherwise by country, weakest first, one make at a time if wanted */
  function paintList() {
    const text = $('pickFind').value.trim(); $('kindSeg').hidden = !!text;
    if (text) { const l = find(S.cars, text); $('brandBar').hidden = true; $('pickList').innerHTML = `<h3 aria-live="polite"></h3>` + l.map(card).join(''); $('pickList').firstChild.textContent = l.length ? `找到 ${l.length} 台` : `找不到「${text}」，換個字試試`; $('pickList').scrollTop = 0; return draw(); }
    const kin = S.cars.filter(p => p.kind === kindTab), all = kin.filter(p => !brandTab || brand(p) === brandTab).sort((a, b) => a.ref[0] - b.ref[0]), n = {}; for (const p of kin) n[brand(p)] = (n[brand(p)] || 0) + 1;
    const bar = $('brandBar'); bar.hidden = kin.length < 15; bar.innerHTML = [['', '全部', kin.length], ...Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b)).map(b => [b, b, n[b]])].map(([v, t, k]) => `<button type="button" data-b="${v}" aria-pressed="${v === brandTab}">${t}<small>${k}</small></button>`).join(''); bar.querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
    $('pickList').innerHTML = ['台灣', '日本', '歐洲', '美國', '印度'].map(g => { const l = all.filter(p => home(p) === g); return l.length ? `<h3>${g}</h3>` + l.map(card).join('') : ''; }).join(''); $('pickList').scrollTop = 0; $('pickList').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'center' }); draw();
  }
  $('brandBar').onclick = e => { const b = e.target.closest('[data-b]'); if (b) { brandTab = b.dataset.b; paintList(); } };
  $('pickFind').oninput = paintList; $('pickFind').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('pickFind').blur(); } };
  on('stock', l => { l.push({ id: 'list', name: '畫選車清單', late: true, run: tell => drawAll(S.cars.map(p => p.id), n => tell(n / S.cars.length, `${n}／${S.cars.length} 台`)) }); });
  on('back', () => { if ($('picker').open) $('picker').close(); });
  $('car').onclick = () => { show(); brandTab = $('pickFind').value = ''; kindTab = S.preset.kind; paintList(); $('picker').showModal(); paintKind(); paintList(); enter(); };
  $('pickClose').onclick = () => $('picker').close(); $('picker').addEventListener('close', leave); $('picker').addEventListener('click', e => { if (e.target === $('picker')) $('picker').close(); });
  $('pickList').onclick = e => { const b = e.target.closest('[data-id]'); if (!b) return; loadCar(b.dataset.id); $('picker').close(); };
}
