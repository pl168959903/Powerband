/* What is going on right now, and the events by which the parts of the program tell each other about it.
   Any part may read S. Only the layers below ui/ and the one panel that owns a setting write to it, and whoever does says so with an event.
   No part changes a variable of another part. The events are listed in README.md beside this file. */
import { Core } from './sim/core.js';
import { copy, touch } from './util.js';

export const S = {
  cars: [], places: [], cams: [], first: '',          // what there is to choose from
  preset: null, cfg: null,                            // the vehicle, and its engine as it is set now
  look: { fps: 60, own: false, fx: {}, play: true }, hz: 60,      // the picture: at most so many a second (MOST: as many as there can be), whether single effects are set by hand and to which step each, { effect: step } by the names in view3d/render/options.js, and whether all moves even though the device asks for less of it (util.js). hz: how many the browser gives at best, measured in app.js
  dev: { on: false, rate: true, time: false, wave: false, cpu: false, gpu: false, calls: false, tris: false, assets: false, mem: false, quality: false, deep: false, most: 50 },      // 開發者選項: whether any of it is shown; which figures (ui/dev/items.js); whether the log is kept in every detail, and how many MB of it at most (diary/)
  latch: false,                                       // the throttle stays where it is let go
  unit: 'ps', gfx: 'auto', view: 'engine', muted: false,
  mix: { vol: 1, vEx: 1, vIn: .5, vMech: .35, vAir: .5, pops: .4, vTur: 1, bov: 1, vRoll: 1, dyn: 1, bark: 1, vSt: 1, popV: 1 },
  env: 'open', cam: 'road', seat: 'out', spk: touch, road: true,   // where one listens: the view in use (cam) decides whether that is at the roadside, or else in which seat
  opt: {},                                            // the settings of the views and places that the user has changed, by their key (ui/pages/listen/views/index.js, places.js)
  ctl: { thr: 0, ign: 0, mode: 'free', target: 3000, loadT: 150, grade: 0, gear: 0, brake: 0, auto: 0 }, auto: 0,      // what the engine is told; auto: the gearbox that the driver has chosen (a run past the listener shifts by itself)
  stir: 0, rest: 0,                                   // when something happened last; how often the picture is drawn: 0 always, 1 less often, 2 not at all, because nothing in it changes (ui/pages/listen/rest.js)
  snap: null, trace: null,                            // the last report of the engine, and the pressure in cylinder 1
  curve: [], pull: [],                                // the calculated curve, and the one just being driven
  dash: null, linePass: null,                         // a run past the listener, and how it crossed the line
  spd: 60, still: false, visPhi: 0, whirl: false       // the drawn engine: slowed down so many times, frozen, its angle, too fast to read
};
export const MOST = 999;
const ears = {};
export const on = (name, f) => { (ears[name] ||= []).push(f); };
/* these come by themselves, time and again; all others mean that something has happened (S.stir: when), and that the picture has to be drawn again: ui/pages/listen/rest.js */
const BEAT = new Set(['frame', 'slow', 'scope', 'drew', 'tools', 'worked', 'gauge']);
/* listeners are called at once, in the order in which the panels are listed in app.js; the answer is false when one of them said no */
export const emit = (name, ...a) => { let ok = true; if (!BEAT.has(name)) S.stir = performance.now(); for (const f of ears[name] || []) if (f(...a) === false) ok = false; return ok; };

/* what the parts know at the moment about how things go, for the plate and the log: each that hears of it puts its figures into o. draw: the picture (view3d/scene.js, stats); sound: how it is made, and where one listens (audio/host.js) */
export const gauge = () => { const o = {}; emit('gauge', o); return o; };

export const byId = id => S.cars.find(p => p.id === id);
export function begin(cars, first, places, cams) { Object.assign(S, { cars, first, places, cams }); S.preset = byId(first); S.cfg = copy(S.preset.cfg); }
export const same = () => JSON.stringify(S.cfg) === JSON.stringify(S.preset.cfg);
/* the view in use: { id, shot, group, settings }. Its shot says where the camera is mounted (rig): beside the road, or on the vehicle or something that goes along with it. How that sounds is worked out from where the camera is (view3d/camera.js, ear). seat: whether the last one that went along was on board; the other pages, which have no picture, go on listening from there */
export const cam = () => S.cams.find(c => c.id === S.cam);
export function useCam(id) { const c = S.cams.find(c => c.id === id) || S.cams[0], { rig, inside } = c.shot; S.cam = c.id; S.road = rig === 'road'; if (!S.road) S.seat = inside ? 'in' : 'out'; }
/* the settings of the view in use. A value is what the user has set, or else the default. That, and the ends of a slider, may be a function: car says what the vehicle can do (drive.js), at where it is (place, from view3d/places/) and what another setting is (of) */
export const setting = id => cam().settings.find(q => q.id === id), allSettings = () => [...new Map([...S.cams, ...S.places].flatMap(c => c.settings || []).map(q => [q.key, q])).values()];
export const at = { get place() { return S.places.find(p => p.id === S.env) || S.places[0]; }, of: id => valueOf(setting(id)) };
export const valueOf = (q, car) => S.opt[q.key] ?? (typeof q.value === 'function' ? q.value(car, at) : q.value);
/* what the camera is told: a default that is a function is only shown to the user, and the move does by itself what is right for each vehicle and place. cast: the same of every other move that this one cuts to, by name */
const told = c => Object.fromEntries(c.settings.filter(q => q.key in S.opt || 'value' in q && typeof q.value !== 'function').map(q => [q.id, valueOf(q)]));
export const chosen = () => { const c = cam(), { cast } = c.shot; return cast ? { ...told(c), cast: Object.fromEntries(cast.map(s => [s.id, told(S.cams.find(q => q.id === s.id))])) } : told(c); };
/* the settings of a place, by name: the one in use, or another */
export const airOf = (p = at.place) => Object.fromEntries((p.settings || []).map(q => [q.id, valueOf(q)]));
export function setOpt(q, v) { if (v === q.value) delete S.opt[q.key]; else S.opt[q.key] = v; }
/* metres from the road to whoever stands beside it, where there is no picture that shows it: the setting d of a shot, if it has one */
export const dist = () => { const q = setting('d'); return q ? valueOf(q) : 5; };
export const litres = () => (S.cfg.rotors || S.cfg.cyl.length) * Core.swept(S.cfg) / 1e3;      // a rotary is counted by one chamber per rotor, as its makers do
export const layName = () => S.cfg.rotors ? ['單', '雙', '三', '四'][S.cfg.rotors - 1] + '轉子' : S.cfg.layout === 'I' ? (S.cfg.cyl.length === 1 ? '單缸' : `直列 ${S.cfg.cyl.length} 缸`) : S.cfg.layout === 'V' ? `V${S.cfg.cyl.length} ${S.cfg.vee}°` : `水平對臥 ${S.cfg.cyl.length} 缸`;
/* units: torque factor, its name, power factor, its name, decimals */
export const units = () => ({ ps: [1, 'N·m', 1.35962, 'PS', 0], hp: [.737562, 'lb-ft', 1.34102, 'hp', 0], kw: [1, 'N·m', 1, 'kW', 0], kg: [.101972, 'kg-m', 1.35962, 'PS', 1] })[S.unit];
export const tqU = x => x * units()[0];
export const SPDS = [1, 2, 5, 10, 30, 60, 200];      // the animation runs at the true engine speed divided by one of these; 1 = not slowed down at all
