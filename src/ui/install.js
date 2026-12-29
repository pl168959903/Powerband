/* The offers to install the page and to take a new version. */
import { alone, asPage, canAsk, install, ios, seen, watchInstall, watchUpdates } from '../io/pwa.js';
import { S, emit } from '../state.js';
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
  /* a new version is taken at once while nothing has been touched yet; otherwise a button offers it, so a running engine is never cut off */
  watchUpdates(() => !S.ctl.ign, take => { $('newVer').hidden = false; $('newVer').onclick = take; });
}
