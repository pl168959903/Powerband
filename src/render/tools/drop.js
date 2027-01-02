/* How a drop of water shines. It is a small lens: nearly all light that meets it goes on through it, a little bent, and hardly any comes back. So rain is bright between the camera and a lamp, and hardly to be seen where the lamp is beside the camera or high above it.
   SIDE: what goes to all sides, THROUGH: what goes on ahead, both in parts of a thing that sends it to all sides alike.  FROM: cosine of the angle from which on it does */
import { dot, float, inverseSqrt, max, mix, smoothstep } from '../../../three.js';

const SIDE = 0.07,
  THROUGH = 1.9,
  FROM = 0.5;
/* go: the way the light goes, eye: the way to the camera, of any length.  turns: 1 a drop, 0 a thing that looks the same from everywhere, as a cloud of spray does */
export const seenAt = (go, eye, turns) => {
  const c = dot(go, eye)
      .mul(inverseSqrt(max(dot(go, go).mul(dot(eye, eye)), 1e-6)))
      .toVar(),
    k = smoothstep(FROM, 1, c).toVar();
  return mix(float(1), k.mul(k).mul(THROUGH).add(SIDE), turns);
};
