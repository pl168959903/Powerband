/* How much light there is at a point in the air, P: for whatever floats or falls there. */
import { Fn, If, Loop, cameraPosition, dot, float, max, mix, step, vec3 } from '../../../three.js';
import { Bulbs, bulbs } from '../inputs/bulbs.js';
import { surface } from '../inputs/editions.js';
import { Lamps } from '../inputs/lamps.js';
import { world } from '../inputs/origin.js';
import { Sky } from '../inputs/sky.js';
import { each } from '../inputs/movers.js';
import { beamsPast } from '../lights/beams.js';
import { lampsPast } from '../lights/rows.js';
import { RED } from '../lights/sparks.js';
import { pastPlace } from '../shadows/bulbs.js';
import { seenAt } from '../tools/drop.js';
import { sq } from '../tools/nodes.js';

/* from the sky, or from the walls under a roof: the same on all sides */
export const around = () => mix(Sky.horizon, Sky.above, 0.5);
/* from the lamps along the road */
export const fromRows = (P, turns) => {
  const o = float(0).toVar();
  If(Lamps.strength.greaterThan(0), () => {
    o.assign(lampsPast(P, turns));
  });
  return Lamps.colour.mul(o);
};
/* from the movers: their headlamps, and the red ones behind them.  turns: as in seenAt() (tools/drop.js), left out: it does not matter from where it is seen */
export const fromMovers = (P, turns) => {
  const o = vec3(0).toVar();
  each(m => {
    If(m.head.add(m.tail).greaterThan(0), () => {
      const p = m.to(P).toVar();
      If(m.head.greaterThan(0), () => {
        o.addAssign(turns ? beamsPast(m, p, m.to(cameraPosition).sub(p), turns) : beamsPast(m, p));
      });
      If(m.tail.greaterThan(0), () => {
        for (const side of [-1, 1]) {
          const D = p.sub(vec3(m.tailAt.xy, m.tailAt.z.mul(side))).toVar();
          o.addAssign(RED.mul(m.tail).mul(step(D.x, 0.2)).div(dot(D, D).add(0.25)).mul(0.11));
        }
      });
    });
  });
  return o;
};
/* from lamps that stand anywhere (inputs/bulbs.js), past what stands before them. Not for drops: their light is worked out at their corners, where no shadow map can be asked (open).  NEXT: no nearer to one than that, metres, or a single drop would be a flash.  Where there are none, no shader has anything of it: so its material has to be told, lit() */
const NEXT = 0.35,
  FREE = vec3(0);
export const fromBulbs = (P, open, turns) => {
  const o = vec3(0).toVar();
  if (!bulbs().length) return o;
  const W = world(P).toVar();
  Loop(Bulbs.count.toInt(), ({ i }) => {
    const k = i.toVar(),
      at = Bulbs.at.element(k).toVar(),
      D = W.sub(at.xyz).toVar(),
      d2 = dot(D, D).toVar(),
      ends = max(0, sq(sq(d2.div(sq(at.w)))).oneMinus()).toVar();
    If(ends.greaterThan(0), () => {
      const gets = Bulbs.light.element(k).xyz.mul(ends).div(d2.add(NEXT * NEXT));
      o.addAssign(open ? gets.mul(seenAt(D, cameraPosition.sub(P), turns)) : gets.mul(pastPlace(float(k), D, FREE)));
    });
  });
  return o;
};
/* for a material that asks fromBulbs() or inAir() */
export const lit = material => surface(material, ['bulbs']);
/* what a small thing in the air catches of all that (moving/drops.js).  sky: how much of the light from all around shows on it: 0 what is hardly to be told from what is behind it, 1 a cloud.  turns: 1 it lets the light through as a drop does, 0 it looks the same from everywhere */
const most = (P, sky, turns) => around().mul(sky).add(fromRows(P, turns)).add(fromMovers(P, turns).mul(0.8)),
  SHAPE = { P: 'vec3', sky: 'float', turns: 'float', return: 'vec3' },
  plain = Fn(([P, sky, turns]) => most(P, sky, turns), SHAPE),
  withBulbs = Fn(([P, sky, turns]) => most(P, sky, turns).add(fromBulbs(P, true, turns)), SHAPE);
export const inAir = (P, sky = 1, turns = 0) => (bulbs().length ? withBulbs : plain)(P, float(sky), float(turns));
