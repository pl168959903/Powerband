/* Where a vehicle stands and which way it faces. In the world x goes along a straight road, y up, z to the right of whoever drives along x.  turn: radians, to the left as seen from above; 0: it faces along x. */
import * as T from '../../three.js';

const UP = new T.Vector3(0, 1, 0);

/* puts root there.  at: where in the world, from: where the origin of the picture is (render/inputs/origin.js), both [x, y, z] */
export function place(root, at, turn, from) {
  root.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
  root.quaternion.setFromAxisAngle(UP, turn);
  root.updateMatrixWorld(true);
}
/* v metres a second that way, along x, y and z */
export const along = (v, turn, to) => (turn ? to.set(v * Math.cos(turn), 0, -v * Math.sin(turn)) : to.set(v, 0, 0));
