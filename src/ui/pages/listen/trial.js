/* 效能測試: what does each effect cost on this device? How that is measured stands in render/trial.js, which knows nothing of vehicles. Here is the way that is gone for it: the vehicle in use, at a steady speed through the race track on a rainy night. The settings of the user are neither read nor changed, and the engine is left alone. */
import { trial as measure } from '../../../render/index.js';
import { MOST, S, on } from '../../../state.js';

const WHERE = { place: 'race', air: { time: 'night', weather: 'rain' } };
/* FROM: metres along the road, SPEED: metres a second */
const FROM = 0, SPEED = 80, RING = 600;

/* what the page does besides drawing, ms for each picture (app.js) */
let page = 0;
on('worked', ms => { page = ms; });

/* scene: view3d/scene.js.  size: { W, H, F }, as for its frame().  tell, note, and what it gives: render/trial.js */
export function trial(scene, { W, H, F }, tell, note) {
  const view = S.cams.find(c => c.shot.rig === 'car' && !c.shot.inside && !c.shot.part) || S.cams[0], set = Object.fromEntries((view.settings || []).filter(q => 'value' in q && typeof q.value !== 'function').map(q => [q.id, q.value]));
  const { redline, gears, cvt } = S.cfg, still = { ...WHERE, seat: view.id, set, v: SPEED, thr: 1, brk: 0, gear: gears.length, cvt: !!cvt, rpm: redline * .9, boost: 0, on: true, max: Math.ceil(redline * 1.06 / 1000) * 1000, red: redline, bangs: 0, calm: false, easy: false };
  let x = FROM;
  return measure({
    start() { x = FROM; },
    draw(dt) {
      const was = scene.drawn, t = performance.now();
      x += SPEED * dt;
      scene.frame({ ...still, s: x - RING * Math.round(x / RING), at: [x, 0, 0] }, dt, W, H, F);
      return scene.drawn > was ? performance.now() - t : null;
    },
    tune: own => scene.tune({ level: 'high', own, goal: () => 60 }),
    ready: () => !scene.busy() && !scene.stats().shapes.left,
    room: scene.room,
    stats: scene.stats,
    cap: S.look.fps < MOST ? 1e3 / S.look.fps : 0,
    page: () => page
  }, tell, note);
}
