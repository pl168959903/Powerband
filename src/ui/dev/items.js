/* The figures of the plate (index.js), one below the other as they stand here. The settings make a line to tick out of each (settings/fields.js), so a new figure is a line here and its key in S.dev (state.js).
     key    where it is kept whether it is wanted: S.dev[key]
     name   in the settings.  small: below it, what the plate calls it
     show   q => lines, each [what, text, level]. level: 1 slow, 2 stutters; the plate colours it. Text null: this device does not tell
   The plate is small, so that it covers little of the picture: each line says one thing, in a few signs. What only says the same once more, or says nothing about why it is slow, does not belong here; the log has it (diary/follow.js), or 裝置資訊
   q holds what there is to know, over the last half second:
     fps, goal        pictures a second, and how many are wanted.  idle: fewer are drawn because nothing moves
     low(shares)      pictures a second among the slowest (lows.js)
     took             thousandths of a second from one picture to the next
     work             how long the program itself is busy with one
     js               MB that the program has in use
     draw             what the scene says about itself (view3d/show/tell.js, stats); nothing where there is no 3D picture */
import { nf } from '../../util.js';

const WAIT = '測量中', ms = x => `${x.toFixed(1)} ms`, MB = n => `${nf(n / 1048576)} MB`;
/* how bad it is that one picture takes x thousandths of a second where there should be so many in a second */
export const LATE = 1.25, STUTTER = 2.2;
export const level = (x, goal) => x > 1e3 / goal * STUTTER ? 2 : x > 1e3 / goal * LATE ? 1 : 0;
const QUALITY = { high: '高', mid: '中', save: '低' }, LOWS = { '1%': .01, '0.1%': .001 };
/* how many effects are not as the level of the whole picture says */
const some = (what, n) => n ? ` ${what}${n}` : '';

export const ITEMS = [
  { key: 'rate', name: '幀率', small: 'FPS', show: q => [['FPS', `${q.fps ?? ''}${q.idle ? ' 省電中' : ''}`.trim(), q.fps && !q.idle ? level(1e3 / q.fps, q.goal) : 0]] },
  { key: 'low', name: 'Low 幀', small: '1%、0.1% LOW', show: q => q.low(Object.values(LOWS)).map((fps, i) => [`${Object.keys(LOWS)[i]} LOW`, fps ? fps.toFixed(0) : WAIT, fps ? level(1e3 / fps, q.goal) : 0]) },
  { key: 'cpu', name: 'CPU 時間', small: 'CPU', show: q => [['CPU', ms(q.work), level(q.work * LATE, q.goal)]] },
  { key: 'gpu', name: 'GPU 時間', small: 'GPU', show: q => q.draw ? [['GPU', q.draw.gpu === undefined ? null : q.draw.gpu === null ? WAIT : ms(q.draw.gpu), q.draw.gpu ? level(q.draw.gpu * LATE, q.goal) : 0]] : [] },
  { key: 'calls', name: '繪製呼叫', small: 'DRAW', show: q => q.draw ? [['DRAW', nf(q.draw.calls)]] : [] },
  { key: 'tris', name: '多邊形數', small: 'TRI', show: q => q.draw ? [['TRI', `${(q.draw.tris / 1e6).toFixed(2)} M`]] : [] },
  { key: 'mem', name: '記憶體用量', small: 'JS、VRAM', show: q => [['JS', q.js ? MB(q.js) : null], ...q.draw ? [['VRAM', MB(q.draw.bytes)]] : []] },
  { key: 'quality', name: '解析度與畫質', small: 'RES、Q', show: q => q.draw ? [['RES', q.draw.size], ['Q', (QUALITY[q.draw.level] || q.draw.level) + some('降', q.draw.down.length) + some('自訂', Object.keys(q.draw.own).length), q.draw.down.length ? 1 : 0]] : [] },
  { key: 'wave', name: '幀時間圖', small: 'FRAME', show: q => [['FRAME', q.took ? ms(q.took) : '', q.idle ? 0 : level(q.took, q.goal)]] }      // and the line below it, drawn by wave.js
];
