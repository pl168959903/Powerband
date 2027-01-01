/* Puts what is said (log.js) on the device while the page is in use, so that it is still there when the page crashes: bit by bit, what matters at once. Nothing here knows what the entries are about */
import { add, begin, ended, note, sessions, stand } from '../io/diary.js';
import { hear, log } from '../log.js';
import { line } from './words.js';

const EVERY = 1500, NOW = new Set(['error', 'begin']), MB = 1048576, bytes = new TextEncoder();
/* how much may be kept, in MB. The settings change it (S.dev.most) */
let most = 50, lines = [], timer = 0, due = 0, id = 0;
export const room = mb => { most = mb; }, space = () => most * MB;
/* the session in use */
export const session = () => id;

function write() {
  clearTimeout(timer);
  timer = due = 0;
  if (!id || !lines.length) return;
  const t = lines.join('');
  lines = [];
  add(id, bytes.encode(t), space()).catch(() => { });
}
/* asks for it to be written at the latest in so many milliseconds */
function soon(ms) {
  const at = performance.now() + ms;
  if (timer && due <= at) return;
  clearTimeout(timer);
  due = at;
  timer = setTimeout(write, ms);
}
/* resolves when all that has been said is on its way */
export const flush = write;

const HOW = { closed: '正常關閉', back: '切到背景以後結束', front: '沒有正常結束，可能是當掉，或被系統關掉' };
/* about: what this session says about itself: { version, … } */
export async function keep(about) {
  hear(e => { lines.push(line(e)); soon(NOW.has(e.level) ? 0 : EVERY); });
  id = await begin(about);
  /* how the last ones ended. A page that is reloaded closes the old one first */
  const over = await ended(id), all = sessions();
  /* a page that is being closed is hidden after it has said so */
  let gone = false;
  const at = () => { if (!gone) stand(id, document.hidden ? 'back' : 'front'); };
  at();
  document.addEventListener('visibilitychange', () => { at(); if (document.hidden) write(); });
  addEventListener('pagehide', () => { gone = true; stand(id, 'closed'); write(); });
  addEventListener('pageshow', e => { if (e.persisted) { gone = false; at(); } });
  for (const q of over) if (all.some(h => h.id === q.id)) {
    note(q.id, { end: HOW[q.state] }).catch(() => { });
    log[q.state === 'front' ? 'warn' : 'note']('紀錄', `上一次：${HOW[q.state]}`, { 開始於: new Date(q.id).toLocaleString('zh-TW', { hour12: false }) });
  }
  write();
}
