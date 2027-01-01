/* Pictures that are taken beside the one in use: a vehicle parked in a place */

import * as T from '../../../three.js';
import { camera } from '../camera.js';
import { steady } from '../lens.js';
import { Frames } from '../render/index.js';
import { pixels } from './chip.js';

export function stills(X) {
  const { R, gpu, grade, shots } = X;
  let sheet = null;
  /* a still of w by h pixels: the vehicle parked in a place, by one of the shots with its default settings: for the buttons of the menus (ui/pages/listen/previews.js) and the list of vehicles (dev/pics.mjs); here everything is made ready with it (whole). The picture in use does not notice.  Gives the pixels, or nothing when it cannot be done now. It is drawn twice as large: that smooths the edges.
     of: another vehicle that is at hand (spare). Nothing is made ready for it beforehand: behind the start screen the shaders of every place and view have been made (stock), and what is left takes a few thousandths of a second */
  const cam2 = new T.PerspectiveCamera(40, 1, 0.06, 3000),
    eye2 = camera(cam2, shots);
  const still = (seat, t, out, w, h, all) => grade.best(() => park(seat, t, out, w, h, all), !!all); // as good as it gets, however slow the device is
  function park(seat, t, out, w, h, all) {
    const o = { s: 0, v: 0, thr: 0, brk: 0, on: true, calm: true, still: true, all: !!all, set: {} },
      F = { x: w * 0.02, y: h * 0.04, w: w * 0.96, h: h * 0.92 },
      set = [...X.V.stand];
    X.V.ride(0, 0, 0);
    X.V.turn(0);
    steady(true);
    eye2.pick(seat);
    const back = X.V.rider?.along(!!eye2.C.use.inside && !!X.V.meta.eye);
    try {
      const lit = X.dress(o, !!eye2.C.use.inside && !!X.V.meta.eye, 0);
      if (!t) return;
      eye2.aim(o, 1 / 60, F, { V: X.V, here: X.here, time: 0, fresh: 1, W: w, H: h });
      X.glare(lit);
      if (all) all();
      X.develop(t, out, eye2.C, cam2, F, h, o, 1 / 60, 1);
    } finally {
      X.V.ride(...set);
      back?.();
    }
  }
  async function snap(shot, place, w, h, set, of = X.V?.id) {
    const v = X.V?.id === of ? X.V : X.spares.get(of);
    if (X.dead || X.tr || X.state !== 'ready' || !X.V || !v || !X.here) return null;
    const p = X.placeOf(place);
    if (sheet?.w !== w || sheet.h !== h)
      sheet = { w, h, t: new Frames(2 * w, 2 * h), outs: [1, 2, 3].map(() => new T.RenderTarget(w, h, { depthBuffer: false })) };
    const { t, outs } = sheet,
      out = outs.pop();
    if (!out) return null; // reading one takes a while; the next can be drawn meanwhile, up to three of them
    try {
      X.aside({ v, p, set }, () => still(shot, t, out, w, h));
      return pixels(await R.readRenderTargetPixelsAsync(out, 0, 0, w, h), w, h, gpu);
    } finally {
      outs.push(out);
    }
  }

  return { cam2, still, snap };
}
