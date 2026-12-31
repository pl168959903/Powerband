/* mat(): the one way in which places get a material.
     mat(look, { … })     look: see matter.js
   The other settings: kind: one of kinds.js.  inst: for many().  tall: boards that face the camera.  side.  cut: what is left out, given k, uv and front.  nohaze.  far: scenery behind everything, it hides nothing. casts: it throws a shadow in the sun and hides the sky.  apart: metres that it does not take shadows from: a tree is a flat board, and would lie in its own shadow.  set: other properties of the material.
     sail: metres per second, for things in many() that go along the road by themselves, straight ahead as they are turned (ships): forwards at 0, back at pi.
     bend: f({ x, base }) = by how much a point of a thing in many() is moved, x: metres along the road, base: where that thing stands (a cable that hangs) */
import * as T from '../../../../three.js';
import { Fn, cameraViewMatrix, float, frontFacing, normalize, select, uv, vec4 } from '../../../../three.js';
import { kind, placed } from '../../kit/placing.js';
import { ROAD, surface } from '../../screen.js';
import { thrower } from '../shadows/map.js';
import { Matter } from './matter.js';

/* Until all places have moved to this light, some still bring their own (surface.js). other: makes the material for these */
let other = null;
export const lightFrom = f => {
  other = f || null;
};

export function mat(look, o = {}) {
  const m = other ? other(look, o) : new Matter(look, o),
    [place, turned] = placed(o),
    { side } = m;
  const cut = o.cut && (() => o.cut({ k: o.inst ? kind : float(0), uv: uv(), front: frontFacing }));
  /* the first drawing (screen.js) */
  m.userData.surface = o.far
    ? null
    : surface(
        Fn(() => {
          if (cut) cut().discard();
          const n = normalize(cameraViewMatrix.mul(vec4(turned, 0)).xyz);
          return side === T.DoubleSide ? select(frontFacing, n, n.negate()) : n;
        })(),
        ROAD,
        side,
        place
      );
  if (o.casts && !other) m.userData.thrower = thrower({ ...(place && { positionNode: place }), ...(cut && { maskNode: cut().not() }) });
  return m;
}
