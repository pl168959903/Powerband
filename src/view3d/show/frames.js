/* One picture after the other: what it is to show, how the vehicle stands in it, and that no more of them are asked for than the device can draw */

import { clamp } from '../../util.js';
import { TIME } from '../arrive.js';
import { steady } from '../lens.js';
import { RING } from '../math.js';
import { Frames, sharpen } from '../render/index.js';
import { Q } from '../render/quality.js';
import { begin, step } from '../render/tools/steps.js';

export function frames(X) {
  const { C, R, cam, cost, early, eye, fire, grade, queue, say, seen, shapes, shine, springs, way } = X;
  let W = 0,
    H = 0, // the size of the page
    given = 0, // pictures that the chip has not finished yet
    waiting = [], // who wants to know when there is room for another
    owed = 0, // time that went by while none was drawn
    lastS, // where the vehicle was, on the ring
    laps = 0,
    dialT = 1, // since the instruments were drawn
    dialsOf = null, // of which vehicle
    told = 0; // how many missing shaders have been reported
  function size(w, h, r) {
    if (w === W && h === H && r === X.ratio) return;
    X.fresh = 1;
    if (X.entry && (w !== W || h !== H)) X.entry.fit = false;
    W = w;
    H = h;
    X.ratio = r;
    R.setPixelRatio(r);
    R.setSize(w, h, false);
    if (X.mine) {
      X.mine.dispose();
      shine.drop();
    }
    const x = Math.max(2, Math.floor(w * r)),
      y = Math.max(2, Math.floor(h * r));
    X.mine = new Frames(x, y);
    seen.size(x, y);
  }
  /* Slower devices are given less to do (render/quality.js). at: when a picture was finished. busy: the chip had another to finish first, so a long time is not a pause */
  function pace(at, busy, easy) {
    if (easy || X.job || X.entry || X.tr) grade.pause();
    else grade.pace(at, busy);
  }
  /* What is shown of what is asked for: that, or, as long as it is not ready, what was there before. Nothing: there is nothing to show yet */
  function shows(o) {
    if (X.tr) return X.underWay(o);
    const p = X.placeOf(o.place),
      v = X.next || X.V,
      k = X.needs(p, o.air, o.seat);
    if (X.fixed || v.known.has(k)) {
      const to = { place: o.place, air: o.air, seat: o.seat, set: o.set };
      if (X.begin(o, p)) return X.underWay(o);
      if (X.next) X.change();
      X.shown = to;
      return o;
    }
    if (!X.job || X.job.v !== v || X.job.k !== k) X.prepare({ v, p, set: o.air, seat: o.seat, k });
    X.job.main = true;
    return X.shown && X.V ? { ...o, ...X.shown } : null;
  }
  /* the vehicle on its springs (chassis.js), with its wheels, its rider and its instruments */
  function moves(o, dt, inside) {
    const { V, fresh } = X,
      ax = clamp((o.v - C.lv) / dt, -14, 14);
    C.lv = o.v;
    C.ax += ((fresh ? 0 : ax) - C.ax) * (1 - Math.exp(-dt / 0.12));
    springs.go(V, o, dt, C.ax, fresh);
    C.pit = V.body.rotation.z;
    V.turn(o.s);
    if (V.rider) V.rider.pose(o, dt, fresh ? 0 : C.ax, { fresh: !!fresh, inside });
  }
  function instruments(o, dt) {
    const { V } = X;
    if (V !== dialsOf) {
      dialsOf = V;
      dialT = 1;
    }
    if (V.dials && (dialT += dt) > 0.045) {
      dialT = 0;
      V.dials(o);
    }
    if (V.clocks) V.clocks(o, dt);
  }
  /* The way in (arrive.js): until it has begun there is nothing but white. What is drawn meanwhile goes on the sheet that this gives */
  function enters(inside) {
    if (!X.entry) return null;
    if (!X.entry.fit) {
      X.entry.fit = true;
      way.fit(X.fromCar(cam), X.V.box, inside, W, H);
    }
    return X.mine.other('way in', 1, { light: false });
  }
  function entered(sheet, dt) {
    const e = X.entry;
    if (!e) return;
    if (e.go) e.t += Math.min(dt, 1 / 24) / TIME;
    way.move(X.fromCar(cam));
    way.draw(R, sheet.texture, X.mine.A, e.t, null);
    if (e.t > 0.36) e.stands?.();
    if (e.t >= 1) X.entry = null;
  }
  /* o = { s, v, thr, brk, gear, rpm, boost (bar), seat (which shot), set (its settings, by name), place, air (the settings of the place, by name), bangs, on }; and for another way than straight along the road: at, where in the world it is, turn, which way it faces (place.js), from, where the origin is, if not there, others: how the vehicles asked for with invite() go (company.js).
     F: the free part of the picture, see camera.js */
  function frame(o, dt, w, h, F) {
    if (X.dead || !(X.V || X.next)) return false;
    if (X.full) return true;
    /* WebGPU does not wait for the pictures it was given: it gets no third one while two are not done */
    if (given > 1 && !X.fixed) {
      owed += dt;
      return true;
    }
    dt += owed;
    owed = 0;
    begin();
    const t0 = performance.now(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    size(w, h, clamp(dpr * grade.pixels, 0.5, 2));
    o = shows(o);
    if (!o) {
      X.go();
      return true;
    }
    /* s runs round the ring; the road through the world goes along x, and is several rings long */
    laps += Math.round(((lastS ?? o.s) - o.s) / RING);
    o = { ...o, at: o.at || [X.along(X.placeOf(o.place), o.s + laps * RING), 0, 0] };
    X.mild = !!o.calm;
    steady(o.calm);
    X.last = o.air;
    if (eye.pick(o.seat)) X.fresh = 1;
    X.enter(X.placeOf(o.place), o.air);
    const { V, tr } = X,
      inside = !!C.use.inside && !!V.meta.eye;
    dt = clamp(dt, 0.001, 0.1);
    /* with the engine off and nothing moving the scene stands still; only the hand that holds the camera goes on */
    if (o.on || o.v > 0.001 || C.hot > 0.05) X.time += dt;
    if (!tr) X.hand += dt;
    if (Math.abs(o.s - (lastS ?? o.s)) > 20) X.fresh = 1;
    lastS = o.s;
    moves(o, dt, inside);
    const lit = X.dress(o, inside, dt);
    step('車的動作');
    shapes.use(V.root, Q.shape.value, Q.floor.value > 0 && Q.twin.value < 2 && !!(X.here.mirror || X.air.wet));
    sharpen(Q.maps.value);
    instruments(o, dt);
    eye.aim(o, dt, F, { V, here: tr?.pose || X.here, time: X.hand, fresh: X.fresh, busy: !!tr, W, H });
    if (C.cut) X.fresh = 1;
    if (o.bangs) fire.bang(o.bangs);
    fire.burn(dt, o.v, cam, V);
    X.glare(lit);
    const sheet = enters(inside);
    step('鏡頭與火焰');
    if (tr) {
      V.root.visible = !X.gone;
      try {
        X.between(o, F, h, dt, inside);
      } finally {
        X.V.root.visible = true;
      }
    } else X.develop(X.mine, sheet, C, cam, F, h, o, dt, X.fresh);
    entered(sheet, dt);
    X.fresh = 0;
    X.drawn++;
    step('收尾');
    X.go();
    if (queue) {
      const busy = given++;
      queue
        .onSubmittedWorkDone()
        .catch(() => {})
        .then(() => {
          given--;
          for (const f of waiting.splice(0)) f();
          pace(performance.now(), busy, o.easy);
        });
    } else pace(t0, false, o.easy);
    return true;
  }
  /* one picture, and what it costs. A shader that only shows to be missing while the picture is drawn holds it up */
  const shoot = (...a) => {
    const n = X.drawn;
    let ok = false;
    cost.picture(() => {
      ok = frame(...a);
      return X.drawn > n;
    });
    if (early.late.length > told) {
      say('warn', '畫到一半才發現少了著色器', {
        缺的: early.late.slice(told, told + 8).join('、'),
        共: early.late.length - told,
        場景: X.here?.id,
        視角: a[0].seat
      });
      told = early.late.length;
    }
    return ok;
  };

  /* resolves when the chip takes another picture, for whoever draws them one right after the other. Without a queue to ask it is the next beat of the screen */
  const room = () => (queue ? (given > 1 ? new Promise(ok => waiting.push(ok)) : Promise.resolve()) : new Promise(requestAnimationFrame));

  return { shoot, room };
}
