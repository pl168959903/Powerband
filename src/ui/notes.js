/* 版本紀錄: what each version has brought. A sheet that comes up from below, opened from the start screen and from the settings. The table is data/notes.json, made from the one in README.md by dev/files.mjs: [[version, date, text]], the newest first */
import { notes } from '../io/notes.js';
import { on } from '../state.js';
import { enter, leave, make } from './frame/dom.js';

let sheet = null;
const text = (tag, s) => { const e = make(tag); e.textContent = s; return e; };
/* the points of a text: it is written with ； between them */
export const points = s => s.split('；');
export const latest = async () => (await notes())[0];
/* foot: an element of whoever opens it, that stays at the lower edge. Tells when it has been closed */
export async function openNotes(foot, closed) {
  if (!sheet) {
    sheet = make('dialog', '', '<header class="head"><h2 id="notesT">版本紀錄</h2><button class="sign" type="button" aria-label="關閉"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-close"/></svg></button></header><div class="list"></div>'); sheet.id = 'notes'; sheet.setAttribute('aria-labelledby', 'notesT'); document.body.append(sheet);
    on('back', closeNotes); sheet.addEventListener('close', leave); sheet.querySelector('button').onclick = () => sheet.close(); sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });
  }
  const list = sheet.querySelector('.list'); if (!list.firstChild) notes().then(l => list.replaceChildren(...l.map(([v, d, t]) => { const e = make('article'), h = make('h3'); h.append('v' + v, text('small', d)); e.append(h, text('p', t)); return e; })), () => { list.textContent = '現在讀不到，連上網路後再試一次。'; });
  sheet.querySelector('footer')?.remove(); if (foot) sheet.append(foot); sheet.addEventListener('close', () => closed?.(), { once: true }); sheet.showModal(); enter(); list.scrollTop = 0;
}
export const closeNotes = () => sheet?.open && sheet.close();
