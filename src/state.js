/* What is going on right now, and the events by which the parts of the program tell each other about it.
   Any part may read S. Only the layers below ui/ and the one panel that owns a setting write to it, and whoever does says so with an event.
   No part changes a variable of another part. The events are listed in README.md beside this file. */
import { Core } from './sim/core.js';
import { calm, copy, touch } from './util.js';

export const S = {
  cars: [], places: [], cams: [], first: '',          // what there is to choose from
  preset: null, cfg: null,                            // the vehicle, and its engine as it is set now
  unit: 'ps', gfx: 'auto', view: 'engine', muted: false,
  mix: { vol: 1, vEx: 1, vIn: .5, vMech: .35, vAir: .5, pops: .4, vTur: 1, bov: 1, vRoll: 1, dyn: 1, bark: 1, vSt: 1, popV: 1 },
  env: 'open', cam: 'road', seat: 'out', spk: touch, road: true,   // where one listens: the view in use (cam) decides whether that is at the roadside, or else in which seat
  opt: {},                                            // the settings of the views that the user has changed, by their key (ui/pages/listen/views/index.js)
  ctl: { thr: 0, ign: 0, mode: 'free', target: 3000, loadT: 150, grade: 0, gear: 0, brake: 0, auto: 0 }, auto: 0,      // what the engine is told; auto: the gearbox that the driver has chosen (a run past the listener shifts by itself)
  snap: null, trace: null,                            // the last report of the engine, and the pressure in cylinder 1
  curve: [], pull: [],                                // the calculated curve, and the one just being driven
  dash: null, linePass: null,                         // a run past the listener, and how it crossed the line
  spd: 60, still: calm, visPhi: 0, whirl: false       // the drawn engine: slowed down so many times, frozen, its angle, too fast to read
};
const ears = {};
export const on = (name, f) => { (ears[name] ||= []).push(f); };
/* listeners are called at once, in the order in which the panels are listed in app.js; the answer is false when one of them said no */
export const emit = (name, ...a) => { let ok = true; for (const f of ears[name] || []) if (f(...a) === false) ok = false; return ok; };

export const byId = id => S.cars.find(p => p.id === id);
export function begin(cars, first, places, cams) { Object.assign(S, { cars, first, places, cams }); S.preset = byId(first); S.cfg = copy(S.preset.cfg); }
export const same = () => JSON.stringify(S.cfg) === JSON.stringify(S.preset.cfg);
/* the view in use: { id, shot, group, settings }. Another one brings with it the way one listens (hear): at the roadside, going along outside, or on board. The last one that goes along is kept for the other pages, where nobody stands at the roadside. Where exactly the ear is, the shot says by itself (ears, see README.md) */
export const cam = () => S.cams.find(c => c.id === S.cam);
export function useCam(id) { const c = S.cams.find(c => c.id === id) || S.cams[0], { hear } = c.shot; S.cam = c.id; S.road = hear === 'road'; if (!S.road) S.seat = hear; }
/* the settings of the view in use. A value is what the user has set, or else the default, which may depend on the vehicle: then car says what it can do (drive.js) */
export const setting = id => cam().settings.find(q => q.id === id), allSettings = () => [...new Map(S.cams.flatMap(c => c.settings).map(q => [q.key, q])).values()];
export const valueOf = (q, car) => S.opt[q.key] ?? (typeof q.value === 'function' ? q.value(car) : q.value);
export function setOpt(q, v) { if (v === q.value) delete S.opt[q.key]; else S.opt[q.key] = v; }
/* metres from the road to the listener: the setting d of a view at the roadside */
export const dist = () => { const q = setting('d'); return q ? valueOf(q) : 5; };
/* how one listens: going along outside the vehicle, on board, or (only while that view is open) at the roadside */
export const place = () => S.road && S.view === 'listen' ? 'road' : S.seat;
export const litres = () => (S.cfg.rotors || S.cfg.cyl.length) * Core.swept(S.cfg) / 1e3;      // a rotary is counted by one chamber per rotor, as its makers do
export const layName = () => S.cfg.rotors ? ['單', '雙', '三', '四'][S.cfg.rotors - 1] + '轉子' : S.cfg.layout === 'I' ? (S.cfg.cyl.length === 1 ? '單缸' : `直列 ${S.cfg.cyl.length} 缸`) : S.cfg.layout === 'V' ? `V${S.cfg.cyl.length} ${S.cfg.vee}°` : `水平對臥 ${S.cfg.cyl.length} 缸`;
/* units: torque factor, its name, power factor, its name, decimals */
export const units = () => ({ ps: [1, 'N·m', 1.35962, 'PS', 0], hp: [.737562, 'lb-ft', 1.34102, 'hp', 0], kw: [1, 'N·m', 1, 'kW', 0], kg: [.101972, 'kg-m', 1.35962, 'PS', 1] })[S.unit];
export const tqU = x => x * units()[0];
export const SPDS = [1, 2, 5, 10, 30, 60, 200];      // the animation runs at the true engine speed divided by one of these; 1 = not slowed down at all
