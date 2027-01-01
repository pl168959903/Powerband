/* Getting ready. Another vehicle, place, light or shot is shown when all it needs is there; until then the picture goes on as it was.
   needs: what makes a difference to that. known: what each vehicle has been made ready for. X.shown: what the picture in use shows. X.job: what is being made ready, a few thousandths of a second after every picture; main: the picture waits for it, it is not just for a button */

import * as T from '../../../three.js';
import { Frames } from '../render/index.js';
import { scraps } from '../veh/scraps.js';
import { idle } from './chip.js';

export function ready(X) {
  const { R, S, early, fire, grade, over, photo, say, seen, shine, shots, way } = X;
  const ids = new Map();
  const needs = (p, set, seat) => {
    const l = X.lightOf(p, set),
      c = (shots.find(c => c.id === seat) || shots[0]).shot;
    if (!ids.has(l)) ids.set(l, ids.size);
    return [ids.get(l), !!c.inside, c.rig].join();
  };
  const turns = [],
    turn = () => new Promise(ok => (X.full ? setTimeout(ok) : turns.push(ok))),
    go = () => {
      for (const f of turns.splice(0)) f();
    };
  /* one after the other, and at full speed: no picture is drawn meanwhile */
  const inTurn = f => {
    X.full++;
    const p = X.row
      .then(f)
      .then(() => idle(R))
      .finally(() => {
        if (!--X.full) {
          X.fresh = 1;
          grade.pause();
        }
      });
    X.row = p.catch(() => {});
    return p;
  };
  /* does f with another vehicle or in another place, without the picture in use noticing */
  function aside(q, f) {
    const was = X.here,
      had = X.last,
      v = X.V,
      cut = X.fresh,
      at0 = X.lastAt;
    if (q.v !== X.V) X.bring(q.v);
    X.enter(q.p, q.set);
    shine.aside(true);
    try {
      return f();
    } finally {
      R.setRenderTarget(null);
      if (v !== X.V) X.bring(v);
      if (was && X.shown) X.enter(was, had);
      shine.aside(false);
      shine.forget();
      X.fresh = cut;
      X.lastAt = at0;
      grade.pause();
    } // the time this took says nothing about how fast the device is
  }
  /* everything there is, also what is out of sight at the moment, and flames */
  const bench = { t: new Frames(16, 16), out: new T.RenderTarget(8, 8, { depthBuffer: false }) };
  function whole(q) {
    const cut = [];
    S.traverse(m => {
      if (m.isMesh && m.frustumCulled) {
        cut.push(m);
        m.frustumCulled = false;
      }
    });
    const hid = fire.list.map(f => f.mesh);
    try {
      X.still(q.seat, bench.t, bench.out, 8, 8, () => {
        for (const m of hid) m.visible = true;
        seen.rehearse(S, X.cam2);
      });
      if (!X.shown) {
        photo.rehearse(bench.out);
        way.fit(X.fromCar(X.cam2), X.V.box, false, 1, 1);
        way.draw(R, bench.out.texture, bench.t.A, 0.5, null);
        const [a, b] = (bench.over ||= over.sheets(8, 8));
        over.note(R, bench.t.A, X.fromCar(X.cam2), a);
        over.blend(R, a, b, { kind: 'car', k: 0 }, X.fromCar(X.cam2), null);
        over.lines(R, X.fromCar(X.cam2), { a: 0, b: 0, beam: 0, part: 1, on: a, W: 8, H: 8, fine: 1 }, null);
      }
    } finally {
      for (const m of cut) m.frustumCulled = true;
      for (const m of hid) m.visible = false;
    }
  }
  const nameOf = (m, q) => {
    if (m.isQuadMesh) return 'film';
    let r = m;
    while (r.parent && r !== q.v.root) r = r.parent;
    return r === q.v.root ? m.name : 'place';
  };
  async function prepare(q) {
    if (X.job) X.job.off = true;
    X.job = Object.assign(q, { done: 0, all: 0, part: 0, what: '' });
    const t0 = performance.now(),
      had = early.made;
    try {
      /* What only shows once something else is there, such as shadows, is found by looking again */
      for (let round = 0; round < 5; round++) {
        await turn();
        if (q.off) return;
        const made = early.made,
          todo = aside(q, () => {
            shine.forget(true);
            try {
              return early.look(() => whole(q));
            } finally {
              shine.forget(true);
            }
          }),
          n = todo.length;
        q.all += n;
        if (n && !round) say('begin', '編譯著色器', { 車: q.v.id || '其他車的材質', 場景: q.p.id, ...q.set, 視角: q.seat, 要做: n });
        while (todo.length) {
          const until = performance.now() + (X.shown && !X.full ? 7 : 45);
          aside(q, () => {
            X.still(q.seat);
            do {
              const t = todo.shift();
              q.what = nameOf(t.object, q);
              early.make(t);
              q.done++;
              if (!round) q.part = 0.95 * (1 - todo.length / n);
            } while (todo.length && performance.now() < until);
          });
          await turn();
          if (q.off) return;
        }
        await early.settled();
        if (q.off) return;
        if (early.made === made) break;
      }
    } catch (e) {
      console.error('3D', e);
    } // then the picture itself will tell
    if (q.done) say('note', '編譯著色器：好了', { 做了: q.done, 新的: early.made - had, ms: Math.round(performance.now() - t0) });
    q.v.known.add(q.k);
    if (X.job === q) X.job = null;
  }
  /* Behind the start screen: whatever can be chosen, for the vehicle in use, and then the shaders that only other vehicles need. No picture is drawn meanwhile.  list: { place, air, seat } of all there is; Of the lights of a place only those are gone through that differ in what is drawn at all: under the sun or not, with a wet road, with lamps. The others take the same shaders with other figures (dev/turns.mjs all looks after that).  tell({ part, done, all, q }): how far it is, q: one of the list, or nothing for the other vehicles. alone: without those for other vehicles */
  async function stock(list, tell, alone) {
    if (!X.V || X.dead) return;
    const todo = new Map(),
      kinds = new Map(),
      same = new Map();
    for (const q of list) {
      const p = X.placeOf(q.place),
        k = needs(p, q.air, q.seat),
        l = X.lightOf(p, q.air),
        c = !!shots.find(c => c.id === q.seat).shot.inside;
      todo.set(k, {
        v: X.V,
        p,
        set: q.air,
        seat: q.seat,
        k,
        q,
        kind: [p.id, !!l.wet, !!l.lamps, !!l.dark, c, shots.find(c => c.id === q.seat).shot.rig].join()
      });
      kinds.set([!!p.mirror, !!l.wet, !!l.sun, c].join(), k);
    }
    const other = alone ? [] : scraps().map(v => Object.assign(v, { id: '', known: new Set() })),
      mine = [...todo.values()].filter(j => !X.V.known.has(j.k)),
      own = X.V,
      jobs = [
        ...mine.filter(j => {
          const l = same.get(j.kind);
          if (l) l.push(j.k);
          else same.set(j.kind, [j.k]);
          return !l;
        }),
        ...other.flatMap(v => [...kinds.values()].map(k => ({ ...todo.get(k), v, q: null })))
      ];
    let i = 0;
    X.full++;
    try {
      for (const j of jobs) {
        if (X.dead) break;
        await tell({ part: i / jobs.length, done: i, all: jobs.length, q: j.q });
        await inTurn(() => prepare(j));
        if (j.v === own && own.known.has(j.k)) for (const k of same.get(j.kind) || []) own.known.add(k);
        i++;
      }
    } finally {
      if (!--X.full) {
        X.fresh = 1;
        grade.pause();
      }
      for (const v of other) v.free();
    }
  }

  return { needs, go, inTurn, aside, prepare, stock };
}
