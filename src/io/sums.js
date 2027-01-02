/* Is the page really running the files of its version? On the private page no sw.js sees to that, and a browser may go on using a file that it has kept.
   data/sums.json (written by dev/files.mjs) has a fingerprint (SHA-256) of every file; it is always fetched anew. Each file is taken as the browser keeps it, which is the copy that it has just run, not fetched again for this, and its fingerprint is worked out here.
   What is old is fetched anew, and the page loaded again, once.  Of the vehicles' own files (m/, lines/) the address holds the edition (made.js), so an old one cannot come in their place */
import { log } from '../log.js';
import { NAME } from '../version.js';
import { asPage } from './pwa.js';

const LIST = 'data/sums.json', TRIED = 'powerband-sums', AT_ONCE = 12;
/* what came of it, in one line, for the page; '' before that and where it is not done */
export let checked = '';
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
async function print(f, cache) {
  const r = await fetch(f, { cache });
  if (!r.ok) throw Error(`${f} ${r.status}`);
  return hex(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()));
}
/* the files of l for which f does not say true */
async function without(l, f) {
  const q = [...l], bad = [];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (q.length) { const one = q.shift(); if (!await f(one).catch(() => false)) bad.push(one); } }));
  return bad;
}
const tried = key => { try { const was = sessionStorage.getItem(TRIED) === key; sessionStorage.setItem(TRIED, key); return was; } catch (e) { return true; } };

/* After the program has been loaded.  may(): whether the page may still be loaded again.  Gives { ok, text }, or null where sw.js does this */
export async function check(may) {
  if (asPage() || !/^https?:$/.test(location.protocol) || !crypto.subtle) return null;
  const end = log.span('檔案核對', '比對每個檔案的指紋'), say = (ok, text, more) => { checked = text; end({ 結果: text, ...more }, ok ? 'note' : 'warn'); return { ok, text }; };
  let list;
  try { const r = await fetch(LIST, { cache: 'no-store' }); if (!r.ok) throw Error(r.status); list = await r.json(); } catch (e) { return say(false, '檔案核對：拿不到清單，無法確認', { at: e.message }); }
  const all = Object.keys(list.files), old = await without(all, async f => await print(f, 'force-cache') === list.files[f]), page = document.querySelector('meta[name=edition]')?.content === list.page;
  const kept = performance.getEntriesByType('resource').filter(e => e.name.endsWith('.js') && e.transferSize === 0).length, more = { 清單的版號: list.name, 網頁的版號: NAME, 來自快取的程式檔: kept };
  if (!old.length && page) return say(true, `檔案核對：${all.length} 個檔案全部正確（${list.name}）`, more);
  const names = [...page ? [] : ['index.html'], ...old], left = await without(old, async f => await print(f, 'reload') === list.files[f]);
  Object.assign(more, { 舊的檔案: names.join(' '), 重新下載後仍不對: left.join(' ') || undefined });
  const again = !left.length && may() && !tried(list.page + Object.values(list.files).join('').length + list.name);
  const r = say(false, `檔案核對：${names.length} 個檔案是舊的（${names.slice(0, 3).join('、')}${names.length > 3 ? '…' : ''}），${again ? '正在換成新的' : left.length ? '伺服器上的也還沒更新，請晚點再開' : '請關掉網頁再開一次'}`, more);
  if (again) { await new Promise(ok => setTimeout(ok, 1500)); location.reload(); await new Promise(() => { }); }
  return r;
}
