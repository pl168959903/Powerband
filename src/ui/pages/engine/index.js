/* 引擎: the cutaway engine, and how fast it is drawn. */
import { sim } from '../../../audio/host.js';
import { save } from '../../../edit.js';
import { S, SPDS, emit, on } from '../../../state.js';
import { clamp, peak, wideMq } from '../../../util.js';
import { QUIET, createStage } from '../../../view3d/stage.js';
import { $ } from '../../frame/dom.js';

let stage = null, made = null, dirty = true, at = 0;
const freeze = (v, angle) => { S.still = v; if (angle !== undefined) S.visPhi = angle; dirty = true; emit('tools'); };
export default {
  id: 'engine', name: '引擎',
  html: `<canvas id="gl" aria-label="引擎 3D 剖視圖，拖曳可旋轉"></canvas><div id="cylLabels" aria-hidden="true"></div><button id="appChip" type="button" hidden>安裝 App</button><p id="noGl" hidden>這個瀏覽器無法顯示 3D 引擎，其他功能照常可用。</p><div class="kit"></div>`,
  below: [{ id: 'speed', name: '動畫速度', show: 'list', of: SPDS.map(k => ({ id: String(k), name: k > 1 ? `1/${k} 速` : '不減速' })), now: () => S.spd, go(v) { S.spd = +v; freeze(false); save(); } }],
  /* while the engine turns too fast for the eye the slider rests */
  settings: [{ id: 'at', name: '曲軸角度', kind: 'slide', inline: true, bare: true, min: 0, max: 720, step: 1, get: () => S.whirl ? at : at = S.visPhi, set: v => freeze(true, v), text: () => S.whirl ? '–' : Math.round(S.visPhi / sim.q) + '°' }],
  actions: [{ id: 'freeze', name: '停格', on: () => S.still, run: () => freeze(!S.still) }],
  boot() {
    on('built', () => { if (stage) stage.build(S.cfg); dirty = true; }); for (const e of ['view', 'resize']) on(e, () => dirty = true);
    on('boot', async () => { stage = await (made = createStage($('gl'), $('cylLabels'))); $('noGl').hidden = !!stage; if (stage && S.cfg) stage.build(S.cfg); dirty = true; });
    on('stock', l => { l.push({ id: 'engine', name: '準備引擎剖視圖', run: async tell => { await tell(0, '', S.preset.name); if (!await made) return; await new Promise(ok => { requestAnimationFrame(() => requestAnimationFrame(ok)); setTimeout(ok, 2500); }); /* first the start screen has to show that */ await stage.warm(S.visPhi, sim); dirty = true; } }); });
    let shown = '';
    on('frame', (s, dt) => {
      const turns = !S.still && s.rpm > 20, rate = turns ? s.rpm * 6 / S.spd * sim.q : 0; S.whirl = rate > QUIET;      // whirl: too fast for the angle read-outs to be of use
      if (turns) { S.visPhi = (S.visPhi + rate * dt) % 720; dirty = true; } if (S.view !== 'engine') return;
      const now = S.whirl ? 'whirl' : String(Math.round(S.visPhi)); if (now !== shown) { shown = now; emit('tools'); }
      if (stage && (wideMq.matches || $('cfg').hidden) && (dirty || stage.moving())) { dirty = false; stage.frame(S.visPhi, sim, clamp(s.kw / (S.curve.length ? peak(S.curve, 'kw').kw : 300), 0, 1) ** 1.5, rate * dt, rate); }
    });
  }
};
