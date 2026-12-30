/* Joins the parts: vehicles in, panels up, then one picture after another. What a part does is written in its own file. start.js, the way in, calls it behind the start screen */
import { beginSound, tick } from './audio/host.js';
import { runAfter, running, sweeping } from './drive.js';
import { firstPaint, loadCar, restore } from './edit.js';
import { vehicles } from './io/cars.js';
import { read, whenReady } from './io/store.js';
import { S, begin, byId, emit, on } from './state.js';
import { VERSION } from './version.js';

import nodata from './ui/nodata.js';
import tree from './ui/index.js';
import frame from './ui/frame/index.js';
import menus from './ui/frame/menus.js';
import deck from './ui/deck.js';
import settings from './ui/settings/index.js';
import picker from './ui/picker.js';
import install from './ui/install.js';
import { SHOTS } from './ui/pages/listen/views/index.js';
import { PLACES } from './view3d/places/index.js';

/* What stands on every page. They hear of an event in this order: the frame with all its pages first, because the page 引擎 turns the crank that the settings show; settings before install, whose button it holds. A new page or view does not come here: see ui/frame/tree.js */
const PANELS = [frame(tree), deck, menus, settings, picker, install];

let last = performance.now(), tSlow = 0, tScope = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1e3); last = now;
  tick(dt, running(), now - tScope > 200); const s = S.snap; if (!s) return;
  runAfter(s); emit('frame', s, dt, now); sweeping(s);
  if (now - tSlow > 100) { tSlow = now; emit('slow', s); }
  if (now - tScope > 200) { tScope = now; emit('scope'); }
}
/* id: the vehicle to begin with. Resolves when everything stands, to the state and what is needed to listen to it and to take another vehicle; to null when there are no vehicles */
export default id => vehicles.then(({ cars, first }) => new Promise(ok => {
  begin(cars, first, PLACES, SHOTS); beginSound(); for (const panel of PANELS) panel();
  whenReady(d => {
    restore(read(d, byId), id); if (S.gfx !== 'off') { S.view = 'listen'; emit('view'); } for (const e of document.querySelectorAll('.ver')) e.textContent = 'v' + VERSION;
    firstPaint(); last = performance.now(); requestAnimationFrame(loop); ok({ S, on, emit, loadCar });
  });
  const ro = new ResizeObserver(() => { emit('resize'); emit('refresh'); }); for (const id of ['view', 'charts', 'scope', 'revTicks']) ro.observe(document.getElementById(id));
}), () => { nodata(); return null; });
