/* What a wet road mirrors: everything that stands on it, from a picture taken as if from below the road (scene.js, below). A thing is clear where it touches the road and gets softer the further it is away: much more so up and down than sideways, because one looks along the road. */
import {
  If,
  cameraViewMatrix,
  clamp,
  cos,
  float,
  log2,
  max,
  mix,
  normalize,
  pow,
  screenCoordinate,
  screenUV,
  sin,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { U } from '../../kit/state.js';
import { dither } from '../../nodes.js';
import { skyAt } from '../lights/sky.js';

/* deep: how much water there is, from water() in kit/patterns.js: 0 a wet film .. 1 a puddle. much: 0 where none lies at all, as under a bridge: nothing is worked out there.
   light: what is seen in it.  rough, share: how blurred that is, and how much of the light of a lamp it throws back: less where something that stands on the road hides the lamp. open: how much of the lamp is not hidden */
export function pool(P, V, deep, much) {
  const rough = float(1).toVar(),
    share = float(0).toVar(),
    o = vec3(0).toVar(),
    gone = float(0).toVar();
  If(much.greaterThan(0), () => {
    rough.assign(mix(0.085, 0.014, deep));
    share.assign(
      pow(max(V.y, 0).add(rough.mul(0.55)).min(1).oneMinus(), 5)
        .mul(0.98)
        .add(0.02)
        .mul(much)
    );
    If(U.mirS.z.greaterThan(0), () => {
      const z = cameraViewMatrix.mul(vec4(P, 1)).z.negate().toVar(),
        q = vec2(screenUV.x, screenUV.y.oneMinus()).toVar(),
        n = U.mirN.x,
        f = U.mirN.y;
      const off = max(
          n
            .mul(f)
            .div(f.sub(f.sub(n).mul(U.mirZ.sample(q).r)))
            .sub(z),
          0
        ).toVar(),
        r = rough
          .mul(2)
          .mul(off.div(z.add(off)))
          .mul(U.mirS.z)
          .toVar();
      const wide = vec2(r.mul(U.mirS.w).mul(max(V.y, 0.07)), r).toVar(),
        l = max(0, log2(r.div(U.mirS.y).div(14))).toVar(),
        turn = dither(screenCoordinate.xy).mul(6.2832).toVar(),
        s = vec4(0).toVar();
      for (let i = 0; i < 14; i++) {
        const a = turn.add(i * 2.39996);
        s.addAssign(
          U.mirT
            .sample(
              q.add(
                vec2(cos(a), sin(a))
                  .mul(wide)
                  .mul(Math.sqrt((i + 0.5) / 14))
              )
            )
            .level(l)
            .min(vec4(12))
        );
      }
      s.divAssign(14);
      o.assign(s.rgb);
      gone.assign(clamp(s.a, 0, 1));
    }).Else(() => {
      o.assign(skyAt(normalize(vec3(V.x.negate(), max(V.y, 0.02), V.z.negate()))));
    });
  });
  const open = gone.oneMinus();
  return { light: o.mul(share), rough: rough.mul(0.8).add(0.012).sqrt(), share: share.mul(open), open };
}
