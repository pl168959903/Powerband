/* Joins the parts: vehicles in, panels up, then one picture after another. What a part does is written in its own file. */
import { beginSound, tick } from './audio/host.js';
import { runAfter, running, sweeping } from './drive.js';
import { firstPaint, restore } from './edit.js';
import { vehicles } from './io/cars.js';
import { read, whenReady } from './io/store.js';
import { S, begin, byId, emit } from './state.js';
import { VERSION } from './version.js';

import nodata from './ui/nodata.js';
import checks from './ui/checks.js';
import engine from './ui/engine.js';
import crank from './ui/crank.js';
import cockpit from './ui/cockpit.js';
import nav from './ui/nav.js';
import sheets from './ui/sheets.js';
import settings from './ui/settings.js';
import gearbox from './ui/gearbox.js';
import picker from './ui/picker.js';
import loadMachine from './ui/load.js';
import curves from './ui/curves.js';
import data from './ui/data.js';
import angles from './ui/angles.js';
import scenery from './ui/scenery.js';
import listen from './ui/listen.js';
import install from './ui/install.js';
import { SHOTS } from './view3d/cameras/index.js';
import { PLACES } from './view3d/places/index.js';

/* a new panel is added here. They hear of an event in this order: checks first, because the others build on its marks; engine before crank, because it turns the crank */
const PANELS = [checks, engine, crank, cockpit, nav, sheets, settings, gearbox, picker, loadMachine, curves, data, angles, scenery, listen, install];

let last = performance.now(), tSlow = 0, tScope = 0;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1e3); last = now;
  tick(dt, running(), now - tScope > 200); const s = S.snap; if (!s) return;
  runAfter(s); emit('frame', s, dt, now); sweeping(s);
  if (now - tSlow > 100) { tSlow = now; emit('slow', s); }
  if (now - tScope > 200) { tScope = now; emit('scope'); }
}
vehicles.then(({ cars, first }) => {
  begin(cars, first, PLACES, SHOTS); beginSound(); for (const panel of PANELS) panel();
  whenReady(d => {
    const kept = read(d, byId); if (kept) restore(kept); for (const e of document.querySelectorAll('.ver')) e.textContent = 'v' + VERSION;
    firstPaint(); requestAnimationFrame(loop);
  });
  const ro = new ResizeObserver(() => { emit('resize'); emit('refresh'); }); for (const id of ['view', 'charts', 'scope', 'revTicks']) ro.observe(document.getElementById(id));
}, nodata);
