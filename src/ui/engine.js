/* The cutaway engine, and how fast it is drawn. */
import { sim } from '../audio/host.js';
import { save } from '../edit.js';
import { S, SPDS, on } from '../state.js';
import { $, fillRange } from './dom.js';
import { clamp, peak, wideMq } from '../util.js';
import { QUIET, createStage } from '../view3d/stage.js';

export default function () {
  let stage = null, dirty = true;
  const paintFreeze = () => { $('freeze').setAttribute('aria-pressed', S.still); $('spd').value = S.spd; dirty = true; };
  $('spd').innerHTML = SPDS.map(k => `<option value="${k}">${k > 1 ? '1/' + k + ' 速' : '不減速'}</option>`).join('');
  $('spd').onchange = e => { S.spd = +e.target.value; S.still = false; paintFreeze(); save(); };
  $('freeze').onclick = () => { S.still = !S.still; paintFreeze(); }; $('crankAt').oninput = e => { S.still = true; paintFreeze(); S.visPhi = +e.target.value; };
  on('built', () => { if (stage) stage.build(S.cfg); dirty = true; }); on('view', () => dirty = true); on('resize', () => dirty = true);
  on('boot', () => { stage = createStage($('gl'), $('cylLabels')); $('noGl').hidden = !!stage; paintFreeze(); });
  on('frame', (s, dt) => {
    const turns = !S.still && s.rpm > 20, rate = turns ? s.rpm * 6 / S.spd * sim.q : 0; S.whirl = rate > QUIET;      // whirl: too fast for the angle read-outs to be of use
    if (turns) { S.visPhi = (S.visPhi + rate * dt) % 720; if (!S.whirl && document.activeElement !== $('crankAt')) $('crankAt').value = S.visPhi; dirty = true; }
    if (S.view === 'engine') { $('crankOut').textContent = S.whirl ? '–' : Math.round(S.visPhi / sim.q) + '°'; fillRange($('crankAt')); if (stage && (wideMq.matches || $('cfg').hidden) && (dirty || stage.moving())) { dirty = false; stage.frame(S.visPhi, sim, clamp(s.kw / (S.curve.length ? peak(S.curve, 'kw').kw : 300), 0, 1) ** 1.5, rate * dt, rate); } }
  });
}
