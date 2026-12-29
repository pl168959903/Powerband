/* The instruments and the controls: name, rev bar, gear, pedals, buttons and keys. */
import { setMute } from '../audio/host.js';
import { ensureRunning, floor, ignition, inNeutral, latch, neutral, pressBrk, pressThr, running, setAuto, setBrk, step, thrUp } from '../drive.js';
import { reset, save, undo, untouched } from '../edit.js';
import { S, emit, layName, litres, on, same } from '../state.js';
import { $, seg } from './dom.js';
import { show } from './sheets.js';
import { clamp, nf } from '../util.js';

export default function () {
  function paintSpec() { const s = same(); $('carName').textContent = S.preset.name; $('carEng').textContent = s ? S.preset.eng : `已修改：${layName()}，${nf(litres() * 1000)} cc`; $('reset').disabled = untouched(); }
  let revMax = 8000;
  function paintRev() {
    const svg = $('revTicks'), W = svg.clientWidth; if (!W) return; const { redline } = S.cfg, each = redline > 12000 ? 2000 : 1000; revMax = Math.ceil(redline * 1.04 / 500) * 500; $('revFill').parentElement.style.setProperty('--red', redline / revMax * 100 + '%');
    let s = ''; for (let r = each; r < revMax; r += each) s += `M${(r / revMax * W).toFixed(1)} 0V40`; svg.innerHTML = `<path d="${s}" stroke="#000" stroke-width="2"/>`;
  }
  const gearText = () => !S.ctl.gear ? 'N' : S.cfg.cvt ? 'D' : S.ctl.gear;
  const modeText = () => S.ctl.auto ? '自排' : '手排';
  function paintGear() {
    $('gearOut').textContent = gearText(); $('gearMode').textContent = modeText(); $('gearBtn').setAttribute('aria-label', `檔位 ${gearText()}，${modeText()}；駕駛選項`); $('shift').classList.toggle('auto', !!S.ctl.auto);
    $('up').disabled = S.ctl.gear >= S.cfg.gears.length; $('dn').disabled = !S.ctl.gear; $('neutral').setAttribute('aria-pressed', inNeutral());
  }
  const paintAuto = seg('autoSeg', [[0, '手排'], [1, '自排']], () => S.ctl.auto, v => { setAuto(+v); save(); });
  /* while the engine is off, the throttle pad starts it */
  let stuck = false, shownOn = null;
  function paintDock() { const on = running(), t = !on ? '發動' : stuck ? '油門定住' : '油門', k = t + on; if (k === shownOn) return; shownOn = k; $('ign').textContent = on ? '熄火' : '發動'; $('thr').classList.toggle('off', !on); $('thr').querySelector('b').textContent = t; $('thr').setAttribute('aria-label', on ? t + '，按住；按得越高油門越大' : t); }
  /* what is done here is done: the pedals come back */
  $('ign').onclick = () => { ignition(); show(); };
  $('snd').onclick = () => { S.muted = !S.muted; setMute(); };
  function paintMute() { $('snd').textContent = S.muted ? '聲音：關' : '聲音：開'; $('hush').hidden = !S.muted; }
  let shownThr = -1;
  function paintThr(v) { v = Math.round(v * 100); if (v === shownThr) return; shownThr = v; $('thr').style.setProperty('--v', v / 100); $('thrOut').textContent = v + '%'; }
  /* pedal pads: the higher the finger, the harder the push; three quarters of the way up is already 100 % */
  /* first: something else that a touch does while it is due. It is done when the finger leaves the pad, so that a finger that has started the engine is never on the throttle (and only then do phones allow sound) */
  function pad(id, set, up, first) {
    const b = $(id); let p = null, key = null; const at = e => { const r = b.getBoundingClientRect(); return clamp((r.bottom - e.clientY) / (r.height * .75), .05, 1); };
    b.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } if (first && first.due()) { key = e.pointerId; return; } p = e.pointerId; set(at(e)); });
    b.addEventListener('pointermove', e => { if (e.pointerId === p) set(at(e)); }); const end = e => { if (e.pointerId === key) { key = null; if (e.type === 'pointerup') first.do(); return; } if (e.pointerId !== p) return; p = null; up(); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end);
    b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); if (first && first.due()) first.do(); else set(1); } }); b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
  }
  pad('thr', pressThr, thrUp, { due: () => !running(), do: () => { ignition(); paintDock(); } }); pad('brk', pressBrk, () => setBrk(0));
  $('latch').onclick = () => { stuck = latch(); $('latch').setAttribute('aria-pressed', stuck); paintDock(); show(); };
  function tap(id, f) { const b = $(id); b.addEventListener('pointerdown', e => { if (e.button || b.disabled) return; e.preventDefault(); f(); }); b.addEventListener('click', e => { if (e.detail === 0) f(); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
  tap('up', () => step(1)); tap('dn', () => step(-1)); $('neutral').onclick = () => { neutral(); show(); };
  { const b = $('rev2'); const on = v => { b.classList.toggle('held', v); if (v) ensureRunning(); floor(v, true); }; b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); on(true); }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => on(false)); b.addEventListener('contextmenu', e => e.preventDefault()); }
  $('undo').onclick = undo; $('reset').onclick = reset;
  const typing = e => /^(INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(e.target.tagName) || $('picker').open;
  addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (k === 'Escape' && !$('cfg').hidden) return emit('opencfg', false); if (k === 'ArrowUp') { e.preventDefault(); if (!e.repeat) floor(true); } else if (k === 'ArrowDown') { e.preventDefault(); if (!e.repeat) setBrk(1); } else if (e.repeat) return; else if (k === 'ArrowRight') step(1); else if (k === 'ArrowLeft') step(-1); else if (/^e$/i.test(k)) ignition(); else if (/^m$/i.test(k)) $('snd').click(); });
  addEventListener('keyup', e => { if (e.key === 'ArrowUp') floor(false); if (e.key === 'ArrowDown') setBrk(0); }); addEventListener('blur', () => { floor(false); setBrk(0); });
  on('cfg', () => { paintSpec(); paintGear(); paintRev(); }); on('resize', paintRev); on('gear', paintGear); on('auto', () => { paintAuto(); paintGear(); }); on('boot', paintAuto); on('dock', paintDock); on('thr', paintThr);
  on('brk', v => $('brk').style.setProperty('--v', v)); on('mute', paintMute); on('boot', paintMute); on('set', () => $('reset').disabled = untouched()); on('hist', can => $('undo').disabled = !can);
  on('frame', s => {
    const near = s.rpm > S.cfg.redline * .985; $('revFill').style.transform = `scaleX(${clamp(s.rpm / revMax, 0, 1)})`; $('revFill').classList.toggle('red', near);
    $('up').classList.toggle('hint', !S.ctl.auto && s.gear > 0 && s.gear < S.cfg.gears.length && s.rpm > S.cfg.redline * .93); if (S.ctl.mode === 'sweep') paintThr(s.thr); else if (shownThr !== Math.round(S.ctl.thr * 100)) paintThr(S.ctl.thr);
  });
  on('slow', s => { $('rpm').textContent = nf(Math.round(s.rpm / 10) * 10); $('kmh').textContent = nf(s.v * 3.6); paintDock(); });
}
