/* The page of the settings: its tabs, and under each the sections that unfold one below the other.
     id, tab, name    the name may be a function of c (S.cfg)
     now(c)           a few words on the present state, shown beside the name
     rows, of         lines from fields.js, and where they are kept: car (S.cfg), mix (S.mix) or app (S)
     part             a file with content of its own: { html, start(), now(c) }
     html             plain text
     open             unfolded from the start.   hidden: until someone shows it */
import * as F from './fields.js';
import checks from './checks.js';
import crank from './crank.js';
import version from './version.js';
import gears from './gears.js';
import * as help from './help.js';
import { S } from '../../state.js';
import { nf } from '../../util.js';

const named = (list, key, v) => String((list.find(q => q.key === key).options.find(o => o[0] === v) || ['', ''])[1]), pct = v => Math.round(v * 100) + '%';
export const TABS = [['engine', '引擎'], ['car', '車輛'], ['sound', '聲音'], ['app', '一般']];
export const SECTIONS = [
  { id: 'check', tab: 'engine', name: '設計檢查', part: checks },
  { id: 'crank', tab: 'engine', name: c => c.rotors ? '轉子' : '汽缸與曲軸', part: crank },
  { id: 'block', tab: 'engine', name: c => c.rotors ? '缸體尺寸' : '缸徑與行程', now: c => (c.rotors ? `寬 ${c.wid} mm` : `${c.bore} × ${c.stroke} mm`) + `，壓縮比 ${c.cr}`, rows: F.BLOCK, of: 'car' },
  { id: 'valves', tab: 'engine', name: c => c.rotors ? '氣口' : '氣門與凸輪', now: c => c.rotors ? `進氣 ${c.portI} cm²` : `每缸 ${c.valves} 支，揚程 ${c.lift} mm`, rows: F.VALVES, of: 'car' },
  { id: 'intake', tab: 'engine', name: '進氣與增壓', now: c => c.boost > 0 ? `增壓 ${c.boost} bar` : '自然進氣', rows: F.INTAKE, of: 'car' },
  { id: 'exhaust', tab: 'engine', name: '排氣管', now: c => `頭段 ${c.primary} mm，後段 ${c.tail} m`, rows: F.EXHAUST, of: 'car' },
  { id: 'muffler', tab: 'engine', name: '消音器與回火', now: c => `${named(F.MUFFLER, 'sil', c.sil)}，消音 ${pct(c.muffler)}`, rows: F.MUFFLER, of: 'car' },
  { id: 'spark', tab: 'engine', name: '點火與供油', now: c => `λ ${c.lambda}`, rows: F.SPARK, of: 'car' },
  { id: 'speed', tab: 'engine', name: '轉速', now: c => `斷油 ${nf(c.redline)} rpm`, rows: F.SPEED, of: 'car' },
  { id: 'gears', tab: 'car', name: '變速箱', part: gears, rows: F.FINAL, of: 'car', open: true },
  { id: 'body', tab: 'car', name: '車身與輪胎', now: c => `${nf(c.mass)} kg`, rows: F.BODY, of: 'car', open: true },
  { id: 'output', tab: 'sound', name: '音量與喇叭', now: () => `${pct(S.mix.vol)}，${named(F.OUTPUT, 'spk', S.spk)}`, rows: F.OUTPUT, of: 'mix', open: true },
  { id: 'parts', tab: 'sound', name: '各部位的音量', now: () => `排氣 ${pct(S.mix.vEx)}，進氣 ${pct(S.mix.vIn)}`, rows: F.PARTS, of: 'mix' },
  { id: 'events', tab: 'sound', name: '發動與回火', now: () => `回火 ${pct(S.mix.popV)}`, rows: F.EVENTS, of: 'mix' },
  { id: 'display', tab: 'app', name: '顯示', now: () => named(F.DISPLAY, 'unit', S.unit), rows: F.DISPLAY, of: 'app', open: true },
  { id: 'install', tab: 'app', name: '安裝 App', html: '<p id="appHow"></p><button id="appGo" class="primary" type="button" hidden>安裝 Powerband</button>', hidden: true },
  { id: 'notes', tab: 'app', name: '版本紀錄', part: version },
  { id: 'use', tab: 'app', name: '操作說明', html: help.USE },
  { id: 'model', tab: 'app', name: '模型怎麼算', html: help.MODEL },
  { id: 'credits', tab: 'app', name: '3D 車輛與授權', html: help.CREDITS }
];
