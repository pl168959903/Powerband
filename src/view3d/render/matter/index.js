/* mat(): the one way in which places get a material.
     mat(look, { … })     look: see matter.js
   The other settings: kind: one of kinds.js.  inst: for many().  tall: boards that face the camera.  side.  cut: what is left out, given k, uv and front.  nohaze.  clear: f({ P, W }) = how much of it gives way to the sky behind it, 0 .. 1: what stands so far away that the world begins again there, or is thinner than a point of the picture.  far: scenery behind everything, it hides nothing. casts: it throws a shadow in the sun and hides the sky.  apart: metres that it does not take shadows from: a tree is a flat board, and would lie in its own shadow.  set: other properties of the material.
     share: f({ P, W, V, uv, k }) = how much of it there is at a spot, 0 .. 1, where what is behind it is seen as well: a fence of wire, which from some metres on is only a veil.
     shape: see placed() in placing.js: cloth.
     sail: metres per second, for things in many() that go along the road by themselves, straight ahead as they are turned (ships): forwards at 0, back at pi.
     bend: f({ x, base }) = by how much a point of a thing in many() is moved, x: metres along the road, base: where that thing stands (a cable that hangs) */
import * as T from '../../../../three.js';
import { Fn, cameraViewMatrix, float, frontFacing, normalize, select, uv, vec4 } from '../../../../three.js';
import { road, surface } from '../screen/index.js';
import { thrower } from '../shadows/map.js';
import { Matter } from './matter.js';
import { kind, moving, placed } from './placing.js';

export const mat = (look, o = {}) => dress(new Matter(look, o), o);

/* what a material needs besides, for the other drawings of a picture: how it is drawn in the first one (screen/first.js), and in the shadow maps */
export function dress(m, o) {
  const [place, turned] = placed(o),
    { side } = m;
  const cut = o.cut && (() => o.cut({ k: o.inst ? kind : float(0), uv: uv(), front: frontFacing }));
  m.userData.surface =
    o.far || o.share
      ? null
      : surface(
          Fn(() => {
            if (cut) cut().discard();
            const n = normalize(cameraViewMatrix.mul(vec4(turned, 0)).xyz);
            return side === T.DoubleSide ? select(frontFacing, n, n.negate()) : n;
          })(),
          road(moving(o)),
          side,
          place
        );
  if (o.casts) m.userData.thrower = thrower({ ...(place && { positionNode: place }), ...(cut && { maskNode: cut().not() }) });
  return m;
}
