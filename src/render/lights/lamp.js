/* What all lights have in common. A light is one of three.js (T.Light), so materials take it in like any other; what is ours is only how it falls on a surface: shine().
   shine(s) gets the surface: P where it is, N which way it faces, V towards the camera (all in the world), seen: how much of the lamps arrives there at all, moves: whether it belongs to a mover, itself: for sure to the one that the picture is about, because there is no other, mover: to which (inputs/movers.js), -1: to none of those that shaders know. nearer: so many metres closer to the sun it is asked whether that gets there.  It says what arrives there:
     s.direct(way, colour)     light from one direction, the sun: three.js works out all the rest
     s.diffuse(E)              light that was added up already, as from rows of lamps. E: how bright it makes a white surface
     s.mirrors                 the layers of the surface that mirror, such as paint and the clear coat on it, or a road and the water on that. Each has rough and N, add(L) for what is seen in it, when, if it is not always there, and level: it always lies flat, as water does
     s.ambient(E, look)        light from all around, and look(direction, rough): what it looks like there
   when(): whether there is any in this world: where not, no shader has anything of it (inputs/editions.js)
   Colours are linear, E and L in the same unit as the picture */
import * as T from '../../../three.js';
import { cameraPosition, cameraViewMatrix, diffuseContribution, int, normalWorld, normalize, positionWorld, vec3, vec4 } from '../../../three.js';
import { alone } from '../inputs/movers.js';
import { Q } from '../quality.js';

const NOBODY = int(-1);
function surface(builder) {
  const { context, material } = builder,
    { reflectedLight, lightingModel } = context;
  /* Taken here, before any If: what is first worked out inside of one is unknown outside, and a sum that begins there begins anew after it */
  for (const sum of [reflectedLight.directDiffuse, reflectedLight.directSpecular]) sum.addAssign(vec3(0));
  const P = positionWorld.toVar(),
    N = normalWorld.toVar(),
    V = normalize(cameraPosition.sub(P)).toVar();
  return {
    P,
    N,
    V,
    seen: material.seen,
    mirrors: material.mirrors(builder, N),
    nearer: material.apart || 0,
    moves: !!material.isMover,
    itself: !!material.isMover && alone(),
    mover: material.isMover ? material.mover : NOBODY,
    direct: (way, colour) =>
      lightingModel.direct({ lightDirection: cameraViewMatrix.mul(vec4(way, 0)).xyz, lightColor: colour.mul(Math.PI), reflectedLight }, builder),
    diffuse: E => reflectedLight.directDiffuse.addAssign(E.mul(diffuseContribution)),
    ambient(E, look) {
      context.irradiance.addAssign(E.mul(Math.PI));
      lightingModel.indirectRadiance(look, builder);
    }
  };
}
export function lamp(name, shine, when = () => true) {
  class Lamp extends T.Light {
    constructor() {
      super();
      this.type = name;
    }
  }
  class LampNode extends T.AnalyticLightNode {
    static get type() {
      return name + 'Node';
    }
    setup(builder) {
      if (when()) shine(surface(builder));
    }
  }
  Lamp.registerNode(LampNode);
  return new Lamp();
}
/* When a layer of `mirrors` shows the lamps, one answer for each. The uppermost layer that is there shows them best; those below it are left out first (Q.glint) */
export function shines(mirrors) {
  const top = mirrors.at(-1),
    some = Q.glint.greaterThan(0),
    more = Q.glint.greaterThan(1);
  return mirrors.map(m => (m === top ? (top.when ? some.and(top.when) : some) : top.when ? more.or(some.and(top.when.not())) : more).toVar());
}
