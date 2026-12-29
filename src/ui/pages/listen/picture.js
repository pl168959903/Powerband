/* The picture of the page 觀賞: the vehicle seen from the view in use, in 3D where that is possible, else as a map. */
import * as Scene3D from '../../../view3d/scene.js';
import { listen, takeBang } from '../../../audio/host.js';
import { running } from '../../../drive.js';
import { Core } from '../../../sim/core.js';
import { S, airOf, cam, chosen, on } from '../../../state.js';
import { $ } from '../../frame/dom.js';
import { roadmap } from './roadmap.js';
import { work } from '../../frame/thumbs.js';
import { calm, clamp } from '../../../util.js';

export default function () {
  /* view3d/scene.js draws the picture, the map steps in when that is not possible */
  const { drawRoad, drawStrip } = roadmap();
  let scene3 = null, making = false, noScene = false, badId = '', retry = 0, failed = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 };
  const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
  function setScene(on) { if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); } app.classList.toggle('turns', !!cam().shot.turn); }
  /* during a run past the listener the pitch stands where the shots are chosen */
  const room = () => { app.classList.toggle('dash', !!S.dash && S.view === 'listen'); tBox = 0; }; for (const e of ['ear', 'view', 'resize']) on(e, room);
  function drawScene(s, dt, now) {
    if (S.gfx === 'off' || noScene || S.view !== 'listen') { setScene(false); return false; }
    /* getting hold of the graphics chip takes a moment */
    if (!scene3) { if (!making) { making = true; Scene3D.create(sceneCv, S.cams).catch(e => { console.warn('3D', e); return null; }).then(q => { scene3 = q; noScene = !q; if (q) q.cap(S.gfx === 'save' ? .6 : 1); }); } setScene(true); $('sceneMsg').hidden = false; return true; }
    const id = S.preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && S.preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
    if (badId === id || scene3.state() === 'none') { setScene(false); return false; } setScene(true); const wait = scene3.state() !== 'ready'; if ($('sceneMsg').hidden === wait) $('sceneMsg').hidden = !wait;
    if (now > tBox) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), b = $('sceneGap').getBoundingClientRect(); gap = { W: a.width, H: a.height, F: { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) } }; }
    /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
    rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = s.s; rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
    const boom = takeBang(), max = Math.ceil(S.cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; if (!gap || gap.W < 20) return true;
    try { scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: S.ctl.brake, gear: s.gear, cvt: !!S.cfg.cvt, rpm: s.rpm, boost: s.map / 1e5 - 1.013, on: running() && s.rpm > 60, max, red: S.cfg.redline, seat: S.cam, set: chosen(), place: S.env, air: airOf(), bangs: f, calm }, dt, gap.W, gap.H, gap.F); work(scene3, now); failed = 0; } catch (e) { console.error('3D', e); if (++failed > 2) noScene = true; }      /* a picture that fails every time must not take the engine and the buttons along: the map steps in */
    if (S.dash) drawStrip(s); return true;
  }
  /* one finger turns the view, two fingers or the wheel zoom, two taps bring it back */
  { const held = new Map(), apart = () => { const [a, b] = [...held.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, grab = () => { const [p] = held.values(), a = sceneCv.getBoundingClientRect(); if (p && held.size === 1) scene3.grab(p.x - a.left, p.y - a.top); };
    sceneCv.addEventListener('pointerdown', e => { if (!scene3 || held.size > 1 || !cam().shot.turn) return; held.set(e.pointerId, { x: e.clientX, y: e.clientY }); sceneCv.setPointerCapture(e.pointerId); grab(); });
    sceneCv.addEventListener('pointermove', e => { const p = held.get(e.pointerId); if (!p) return; const two = held.size > 1, was = two && apart(), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (two) scene3.zoom(apart() / was); else scene3.turn(dx, dy); });
    const up = e => { if (held.delete(e.pointerId)) grab(); }; sceneCv.addEventListener('pointerup', up); sceneCv.addEventListener('pointercancel', up); sceneCv.addEventListener('dblclick', () => scene3 && scene3.home());
    sceneCv.addEventListener('wheel', e => { if (!scene3 || !cam().shot.zoom) return; e.preventDefault(); scene3.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : e.ctrlKey ? .01 : .0015))); }, { passive: false }); }
  on('gfx', () => { if (scene3) scene3.cap(S.gfx === 'save' ? .6 : 1); });
  on('frame', (s, dt, now) => { let ear = null; if (S.view === 'listen') { if (drawScene(s, dt, now)) ear = scene3 && scene3.ear(); else drawRoad(s); } else if (app.classList.contains('scene')) setScene(false); listen(ear); });      // the ear goes where the picture is seen from; without a picture it is at its usual place
}
