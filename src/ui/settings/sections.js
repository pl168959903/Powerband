/* The page of the settings: its tabs, and under each the sections that unfold one below the other.
     id, tab, name    the name may be a function of c (S.cfg)
     now(c)           a few words on the present state, shown beside the name
     rows, of         lines from fields.js, and where they are kept: car (S.cfg), mix (S.mix), look (S.look), dev (S.dev) or app (S)
     part             a file with content of its own: { html, start(), now(c) }
     html             plain text
     only()           whether it is there at all
     open             unfolded from the start.   hidden: until someone shows it.   head: a heading above it
   A tab with true at the end can be undone and heard: only there the page has the buttons for that */
import * as F from './fields.js';
import checks from './checks.js';
import crank from './crank.js';
import device from './device.js';
import diary from './diary.js';
import previews from './previews.js';
import rate from './rate.js';
import version from './version.js';
import gears from './gears.js';
import * as help from './help.js';
import { S } from '../../state.js';
import { nf } from '../../util.js';

const named = (list, key, v) => String((list.find(q => q.key === key).options.find(o => o[0] === v) || ['', ''])[1]), pct = v => Math.round(v * 100) + '%';
export const TABS = [['game', '遊戲'], ['look', '畫面'], ['sound', '聲音', true], ['tune', '調校', true], ['about', '關於'], ['dev', '開發者選項']];
export const SECTIONS = [
  { id: 'drive', tab: 'game', name: '駕駛', now: c => `${c.cvt ? '無段' : named(F.DRIVE, 'auto', S.auto)}，${named(F.DRIVE, 'latch', S.latch)}`, rows: F.DRIVE, of: 'app', open: true },
  { id: 'units', tab: 'game', name: '顯示', now: () => named(F.UNITS, 'unit', S.unit), rows: F.UNITS, of: 'app', open: true },
  { id: 'motion', tab: 'look', name: '動畫', now: () => named(F.MOTION, 'play', S.look.play), rows: F.MOTION, of: 'look', open: true },      // only there where the device asks for less movement
  { id: 'quality', tab: 'look', name: '畫質', now: () => named(F.QUALITY, 'gfx', S.gfx), rows: F.QUALITY, of: 'app', open: true },
  { id: 'rate', tab: 'look', name: '幀率', part: rate, rows: F.RATE, of: 'look', open: true },
  { id: 'effects', tab: 'look', name: '特效', now: () => S.gfx === 'off' ? '3D 已關閉' : `${F.EFFECTS.filter(q => S.look[q.key]).length}／${F.EFFECTS.length} 開啟`, rows: F.EFFECTS, of: 'look', open: true },
  { id: 'previews', tab: 'look', name: '預覽圖', part: previews, open: true },
  { id: 'check', tab: 'tune', head: '引擎', name: '設計檢查', part: checks },
  { id: 'crank', tab: 'tune', name: c => c.rotors ? '轉子' : '汽缸與曲軸', part: crank },
  { id: 'block', tab: 'tune', name: c => c.rotors ? '缸體尺寸' : '缸徑與行程', now: c => (c.rotors ? `寬 ${c.wid} mm` : `${c.bore} × ${c.stroke} mm`) + `，壓縮比 ${c.cr}`, rows: F.BLOCK, of: 'car' },
  { id: 'valves', tab: 'tune', name: c => c.rotors ? '氣口' : '氣門與凸輪', now: c => c.rotors ? `進氣 ${c.portI} cm²` : `每缸 ${c.valves} 支，揚程 ${c.lift} mm`, rows: F.VALVES, of: 'car' },
  { id: 'intake', tab: 'tune', name: '進氣與增壓', now: c => c.boost > 0 ? `增壓 ${c.boost} bar` : '自然進氣', rows: F.INTAKE, of: 'car' },
  { id: 'exhaust', tab: 'tune', name: '排氣管', now: c => `頭段 ${c.primary} mm，後段 ${c.tail} m`, rows: F.EXHAUST, of: 'car' },
  { id: 'muffler', tab: 'tune', name: '消音器與回火', now: c => `${named(F.MUFFLER, 'sil', c.sil)}，消音 ${pct(c.muffler)}`, rows: F.MUFFLER, of: 'car' },
  { id: 'spark', tab: 'tune', name: '點火與供油', now: c => `λ ${c.lambda}`, rows: F.SPARK, of: 'car' },
  { id: 'speed', tab: 'tune', name: '轉速', now: c => `斷油 ${nf(c.redline)} rpm`, rows: F.SPEED, of: 'car' },
  { id: 'gears', tab: 'tune', head: '車輛', name: '變速箱', part: gears, rows: F.FINAL, of: 'car' },
  { id: 'body', tab: 'tune', name: '車身與輪胎', now: c => `${nf(c.mass)} kg`, rows: F.BODY, of: 'car' },
  { id: 'output', tab: 'sound', name: '音量與喇叭', now: () => `${pct(S.mix.vol)}，${named(F.OUTPUT, 'spk', S.spk)}`, rows: F.OUTPUT, of: 'mix', open: true },
  { id: 'parts', tab: 'sound', name: '各部位的音量', now: () => `排氣 ${pct(S.mix.vEx)}，進氣 ${pct(S.mix.vIn)}`, rows: F.PARTS, of: 'mix' },
  { id: 'events', tab: 'sound', name: '發動與回火', now: () => `回火 ${pct(S.mix.popV)}`, rows: F.EVENTS, of: 'mix' },
  { id: 'install', tab: 'about', name: '安裝 App', html: '<p id="appHow"></p><button id="appGo" class="primary" type="button" hidden>安裝 Powerband</button>', hidden: true },
  { id: 'notes', tab: 'about', name: '版本紀錄', part: version },
  { id: 'use', tab: 'about', name: '操作說明', html: help.USE },
  { id: 'model', tab: 'about', name: '模型怎麼算', html: help.MODEL },
  { id: 'credits', tab: 'about', name: '3D 車輛與授權', html: help.CREDITS },
  { id: 'dev', tab: 'dev', name: '總開關', now: () => named(F.DEV, 'on', S.dev.on), rows: F.DEV, of: 'dev', open: true },
  { id: 'watch', tab: 'dev', name: '效能監視', now: () => `${F.WATCH.filter(q => S.dev[q.key]).length}／${F.WATCH.length} 項`, rows: F.WATCH, of: 'dev', only: () => S.dev.on, open: true },
  { id: 'log', tab: 'dev', name: '除錯日誌', part: diary, rows: F.LOG, of: 'dev', only: () => S.dev.on, open: true },
  { id: 'device', tab: 'dev', name: '裝置資訊', part: device, only: () => S.dev.on, open: true }
];
