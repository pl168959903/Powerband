/* The first drawing of a picture: everything solid, but only what the surfaces are like: which way they face, how they moved since the last picture, and (as its depth) how far away they are. What the other files in this folder work out, they work out from this.
   Four figures: normal (2) and movement in the picture (2).  Where reflections are not wanted the normal is moved by APART, and by twice as much for what moves by itself (shine -1); a movement of LOST says that the picture before is of no use, as on a wheel that turns fast */
import * as T from '../../../../three.js';
import { Fn, float, mix, modelWorldMatrix, normalView, positionGeometry, positionWorld, varying, vec2, vec3, vec4 } from '../../../../three.js';
import { View } from '../inputs/view.js';
import { fold, own, spot } from '../tools/nodes.js';

export const APART = 4,
  LOST = 9;
/* where a point of the world is in the picture now, and where it was in the one before */
const now = p => spot(View.now.mul(p)),
  before = p => spot(View.was.mul(p));

/* what belongs to the place. by: how much further on than the road each point has come since, for what moves by itself */
export const road = by => ({
  shine: by ? -1 : 0,
  move: () => now(vec4(positionWorld, 1)).sub(before(vec4(positionWorld.add(vec3(View.moved, 0, 0)).sub(by || 0), 1)))
});
/* What belongs to a vehicle. userData of a part: was: where it stood in the picture before, if it moves by itself; shine: whether it mirrors; blurs, of what it hangs on: it turns too fast to be followed */
const was = own(new T.Matrix4(), ({ object }) => object.userData.was || object.matrixWorld),
  shine = own(0, ({ object }) => object.userData.shine ?? 0),
  trust = own(1, ({ object }) => (object.parent?.userData.blurs ? 0 : 1)),
  at = varying(positionGeometry),
  PART = { shine, move: () => mix(vec2(LOST, 0), now(modelWorldMatrix.mul(vec4(at, 1))).sub(before(was.mul(vec4(at, 1)))), trust) };

/* the material for this drawing. place: where its points are, if not where its geometry has them */
export function surface(normal, { shine, move }, side, place) {
  const m = new T.NodeMaterial();
  m.side = side;
  if (place) m.positionNode = place;
  m.fragmentNode = Fn(() => vec4(fold(normal).add(vec2(float(shine).oneMinus().mul(APART), 0)), move()))();
  return m;
}
/* for what belongs to a vehicle, by the side that is seen */
const SIDES = [T.FrontSide, T.BackSide, T.DoubleSide];
export const BODIES = SIDES.map(side => surface(normalView, PART, side));

/* draws it. A material says in userData.surface how it is drawn here, null: not at all; without that it belongs to a vehicle */
export function draw(R, scene, cam) {
  R.setRenderObjectFunction((object, scene, camera, geometry, material, ...rest) => {
    const own = material.userData.surface,
      m = own !== undefined ? own : material.transparent ? null : BODIES[SIDES.indexOf(material.side)];
    if (m) R.renderObject(object, scene, camera, geometry, m, ...rest);
  });
  R.render(scene, cam);
  R.setRenderObjectFunction(null);
}
