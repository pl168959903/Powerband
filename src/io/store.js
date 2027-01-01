/* What is kept between visits. Nothing else reads or writes localStorage but pwa.js, for its own note. */

import { log } from '../log.js';

const KEY = 'powerband';
export function write(state) { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (e) { log.warn('儲存', '設定存不起來', e); } window.claude?.hot?.snapshot(state); }
/* byId finds a vehicle. d: state kept across a republish. Settings saved by older versions are brought up to date; null when there is nothing of use. own: what was set for each vehicle, { id: { cfg, opt } } */
export function read(d, byId) {
  let s = d && d.v === 2 ? d : null; if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
  if (s && s.v === 2) { s.v = 3; if (s.mix) delete s.mix.vAir; }   // the old airflow slider was a constant hiss
  if (s && s.v === 3) { s.v = 4; s.road = true; }
  if (s && s.v === 4) {                                            // before 1.6 the full data were saved. If nothing differs but what 1.6 itself corrected, the vehicle was stock
    s.v = 5; const p = byId(s.id), c = s.cfg; if (p && c) { const own = Object.keys(c).some(k => JSON.stringify(c[k]) !== JSON.stringify(p.cfg[k]) && !(k === 'uneq' && !c.uneq) && !(k === 'primary' && c.primary / p.cfg.primary > .9 && c.primary / p.cfg.primary < 1.3)); if (!own) s.cfg = null; }
  }
  if (s && s.v === 5) { s.v = 6; if (s.mix && s.mix.vol === .7) s.mix.vol = 1; }      // the old starting volume
  if (s && s.v === 6 && !s.opt) s.opt = s.d ? { 'flyby.d': +s.d } : {};                // before 1.18 the distance from the road was the only setting of a view that was kept
  if (s && s.v === 6) { s.v = 7; s.own = s.cfg?.cyl ? { [s.id]: { cfg: s.cfg } } : {}; delete s.cfg; }      // before 1.32 only the settings of the last vehicle were kept
  if (s?.look && !s.look.fx) { const l = s.look, fx = l.fx = {}; if (l.blur === false) fx.streaks = 'off'; if (l.focus === false) fx.focus = 'off'; if (l.light === false) fx.mirrors = fx.corners = 'off'; l.own = Object.keys(fx).length > 0; }      // before every effect could be chosen by itself, only these three had a switch
  if (s?.v !== 7) return null; for (const id in s.own) if (!byId(id)) delete s.own[id]; return s;
}
/* calls f with that state, as soon as it is there */
export function whenReady(f) { const hot = window.claude?.hot; if (hot?.ready) hot.ready(f); else f(hot?.data); }

/* For the start screen, which has to be there before anything else is. known: what was kept as it is, or null at the first visit. note: { v: the version last seen, shut: the version whose news have been closed, times: how many ms each step took, road: what lay along the road, last: the last start in numbers } */
const START = 'powerband-start';
export const known = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
export function note() { try { return JSON.parse(localStorage.getItem(START)) || {}; } catch (e) { return {}; } }
export function keepNote(o) { try { localStorage.removeItem('powerband-lines'); localStorage.setItem(START, JSON.stringify({ ...note(), ...o })); } catch (e) { } }      // powerband-lines: from before 1.32
