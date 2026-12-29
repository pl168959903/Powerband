/* The picture of the page 觀賞: the vehicle seen from the view in use, in 3D where that is possible, else as a map. The buttons that float over it: angles.js, scenery.js. */
import * as Scene3D from '../view3d/scene.js';
import { takeBang } from '../audio/host.js';
import { car, running, watchDash } from '../drive.js';
import { Core } from '../sim/core.js';
import { S, cam, on, valueOf } from '../state.js';
import { $ } from './dom.js';
import { roadmap } from './roadmap.js';
import { work } from './thumbs.js';
import { calm, clamp } from '../util.js';

export default function () {
  /* view3d/scene.js draws the picture, the map steps in when that is not possible */
  const { drawRoad, drawStrip } = roadmap();
  let scene3 = null, noScene = false, badId = '', retry = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 };
  const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
  function setScene(on) { if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); } app.classList.toggle('turns', !!cam().shot.turn); }
  /* during a run past the listener there is nothing but the picture, the pitch, the engine speed and 停止 */
  const room = () => { app.classList.toggle('dash', !!S.dash && S.view === 'listen'); tBox = 0; }; for (const e of ['ear', 'view', 'sheet', 'resize']) on(e, room);
  function drawScene(s, dt, now) {
    if (S.gfx === 'off' || noScene || S.view !== 'listen') { setScene(false); return false; }
    if (!scene3) { try { scene3 = Scene3D.create(sceneCv); } catch (e) { console.warn('3D', e); } if (!scene3) { noScene = true; setScene(false); return false; } scene3.cap(S.gfx === 'save' ? .6 : 1); }
    const id = S.preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && S.preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
    if (badId === id || scene3.state() === 'none') { setScene(false); return false; } setScene(true); const wait = scene3.state() !== 'ready'; if ($('sceneMsg').hidden === wait) $('sceneMsg').hidden = !wait;
    /* the canvas keeps its size while a panel is open; the vehicle glides into what is left of it */
    if (now > tBox) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), b = $('sceneGap').getBoundingClientRect(), to = { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) }; if (gap && !calm && gap.W === a.width && gap.H === a.height) gap.to = to; else gap = { W: a.width, H: a.height, F: { ...to }, to }; }
    for (const k in gap.F) { const d = gap.to[k] - gap.F[k]; gap.F[k] = Math.abs(d) < .5 ? gap.to[k] : gap.F[k] + d * (1 - Math.exp(-dt / .07)); }
    /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
    rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = s.s; rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
    const boom = takeBang(), max = Math.ceil(S.cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; if (!gap || gap.W < 20) return true;
    scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: S.ctl.brake, gear: s.gear, cvt: !!S.cfg.cvt, rpm: s.rpm, boost: s.map / 1e5 - 1.013, on: running() && s.rpm > 60, max, red: S.cfg.redline, seat: S.cam, set: Object.fromEntries(cam().settings.filter(q => 'value' in q).map(q => [q.id, valueOf(q, car)])), place: S.env, bangs: f, calm }, dt, gap.W, gap.H, gap.F); if (S.dash) drawStrip(s); else if (!wait) work(scene3, now); return true;
  }
  /* one finger turns the view, two fingers or the wheel zoom, two taps bring it back */
  { const held = new Map(), apart = () => { const [a, b] = [...held.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, grab = () => { const [p] = held.values(), a = sceneCv.getBoundingClientRect(); if (p && held.size === 1) scene3.grab(p.x - a.left, p.y - a.top); };
    sceneCv.addEventListener('pointerdown', e => { if (!scene3 || held.size > 1 || !cam().shot.turn) return; held.set(e.pointerId, { x: e.clientX, y: e.clientY }); sceneCv.setPointerCapture(e.pointerId); grab(); });
    sceneCv.addEventListener('pointermove', e => { const p = held.get(e.pointerId); if (!p) return; const two = held.size > 1, was = two && apart(), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (two) scene3.zoom(apart() / was); else scene3.turn(dx, dy); });
    const up = e => { if (held.delete(e.pointerId)) grab(); }; sceneCv.addEventListener('pointerup', up); sceneCv.addEventListener('pointercancel', up); sceneCv.addEventListener('dblclick', () => scene3 && scene3.home());
    sceneCv.addEventListener('wheel', e => { if (!scene3 || !cam().shot.zoom) return; e.preventDefault(); scene3.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : e.ctrlKey ? .01 : .0015))); }, { passive: false }); }
  on('gfx', () => { if (scene3) scene3.cap(S.gfx === 'save' ? .6 : 1); });
  on('frame', (s, dt, now) => { if (S.view === 'listen') { watchDash(s); if (!drawScene(s, dt, now)) drawRoad(s); } else if (app.classList.contains('scene')) setScene(false); });
}
