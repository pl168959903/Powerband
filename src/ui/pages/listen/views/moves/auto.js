/* The director: cuts between the moves that go along, by what the driver does. It says where to cut and to what; how the camera then moves is the business of each move. */
import { clamp } from '../../../../../util.js';
import { mix } from '../../../../../view3d/math.js';
import board from './board.js';
import close from './close.js';
import crane from './crane.js';
import drone from './drone.js';
import fpv from './fpv.js';
import front from './front.js';
import side from './side.js';
import street from './street.js';
import tail from './tail.js';

/* a: roughly from where the vehicle is seen at first (degrees from the nose); near: 0 from afar, 1 the whole vehicle, 2 a part of it; fits: what it is good for: calm, fast, revs, brake, bang. The first one is where it begins, and what is seen when the vehicle has stopped during a close-up.  set: their own defaults; what the user has set there goes before them (k.set.cast, from state.js) */
const CAST = [[crane, 40, 1, { calm: 3, brake: 1 }], [side, 90, 1, { calm: 2, fast: 3, revs: 1 }], [tail, 180, 1, { fast: 2, revs: 2, brake: 2, bang: 3 }], [front, 10, 1, { calm: 1, fast: 2, revs: 2, brake: 3 }], [drone, 180, 0, { calm: 3, fast: 2 }], [close, 150, 2, { fast: 1, revs: 1, bang: 4 }], [street, 38, 1, { calm: 3, fast: 1, revs: 1 }], [fpv, 146, 2, { fast: 3, revs: 1 }], [board, 180, 2, { fast: 2, revs: 4 }]]
  .map(([shot, a, near, fits]) => ({ shot, a, near, fits, set: Object.fromEntries(shot.settings.filter(q => typeof q.value === 'number').map(q => [q.id, q.value])) }));
export default {
  id: 'auto', name: '自動導演', rig: 'car', part: true, edge: .55, cast: CAST.map(c => c.shot),      // part: now and then it is a close-up
  settings: [{ id: 'pace', name: '剪接快慢', kind: 'slide', unit: '%', min: 50, max: 200, step: 10, value: 100 }],
  aim(C, k) {
    const { o, dt, V, set, busy } = k, Q = C.own, v = o.v, push = o.thr || 0, take = (c, more) => Object.assign(Q, { was: Q.now, now: c, own: {}, t: 0, first: 1, start: 0, ...more });
    /* at the beginning, and with another vehicle: all of it */
    if (Q.V !== V) take(CAST[0], { V, was: null, len: 4, bang: 9, gear: o.gear, brk: 0, thr: push }); Q.t += dt; Q.bang += dt;
    /* what is going on. A higher gear, a bang, the brake, the foot coming down: a moment to cut on */
    const rev = (o.rpm || 0) / (o.red || 1e9), hit = o.bangs > .25, brake = o.brk > .3 && !(Q.brk > .3), down = push > .8 && Q.thr < .5, up = o.gear > Q.gear, beat = hit || brake || down || up; Q.gear = o.gear; Q.brk = o.brk; Q.thr += (push - Q.thr) * Math.min(1, dt * 4);
    const mood = hit ? 'bang' : o.brk > .3 ? 'brake' : rev > .82 && push > .6 ? 'revs' : push > .55 || v > 45 ? 'fast' : 'calm', heat = clamp(.45 * v / 60 + .35 * push + .3 * Math.max(0, rev - .5), 0, 1), pace = 100 / set.pace, old = Q.now, stands = v < .5, slow = o.brk > .3 && v < 18;
    /* A bang may cut early, but not one after the other; else a shot has its time, and from two thirds of it on the next moment ends it.  While the vehicle stands there is no cut, except out of a close-up (none is begun when it is about to stop); and none at all while the picture is on its way to another place or vehicle (busy) */
    if (!busy && (stands ? old.near === 2 : v > 3 && !o.calm && (hit && Q.t > 1.3 * pace && Q.bang > 6 || beat && Q.t > Math.max(Q.len * .66, 1.6 * pace) || Q.t > Q.len))) {
      if (hit) Q.bang = 0; const l = CAST.filter(c => c !== old && c !== Q.was && !(slow && c.near === 2) && (Math.abs(c.a - old.a) >= 30 || c.near !== old.near)), w = l.map(c => c.fits[mood] || .15); let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < l.length - 1 && (r -= w[i]) > 0) i++;
      const c = stands ? CAST[0] : l[i]; take(c, { start: stands ? 0 : .01 + .98 * Math.random(), len: mix(6.2, 2.6, heat) * pace * (.85 + .35 * Math.random()) * (c.near === 2 ? .7 : 1) }); C.cut = 1;
    }
    C.own = Q.own; Q.now.shot.aim(C, { ...k, fresh: k.fresh || Q.first, set: { ...Q.now.set, ...set.cast?.[Q.now.shot.id] }, start: Q.start }); C.own = Q; Q.first = 0;
  }
};
