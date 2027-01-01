/* 標記: something sounds wrong, or looks wrong, right now. Keeps the last seconds before the press and a few after it: thirty times a second what the engine does, where the camera is and how the place echoes; how strong each sound of the vehicle is; and the sound itself. So that it can be worked out afterwards what was heard.
   It can only look back while 詳細記錄 is on, as all of that has to be held ready */
import { TAPE, lastSound, record } from '../audio/host.js';
import { addSound } from '../io/diary.js';
import { log } from '../log.js';
import { S, chosen, emit, gauge, on } from '../state.js';
import { session, space } from './keep.js';

/* seconds after the press; those before it are what is left of TAPE. STEP: thousandths of a second between two rows */
const AFTER = 4, STEP = 33;
/* where the ear is, and which way its right side points; the vehicle stands at 0 and looks to +x */
const place = e => e ? ['x', 'y', 'z', 'rx', 'rz'].map(k => +e[k].toFixed(2)).join(' ') : '';
/* what a row holds. The names stand once, at the head of them */
const ROW = {
  ms: (s, now) => now,
  rpm: s => s.rpm, thr: s => s.thr, gear: s => s.gear, kmh: s => s.v * 3.6, map: s => s.map, bang: s => s.bang,
  brake: () => S.ctl.brake, cut: s => +!!s.cut, boost: s => s.pb, turbo: s => s.nt, tq: s => s.tq, s: s => s.s, ear: (s, now, g) => place(g.sound?.ear), camera: (s, now, g) => g.draw?.eye?.map(x => +x.toFixed(2)).join(' ')
};
/* the sounds of the vehicle in the order of core.js, SOUNDS */
const SOUNDS = ['排氣 A', '排氣 B', '進氣', '引擎本體', '渦輪、洩氣閥、啟動馬達', '前輪', '後輪', '風切'];

let rows = [], last = 0, busy = false;
export const marking = () => busy;
const short = x => typeof x === 'number' ? +x.toPrecision(5) : x;

/* a sound as a file of its own: 16 bits, two sides */
function wav({ rate, sides: [l, r] }) {
  const n = l.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), at = new Int16Array(b, 44), name = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  name(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); name(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); name(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { at[2 * i] = l[i]; at[2 * i + 1] = r[i]; }
  return new Uint8Array(b);
}

export async function mark() {
  if (busy || !log.deep) return;
  busy = true;
  emit('marked');
  const pressed = performance.now(), when = new Date();
  log.note('標記', '按下了', { 車: S.preset.id, rpm: S.snap?.rpm, 場景: S.env, 視角: S.cam });
  try {
    await new Promise(ok => setTimeout(ok, AFTER * 1e3));
    const sound = await lastSound(), heard = sound?.sides[0].length, names = Object.keys(ROW);
    const info = {
      時間: when.toLocaleString('zh-TW', { hour12: false }), 按下的時刻ms: Math.round(pressed), 錄音到的時刻ms: Math.round(performance.now()),
      車: S.preset.id, 名稱: S.preset.name, 調校: S.cfg, 音量: S.mix, 控制: S.ctl, 場景: S.env, 視角: S.cam, 視角設定: chosen(), 手機喇叭: S.spk, 靜音: S.muted, 聲音: gauge().sound,
      每一列: names, 列: rows.map(r => names.map(k => r[k])),
      各部位的音量: sound?.levels.length ? { 每秒: 20, 名稱: SOUNDS, 值: sound.levels.map(l => l.map(x => +x.toPrecision(3))) } : '這支手機不提供'
    };
    const stamp = [when.getMonth() + 1, when.getDate(), when.getHours(), when.getMinutes(), when.getSeconds()].map(n => String(n).padStart(2, '0')).join('');
    await addSound(session(), { name: `${stamp}-${S.preset.id}`, info: JSON.stringify(info), data: heard ? wav(sound) : new Uint8Array() }, space());
    log.note('標記', '存好了', { 秒: heard ? heard / sound.rate : 0, 有聲音: !!heard });
  } catch (e) { log.error('標記', '存不起來', e); }
  busy = false;
  emit('marked');
}

export default function () {
  const ready = () => { record(log.deep); if (!log.deep) rows = []; };
  for (const e of ['dev', 'boot']) on(e, ready);
  on('frame', (s, dt, now) => {
    if (!log.deep || now - last < STEP) return;
    last = now;
    const g = gauge();
    rows.push(Object.fromEntries(Object.entries(ROW).map(([k, f]) => [k, short(f(s, Math.round(now), g))])));
    while (rows[0].ms < now - TAPE * 1e3) rows.shift();
  });
}
