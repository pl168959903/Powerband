/* Mist on the ground: how thick it is at a point in the air. It lies in patches that stand along the road, thins out upwards and drifts slowly.
   How much there is depends on the weather and is said by the place (inputs/air.js): Air.mist, x how thick on the ground, y how high it lies, z how patchy it is */
import { Fn, abs, exp, float, max, mix, select, smoothstep, step, vec2 } from '../../../../three.js';
import { Air } from '../inputs/air.js';
import { Clock } from '../inputs/clock.js';
import { PERIOD, world } from '../inputs/origin.js';
import { noiseAt } from '../tools/noise.js';

/* PATCH: so many patches to a metre, along the road and across it: a whole number of them in PERIOD (inputs/origin.js). DRIFT: how fast they go, in metres a second. LEAN: how much they shift with height, so that they are no columns. SOFT: which of the smaller copies of the noise is read. Its fine grain is no mist, and the steps of shafts.js would miss it: a standing picture would flicker */
const per = x => Math.round(x * PERIOD) / PERIOD,
  PATCH = [per(0.012), 0.021],
  DRIFT = [0.35, 0.12],
  LEAN = 0.05,
  SOFT = 3.5;

/* how much of the light is lost on a metre of it at P */
export const mistAt = Fn(
  ([P]) => {
    const W = world(P).toVar(),
      up = max(W.y, 0).toVar(),
      at = vec2(W.x.add(Clock.now.mul(DRIFT[0])).mul(PATCH[0]), W.z.add(Clock.now.mul(DRIFT[1])).mul(PATCH[1])).add(up.mul(LEAN)),
      n = noiseAt(at, SOFT).toVar(),
      much = smoothstep(0.3, 0.75, n.r.mul(0.65).add(n.g.mul(0.35))).toVar();
    /* where there is more of it, it also lies higher */
    const high = Air.mist.y.mul(much.mul(0.8).add(0.6));
    return Air.mist.x
      .mul(mix(1, much.mul(1.7).add(0.1), Air.mist.z))
      .mul(exp(up.div(high).negate()))
      .mul(step(-1, W.y));
  },
  { P: 'vec3', return: 'float' }
);
/* how much of the light gets through it from P to a point A that is t metres away, patches left aside. three.js has the same for its own fog (exponentialHeightFogFactor), but only from the camera to a surface */
export const throughMist = (A, P, t) => {
  const low = max(world(A).y, 0).div(Air.mist.y).toVar(),
    rise = max(world(P).y, 0).div(Air.mist.y).sub(low).toVar(),
    k = select(abs(rise).lessThan(0.01), float(0.01), rise).toVar();
  return exp(Air.mist.x.mul(t).mul(exp(low.negate())).mul(exp(k.negate()).oneMinus()).div(k).negate());
};
