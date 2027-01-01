/* The vehicles: the one in the picture (X.V), the one that has been read and gets ready behind it (X.next; frames.js puts it in), and some more at hand */

import { lines } from '../../io/lines.js';
import { modelUrl } from '../../io/models.js';
import * as Veh from '../veh.js';

export function garage(X) {
  const { S, fire, say } = X;
  let asked = 0;
  async function fetched(id, url, tell) {
    const t0 = performance.now(),
      took = () => Math.round(performance.now() - t0);
    say('begin', '讀模型', { id });
    try {
      const hd = await Veh.load(url, tell);
      say('note', '讀模型：好了', { id, ms: took() });
      return hd;
    } catch (e) {
      say('error', '讀模型：失敗', { id, ms: took(), at: e.message });
      throw e;
    }
  }
  async function load(id, col, url = modelUrl(id)) {
    if (X.want === id) return true;
    X.want = id;
    X.leave(id);
    if (X.next) X.next.free();
    X.next = null;
    if (X.V && X.V.id === id) {
      X.state = 'ready';
      return true;
    }
    if (spares.has(id)) {
      X.next = spares.get(id);
      spares.delete(id);
      X.state = 'ready';
      return true;
    }
    X.state = 'loading';
    X.read = { done: 0, all: 0 };
    try {
      const hd = await fetched(id, url, (done, all) => {
        if (X.want === id) X.read = { done, all };
      });
      if (X.want !== id) return true;
      X.next = Object.assign(Veh.make(hd, col || hd.look || {}), { id, known: new Set() });
      if (X.fixed) change();
      X.state = 'ready';
      return true;
    } catch (e) {
      if (X.want !== id) return true;
      X.state = 'none';
      X.want = '';
      X.finish();
      return false;
    }
  }
  /* Behind the start screen: a vehicle that may be the one to go in with is read and made ready for that view (o: { place, air, seat }), so that load() has it at once. keep: another one that is to stay at hand; the rest is let go, without an id all of them. Resolves to whether it is ready; without an id, when nothing is being made ready any more */
  const spares = new Map();
  async function spare(id, o, keep) {
    const mine = ++asked;
    for (const [k, v] of spares)
      if (k !== id && k !== keep) {
        spares.delete(k);
        if (X.job && X.job.v === v) {
          X.job.off = true;
          X.job = null;
        }
        v.free();
      }
    if (!id) return void (await X.row);
    if (X.dead || (X.V && X.V.id === id) || spares.has(id)) return true;
    const hd = await fetched(id, modelUrl(id));
    if (X.dead || mine !== asked) return false;
    const v = Object.assign(Veh.make(hd, hd.look || {}), { id, known: new Set() }),
      p = X.placeOf(o.place),
      k = X.needs(p, o.air, o.seat);
    spares.set(id, v);
    await X.inTurn(() => spares.get(id) === v && X.prepare({ v, p, set: o.air, seat: o.seat, k }));
    return v.known.has(k);
  }
  function bring(v) {
    if (X.V) S.remove(X.V.root);
    X.V = v;
    if (!X.V) return;
    const m = X.V.meta,
      first = !X.V.met;
    X.V.met = true;
    S.add(X.V.root);
    fire.fit(m);
    if (first) X.V.move(0, X.lit0, 0);
  }
  function change() {
    const old = X.V;
    bring(X.next);
    X.next = null;
    X.fresh = 1;
    if (old) old.free();
    lines(X.V.id).catch(() => {}); // its lines are at hand for when it goes
  }

  return { load, spares, spare, bring, change };
}
