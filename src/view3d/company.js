/* The other vehicles in the picture: those that the listener does not drive. Each has a place and a direction of its own in the world, and goes as it is told; who drives it, and where to, is not decided here. */
import * as Veh from './veh.js';
import { modelUrl } from '../io/models.js';

const STEP = 1 / 30;

/* S: the scene */
export function company(S) {
  let all = [],
    asked = 0;
  const gone = one => {
    S.remove(one.V.root);
    one.V.free();
  };
  return {
    get all() {
      return all.map(one => one.V);
    },
    get movers() {
      return all.map(one => one.V.mover);
    },
    get roots() {
      return all.map(one => one.V.root);
    },
    /* Those there are from now on. list: { id: the vehicle, look: its colours, if not those of its model }. Resolves when all of them are there */
    async invite(list) {
      const mine = ++asked,
        heads = await Promise.all(list.map(one => Veh.load(modelUrl(one.id))));
      if (mine !== asked) return;
      all.forEach(gone);
      all = list.map((one, i) => ({ V: Veh.make(heads[i], one.look || heads[i].look || {}), old: 9 }));
      for (const { V } of all) {
        V.mover.there = false;
        S.add(V.root);
      }
    },
    /* How each of them goes now, in the same order. how: { at: where it is in the world, [x, y, z], turn: which way it faces (place.js), v: metres a second, s: metres it has come, for its wheels, lit, brakes: 1 or 0 }.  from: where the origin is, beam: how strong headlamps are here, place(root, at, turn, from): puts it there */
    go(list, dt, { from, beam, place }) {
      all.forEach((one, i) => {
        const { V } = one,
          how = list[i],
          { mover } = V;
        V.root.visible = mover.there = !!how;
        if (!how) return;
        const { at, turn = 0, v = 0, s = 0, lit = 0, brakes = 0 } = how;
        place(V.root, at, turn, from);
        Object.assign(mover, { speed: v, head: lit * beam, tail: lit * 0.5 + 1.6 * brakes });
        V.lights(lit, brakes, true);
        V.turn(s);
        /* lamps that fold out and a rider need not move in every picture: nobody looks at them that closely */
        if ((one.old += dt) > STEP) {
          V.move(one.old > 9 ? 0 : one.old, lit, v);
          V.rider?.pose({ v, on: true }, Math.min(one.old, 0.1), 0);
          one.old = 0;
        }
      });
    },
    /* f is drawn without them */
    without(f) {
      const seen = all.filter(one => one.V.root.visible);
      for (const { V } of seen) V.root.visible = false;
      try {
        return f();
      } finally {
        for (const { V } of seen) V.root.visible = true;
      }
    }
  };
}
