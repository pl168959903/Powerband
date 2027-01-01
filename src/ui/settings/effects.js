/* 自訂: every effect of the picture on its own, over whatever the level of the whole picture says. The lines are made from the table of the renderer (view3d/render/options.js), so a new effect is there by itself. Here is what belongs to all of them: whether they count at all, how many have been chosen, and the way back. A part of the settings, see sections.js */
import { GROUPS, OPTIONS } from '../../view3d/render/options.js';
import { S, emit, on } from '../../state.js';
import { save } from '../../edit.js';
import { $ } from '../frame/dom.js';

/* there is something to set: the picture is in 3D, and the user wants to */
export const wanted = () => S.gfx !== 'off' && S.look.own;
/* how many effects of a group, or of all, go their own way */
const own = group => Object.keys(S.look.fx).filter(k => OPTIONS[k] && (!group || OPTIONS[k].group === group)).length;
export const count = group => (n => n ? `已調 ${n} 項` : '預設')(own(group));

const html = '<button id="fxBack" type="button">全部還原成預設</button>';
function paint() { $('fxBack').hidden = !wanted() || !own(); }
function start() {
  $('fxBack').parentElement.append($('fxBack'));
  $('fxBack').onclick = () => { S.look.fx = {}; emit('look'); save(); };
  for (const e of ['boot', 'look', 'gfx']) on(e, paint);
  paint();
}
export default { html, start };
/* one section for each group, folded: only whoever wants to see them does */
export const groups = rows => Object.entries(GROUPS).map(([id, name]) => ({ id: 'fx-' + id, tab: 'look', name, now: () => count(id), rows: rows[id], of: 'fx', only: wanted }));
