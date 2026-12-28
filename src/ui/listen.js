/* The listening place: behind, on board, or at the roadside while the vehicle rushes past the line. In 3D where that is possible, else as a map. */
import * as Scene3D from '../view3d/scene.js';
import { send, setEnv, setPath, takeBang } from '../audio/host.js';
import { endDash, inSpeed, running, startDash, topSpeed, watchDash } from '../drive.js';
import { touched } from '../edit.js';
import { Core } from '../sim/core.js';
import { S, on } from '../state.js';
import { $, fillRange, seg } from './dom.js';
import { roadmap } from './roadmap.js';
import { calm, clamp } from '../util.js';

export default function () {
  $('envSel').replaceChildren(...S.places.map(p => new Option(p.name, p.id)));
  const app3 = () => $('app').classList.contains('scene');
  const EAR = { out: '車尾 3 公尺', in: '駕駛的位置', road: '' }, EAR3 = { out: '，拖曳畫面可以繞著車看，點兩下回正。', in: '，拖曳畫面可以轉頭看，點兩下回正。', road: '' };
  $('envSel').onchange = e => { S.env = e.target.value; setEnv(); touched(); };
  const paintSeat = seg('earSeg', [['road', '路邊'], ['out', '車尾'], ['in', '駕駛']], () => S.road ? 'road' : S.seat, v => { if (v !== 'road') endDash(); S.road = v === 'road'; if (!S.road) S.seat = v; setPath(); paintEar(); touched(); });
  function paintIn() { const v = $('passV'); v.max = Math.round(clamp(topSpeed() * .85, 60, 300) / 5) * 5; v.value = inSpeed(); $('passVo').innerHTML = v.value + ' <small>km/h</small>'; fillRange(v); }
  function paintEar() {
    paintSeat(); $('envSel').value = S.env; $('roadRows').hidden = !S.road; $('earHelp').hidden = S.road; $('earHelp').textContent = EAR[S.seat] + (app3() ? EAR3[S.seat] : '。');
    paintIn(); $('passD').value = S.pass.d; $('passDo').innerHTML = S.pass.d + ' <small>m</small>'; fillRange($('passD')); $('dash').textContent = S.dash ? '停止' : '衝線';
  }
  $('passD').oninput = e => { S.pass.d = +e.target.value; send({ road: { d: S.pass.d } }); paintEar(); touched(); }; $('passV').oninput = e => { S.pass.v0 = +e.target.value; paintIn(); touched(); };
  $('dash').onclick = startDash;
  on('cfg', paintEar); on('ear', paintEar); on('view', paintEar); on('boot', paintEar);

  /* the same place in 3D: view3d/scene.js draws it, the map steps in when that is not possible */
  const { drawRoad, drawStrip } = roadmap();
  let scene3 = null, noScene = false, badId = '', retry = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 };
  const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
  function setScene(on) { if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); paintEar(); } app.classList.toggle('trk', S.road); app.classList.toggle('go', !!(S.dash && S.dash.go && S.road)); }
  function drawScene(s, dt, now) {
    if (S.gfx === 'off' || noScene || S.view !== 'listen') { setScene(false); return false; }
    if (!scene3) { try { scene3 = Scene3D.create(sceneCv); } catch (e) { console.warn('3D', e); } if (!scene3) { noScene = true; setScene(false); return false; } scene3.cap(S.gfx === 'save' ? .6 : 1); }
    const id = S.preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && S.preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
    if (badId === id || scene3.state() === 'none') { setScene(false); return false; } setScene(true); const wait = scene3.state() !== 'ready'; if ($('sceneMsg').hidden === wait) $('sceneMsg').hidden = !wait;
    if (now > tBox) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), b = $('sceneGap').getBoundingClientRect(); gap = { W: a.width, H: a.height, F: { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) } }; }
    /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
    rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = s.s; rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
    const boom = takeBang(), max = Math.ceil(S.cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; if (!gap || gap.W < 20) return true;
    scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: S.ctl.brake, gear: s.gear, cvt: !!S.cfg.cvt, rpm: s.rpm, on: running() && s.rpm > 60, max, red: S.cfg.redline, seat: S.road ? 'road' : S.seat, d: S.pass.d, place: S.env, bangs: f, calm }, dt, gap.W, gap.H, gap.F); if (S.road) drawStrip(s); return true;
  }
  { let p = null; sceneCv.addEventListener('pointerdown', e => { if (S.road || p) return; p = { id: e.pointerId, x: e.clientX, y: e.clientY }; sceneCv.setPointerCapture(e.pointerId); }); sceneCv.addEventListener('pointermove', e => { if (!p || e.pointerId !== p.id) return; const k = S.seat === 'in' ? -.0035 : .0075; scene3.turn((e.clientX - p.x) * k, (e.clientY - p.y) * (S.seat === 'in' ? .003 : .006)); p.x = e.clientX; p.y = e.clientY; });
    const up = e => { if (p && e.pointerId === p.id) p = null; }; sceneCv.addEventListener('pointerup', up); sceneCv.addEventListener('pointercancel', up); sceneCv.addEventListener('dblclick', () => scene3 && scene3.home()); }
  on('gfx', () => { if (scene3) scene3.cap(S.gfx === 'save' ? .6 : 1); });
  on('frame', (s, dt, now) => { if (S.view === 'listen') { watchDash(s); if (!drawScene(s, dt, now)) drawRoad(s); } else if (app.classList.contains('scene')) setScene(false); });
}
