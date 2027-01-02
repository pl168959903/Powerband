/* From one picture to the next (drawn by turnover.js), X.tr: what is under way.
   kind: what changes. step, for another vehicle: hold (the old one is drawn once more, to be kept), out (the beam takes it away), fly (only lines), in (the beam puts the new one there). For another place or light: near (the camera first goes where it has room in the new place too), hold, in.
   was: what was shown before (for place and light). x: 0 to 1, how far the step is. pose: the place by which the camera stands, meanwhile. X.gone: the vehicle is not in the picture.
   With the device set to less motion, behind the start screen and in tests there is none of this */

import { lines } from '../../io/lines.js';
import { Frames } from '../../render/index.js';

export function changing(X) {
  const { C, R, cam, eye, over, shine } = X;
  /* in seconds; DIM: how dark it gets around the lines */
  const OUT = 0.32,
    FLY = 0.62,
    COME = 0.72,
    IN = 0.34,
    LONG = { place: 1.35, time: 1.5, rain: 1.6, clear: 1.5, dip: 0.5 },
    GLIDE = 0.6,
    DIM = 0.42;
  const tight = p => p.camera.far || 1e3;
  function wiresFor(q, id) {
    q.to = id;
    q.lines = null;
    lines(id).then(
      D => {
        if (X.tr === q && q.to === id) over.come((q.lines = D));
      },
      () => {
        if (q.to === id) q.lines = 0;
      }
    );
  }
  /* another vehicle has been asked for: the old one goes at once, whatever the new one still needs */
  function leave(id) {
    if ((X.tr && X.tr.kind !== 'car') || X.tr?.step === 'in') finish();
    if (X.tr) {
      if (X.tr.step === 'fly') {
        if (X.tr.b) over.out(X.tr.lines);
        X.tr.a = X.tr.b ? 0 : X.tr.a;
        X.tr.b = undefined;
      }
      return wiresFor(X.tr, id);
    }
    if (!X.V || !X.shown || X.entry || X.mild || X.full || X.fixed || X.V.id === id || (C.use.inside && X.V.meta.eye)) return;
    const q = (X.tr = { kind: 'car', step: 'hold', x: 0, box: X.V.box, half: X.V.half });
    wiresFor(q, id);
    lines(X.V.id).then(
      D => {
        if (X.tr === q && !q.a) over.out(D);
      },
      () => {}
    );
  }
  /* another place or light, or another vehicle seen from the driver's seat: when all of it is ready */
  function begin(o, p) {
    X.mild = !!o.calm;
    if (!X.shown || !X.V || X.entry || X.mild || X.fixed || X.shown.seat !== o.seat) return false;
    const old = X.placeOf(X.shown.place),
      a = X.lightOf(old, X.shown.air),
      b = X.lightOf(p, o.air),
      same = old === p && a === b;
    if (X.next ? !C.use.inside : same) return false;
    const kind = X.next ? 'dip' : old !== p ? 'place' : !!a.wet !== !!b.wet ? (b.wet ? 'rain' : 'clear') : 'time';
    X.tr = { kind, was: X.shown, x: 0, step: 'hold', pose: tight(p) < tight(old) ? p : old };
    X.shown = { place: o.place, air: o.air, seat: o.seat, set: o.set };
    if (old !== p && tight(p) < tight(old)) {
      X.tr.step = 'near';
      eye.leap(GLIDE);
    }
    return true;
  }
  /* what is drawn meanwhile: the view stays as it is */
  function underWay(o) {
    const q = X.tr,
      { was } = q,
      now = was && q.step !== 'in' ? was : X.shown;
    if (q.kind === 'car') {
      const v = X.next || X.V,
        p = X.placeOf(X.shown.place),
        k = X.needs(p, X.shown.air, X.shown.seat);
      if (!v.known.has(k)) {
        if (!X.job || X.job.v !== v || X.job.k !== k) X.prepare({ v, p, set: X.shown.air, seat: X.shown.seat, k });
        if (X.job) X.job.main = true;
      }
      q.ready = !X.next && X.V.id === q.to && X.V.known.has(k);
    }
    X.gone = q.kind === 'car' && (q.step === 'out' || q.step === 'fly');
    return { ...o, ...now, set: o.seat === X.shown.seat ? o.set : X.shown.set };
  }
  function finish() {
    if (!X.tr) return;
    const q = X.tr;
    X.tr = null;
    X.gone = false;
    for (const t of q.sheets || []) {
      t.pic.dispose();
      t.spot.dispose();
    }
    if (q.aux) {
      q.aux.dispose();
      shine.drop();
    }
    if (q.pose && q.pose !== X.placeOf(X.shown.place)) eye.leap(GLIDE);
    X.fresh = 1;
  }
  /* The picture before is kept as it was while nothing moves. When the vehicle drives or the camera is turned it has to go on as well, and is drawn a second time, smaller */
  function between(o, F, h, dt, inside) {
    const q = X.tr,
      car = q.kind === 'car',
      at0 = X.studio.at,
      sheets = (q.sheets ||= over.sheets(X.mine.A.width, X.mine.A.height)),
      [b, a] = sheets,
      keep = q.step === 'hold',
      d = Math.min(dt, 1 / 24);
    if (q.step === 'near') {
      X.develop(X.mine, null, C, cam, F, h, o, dt, X.fresh);
      if (!eye.gliding) q.step = 'hold';
      return;
    }
    X.develop(X.mine, keep ? b.pic : a.pic, C, cam, F, h, o, dt, X.fresh);
    over.note(R, X.mine.A, X.fromCar(cam), keep ? b : a);
    const sees = [...cam.matrixWorld.elements, cam.fov];
    if (keep) q.sees = sees;
    else if (q.step !== 'fly' && (q.live ||= q.kind !== 'dip' && (o.v > 0.01 || sees.some((x, i) => Math.abs(x - q.sees[i]) > 2e-3)))) {
      const was = q.was || X.shown,
        g = X.gone,
        at1 = X.studio.at,
        first = !q.aux;
      q.aux ||= new Frames(Math.max(2, (X.mine.A.width * 0.6) | 0), Math.max(2, (X.mine.A.height * 0.6) | 0));
      X.aside({ v: X.V, p: X.placeOf(was.place), set: was.air }, () => {
        X.studio.at = at0;
        X.gone = car && q.step === 'in';
        X.V.root.visible = !X.gone;
        X.dress(o, inside, 0);
        X.develop(q.aux, b.pic, C, cam, F, h, o, dt, first);
        over.note(R, q.aux.A, X.fromCar(cam), b);
        X.gone = g;
      });
      X.studio.at = at1;
      X.V.root.visible = !X.gone;
    }
    const { min, max } = q.box || X.V.box,
      x = max.x + 0.2 + (min.x - max.x - 0.4) * q.x,
      lit = car ? (q.step === 'fly' ? DIM : q.step === 'in' ? DIM * (1 - q.x) : keep ? 0 : DIM * q.x) : 0;
    over.blend(
      R,
      b,
      keep ? b : a,
      car
        ? { kind: 'car', k: q.step === 'fly' ? -1e5 : keep ? 1e5 : x, from: q.step === 'in' ? -1 : 1, dim: lit, half: q.half }
        : { kind: q.kind, k: keep ? 0 : q.kind === 'place' ? 0.7 * (Math.exp(8 * q.x ** 1.5) - 1) : q.x },
      X.fromCar(cam),
      null
    );
    if (car && !keep)
      over.lines(
        R,
        X.fromCar(cam),
        {
          a: q.step === 'in' || q.a >= 1 ? undefined : q.a || 0,
          b: q.step === 'in' ? 1 : q.b,
          beam: q.step === 'fly' ? -99 : x,
          part: q.step === 'in' ? -1 : 1,
          on: q.step === 'in' ? a : b,
          W: X.mine.A.width,
          H: X.mine.A.height,
          fine: X.ratio * 0.8
        },
        null
      );
    /* on to the next */
    if (!car) {
      if (keep) {
        q.step = 'in';
        if (X.next) X.change();
      } else if ((q.x += d / LONG[q.kind]) >= 1) finish();
      return;
    }
    if (keep) q.step = 'out';
    else if (q.step === 'out') {
      if ((q.x += d / OUT) >= 1) {
        q.step = 'fly';
        q.a = 0;
        q.live = false;
      }
    } else if (q.step === 'fly') {
      q.a = Math.min(1, q.a + d / FLY);
      if (X.next && X.next.id === q.to) {
        eye.leap(GLIDE);
        X.change();
        q.box = X.V.box;
        q.half = X.V.half;
      }
      if (q.lines && q.a > 0.3) q.b = Math.min(1, (q.b || 0) + d / COME);
      if (q.ready && !eye.gliding && (q.lines === 0 || q.b >= 1)) {
        q.step = 'in';
        q.x = 0;
        q.sheets = [a, b];
        q.sees = sees;
      }
    } else if ((q.x += d / IN) >= 1) finish();
  }

  return { leave, begin, underWay, finish, between };
}
