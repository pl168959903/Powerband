/* The shadows of what stands still, for lamps that stand anywhere (inputs/bulbs.js). Neither of them moves: so the map is drawn once, when a place comes in, and costs nothing but the looking up after that. What moves throws none here.
   Each lamp sees to all six sides; its six square pictures lie side by side in one row of the map (the sides: mirrors/six.js) */
import * as T from '../../../three.js';
import { abs, clamp, float, max, vec2, vec3 } from '../../../three.js';
import { MOST_BULBS, bulbs } from '../inputs/bulbs.js';
import { origin } from '../inputs/origin.js';
import { SIDES, sideOf } from '../mirrors/six.js';
import { ShadowMap, soften } from './map.js';

/* SIZE: points of one side.  NEAR, FAR: metres.  LIFT: metres a point is moved off its surface before it is looked up, and for each metre that the lamp is away, as a point of the map then covers more: BROAD */
const SIZE = 256,
  NEAR = 0.05,
  FAR = 60,
  LIFT = 0.03,
  BROAD = 3 / SIZE;
let map = null;
const sheet = () => (map ||= new ShadowMap(SIZE * 6, SIZE * MOST_BULBS));

/* how much of the lamp i gets to what lies D metres away from it (a vec3, from the lamp), on a surface that faces N */
export const pastPlace = (i, D, N) => {
  const Q = D.add(N.mul(max(max(abs(D.x), abs(D.y)), abs(D.z)).mul(BROAD).add(LIFT))).toVar(),
    { side, at } = sideOf(Q),
    deep = max(max(abs(Q.x), abs(Q.y)), abs(Q.z)).toVar(),
    z = float(FAR / (FAR - NEAR)).sub(float((FAR * NEAR) / (FAR - NEAR)).div(deep)),
    edge = 1 / SIZE;
  return soften(d => {
    const q = clamp(at.mul(0.5).add(0.5).add(d.mul(1.5 / SIZE)), edge, 1 - edge);
    return sheet().at(vec3(vec2(q.x.add(side).div(6), q.y.add(i).div(MOST_BULBS)), z));
  });
};
export function bulbShadows(R) {
  const camera = () => {
    const cam = new T.PerspectiveCamera(90, 1, NEAR, FAR);
    Object.assign(cam, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, coordinateSystem: R.coordinateSystem });
    cam.updateProjectionMatrix();
    return cam;
  };
  return {
    /* scene: all of the place that throws a shadow (world.js), nothing: nothing does */
    draw(scene) {
      if (!bulbs().length) return;
      if (!scene) return sheet().clear(R);
      const from = origin();
      sheet().draw(
        R,
        bulbs().flatMap(({ at }, i) =>
          SIDES.map((sides, k) => {
            const [way, up] = sides.map(v => new T.Vector3(...v)),
              right = new T.Vector3().crossVectors(way, up),
              cam = camera();
            cam.matrixWorld.makeBasis(right, up, way.negate()).setPosition(at[0] - from.x, at[1] - from.y, at[2] - from.z);
            cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
            return [scene, cam, [k / 6, i / MOST_BULBS, 1 / 6, 1 / MOST_BULBS]];
          })
        )
      );
    }
  };
}
