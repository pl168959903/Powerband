/* The picture of the page 觀賞: the vehicle seen from the view in use, in 3D where that is possible, else as a map. */
import * as Scene3D from '../../../view3d/scene.js';
import { listen, rolls, takeBang } from '../../../audio/host.js';
import { running } from '../../../drive.js';
import { log, sayer } from '../../../log.js';
import { Core } from '../../../sim/core.js';
import { MOST, S, airOf, at, cam, chosen, emit, on } from '../../../state.js';
import { $ } from '../../frame/dom.js';
import { pause } from './rest.js';
import { roadmap } from './roadmap.js';
import { previews } from './previews.js';
import { trial } from './trial.js';
import { every } from '../../frame/thumbs.js';
import { calm, clamp } from '../../../util.js';

export default function () {
  /* view3d/scene.js draws the picture, the map steps in when that is not possible */
  const { drawRoad, drawStrip } = roadmap();
  let scene3 = null, making = false, noScene = false, badId = '', retry = 0, failed = 0, tBox = 0, gap = null, rs = { s: 0, v: 0 }, told, since = 0, until = 0, still = false, held = false, covered = false, spare = 0, drew = 0;
  /* Another vehicle (src/edit.js, loadCar): the engine is started when it stands there, all of it, or at once where there is no picture. The road rolls on to a stop meanwhile. off: so many metres the picture is then ahead of what the engine reports; whoever stands beside the road sees the vehicle glide back to them, for all others it makes no difference */
  let gate = null, coast = 0, off = 0, back = null; const STOP = .6, BACK = .7, through = () => { gate?.ok(); gate = null; };
  on('swap', o => { through(); if (o.first || S.view !== 'listen' || S.gfx === 'off' || noScene || !app.classList.contains('scene')) return; if (!calm && rs.v > .5) coast = rs.v / STOP; o.ready = new Promise(ok => { gate = { id: S.preset.id, ok }; }); });
  on('ear', () => { if (S.road && !coast) off = 0; });
  function roll(s, dt) {
    if (coast) { rs.v = Math.max(0, rs.v - coast * dt); rs.s = near(rs.s + rs.v * dt); if (!rs.v) { coast = 0; off = near(rs.s - s.s); back = S.road ? { from: off, at: 0 } : null; } return; }
    if (back) { back.at = Math.min(1, back.at + dt / BACK); off = back.from * (1 - back.at * back.at * (3 - 2 * back.at)); if (back.at >= 1) back = null; }
    /* the engine reports its place some sixty times a second; between reports the vehicle rolls on */
    rs.v += (s.v - rs.v) * Math.min(1, dt * 20); rs.s = near(rs.s + rs.v * dt); const e = near(s.s + off - rs.s); if (Math.abs(e) > 4 || s.v < .01) { rs.s = near(s.s + off); rs.v = s.v; } else rs.s = near(rs.s + e * Math.min(1, dt * 8));
  }
  /* The settings of the picture: the level, and the effects that are set by hand (render/options.js). goal: so many pictures a second; more than the browser gives is no use trying */
  let seen = 0;
  function tune() {
    if (!scene3 || S.gfx === 'off') return;
    const { fps, own, fx } = S.look;
    scene3.tune({ level: S.gfx, own: own ? fx : {}, goal: () => Math.min(fps < MOST ? fps : 60, S.hz) });
  }
  const sceneCv = $('sceneCv'), app = $('app'), LOOP2 = Core.LOOP * 2, near = x => ((x + Core.LOOP) % LOOP2 + LOOP2) % LOOP2 - Core.LOOP;
  function setScene(on) { if (!on) through(); if (app.classList.contains('scene') !== on) { app.classList.toggle('scene', on); tBox = 0; if (!on && scene3) scene3.pause(); } app.classList.toggle('turns', !!cam().shot.turn); }
  /* during a run past the listener the pitch stands where the shots are chosen */
  const room = () => { app.classList.toggle('dash', !!S.dash && S.view === 'listen'); tBox = 0; }; for (const e of ['ear', 'view', 'resize']) on(e, room);
  /* what the picture still lacks, for whoever waits for it (the start screen, the chip here): { step: wait | read | sky | make, part, done, all, what, place }; { step: 'there' } with the camera and the road as lines once it is complete; false when there is none */
  const pre = previews(), chip = $('sceneMsg'), NAMES = { wait: '準備畫面', read: '載入車輛', make: '準備畫面' };
  function tell(m, now) {
    if (m === null) { if (told !== null) emit('making', { step: 'there', road: at.place.outline, gpu: scene3.debug().gpu ? 'WebGPU' : 'WebGL' }); } else if (m || told !== m) emit('making', m);
    if (!m) { told = m; const p = m === null && !S.dash ? pre.part() : null; if (p !== null) { until = now + 500; write(`正在渲染預覽圖 ${Math.floor(p * 100)}%`, p); } else if (now > until) chip.hidden = true; else if (!chip.hidden) write('正在渲染預覽圖 100%', 1); return; } if (!told) since = now; told = m; if (m.quiet && now - since < 3000) { chip.hidden = true; return; } if (chip.hidden && now - since < 900) return; until = 0; write(NAMES[m.step], m.step === 'read' ? m.all ? m.done / m.all : 0 : m.part || 0);
  }
  function write(name, part) { chip.hidden = false; const [t, i] = chip.children; if (t.textContent !== name) t.textContent = name; i.style.transform = `scaleX(${part})`; }
  /* Behind the start screen (start.js). stock: whoever has something to get ready adds it: { id, name, run(tell) }, tell(part, count, say): how far it is; what it gives is waited for, so that all of this can rest for a moment. Here it is the shaders of every view in every place and light.
     curtain: true while nobody can see the picture, so none is drawn. next: another vehicle may be the one to go in with; o.ready resolves when it could be shown at once, o.keep is to stay as ready as it is. enter: the way in begins; who can says where the camera stands (lens) and lets the picture come together (go) */
  const where = q => { const p = S.places.find(p => p.id === q.place); return [p.name, ...(p.settings || []).filter(s => s.options).map(s => s.options.find(o => o[0] === q.air[s.id])[1])].join('・'); }, up = () => scene3 && !noScene && scene3.ready() && app.classList.contains('scene');
  const at3 = () => ({ place: S.env, air: airOf(), seat: S.cam });
  on('stock', l => { if (up()) l.push({ id: 'all', name: '編譯其他場景', run: tell => scene3.stock(every(S.places, S.cams), q => tell(q.part, `${q.done}／${q.all} 組`, q.q ? where(q.q) : '其他車輛的材質')).finally(() => made = true) }, { id: 'pics', name: '渲染預覽圖', run: portraits }); });
  /* No picture for a button before all shaders are there (made): what it lacks would have to be made at once, and that holds up the graphics chip for everything on the screen, for seconds on a computer (reported 2026-12-31). came: the vehicles that were shown until then; theirs are taken together with those of the one in use */
  let made = false, came = []; on('next', o => { if (!up()) return; came = made ? came.filter(id => id === o.keep) : [o.keep, o.id]; o.ready = scene3.spare(o.id, at3(), o.keep).then(async ok => { if (ok && made) await pre.ahead(scene3, o.id); return ok; }); });
  async function portraits(tell) {
    const did = new Set(), l = () => [...new Set([S.preset.id, ...came.filter(Boolean)])];
    for (let id; id = l().find(id => !did.has(id));) { const n0 = did.size, of = n0 + l().filter(id => !did.has(id)).length, { name } = S.cars.find(c => c.id === id); did.add(id); await pre.ahead(scene3, id, (n, all) => all && tell((n0 + n / all) / of, `${n}／${all} 張`, name)); }
  }
  on('entered', () => { if (scene3) scene3.spare(); });
  on('curtain', v => { still = v; tBox = 0; }); on('enter', o => { still = false; tBox = 0; if (calm || !up() || S.view !== 'listen') return; scene3.arrive(); o.go = () => scene3.arrive(true); o.lens = () => { const b = sceneCv.getBoundingClientRect(); return { ...scene3.lens(), road: at.place.outline, box: { x: b.left, y: b.top, w: b.width, h: b.height }, W: innerWidth, H: innerHeight }; }; });
  /* the pictures of all vehicles, for whoever asks (ui/settings/previews.js). No picture of the scene is drawn meanwhile */
  on('prerender', o => {
    if (!scene3 || noScene || !scene3.ready()) return;
    o.done = (async () => { held = true; try { while (scene3.busy() && app.classList.contains('scene')) await new Promise(ok => setTimeout(ok, 50)); still = true; return await pre.everything(scene3, at3(), o.tell); } finally { held = still = false; tBox = 0; } })();      // held: what is changing at the moment is brought to its end first, though nobody sees it
  });
  /* what each effect costs on this device, for whoever asks (ui/settings/trial.js): it drives the scene by itself, and afterwards all is as it was */
  on('trial', o => {
    if (!scene3 || noScene || still || !gap || !scene3.ready() || S.view !== 'listen' || !app.classList.contains('scene')) return;
    o.done = (async () => { held = true; try { while (scene3.busy()) await new Promise(ok => setTimeout(ok, 50)); still = true; S.rest = 0; scene3.clock(true); return await trial(scene3, gap, o.tell, o.note); } finally { held = still = false; tBox = 0; tune(); clock(); } })();
  });
  function drawScene(s, dt, now) {
    if (S.view !== 'listen') { setScene(false); return false; } if (S.gfx === 'off' || noScene) { tell(false); setScene(false); return false; }
    /* getting hold of the graphics chip takes a moment */
    if (!scene3) { if (!making) { making = true; Scene3D.create(sceneCv, S.cams, { say: sayer('3D') }).catch(e => { console.error('3D', e); return null; }).then(q => { scene3 = q; noScene = !q; if (!q) log.error('3D', '沒有 3D 畫面，改用示意圖'); tune(); clock(); }); } setScene(true); tell({ step: 'wait' }, now); return true; }
    const id = S.preset.id; if (scene3.wants() !== id && (badId !== id || now > retry)) { badId = ''; scene3.load(id).then(ok => { if (!ok && S.preset.id === id) { badId = id; retry = performance.now() + 2e4; } }); }
    if (badId === id || scene3.state() === 'none') { tell(false); setScene(false); return false; } setScene(true); if (still && told === null) return true;
    if (now > tBox || covered) { tBox = now + 250; const a = sceneCv.getBoundingClientRect(), d = document.querySelector('dialog[open]')?.getBoundingClientRect(); covered = !!d && d.left < a.left + 1 && d.top < a.top + 1 && d.right > a.right - 1 && d.bottom > a.bottom - 1; const b = $('sceneGap').getBoundingClientRect(); gap = { W: a.width, H: a.height, F: { x: b.left - a.left, y: b.top - a.top, w: b.width, h: Math.max(44, b.height) } }; }
    roll(s, dt); spare += dt; { const on = running(), wait = pause(now, { on, moves: s.v > .01 || !!(coast || back || gate || S.dash), busy: scene3.busy() || pre.busy() || !chip.hidden /* only tell() puts that away, and it comes with a picture */, alive: scene3.alive(), covered: covered && !held }); S.rest = wait ? isFinite(wait) ? 1 : 2 : 0; if (wait && now - drew < wait - 5) return true; drew = now; }
    const boom = takeBang(), max = Math.ceil(S.cfg.redline * 1.06 / 1000) * 1000, f = boom ? clamp((boom - 1.4) / 7.5, 0, 1.2) : 0; if (!gap || gap.W < 20) return true;
    try { scene3.frame({ s: rs.s, v: rs.v, thr: s.thr, brk: S.ctl.brake, gear: s.gear, cvt: !!S.cfg.cvt, rpm: s.rpm, boost: s.map / 1e5 - 1.013, on: running() && s.rpm > 60, max, red: S.cfg.redline, seat: S.cam, set: chosen(), place: S.env, air: airOf(), bangs: f, calm, easy: S.rest > 0 }, spare, gap.W, gap.H, gap.F); spare = 0; if (scene3.drawn !== seen) { seen = scene3.drawn; emit('drew', scene3.gpu ? 'WebGPU' : 'WebGL'); pre.work(scene3, now, !scene3.busy() && scene3.stands(id) && !S.dash, s.v > .5); } tell(scene3.report(), now); if (gate && scene3.stands(gate.id)) through(); failed = 0; } catch (e) { console.error('3D', e); if (++failed > 2) { noScene = true; log.error('3D', '連續畫不出來，改用示意圖'); tell(false); } }      /* a picture that fails every time must not take the engine and the buttons along: the map steps in */
    if (S.dash) drawStrip(s); return true;
  }
  /* one finger turns the view, two fingers or the wheel zoom, two taps bring it back */
  { const held = new Map(), apart = () => { const [a, b] = [...held.values()]; return Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)); }, grab = () => { const [p] = held.values(), a = sceneCv.getBoundingClientRect(); if (p && held.size === 1) scene3.grab(p.x - a.left, p.y - a.top); };
    sceneCv.addEventListener('pointerdown', e => { if (!scene3 || held.size > 1 || !cam().shot.turn) return; held.set(e.pointerId, { x: e.clientX, y: e.clientY }); sceneCv.setPointerCapture(e.pointerId); grab(); });
    sceneCv.addEventListener('pointermove', e => { const p = held.get(e.pointerId); if (!p) return; const two = held.size > 1, was = two && apart(), dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (two) scene3.zoom(apart() / was); else scene3.turn(dx, dy); });
    const up = e => { if (held.delete(e.pointerId)) grab(); }; sceneCv.addEventListener('pointerup', up); sceneCv.addEventListener('pointercancel', up); sceneCv.addEventListener('dblclick', () => scene3 && scene3.home());
    sceneCv.addEventListener('wheel', e => { if (!scene3 || !cam().shot.zoom) return; e.preventDefault(); scene3.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .04 : e.ctrlKey ? .01 : .0015))); }, { passive: false }); }
  for (const e of ['gfx', 'look']) on(e, tune);
  /* what the picture costs, for the plate and the log. The time of the graphics chip is only measured when somebody wants to see it */
  const clock = () => scene3?.clock(S.dev.on && (S.dev.gpu || S.dev.deep)); for (const e of ['dev', 'boot']) on(e, clock); on('gauge', o => { if (scene3 && !noScene && app.classList.contains('scene')) o.draw = scene3.stats(); });
  on('frame', (s, dt, now) => { let ear = null, way; if (S.view === 'listen') { if (drawScene(s, dt, now)) { ear = scene3 && scene3.ear(); way = scene3?.way(); } else drawRoad(s); } else if (app.classList.contains('scene')) setScene(false); listen(ear); rolls(way); });      // the ear goes where the picture is seen from; without a picture it is at its usual place
}
