/* The listening place: behind, on board, or at the roadside while the vehicle rushes past the line. In 3D where that is possible, else as a map. */
import * as Scene3D from '../view3d/scene.js';
import { send, setEnv, setPath, takeBang } from '../audio/host.js';
import { endDash, inSpeed, running, startDash, topSpeed, watchDash } from '../drive.js';
import { touched } from '../edit.js';
import { Core } from '../sim/core.js';
import { S, on, useCam } from '../state.js';
import { $, fillRange, seg } from './dom.js';
import { roadmap } from './roadmap.js';
import { calm, clamp } from '../util.js';

export default function () {
  $('envSel').replaceChildren(...S.places.map(p => new Option(p.name, p.id)));
  const app3 = () => $('app').classList.contains('scene');
  const cam = () => S.cams.find(c => c.id === S.cam);
  $('envSel').onchange = e => { S.env = e.target.value; setEnv(); touched(); };
  const paintSeat = seg('earSeg', S.cams.map(c => [c.id, c.name]), () => S.cam, v => { useCam(v); if (!S.road) endDash(); setPath(); paintEar(); touched(); });
  function paintIn() { const v = $('passV'); v.max = Math.round(clamp(topSpeed() * .85, 60, 300) / 5) * 5; v.value = inSpeed(); $('passVo').innerHTML = v.value + ' <small>km/h</small>'; fillRange(v); }
  function paintEar() {
    paintSeat(); $('envSel').value = S.env; $('roadRows').hidden = !S.road; const c = cam(); $('earHelp').hidden = !c.note; $('earHelp').textContent = (c.note || '') + (app3() && c.drag ? '，' + c.drag : '。');
    paintIn(); $('passD').value = S.pass.d; $('passDo').innerHTML = S.pass.d + ' <small>m</small>'; fillRange($('passD')); $('dash').textContent = S.dash ? '停止' : '衝線';
  }
  $('passD').oninput = e => { S.pass.d = +e.target.value; send({ road: { d: S.pass.d } }); paintEar(); touched(); }; $('passV').oninput = e => { S.pass.v0 = +e.target.value; paintIn(); touched(); };
  $('dash').onclick = startDash;
  on('cfg', paintEar); on('ear', paintEar); on('view', paintEar); on('boot', paintEar);

  /* the same place in 3D: view3d/scene.js draws it, the map steps in when that is not possible */
  const { drawRoad, drawStrip } = roadmap();
  let scene3 = null, noScene = false, badId = '', retry = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 };
  const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
  function setScene(on) { if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); paintEar(); } app.classList.toggle('trk', S.road); app.classList.toggle('turns', !!cam().turn); app.classList.toggle('go', !!(S.dash && S.dash.go && S.road)); }
  function drawScene(s, dt, now) {
    if (S.gfx === 'off' || noScene || S.view !== 'listen') { setScene(false); return false; }
    if (!scene3) { try { scene3 = Scene3D.create(sceneCv); } catch (e) { console.warn('3D', e); } if (!scene3) { noScene = true; setScene(false); return false; } scene3.cap(S.gfx === 'save' ? .6 : 1); }
    const id = S.preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && S.preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
    if (badId === id || scene3.state() === 'none') { setScene(false); return false; } setScene(true); const wait = scene3.state() !== 'ready'; if ($('sceneMsg').hidden === wait) $('sceneMsg').hidden = !wait;
    if (now > tBox) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), b = $('sceneGap').getBoundingClientRect(); gap = { W: a.width, H: a.height, F: { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) } }; }
    /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
    rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = s.s; rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
    const boom = takeBang(), max = Math.ceil(S.cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; if (!gap || gap.W < 20) return true;
    scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: S.ctl.brake, gear: s.gear, cvt: !!S.cfg.cvt, rpm: s.rpm, boost: s.map / 1e5 - 1.013, on: running() && s.rpm > 60, max, red: S.cfg.redline, seat: S.cam, d: S.pass.d, place: S.env, bangs: f, calm }, dt, gap.W, gap.H, gap.F); if (S.road) drawStrip(s); return true;
  }
  /* one finger turns the view, two fingers or the wheel zoom, two taps bring it back */
  { const held = new Map(), apart = () => { const [a, b] = [...held.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, grab = () => { const [p] = held.values(), a = sceneCv.getBoundingClientRect(); if (p && held.size === 1) scene3.grab(p.x - a.left, p.y - a.top); };
    sceneCv.addEventListener('pointerdown', e => { if (!scene3 || held.size > 1 || !cam().turn) return; held.set(e.pointerId, { x: e.clientX, y: e.clientY }); sceneCv.setPointerCapture(e.pointerId); grab(); });
    sceneCv.addEventListener('pointermove', e => { const p = held.get(e.pointerId); if (!p) return; const two = held.size > 1, was = two && apart(), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (two) scene3.zoom(apart() / was); else scene3.turn(dx, dy); });
    const up = e => { if (held.delete(e.pointerId)) grab(); }; sceneCv.addEventListener('pointerup', up); sceneCv.addEventListener('pointercancel', up); sceneCv.addEventListener('dblclick', () => scene3 && scene3.home());
    sceneCv.addEventListener('wheel', e => { if (!scene3 || !cam().zoom) return; e.preventDefault(); scene3.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : e.ctrlKey ? .01 : .0015))); }, { passive: false }); }
  on('gfx', () => { if (scene3) scene3.cap(S.gfx === 'save' ? .6 : 1); });
  on('frame', (s, dt, now) => { if (S.view === 'listen') { watchDash(s); if (!drawScene(s, dt, now)) drawRoad(s); } else if (app.classList.contains('scene')) setScene(false); });
}
