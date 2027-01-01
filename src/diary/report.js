/* All that has been kept, as one file for whoever is to find the fault: the device, then every session, the oldest first. Where something was marked by hand, that and its sound stand beside it, in a .zip */
import { sessions, sounds, text } from '../io/diary.js';
import { save } from '../io/save.js';
import { log } from '../log.js';
import { gauge } from '../state.js';
import { VERSION } from '../version.js';
import { device } from './device.js';
import { flush, session } from './keep.js';
import { zip } from './zip.js';

/* a text that is larger than this is packed as well */
const LARGE = 1e6;
const clock = t => new Date(t).toLocaleString('zh-TW', { hour12: false }), two = n => String(n).padStart(2, '0');
const rows = o => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}：${typeof v === 'object' ? JSON.stringify(v) : v}\n`).join('');

/* gives { name, blob } */
export async function report() {
  flush();
  const now = new Date(), stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`, name = `powerband-log-${stamp}`;
  const all = sessions(), parts = [`Powerband 除錯日誌\n匯出：${clock(now)}\n${rows(await device())}${rows(gauge().draw || {})}每一行：打開網頁後的秒數、種類、[部分]、內容\n`], files = [];
  for (const h of all) {
    parts.push(`\n========== ${clock(h.id)}　v${h.v}　${h.id === session() ? '這一次' : h.end || '還開著'}${h.from ? '　（前面的超過大小上限，已經清掉）' : ''} ==========\n`, ...await text(h));
    for (const q of await sounds(h)) {
      files.push([`標記-${q.name}.json`, new Blob([q.info])]);
      if (q.data.length) files.push([`標記-${q.name}.wav`, new Blob([q.data])]);
    }
  }
  const blob = new Blob(parts, { type: 'text/plain;charset=utf-8' });
  if (!files.length && blob.size < LARGE) return { name: name + '.txt', blob };
  return { name: name + '.zip', blob: await zip([[name + '.txt', blob], ...files]) };
}
/* hands it to the user. Gives whether they have it */
export async function hand() {
  const end = log.span('日誌', '匯出', { v: VERSION });
  try {
    const { name, blob } = await report(), ok = await save(name, blob);
    end({ bytes: blob.size, 存了: ok });
    return ok;
  } catch (e) { end({ at: e }, 'error'); throw e; }
}
