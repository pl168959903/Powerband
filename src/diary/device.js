/* What is known about the device and the browser. Nothing about who uses it or where. What a browser does not tell is left out, never guessed */
import { alone, asPage } from '../io/pwa.js';
import { checked } from '../io/sums.js';
import { NAME } from '../version.js';

const A = navigator, GB = 1073741824;
/* { name: text }, for the page (ui/settings/device.js) and for the log */
export async function device() {
  const o = { 版號: NAME, 執行環境: !asPage() ? '私人頁面或檔案' : alone ? '安裝的 App' : '瀏覽器' };
  if (checked) o.檔案核對 = checked.replace('檔案核對：', '');
  try {
    const d = await A.userAgentData.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']), b = d.fullVersionList.filter(x => !/Not.?A|Chromium/i.test(x.brand))[0] || d.fullVersionList[0];
    o.裝置 = [d.model, d.platform, d.platformVersion].filter(Boolean).join(' ');
    o.瀏覽器 = `${b.brand} ${b.version}`;
  } catch (e) { o.瀏覽器 = A.userAgent; }
  o['CPU 核心'] = A.hardwareConcurrency;
  if (A.deviceMemory) o.記憶體 = `${A.deviceMemory} GB${A.deviceMemory >= 8 ? '以上' : ''}`;
  o.螢幕 = `${screen.width} × ${screen.height}，像素比 ${devicePixelRatio.toFixed(2)}`;
  o.視窗 = `${innerWidth} × ${innerHeight}`;
  try { const { usage, quota } = await A.storage.estimate(); o.儲存空間 = `已使用 ${(usage / 1048576).toFixed(0)} MB，上限 ${(quota / GB).toFixed(1)} GB`; } catch (e) { }
  return o;
}
