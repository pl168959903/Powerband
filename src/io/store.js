/* What is kept between visits. Nothing else reads or writes localStorage but pwa.js, for its own note. */

const KEY = 'powerband';
export function write(state) { try { localStorage.setItem(KEY, JSON.stringify(state())); } catch (e) { } window.claude?.hot?.snapshot(state); }
/* byId finds a vehicle. d: state kept across a republish. Settings saved by older versions are brought up to date; null when there is nothing of use */
export function read(d, byId) {
  let s = d && d.v === 2 ? d : null; if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
  if (s && s.v === 2) { s.v = 3; if (s.mix) delete s.mix.vAir; }   // the old airflow slider was a constant hiss
  if (s && s.v === 3) { s.v = 4; s.road = true; }
  if (s && s.v === 4) {                                            // before 1.6 the full data were saved. If nothing differs but what 1.6 itself corrected, the vehicle was stock
    s.v = 5; const p = byId(s.id), c = s.cfg; if (p && c) { const own = Object.keys(c).some(k => JSON.stringify(c[k]) !== JSON.stringify(p.cfg[k]) && !(k === 'uneq' && !c.uneq) && !(k === 'primary' && c.primary / p.cfg.primary > .9 && c.primary / p.cfg.primary < 1.3)); if (!own) s.cfg = null; }
  }
  if (s && s.v === 5) { s.v = 6; if (s.mix && s.mix.vol === .7) s.mix.vol = 1; }      // the old starting volume
  if (s && s.v === 6 && !s.opt) s.opt = s.d ? { 'flyby.d': +s.d } : {};                // before 1.18 the distance from the road was the only setting of a view that was kept
  return s && s.v === 6 && byId(s.id) && (!s.cfg || s.cfg.cyl) ? s : null;
}
/* calls f with that state, as soon as it is there */
export function whenReady(f) { const hot = window.claude?.hot; if (hot?.ready) hot.ready(f); else f(hot?.data); }
