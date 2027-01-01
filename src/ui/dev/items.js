/* The figures of the plate (index.js), one below the other as they stand here. The settings make a line to tick out of each (settings/fields.js), so a new figure is a line here and its key in S.dev (state.js).
     key    where it is kept whether it is wanted: S.dev[key]
     name   in the settings
     show   q => lines, each [what, text, level]. level: 1 slow, 2 stutters; the plate colours it. Text null: this device does not tell
   q holds what there is to know, over the last half second:
     fps, goal        pictures a second, and how many are wanted.  idle: fewer are drawn because nothing moves
     took, worst      thousandths of a second from one picture to the next, and the longest
     work, most       how long the program itself is busy with one, and the longest
     js               MB that the program has in use
     draw             what the scene says about itself (view3d/scene.js, stats); nothing where there is no 3D picture */
import { nf } from '../../util.js';
import { OPTIONS, choices } from '../../view3d/render/options.js';

const ms = x => `${x.toFixed(1)} ms`, MB = n => `${nf(n / 1048576)} MB`;
/* how bad it is that one picture takes x thousandths of a second where there should be so many in a second */
export const LATE = 1.25, STUTTER = 2.2;
export const level = (x, goal) => x > 1e3 / goal * STUTTER ? 2 : x > 1e3 / goal * LATE ? 1 : 0;
const QUALITY = { high: '高', mid: '中', save: '低' };
/* an effect, and with a step also what was chosen for it (view3d/render/options.js) */
const effect = (name, step) => (OPTIONS[name]?.name || name) + (step ? (choices(name).find(([s]) => s === step) || ['', step])[1] : '');

export const ITEMS = [
  { key: 'rate', name: '幀率和畫法', show: q => [['FPS', `${q.fps ?? ''}${q.idle ? ' 省電中' : ''}${q.draw ? ' ' + q.draw.by : ''}`.trim(), q.fps && !q.idle ? level(1e3 / q.fps, q.goal) : 0]] },
  { key: 'time', name: '每張的時間', show: q => [['FRAME', q.took ? `${ms(q.took)} 最久 ${q.worst.toFixed(0)}` : '', q.idle ? 0 : level(q.worst, q.goal)]] },
  { key: 'wave', name: '波形圖' },      // drawn by wave.js
  { key: 'cpu', name: '程式（CPU）', show: q => [['CPU', `${ms(q.work)} 最久 ${q.most.toFixed(0)}`, level(q.most * LATE, q.goal)]] },
  { key: 'gpu', name: '顯示卡（GPU）', show: q => q.draw ? [['GPU', q.draw.gpu === undefined ? null : q.draw.gpu === null ? '測量中' : ms(q.draw.gpu), q.draw.gpu ? level(q.draw.gpu * LATE, q.goal) : 0]] : [] },
  { key: 'calls', name: '畫了幾次', show: q => q.draw ? [['DRAW', nf(q.draw.calls)]] : [] },
  { key: 'tris', name: '三角形數', show: q => q.draw ? [['TRI', nf(q.draw.tris)]] : [] },
  { key: 'assets', name: '貼圖和模型數', show: q => q.draw ? [['TEX', nf(q.draw.textures)], ['GEO', nf(q.draw.geometries)]] : [] },
  { key: 'mem', name: '記憶體', show: q => [['JS', q.js ? MB(q.js) : null], ...q.draw ? [['VRAM', MB(q.draw.bytes)]] : []] },
  { key: 'quality', name: '目前畫質', show: q => q.draw ? [['SIZE', q.draw.size], ['Q', `${QUALITY[q.draw.level] || q.draw.level} ${Math.round(q.draw.share * 100)}%`], ...q.draw.down.length ? [['OFF', q.draw.down.map(k => effect(k)).join(' '), 1]] : [], ...Object.keys(q.draw.own).length ? [['SET', Object.entries(q.draw.own).map(([k, s]) => effect(k, s)).join(' ')]] : []] : [] }
];
