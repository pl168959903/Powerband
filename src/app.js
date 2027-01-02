/* Joins the parts: vehicles in, panels up, then one picture after another. What a part does is written in its own file. start.js, the way in, calls it behind the start screen */
import { beginSound, tick } from './audio/host.js';
import follow from './diary/follow.js';
import marks from './diary/mark.js';
import { runAfter, running, sweeping, waiting } from './drive.js';
import { firstPaint, loadCar, restore } from './edit.js';
import { vehicles } from './io/cars.js';
import { read, whenReady } from './io/store.js';
import { log } from './log.js';
import { S, begin, byId, emit, on } from './state.js';
import { calm, moves } from './util.js';
import { NAME } from './version.js';

import tree from './ui/index.js';
import frame from './ui/frame/index.js';
import menus from './ui/frame/menus.js';
import deck from './ui/deck.js';
import dev from './ui/dev/index.js';
import settings from './ui/settings/index.js';
import picker from './ui/picker.js';
import install from './ui/install.js';
import { SHOTS } from './ui/pages/listen/views/index.js';
import { PLACES } from './view3d/places/index.js';

/* What stands on every page. They hear of an event in this order: the frame with all its pages first, because the page 引擎 turns the crank that the settings show; settings before install, whose button it holds; the log last, when all is as it will be. A new page or view does not come here: see ui/frame/tree.js */
const PANELS = [frame(tree), deck, menus, settings, picker, install, dev, follow, marks];

const motion = was => { moves(S.look.play); if (calm !== was) S.still = calm; }; on('look', () => motion(calm));      // still: the drawn engine stands as well
let last = performance.now(), tSlow = 0, tScope = 0, due = 0, beat = 0; const gaps = [];
/* how many pictures a second the browser gives at best: from the shorter ones of the last gaps between two of them. It only goes up, until the page has been away */
function measure(now) { const d = now - beat; beat = now; if (d > 2 && d < 60) gaps.push(d); if (gaps.length < 60) return; gaps.sort((a, b) => a - b); const hz = 1e3 / (gaps.slice(6, 30).reduce((a, b) => a + b) / 24); gaps.length = 0; if (hz > S.hz || S.hz === 60) S.hz = hz; }
document.addEventListener('visibilitychange', () => { gaps.length = 0; S.hz = 60; });
function loop(now) {
  requestAnimationFrame(loop); measure(now); const gap = S.look.fps && 1e3 / S.look.fps; if (gap) { if (now < due - 2) return; due = now - due > gap ? now + gap : due + gap; } const dt = Math.min(.05, (now - last) / 1e3); last = now;
  const t0 = performance.now(); tick(dt, running(), now - tScope > 200, waiting()); const s = S.snap; if (!s) return;
  runAfter(s); emit('frame', s, dt, now); sweeping(s);
  if (now - tSlow > 100) { tSlow = now; emit('slow', s); }
  if (now - tScope > 200) { tScope = now; emit('scope'); }
  emit('worked', performance.now() - t0);
}
/* id: the vehicle to begin with. Resolves when everything stands, to the state and what is needed to listen to it and to take another vehicle; to null when there are no vehicles */
export default id => vehicles.then(({ cars, first }) => new Promise(ok => {
  begin(cars, first, PLACES, SHOTS); beginSound(); for (const panel of PANELS) panel();
  whenReady(d => {
    restore(read(d, byId), id); motion(); if (S.gfx !== 'off') { S.view = 'listen'; emit('view'); } for (const e of document.querySelectorAll('.ver')) e.textContent = NAME;
    firstPaint(); last = performance.now(); requestAnimationFrame(loop); ok({ S, on, emit, loadCar });
  });
  const ro = new ResizeObserver(() => { emit('resize'); emit('refresh'); }); for (const id of ['view', 'charts', 'scope', 'revTicks']) ro.observe(document.getElementById(id));
}), e => { log.error('車輛資料', '讀不到', e); nodata(); return null; });

/* shown when the vehicle data cannot be read */
function nodata() {
  const m = document.createElement('p'); m.id = 'noData'; m.setAttribute('role', 'alert'); m.append('讀不到車輛資料，請確認網路後再試一次。', Object.assign(document.createElement('button'), { type: 'button', textContent: '重新載入', onclick: () => location.reload() })); document.body.append(m);
}
