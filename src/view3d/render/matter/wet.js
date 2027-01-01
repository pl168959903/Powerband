/* Water on a road, as a part of its surface: what is mirrored in it, and how much of that. The picture it shows is taken from below the road (mirrors/road.js). */
import { If, cameraViewMatrix, clamp, float, max, normalize, pow, screenUV, vec2, vec3, vec4 } from '../../../../three.js';
import { U } from '../../kit/state.js';
import { skyAt } from '../lights/sky.js';
import { inWater, waterRough } from '../mirrors/road.js';

/* deep: how much water there is, from water() in kit/patterns.js: 0 a wet film .. 1 a puddle. much: 0 where none lies at all, as under a bridge: nothing is worked out there.
   light: what is seen in it.  rough, share: how blurred that is, and how much of the light of a lamp it throws back: less where something that stands on the road hides the lamp. open: how much of the lamp is not hidden */
export function pool(P, V, deep, much) {
  const rough = float(1).toVar(),
    share = float(0).toVar(),
    o = vec3(0).toVar(),
    gone = float(0).toVar();
  If(much.greaterThan(0), () => {
    rough.assign(waterRough(deep));
    share.assign(
      pow(max(V.y, 0).add(rough.mul(0.55)).min(1).oneMinus(), 5)
        .mul(0.98)
        .add(0.02)
        .mul(much)
    );
    If(U.mirS.z.greaterThan(0), () => {
      const s = inWater(vec2(screenUV.x, screenUV.y.oneMinus()), cameraViewMatrix.mul(vec4(P, 1)).z.negate(), deep, V.y).toVar();
      o.assign(s.rgb);
      gone.assign(clamp(s.a, 0, 1));
    }).Else(() => {
      o.assign(skyAt(normalize(vec3(V.x.negate(), max(V.y, 0.02), V.z.negate()))));
    });
  });
  const open = gone.oneMinus();
  return { light: o.mul(share), rough: rough.mul(0.8).add(0.012).sqrt(), share: share.mul(open), open };
}
