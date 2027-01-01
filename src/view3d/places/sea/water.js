/* The sea, and the coast behind it */
import * as T from '../../../../three.js';
import { If, abs, cameraPosition, dot, exp, floor, fract, fwidth, length, max, mix, pow, smoothstep, step, vec2, vec3 } from '../../../../three.js';
import { skyline } from '../../city.js';
import { Mood } from '../../kit/mood.js';
import { Air } from '../../render/inputs/air.js';
import { world } from '../../render/inputs/origin.js';
import { Sky } from '../../render/inputs/sky.js';
import { skyAt } from '../../render/lights/dome.js';
import { mat } from '../../render/matter/index.js';
import { solid } from '../../render/matter/placing.js';
import { wideWater } from '../../render/moving/water.js';
import { chance, sq } from '../../render/tools/nodes.js';
import { noise } from '../../render/tools/noise.js';
import { SEA } from './plan.js';
import { WAKES } from './ships.js';

/* The sea at P (W: in the world), seen from far metres away; V: towards the eye.  near: on the disc, where the bridge throws its shade on it and ships leave their waves */
const sea = (P, W, V, far, near) => {
  const { light: c, mid, small } = wideWater({ P, W, V, far }, { depth: vec3(0.006, 0.027, 0.033), shaded: near, ships: near && WAKES });
  /* the lights of the coast (coast), drawn out towards whoever looks, broken by the waves */
  If(Mood.town.greaterThan(0), () => {
    const e = V.xz
        .negate()
        .div(max(length(V.xz), 0.01))
        .toVar(),
      lamps = pow(noise(e.mul(3.7).add(0.21)).b, 2).add(noise(e.mul(11)).b.mul(0.35)),
      warm = noise(e.mul(6).add(0.6)).g;
    c.addAssign(
      mix(vec3(1, 0.58, 0.28), vec3(0.75, 0.86, 1), smoothstep(0.45, 0.7, warm))
        .mul(lamps)
        .mul(coast(e))
        .mul(Mood.town)
        .mul(exp(V.y.mul(-16)))
        .mul(mid.g.mul(1.1).add(small.b.mul(0.6)).add(0.1))
        .mul(0.1)
    );
  });
  /* the air in between. On a clear day the horizon stays a line */
  return mix(
    c,
    skyAt(vec3(V.x.negate(), 0, V.z.negate())).mul(0.92),
    exp(far.mul(Air.haze).mul(-0.42))
      .oneMinus()
      .mul(mix(0.66, 1, smoothstep(0.0011, 0.0034, Air.haze)))
  );
};
/* towards e (flat, one long): how much there is of the city on the coast, 0 .. 1 */
const TOWN = -1.25,
  coast = e => smoothstep(0.3, 0.93, dot(e, vec2(Math.cos(TOWN), Math.sin(TOWN))));
/* what stands on the horizon, a few kilometres away: mountains, the city at their foot, islands before them. The foot of all this lies lower than the horizon, because one looks down on it.  ISLES: [towards, half as wide, how high], as angles */
const ISLES = [
  [0.42, 0.13, 0.02],
  [0.6, 0.06, 0.011],
  [1.02, 0.1, 0.014],
  [-0.42, 0.09, 0.012],
  [-2.2, 0.16, 0.022],
  [2.25, 0.2, 0.026],
  [2.62, 0.08, 0.012]
];
export const shore = ({ c, d, az, hz, clear }) => {
  const down = world(cameraPosition).y.sub(SEA).toVar();
  If(d.y.lessThan(0.002).and(d.y.greaterThan(down.div(-2400))), () => {
    const far = down.div(max(d.y.negate(), 0.0018)).toVar(),
      p = cameraPosition.add(d.mul(far)).toVar(),
      e = max(fwidth(d.y), 1e-4);
    c.assign(mix(c, sea(p, world(p), d.negate(), far), smoothstep(e, e.negate(), d.y)));
  });
  /* the disc of the moon, or of the sun when it is low */
  {
    const g = max(0, dot(d, Sky.sun)).oneMinus().mul(2).sqrt(),
      moon = smoothstep(0.2, 0.06, Sky.sunlight.r).mul(step(0.02, Sky.glare.r)),
      low = smoothstep(0.45, 0.35, Sky.sun.y).mul(step(1, Sky.sunlight.r));
    c.addAssign(
      vec3(1.15, 1.12, 1.02)
        .mul(noise(d.xy.mul(22)).g.mul(0.5).add(0.65))
        .mul(smoothstep(0.0062, 0.0052, g))
        .mul(moon)
    );
    c.addAssign(
      Sky.sunlight
        .mul(smoothstep(0.0085, 0.0065, g))
        .mul(low)
        .mul(3)
    );
  }
  If(abs(d.y.sub(0.03)).lessThan(0.047), () => {
    const e = d.xz.div(max(length(d.xz), 0.01)).toVar(),
      y = d.y,
      soft = max(fwidth(y), 2e-4).mul(1.2).toVar(),
      land = (foot, high, col, k) =>
        c.assign(
          mix(
            c,
            col,
            smoothstep(high.add(soft), high.sub(soft), y)
              .mul(smoothstep(foot - 0.0003, foot + 0.0003, y))
              .mul(smoothstep(foot, foot + 0.001, high))
              .mul(k)
          )
        );
    const town = coast(e).toVar(),
      wide = smoothstep(-0.55, 0.75, dot(e, vec2(Math.cos(TOWN - 0.25), Math.sin(TOWN - 0.25)))).toVar(),
      fine = noise(e.mul(2.9).add(0.37)).b.toVar();
    land(-0.005, noise(e.mul(0.46).add(0.11)).g.mul(0.052).add(fine.mul(0.012)).mul(wide).sub(0.006), hz.mul(vec3(0.64, 0.7, 0.82)), clear.mul(0.85));
    land(
      -0.006,
      noise(e.mul(0.71).add(0.63))
        .b.mul(0.034)
        .add(noise(e.mul(5.1)).g.mul(0.005))
        .mul(wide)
        .sub(0.008),
      hz.mul(vec3(0.46, 0.53, 0.64)),
      clear.mul(0.9)
    );
    skyline(c, vec3(d.x, y.add(0.004).mul(1.45), d.z), az.add(0.12 - TOWN), hz, clear.mul(0.9).add(0.1));
    land(
      -0.0075,
      fine
        .mul(0.004)
        .add(0.0015)
        .mul(smoothstep(0.02, 0.3, wide))
        .sub(0.0076),
      hz.mul(vec3(0.3, 0.35, 0.38)),
      clear
    );
    /* its lamps: along the harbour, and up the slopes behind */
    If(Mood.town.greaterThan(0), () => {
      const q = vec2(az.mul(260), y.mul(620)).toVar(),
        i = floor(q).toVar(),
        r = chance(i).toVar(),
        s = chance(i.add(0.37));
      c.addAssign(
        mix(vec3(1, 0.6, 0.27), vec3(0.8, 0.9, 1), step(0.72, s))
          .mul(step(mix(0.93, 0.7, smoothstep(0.003, -0.006, y)), r))
          .mul(smoothstep(0.36, 0.08, length(fract(q).sub(0.5))))
          .mul(smoothstep(0.01, -0.004, y))
          .mul(smoothstep(-0.0075, -0.0065, y))
          .mul(town.add(wide.mul(0.12)))
          .mul(Mood.town)
          .mul(s.mul(0.8).add(0.4))
          .mul(clear.mul(0.9).add(0.1))
      );
    });
    for (const [a, w, h] of ISLES) {
      const q = abs(az.sub(a)).div(w).toVar();
      land(
        -0.0125,
        sq(q)
          .oneMinus()
          .max(0)
          .mul(noise(e.mul(3.1).add(a)).g.mul(0.9).add(0.45))
          .mul(h)
          .add(noise(e.mul(27).add(a)).b.mul(0.0016))
          .sub(0.0135),
        hz.mul(vec3(0.27, 0.34, 0.37)),
        clear.mul(step(q, 1))
      );
    }
  });
};

export function openSea({ G }) {
  /* the sea nearby.  It is drawn after everything that stands before it */
  {
    const g = new T.RingGeometry(0.5, 2560, 40, 5).rotateX(-Math.PI / 2).translate(0, SEA, 0),
      s = solid(
        g,
        mat(({ P, W, V }) => ({ glow: sea(P, W, V, length(P.sub(cameraPosition)), true) }), { kind: 'light', nohaze: 1 })
      );
    s.renderOrder = 1;
    G.add(s);
  }
}
