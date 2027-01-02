/* What stands in the settings: the lines of the front page (TABS), and the sections that each of them leads to.
     id, tab, name    the name may be a function of c (S.cfg)
     now(c)           a few words on the present state, shown beside the name
     rows, of         lines from fields.js, and where they are kept: car (S.cfg), mix (S.mix), look (S.look), fx (S.look.fx), dev (S.dev) or app (S)
     part             a file with content of its own: { html, start(), now(c) }
     html             plain text
     only()           whether it is there at all
     open             it stands on the page of its tab as it is; for the few things that are wanted most. Otherwise a line leads to a page of its own
     hidden           until someone shows it.   head: a heading above it
   TABS: id, name, what is to be found there. With true at the end it can be undone and heard: only there the pages have the buttons for that */
import * as F from './fields.js';
import checks from './checks.js';
import crank from './crank.js';
import device from './device.js';
import diary from './diary.js';
import effects, { groups } from './effects.js';
import previews from './previews.js';
import rate from './rate.js';
import trial from './trial.js';
import version from './version.js';
import gears from './gears.js';
import * as help from './help.js';
import { S } from '../../state.js';
import { nf } from '../../util.js';

const named = (list, key, v) => String((list.find(q => q.key === key).options.find(o => o[0] === v) || ['', ''])[1]), pct = v => Math.round(v * 100) + '%';
export const TABS = [
  ['game', '遊戲', '換檔、油門、單位'],
  ['look', '畫面', '畫質、幀率、預覽圖'],
  ['sound', '聲音', '音量、輸出裝置、混音', true],
  ['tune', '調校', '引擎、變速箱、車身', true],
  ['about', '關於', '版本紀錄、操作說明、授權'],
  ['dev', '開發者選項', '效能監視、除錯日誌、裝置資訊']
];
export const SECTIONS = [
  { id: 'drive', tab: 'game', name: '駕駛', rows: F.DRIVE, of: 'app', open: true },
  { id: 'units', tab: 'game', name: '介面', rows: F.UNITS, of: 'app', open: true },
  { id: 'motion', tab: 'look', name: '動畫', rows: F.MOTION, of: 'look', open: true },      // only there where the device asks for less movement
  { id: 'quality', tab: 'look', name: '畫質', part: effects, rows: F.QUALITY, of: 'app', open: true },
  ...groups(F.EFFECTS),
  { id: 'rate', tab: 'look', name: '幀率', part: rate, rows: F.RATE, of: 'look', open: true },
  { id: 'previews', tab: 'look', name: '預覽圖', part: previews },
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
  { id: 'output', tab: 'sound', name: '音量', rows: F.OUTPUT, of: 'mix', open: true },
  { id: 'parts', tab: 'sound', name: '混音', now: () => `排氣 ${pct(S.mix.vEx)}，進氣 ${pct(S.mix.vIn)}`, rows: F.PARTS, of: 'mix' },
  { id: 'events', tab: 'sound', name: '發動與回火', now: () => `回火 ${pct(S.mix.popV)}`, rows: F.EVENTS, of: 'mix' },
  { id: 'install', tab: 'about', name: '安裝 App', html: '<p id="appHow"></p><button id="appGo" class="primary" type="button" hidden>安裝 Powerband</button>', hidden: true },
  { id: 'notes', tab: 'about', name: '版本紀錄', part: version },
  { id: 'use', tab: 'about', name: '操作說明', html: help.USE },
  { id: 'model', tab: 'about', name: '模擬原理', html: help.MODEL },
  { id: 'credits', tab: 'about', name: '模型與授權', html: help.CREDITS },
  { id: 'dev', tab: 'dev', name: '除錯', rows: F.DEV, of: 'dev', open: true },
  { id: 'watch', tab: 'dev', name: '效能監視', now: () => `${F.WATCH.filter(q => S.dev[q.key]).length}／${F.WATCH.length} 項`, rows: F.WATCH, of: 'dev', only: () => S.dev.on },
  { id: 'trial', tab: 'dev', name: '效能測試', part: trial, only: () => S.dev.on },
  { id: 'log', tab: 'dev', name: '除錯日誌', part: diary, rows: F.LOG, of: 'dev', only: () => S.dev.on },
  { id: 'device', tab: 'dev', name: '裝置資訊', part: device, only: () => S.dev.on }
];
