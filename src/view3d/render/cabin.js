/* Light in a closed car, for the driver's view. Rays that are thrown from surface to surface until they reach the seats are not worked out in a picture like this one. Instead it is measured how bright it is outside, in front of the windows, in every picture; so much of that comes in. So the cabin gets darker under a bridge and brighter with every lamp that goes by.
   What shines straight in through the windows, the sun or a lamp, comes on top of that: it has shadows of its own (shadows/movers.js).
   There is one cabin: that of the mover that the picture is about */
import * as T from '../../../three.js';
import { dot, float, floor, max, screenUV, vec2, vec3, vec4 } from '../../../three.js';
import { Lamps } from './inputs/lamps.js';
import { Sky } from './inputs/sky.js';
import { mover } from './inputs/movers.js';
import { View } from './inputs/view.js';
import { lampsAt } from './lights/rows.js';
import { lightFrom } from './mirrors/around.js';
import { sunOnWorld } from './shadows/world.js';
import { drawn, luma, sheet } from './tools/nodes.js';

/* WINDOWS: where it is measured, in parts of half the length and half the width, and which way that window faces, HIGH: at how many metres.  LAMPS: the light of a lamp comes from steeply above, so most of it stops at the roof and the sill.
   SHARE: how much of the light outside comes in.  DAZZLE: how much the eye gets used to a bright day.  LEAST: so bright it always is, from the instruments, or nothing would be seen of them at night. These three are figures of the finished picture: at night it is exposed longer, and the cabin must not get as bright as by day from that */
const WINDOWS = [
    [
      [-0.1, -1.1],
      [0, 0.5, -0.87]
    ],
    [
      [0.45, 0],
      [0.62, 0.78, 0]
    ],
    [
      [-0.1, 1.1],
      [0, 0.5, 0.87]
    ]
  ],
  HIGH = 1.15,
  LAMPS = 0.7,
  SHARE = 1.7,
  DAZZLE = 2.6,
  LEAST = 0.03;
const out = drawn(),
  car = mover(0);
const meter = sheet(() => {
  const o = vec3(0).toVar(),
    i = floor(screenUV.x.mul(WINDOWS.length));
  WINDOWS.forEach(([[x, z], n], k) => {
    const N = car.back(vec3(...n).normalize()).toVar(),
      sum = vec3(0).toVar();
    /* at three places along it, or a lamp post would be enough to darken it */
    for (const d of [-0.7, 0, 0.7]) {
      const P = car.from(vec3(car.half.x.mul(x).add(d), HIGH, car.half.z.mul(z))).toVar();
      sum.addAssign(
        Sky.sunlight
          .mul(max(0, dot(N, Sky.sun)))
          .mul(sunOnWorld(P, N))
          .add(lightFrom(N))
          .add(Lamps.colour.mul(lampsAt(P, N)).mul(LAMPS))
      );
    }
    o.addAssign(sum.div(3).mul(max(0, float(1).sub(i.sub(k).abs()))));
  });
  return vec4(o, 1);
});
/* What of it reaches a surface that faces N: most of it from the window it looks at. As much light as the sky figures, so a white wall in it is as bright as this */
export const cabin = N => {
  const light = vec3(0).toVar();
  WINDOWS.forEach(([, n], k) => {
    light.addAssign(
      out
        .sample(vec2((k + 0.5) / WINDOWS.length, 0.5))
        .level(0)
        .rgb.mul(
          dot(N, car.back(vec3(...n).normalize()))
            .mul(0.5)
            .add(0.5)
        )
    );
  });
  return light.mul(SHARE).div(luma(light).mul(DAZZLE).add(1)).add(LEAST).div(View.exposure).mul(View.inside);
};
export function cabinMeter(R) {
  const to = new T.RenderTarget(WINDOWS.length, 1, {
    type: T.HalfFloatType,
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter
  });
  out.value = to.texture;
  return {
    measure() {
      R.setRenderTarget(to);
      meter.render(R);
      R.setRenderTarget(null);
    }
  };
}
