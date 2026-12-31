/* Relief: a surface that is not flat, from a picture of how high it is. */
import { cameraPosition, float, length, max, normalize, smoothstep, vec2, vec3 } from '../../../../three.js';

/* the stones in a road */
export const ASPHALT = { deep: 0.0016, step: 0.006, until: 14 };
/* For something that lies flat, as a road.  high(w): how high it is at w (metres along and across), 0 .. 1; deep: how many metres that is; step: how far apart two points are compared; until: at how many metres from the camera nothing of it is left to see (there it would only flicker).
   normal: which way it faces.  low: 1 in the hollows, 0 on top: less light from all around gets there */
export function relief(high, w, P, { deep, step, until }) {
  const near = smoothstep(until, until * 0.3, length(P.sub(cameraPosition))).toVar(),
    h = float(high(w)).toVar(),
    dx = float(high(w.add(vec2(step, 0)))).sub(h),
    dz = float(high(w.add(vec2(0, step)))).sub(h),
    k = near.mul(deep / step);
  return { normal: normalize(vec3(dx.mul(k).negate(), 1, dz.mul(k).negate())).toVar(), low: max(0, h.oneMinus()).mul(near).toVar() };
}
