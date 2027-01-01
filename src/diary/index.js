/* The log of the page, for finding out later why something went wrong: errors, warnings, what was going on, and on what kind of device. It is always kept, small; the settings (開發者選項) can ask for more of it, take it out or clear it.
     log.js      whoever has something to say
     words.js    an entry as text
     keep.js     puts it on the device (io/diary.js), bit by bit
     here        from the very start: what goes wrong anywhere in the page, and the device
     follow.js   once the program stands: what the user does, and how fluent the picture is
     mark.js     the button for a sound that is wrong
     report.js   all of it as a file
   start.js calls begin() before anything else */
import { log } from '../log.js';
import { VERSION } from '../version.js';
import { device } from './device.js';
import { keep } from './keep.js';
import { about } from './words.js';

/* everything that the program, or three.js, tells the console of the browser: broken shaders are among it */
function listen() {
  for (const k of ['error', 'warn']) {
    const say = console[k];
    console[k] = (...a) => {
      const [first, ...more] = a.map(x => about(x).split('\n'));
      log[k]('主控台', first?.[0] ?? '', { at: [...(first || []).slice(1), ...more.flat()].join('\n') || undefined });
      say.apply(console, a);
    };
  }
}
export function begin() {
  listen();
  addEventListener('error', e => {
    const q = e.target;
    if (q && q !== window) log.error('檔案', '讀不到', { file: q.src || q.href, tag: q.tagName });
    else log.error('程式', e.message, { at: e.error?.stack || `${e.filename}:${e.lineno}:${e.colno}` });
  }, true);
  addEventListener('unhandledrejection', e => log.error('程式', '沒有接住的錯誤：' + (e.reason?.message ?? e.reason), { at: e.reason?.stack }));
  for (const k of ['online', 'offline']) addEventListener(k, () => log.note('網路', k === 'online' ? '連上了' : '斷了'));
  document.addEventListener('visibilitychange', () => log.note('頁面', document.hidden ? '切到背景' : '回到前面'));
  log.note('頁面', '打開', { v: VERSION });
  keep({ v: VERSION });
  device().then(o => log.note('裝置', o.瀏覽器, o));
}
