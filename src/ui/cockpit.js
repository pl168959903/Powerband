/* The instruments and the controls: name, rev bar, gear, pedals, buttons and keys. */
import { setCtl, setMute } from '../audio/host.js';
import { ensureRunning, floor, ignition, latch, neutral, pressBrk, pressThr, running, setBrk, step, thrUp } from '../drive.js';
import { reset, save, undo, untouched } from '../edit.js';
import { S, emit, layName, litres, on, same } from '../state.js';
import { $, seg } from './dom.js';
import { clamp, nf } from '../util.js';

export default function () {
  function paintSpec() { const s = same(); $('carName').textContent = S.preset.name; $('carEng').textContent = s ? S.preset.eng : `已修改：${layName()}，${nf(litres() * 1000)} cc`; $('reset').disabled = untouched(); }
  let revMax = 8000;
  function paintRev() {
    const svg = $('revTicks'), W = svg.clientWidth, H = svg.clientHeight; if (!W) return; const fine = S.cfg.redline > 9500 ? 1000 : 500, big = S.cfg.redline > 9500 || W < 460 ? 2000 : 1000; revMax = Math.ceil(S.cfg.redline * 1.04 / 500) * 500;
    const X = r => r / revMax * W, bar = $('revFill').clientHeight; let s = `<rect x="${X(S.cfg.redline)}" width="${W}" height="${bar}" fill="#a11f24"/><path d="M0 ${bar - .5}H${W}" stroke="var(--line)"/>`;
    for (let r = fine; r < revMax; r += fine) s += `<path d="M${X(r)} 0V${bar}" stroke="#000" stroke-width="${r % big ? 1 : 3}"/><path d="M${X(r)} ${bar}v${r % big ? 0 : 4}" stroke="var(--mut)"/>`;
    for (let r = 0; r < revMax; r += big) s += `<text x="${clamp(X(r), 5, W - 8)}" y="${H - 2}" text-anchor="middle" style="${r >= S.cfg.redline ? 'fill:#ff6b66' : ''}">${r / 1000}</text>`;
    svg.innerHTML = s;
  }
  const gearText = () => !S.ctl.gear ? 'N' : S.cfg.cvt ? 'D' : S.ctl.gear;
  function paintGear() { $('gearOut').textContent = gearText(); $('up').disabled = S.ctl.gear >= S.cfg.gears.length; $('dn').disabled = !S.ctl.gear; $('neutral').disabled = !S.ctl.gear; }
  const paintAuto = seg('autoSeg', [[0, '手排'], [1, '自排']], () => S.ctl.auto, v => { setCtl({ auto: +v }); save(); });
  const paintDock = () => { const on = running(); $('ign').textContent = on ? '熄火' : '發動'; $('ign').classList.toggle('primary', !on); };
  $('ign').onclick = ignition;
  $('snd').onclick = () => { S.muted = !S.muted; setMute(); };
  let shownThr = -1;
  function paintThr(v) { v = Math.round(v * 100); if (v === shownThr) return; shownThr = v; $('thr').style.setProperty('--v', v / 100); $('thrOut').textContent = v + '%'; }
  /* pedal pads: the higher the finger, the harder the push; three quarters of the way up is already 100 % */
  function pad(id, set, up) {
    const b = $(id); let p = null; const at = e => { const r = b.getBoundingClientRect(); return clamp((r.bottom - e.clientY) / (r.height * .75), .05, 1); };
    b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); p = e.pointerId; try { b.setPointerCapture(p); } catch (x) { } set(at(e)); });
    b.addEventListener('pointermove', e => { if (e.pointerId === p) set(at(e)); }); const end = e => { if (e.pointerId !== p) return; p = null; up(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
    b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); set(1); } }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
  }
  pad('thr', pressThr, thrUp); pad('brk', pressBrk, () => setBrk(0));
  $('latch').onclick = () => $('latch').setAttribute('aria-pressed', latch());
  function tap(id, f) { const b = $(id); b.addEventListener('pointerdown', e => { if (e.button || b.disabled) return; e.preventDefault(); f(); }); b.addEventListener('click', e => { if (e.detail === 0) f(); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
  tap('up', () => step(1)); tap('dn', () => step(-1)); tap('neutral', neutral);
  { const b = $('rev2'); const on = v => { b.classList.toggle('held', v); if (v) ensureRunning(); floor(v); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); on(true); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => on(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  $('undo').onclick = undo; $('reset').onclick = reset;
  const typing = e => /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.target.tagName) || $('picker').open;
  addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (k === 'Escape' && !$('cfg').hidden) return emit('opencfg', false); if (k === 'ArrowUp') { e.preventDefault(); if (!e.repeat) floor(true); } else if (k === 'ArrowDown') { e.preventDefault(); if (!e.repeat) setBrk(1); } else if (e.repeat) return; else if (k === 'ArrowRight') step(1); else if (k === 'ArrowLeft') step(-1); else if (/^e$/i.test(k)) $('ign').click(); else if (/^m$/i.test(k)) $('snd').click(); });
  addEventListener('keyup', e => { if (e.key === 'ArrowUp') floor(false); if (e.key === 'ArrowDown') setBrk(0); }); addEventListener('blur', () => { floor(false); setBrk(0); });
  on('cfg', () => { paintSpec(); paintGear(); paintRev(); }); on('resize', paintRev); on('gear', paintGear); on('auto', paintAuto); on('boot', paintAuto); on('dock', paintDock); on('thr', paintThr);
  on('brk', v => $('brk').style.setProperty('--v', v)); on('mute', () => $('snd').setAttribute('aria-pressed', !S.muted)); on('set', () => $('reset').disabled = untouched()); on('hist', can => $('undo').disabled = !can);
  on('frame', s => {
    const near = s.rpm > S.cfg.redline * .985; $('revFill').style.transform = `scaleX(${clamp(s.rpm / revMax, 0, 1)})`; $('revFill').classList.toggle('red', near);
    $('up').classList.toggle('hint', !S.ctl.auto && s.gear > 0 && s.gear < S.cfg.gears.length && s.rpm > S.cfg.redline * .93); if (S.ctl.mode === 'sweep') paintThr(s.thr); else if (shownThr !== Math.round(S.ctl.thr * 100)) paintThr(S.ctl.thr);
  });
  on('slow', s => { $('rpm').textContent = nf(Math.round(s.rpm / 10) * 10); $('kmh').textContent = nf(s.v * 3.6); paintDock(); });
}
