/* The offers to install the page and to take a new version. */
import { alone, asPage, canAsk, install, ios, seen, watchInstall, watchUpdates } from '../io/pwa.js';
import { S, emit, on } from '../state.js';
import { $ } from './frame/dom.js';
import { touch } from '../util.js';

export default function () {
  if (!asPage()) return;
  const paint = () => {
    $('s-install').hidden = alone; $('appGo').hidden = !canAsk(); $('appChip').hidden = alone || seen || !touch || !(canAsk() || ios);
    $('appHow').textContent = '裝到主畫面後會全螢幕開啟，沒有網路也能用。' + (canAsk() ? '' : ios ? '用 Safari 開這一頁，按「分享」，再選「加入主畫面」。' : '用 Chrome 開這一頁，按右上角的選單，再選「安裝應用程式」或「加到主畫面」。如果已經裝好，從主畫面開啟就行。');
  };
  $('appChip').onclick = $('appGo').onclick = async () => { if (!await install()) emit('opencfg', 'install'); paint(); };
  watchInstall(paint); paint();
  /* start.js has looked for a new version already. One that comes out later is taken when the page comes back to the front, or a button offers it, so a running engine is never cut off. Not before the start is over: on the first visit all files are fetched for keeps here */
  on('entered', () => watchUpdates(() => !S.ctl.ign, take => { $('newVer').hidden = false; $('newVer').onclick = take; }));
}
