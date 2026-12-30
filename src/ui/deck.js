/* The instruments and the controls of the driver, the same on every page: name, rev bar, gear, pedals, buttons and keys. */
import { ensureRunning, floor, ignition, latch, pressBrk, pressThr, running, setAuto, setBrk, step, thrUp, waiting } from '../drive.js';
import { reset, save, undo, untouched } from '../edit.js';
import { S, emit, layName, litres, on, same } from '../state.js';
import { $ } from './frame/dom.js';
import { field } from './frame/tools.js';
import { clamp, nf } from '../util.js';

/* what can be set about driving: the menu of the gear button */
const DRIVE = {
  id: 'drive', name: '駕駛', settings: [
    { id: 'auto', name: '換檔', kind: 'pick', options: [[0, '手排'], [1, '自排']], when: () => !S.cfg.cvt, get: () => S.auto, set: v => { setAuto(v); save(); } },
    { id: 'latch', name: '放開油門', kind: 'pick', options: [[0, '回彈'], [1, '定住']], get: () => +S.latch, set: v => { latch(v); save(); } }
  ]
};

export default function () {
  function paintSpec() { const s = same(); $('carName').textContent = S.preset.name; $('carEng').textContent = s ? S.preset.eng : `已修改：${layName()}，${nf(litres() * 1000)} cc`; $('reset').disabled = untouched(); }
  let revMax = 8000;
  function paintRev() {
    const svg = $('revTicks'), W = svg.clientWidth; if (!W) return; const { redline } = S.cfg, each = redline > 12000 ? 2000 : 1000; revMax = Math.ceil(redline * 1.04 / 500) * 500; $('revFill').parentElement.style.setProperty('--limit', redline / revMax * 100 + '%');
    const s = ['', '']; for (let r = each; r < revMax; r += each) s[+(r >= redline)] += `M${(r / revMax * W).toFixed(1)} 0V9`; svg.innerHTML = `<path d="${s[0]}"/><path class="red" d="${s[1]}"/>`;
  }
  /* + and − work with an automatic too: it keeps that gear for a while. The gear stands beside the engine speed */
  const selfShifting = () => !!S.cfg.cvt || !!S.auto;
  function paintGear() {
    const g = S.ctl.gear, self = selfShifting(); $('gearOut').textContent = !g ? 'N' : S.cfg.cvt ? 'D' : self ? 'D' + g : g; $('gearMode').textContent = S.cfg.cvt ? '無段' : self ? '自排' : '手排';
    $('up').disabled = g >= S.cfg.gears.length; $('dn').disabled = !g;
  }
  const lines = DRIVE.settings.map(q => { const [e, paint] = field(q, DRIVE); $('p-drive').append(e); return () => { e.hidden = !!q.when && !q.when(); paint(); }; }), paintDrive = () => { for (const f of lines) f(); };
  let shownOn = null; function paintDock() { const on = running(); $('ign').classList.toggle('going', waiting()); if (on === shownOn) return; shownOn = on; $('ign').textContent = on ? '熄火' : '發動'; $('ign').classList.toggle('off', !on); $('thr').classList.toggle('off', !on); }
  $('ign').onclick = ignition;
  let shownThr = -1;
  function paintThr(v) { v = Math.round(v * 100); if (v === shownThr) return; shownThr = v; $('thr').style.setProperty('--v', v / 100); $('thrOut').textContent = v + '%'; }
  /* pedal pads: the higher the finger, the harder the push; three quarters of the way up is already 100 % */
  function pad(id, set, up) {
    const b = $(id); let p = null; const at = e => { const r = b.getBoundingClientRect(); return clamp((r.bottom - e.clientY) / (r.height * .75), .05, 1); };
    b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } p = e.pointerId; set(at(e)); });
    b.addEventListener('pointermove', e => { if (e.pointerId === p) set(at(e)); }); const end = e => { if (e.pointerId !== p) return; p = null; up(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
    b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); set(1); } }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
  }
  /* the throttle does nothing while the engine is off: the button that starts it makes itself noticed */
  pad('thr', v => { if (!running()) { const c = $('ign').classList; if (!c.contains('nudge')) { c.add('nudge'); setTimeout(() => c.remove('nudge'), 700); } } pressThr(v); }, thrUp); pad('brk', pressBrk, () => setBrk(0));
  function tap(id, f) { const b = $(id); b.addEventListener('pointerdown', e => { if (e.button || b.disabled) return; e.preventDefault(); f(); }); b.addEventListener('click', e => { if (e.detail === 0) f(); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
  tap('up', () => step(1)); tap('dn', () => step(-1));
  { const b = $('rev2'); const on = v => { b.classList.toggle('held', v); if (v) ensureRunning(); floor(v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); on(true); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => on(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  $('undo').onclick = undo; $('reset').onclick = reset;
  const typing = e => /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.target.tagName) || $('picker').open;
  addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (k === 'Escape' && !$('cfg').hidden) return emit('opencfg', false); if (k === 'ArrowUp') { e.preventDefault(); if (!e.repeat) floor(true); } else if (k === 'ArrowDown') { e.preventDefault(); if (!e.repeat) setBrk(1); } else if (e.repeat) return; else if (k === 'ArrowRight') step(1); else if (k === 'ArrowLeft') step(-1); else if (/^e$/i.test(k)) ignition(); else if (/^m$/i.test(k)) $('do-sound').click(); });
  addEventListener('keyup', e => { if (e.key === 'ArrowUp') floor(false); if (e.key === 'ArrowDown') setBrk(0); }); addEventListener('blur', () => { floor(false); setBrk(0); });
  on('cfg', () => { paintSpec(); paintGear(); paintRev(); }); on('resize', paintRev); on('gear', paintGear); on('auto', () => { paintDrive(); paintGear(); }); for (const e of ['latch', 'boot']) on(e, () => { paintDrive(); $('thr').classList.toggle('held', S.latch); }); on('cfg', paintDrive); on('dock', paintDock); on('thr', paintThr);
  on('brk', v => $('brk').style.setProperty('--v', v)); on('set', () => $('reset').disabled = untouched()); on('hist', can => $('undo').disabled = !can);
  on('frame', s => {
    const near = s.rpm > S.cfg.redline * .985; $('revFill').style.transform = `translateX(${(clamp(s.rpm / revMax, 0, 1) - 1) * 100}%)`; $('revFill').classList.toggle('red', near);
    $('up').classList.toggle('hint', !selfShifting() && s.gear > 0 && s.gear < S.cfg.gears.length && s.rpm > S.cfg.redline * .93); if (S.ctl.mode === 'sweep') paintThr(s.thr); else if (shownThr !== Math.round(S.ctl.thr * 100)) paintThr(S.ctl.thr);
  });
  on('slow', s => { $('rpm').textContent = nf(Math.round(s.rpm / 10) * 10); $('kmh').textContent = nf(s.v * 3.6); paintDock(); });
}
