/* Water on a road, as a part of its surface: what is mirrored in it, and how much of that. The picture it shows is taken from below the road (mirrors/road.js); how the raindrops disturb it comes from moving/water.js. */
import {
  If,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  dot,
  float,
  length,
  max,
  normalize,
  pow,
  screenUV,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { skyAt } from '../lights/dome.js';
import { inWater, mirroring, waterRough } from '../mirrors/road.js';
import { puddle } from '../moving/water.js';
import { spot } from '../tools/nodes.js';

/* where in the picture something lies that is infinitely far away in the direction d */
const inPicture = d => spot(cameraProjectionMatrix.mul(vec4(cameraViewMatrix.mul(vec4(d, 0)).xyz, 1)));

/* deep: how much water there is, from water() in patterns.js: 0 a wet film .. 1 a puddle. much: 0 where none lies at all, as under a bridge: nothing is worked out there.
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
    /* the line of sight, and where it would have to go for a level water to show what the tilted one shows */
    const tilt = puddle(P, length(P.sub(cameraPosition)), deep).toVar(),
      straight = V.negate(),
      bent = straight.add(vec3(tilt.x.mul(V.y).mul(-2), dot(tilt, V.xz).mul(2), tilt.y.mul(V.y).mul(-2))).toVar();
    If(mirroring().greaterThan(0), () => {
      const off = inPicture(bent).sub(inPicture(straight)),
        s = inWater(
          vec2(screenUV.x.add(off.x), screenUV.y.add(off.y).oneMinus()).clamp(0.001, 0.999),
          cameraViewMatrix.mul(vec4(P, 1)).z.negate(),
          deep,
          V.y
        ).toVar();
      o.assign(s.rgb);
      gone.assign(clamp(s.a, 0, 1));
    }).Else(() => {
      o.assign(skyAt(normalize(vec3(bent.x, max(bent.y.negate(), 0.02), bent.z))));
    });
  });
  const open = gone.oneMinus();
  return { light: o.mul(share), rough: rough.mul(0.8).add(0.012).sqrt(), share: share.mul(open), open };
}
