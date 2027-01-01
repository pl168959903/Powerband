/* Every number and every choice of the settings. A new one is a line here: the page, saving, undo and the design check take it from this list.
     num(key, name, unit, smallest, largest, step, more)      pick(key, name, [[value, name], …], more)      tick(key, name, more): there or not
   more: scale: shown = stored × scale.   of: kept somewhere else than the others of its section.   only: c => … for which engines (c: S.cfg).   wide: the choices take the whole width
   Names may be functions of c as well. Where a list is kept is said by the section that shows it (sections.js: of). */
import { Core } from '../../sim/core.js';
import { MOST, S } from '../../state.js';
import { asked } from '../../util.js';
import { ITEMS } from '../dev/items.js';
import { OPTIONS, choices } from '../../view3d/render/options.js';

const num = (key, name, unit, min, max, step, more) => ({ key, name, unit, min, max, step, scale: 1, ...more }), pick = (key, name, options, more) => ({ key, name, options, ...more }), tick = (key, name, more) => ({ key, name, tick: true, ...more });
const piston = { only: c => !c.rotors }, rotary = { only: c => !!c.rotors }, banks = c => !c.rotors && Math.max(...Core.groups(c)) > 0, blown = c => c.boost > 0;

export const BLOCK = [num('bore', '缸徑', 'mm', 40, 130, .5, piston), num('stroke', '行程', 'mm', 28, 130, .1, piston), num('rod', '連桿長度', 'mm', 50, 240, .5, piston), num('rr', '生成半徑', 'mm', 80, 130, .5, rotary), num('ecc', '偏心量', 'mm', 9, 20, .1, rotary), num('wid', '轉子寬度', 'mm', 50, 100, .5, rotary), num('cr', '壓縮比', '', 6, 16, .1), num('inertia', '轉動慣量', 'kg·m²', .005, .6, .001)];
export const VALVES = [pick('valves', '每缸氣門', [[2, '2'], [4, '4']], piston), num('inDur', '進氣開啟角度', '°', 200, 320, 1, piston), num('exDur', '排氣開啟角度', '°', 200, 320, 1, piston), num('inC', '進氣中心', '° 上死點後', 90, 125, 1, piston), num('exC', '排氣中心', '° 上死點前', 90, 130, 1, piston), num('lift', '氣門揚程', 'mm', 4, 17, .1, piston),
  num('io', '進氣口開啟', '° 上死點後', -30, 60, 1, rotary), num('ic', '進氣口關閉', '° 下死點後', 20, 110, 1, rotary), num('eo', '排氣口開啟', '° 下死點前', 30, 110, 1, rotary), num('ec', '排氣口關閉', '° 上死點後', -20, 80, 1, rotary), num('portI', '進氣口面積', 'cm²', 6, 34, .1, rotary), num('portE', '排氣口面積', 'cm²', 5, 26, .1, rotary),
  num('vvt', c => c.rotors ? '輔助進氣口' : '高角度凸輪', 'rpm 切換，0 為無', 0, 12000, 100)];
export const INTAKE = [num('runner', '進氣歧管長度', 'mm', 80, 600, 5), pick('itb', '節流閥', [[false, '共用'], [true, '每缸獨立']]), num('boost', '增壓', 'bar', 0, 2.5, .05), num('spool', '全增壓轉速', 'rpm', 1200, 7000, 100, { only: blown }), num('flow', c => c.rotors ? '氣口流量' : '汽缸頭流量', '倍', .6, 1.5, .01)];
export const SPARK = [num('spark', '點火提前修正', '° 相對最佳', -20, 15, 1), num('lambda', '空燃比 λ', '', .7, 1.2, .01)];
export const SPEED = [num('redline', '斷油轉速', 'rpm', 3000, 20000, 100), num('idle', '怠速', 'rpm', 500, 2500, 50)];
export const EXHAUST = [num('primary', '頭段長度', 'mm', 200, 1200, 5), num('uneq', '頭段不等長', '%', 0, 100, 1), pick('join', '頭段匯合', [[false, '4-1'], [true, '4-2-1']], { only: c => !c.rotors && c.cyl.length === 4 && !banks(c) }), num('tail', '後段總長', 'm', .4, 5, .1), pick('xpipe', '兩側互通', [[false, '獨立'], [true, 'X 管']], { only: banks }), num('outz', '排氣口高度', 'cm', 15, 110, 1, { scale: 100 })];
export const MUFFLER = [pick('sil', '型式', [['cham', '多腔'], ['twin', '兩段'], ['str', '直通'], ['short', '短筒']]), num('mlen', '消音器長度', 'm', .15, 1.2, .01), num('muffler', '消音程度', '%', 0, 100, 1, { scale: 100 }), num('flap', '閥門開啟', 'rpm，0 為無', 0, 12000, 100), num('pop', '回火程度', '%', 0, 100, 1, { scale: 100 })];
export const FINAL = [num('final', '終傳比', '', 2, 12, .001)];
export const BODY = [num('mass', '車重', 'kg', 80, 3000, 1), num('tyre', '輪胎直徑', 'mm', 400, 800, 1, { scale: 2000 }), num('cda', '風阻面積', 'CdA，m²', .2, 1.2, .01)];
/* what the design check may change to cure a fault */
export const CURABLE = [...BLOCK, ...VALVES, ...INTAKE, ...EXHAUST, ...MUFFLER, ...SPARK, ...SPEED, ...FINAL, BODY[0], num('vee', 'V 型夾角', '°', 15, 170, 1)];

const loud = (key, name, max = 150, more) => num(key, name, '%', 0, max, max > 150 ? 5 : 1, { scale: 100, ...more });
export const OUTPUT = [loud('vol', '總音量'), pick('spk', '輸出裝置', [[true, '手機喇叭'], [false, '耳機、音響']], { of: 'app' }), pick('dyn', '車輛音量差異', [[1, '保留'], [0, '統一']])];
export const PARTS = [loud('vEx', '排氣'), loud('vIn', '進氣'), loud('vMech', '機械聲'), loud('vTur', '渦輪', 200, { only: blown }), pick('bov', '洩氣閥', [[1, '外洩'], [0, '原廠回流'], [2, '未安裝']], { only: c => blown(c) && !c.blower }), loud('vAir', '氣流聲', 100), loud('vRoll', '胎噪與風切', 200)];
export const EVENTS = [loud('vSt', '啟動馬達', 200), loud('bark', '啟動聲浪'), loud('popV', '回火音量', 250), num('pops', '回火頻率', '%', 0, 200, 5, { scale: 250 })];
const ON = [[true, '開啟'], [false, '關閉']];
export const DRIVE = [pick('auto', '換檔方式', [[0, '手排'], [1, '自排']], { only: c => !c.cvt }), pick('latch', '油門鎖定', [[false, '關閉'], [true, '開啟']])];
export const UNITS = [pick('unit', '單位', [['ps', 'PS、N·m'], ['hp', 'hp、lb-ft'], ['kw', 'kW、N·m'], ['kg', 'PS、kg-m']], { wide: true })];
export const QUALITY = [pick('gfx', '整體畫質', [['auto', '自動'], ['high', '高'], ['mid', '中'], ['save', '低'], ['off', '關閉']], { wide: true }), pick('own', '自訂畫質', ON, { of: 'look', only: () => S.gfx !== 'off' })];
export const RATE = [pick('fps', '幀率上限', [[30, '30'], [60, '60'], [120, '120'], [MOST, '無上限']], { of: 'look', wide: true })];
export const MOTION = [pick('play', '減少動態效果', [[true, '關閉'], [false, '跟隨系統']], { of: 'look', wide: true, only: () => asked })];
/* the effects of the picture, by group: what there is and what can be chosen stands in the table of the renderer. 預設: whatever the level of the whole picture says */
export const EFFECTS = {};
for (const [key, { group, name, apart }] of Object.entries(OPTIONS)) if (!apart) (EFFECTS[group] ||= []).push(pick(key, name, [['', '預設'], ...choices(key)]));

/* 開發者選項: the switch for all of it, the figures on the plate (ui/dev/items.js), and the log (diary/) */
export const DEV = [pick('on', '開發者選項', ON)];
export const WATCH = ITEMS.map(q => tick(q.key, q.name, { small: q.small }));
export const LOG = [tick('deep', '詳細記錄', { small: '檔案會大很多' }), pick('most', '容量上限', [[10, '10 MB'], [50, '50 MB'], [100, '100 MB']])];
