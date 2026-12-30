/* The picture of the page 觀賞: the vehicle seen from the view in use, in 3D where that is possible, else as a map. */
import * as Scene3D from '../../../view3d/scene.js';
import { listen, takeBang } from '../../../audio/host.js';
import { running } from '../../../drive.js';
import { Core } from '../../../sim/core.js';
import { S, airOf, at, cam, chosen, emit, on } from '../../../state.js';
import { $ } from '../../frame/dom.js';
import { roadmap } from './roadmap.js';
import { stock, work } from '../../frame/thumbs.js';
import { calm, clamp } from '../../../util.js';

export default function () {
  /* view3d/scene.js draws the picture, the map steps in when that is not possible */
  const { drawRoad, drawStrip } = roadmap();
  let scene3 = null, making = false, noScene = false, badId = '', retry = 0, failed = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 }, told, since = 0, still = false;
  const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
  function setScene(on) { if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); } app.classList.toggle('turns', !!cam().shot.turn); }
  /* during a run past the listener the pitch stands where the shots are chosen */
  const room = () => { app.classList.toggle('dash', !!S.dash && S.view === 'listen'); tBox = 0; }; for (const e of ['ear', 'view', 'resize']) on(e, room);
  /* what the picture still lacks, for whoever waits for it (the start screen, the chip here): { step: wait | read | sky | make, part, done, all, what, place }; { step: 'there' } with the camera and the road as lines once it is complete; false when there is none */
  const chip = $('sceneMsg'), NAMES = { wait: '準備畫面', read: '載入車輛', sky: '佈置場景', make: '準備畫面' };
  function tell(m, now) {
    if (m === null) { if (told === null) return; emit('making', { step: 'there', road: at.place.outline, gpu: scene3.debug().gpu ? 'WebGPU' : 'WebGL' }); } else if (m || told !== m) emit('making', m);
    if (!m) { told = m; chip.hidden = true; return; } if (!told) since = now; told = m; if (chip.hidden) { if (now - since < 250) return; chip.hidden = false; } const [t, i] = chip.children, part = m.step === 'read' ? m.all ? m.done / m.all : 0 : m.part || 0, name = NAMES[m.step]; if (t.textContent !== name) t.textContent = name; i.style.transform = `scaleX(${part})`;
  }
  /* Behind the start screen (start.js). stock: whoever has something to get ready adds it: { id, name, run(tell) }, tell(part, count, say) answers false when nobody waits any more. Here it is every view in every place and light, first the shaders, then the pictures for the menus.
     curtain: true while nobody can see the picture, so none is drawn. enter: the way in begins; who can says where the camera stands (lens) and lets the picture come together (go) */
  const all = () => S.places.flatMap(p => (p.settings || []).reduce((l, q) => q.options ? l.flatMap(a => q.options.map(o => ({ ...a, [q.id]: o[0] }))) : l, [{}]).flatMap(air => S.cams.map(c => ({ place: p.id, air, seat: c.id, shot: c.id })))), where = q => { const p = S.places.find(p => p.id === q.place); return [p.name, ...(p.settings || []).filter(s => s.options).map(s => s.options.find(o => o[0] === q.air[s.id])[1])].join('・'); }, up = () => scene3 && !noScene && scene3.ready() && app.classList.contains('scene');
  on('stock', l => { if (!up()) return; l.push({ id: 'all', name: '編譯著色器', run: tell => scene3.stock(all(), q => tell(q.part, `${q.done}／${q.all} 組`, q.q ? where(q.q) : '其他車輛的材質')) }, { id: 'pics', name: '拍選單預覽圖', run: tell => stock(scene3, all(), (i, n, q) => tell(i / n, `${i}／${n} 張`, `${where(q)}・${S.cams.find(c => c.id === q.shot).shot.name}`)) }); });
  on('curtain', v => { still = v; tBox = 0; }); on('enter', o => { still = false; tBox = 0; if (calm || !up() || S.view !== 'listen') return; scene3.arrive(); o.go = () => scene3.arrive(true); o.lens = () => { const b = sceneCv.getBoundingClientRect(); return { ...scene3.lens(), road: at.place.outline, box: { x: b.left, y: b.top, w: b.width, h: b.height }, W: innerWidth, H: innerHeight }; }; });
  function drawScene(s, dt, now) {
    if (S.view !== 'listen') { setScene(false); return false; } if (S.gfx === 'off' || noScene) { tell(false); setScene(false); return false; }
    /* getting hold of the graphics chip takes a moment */
    if (!scene3) { if (!making) { making = true; Scene3D.create(sceneCv, S.cams).catch(e => { console.warn('3D', e); return null; }).then(q => { scene3 = q; noScene = !q; if (q) q.cap(S.gfx === 'save' ? .6 : 1); }); } setScene(true); tell({ step: 'wait' }, now); return true; }
    const id = S.preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && S.preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
    if (badId === id || scene3.state() === 'none') { tell(false); setScene(false); return false; } setScene(true); if (still && told === null) return true;
    if (now > tBox) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), b = $('sceneGap').getBoundingClientRect(); gap = { W: a.width, H: a.height, F: { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) } }; }
    /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
    rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = s.s; rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
    const boom = takeBang(), max = Math.ceil(S.cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; if (!gap || gap.W < 20) return true;
    try { scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: S.ctl.brake, gear: s.gear, cvt: !!S.cfg.cvt, rpm: s.rpm, boost: s.map / 1e5 - 1.013, on: running() && s.rpm > 60, max, red: S.cfg.redline, seat: S.cam, set: chosen(), place: S.env, air: airOf(), bangs: f, calm }, dt, gap.W, gap.H, gap.F); work(scene3, now); tell(scene3.report(), now); failed = 0; } catch (e) { console.error('3D', e); if (++failed > 2) { noScene = true; tell(false); } }      /* a picture that fails every time must not take the engine and the buttons along: the map steps in */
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
