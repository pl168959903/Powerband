/* The vehicles where they belong, with their lamps, and the light on everything */

import * as T from '../../../three.js';

const UP = new T.Vector3(0, 1, 0);

/* Where a vehicle stands and which way it faces. In the world x goes along a straight road, y up, z to the right of whoever drives along x.  turn: radians, to the left as seen from above; 0: it faces along x.
   put() puts root there.  at: where in the world, from: where the origin of the picture is (render/inputs/origin.js), both [x, y, z].  going(): v metres a second that way, along x, y and z */
function put(root, at, turn, from) {
  root.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
  root.quaternion.setFromAxisAngle(UP, turn);
  root.updateMatrixWorld(true);
}
const going = (v, turn, to) => (turn ? to.set(v * Math.cos(turn), 0, -v * Math.sin(turn)) : to.set(v, 0, 0));

export function dressing(X) {
  const { others, shine } = X;
  /* a camera as the vehicle sees it: what goes along the vehicle, such as a beam or its lines, is worked out in its own metres, wherever it stands */
  const beside = Object.assign(new T.PerspectiveCamera(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }),
    fromCar = c => {
      beside.copy(c, false);
      beside.matrixWorld.premultiply(X.V.mover.into);
      beside.matrixWorldInverse.copy(beside.matrixWorld).invert();
      beside.matrixWorldAutoUpdate = false;
      return beside;
    };

  /* the headlamps, for a camera that looks into them (render/picture/dazzle.js) */
  const heads = [1, -1].map(side => ({ side, at: new T.Vector3(), way: new T.Vector3(1, 0, 0), bright: 0 }));
  function glare(lit) {
    X.lamps = lit && X.V.lamp ? heads.filter(h => h.side > 0 || Math.abs(X.V.lamp.z) > 0.03) : [];
    for (const h of X.lamps) {
      X.V.at(X.V.lamp, h.at);
      h.at.x += 0.06;
      h.at.z *= h.side;
      h.at.applyMatrix4(X.V.root.matrixWorld);
      h.way.set(1, 0, 0).transformDirection(X.V.root.matrixWorld);
      h.bright = X.air.dark ? 2.6 : 0.9;
    }
  }
  /* how the vehicle goes, metres a second along x, y and z */
  const course = new T.Vector3();
  /* light on the vehicle and on the place, for a view from outside or inside. dt: 0 leaves alone what moves by itself, such as lamps that fold out */
  function dress(o, inside, dt) {
    const m = X.V.meta,
      lit = (X.air.dark || X.air.wet || m.bike) && o.on ? 1 : 0,
      brakes = o.brk > 0.05 ? 1 : 0,
      at = o.at || [o.s, 0, 0],
      turn = o.turn || 0,
      from = o.from || at,
      beam = X.air.beam || 0;
    going(o.v, turn, course);
    put(X.V.root, at, turn, from);
    Object.assign(X.V.mover, { speed: o.v, head: lit * beam, tail: (lit ? 0.5 : 0) + 1.6 * brakes });
    if (o.others) others.go(o.others, dt, { from, beam, place: put });
    shine.moment({ at: from, time: X.time, inside: inside && !m.bike, bridge: X.air.sun?.bridge && X.nearest(from[0], X.air.sun.bridge) });
    X.V.lights(lit, brakes, o.on);
    if (dt) {
      X.V.move(dt, lit, o.v);
      X.lit0 = lit;
    }
    X.V.driver(inside);
    return lit;
  }

  return { fromCar, glare, course, dress };
}
