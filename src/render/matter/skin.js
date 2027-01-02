/* The material of movers, such as vehicles: the physical one of three.js, with what a finished model brings along (shade baked into its corners, the attribute ao), what the picture itself shows of its surroundings (screen/), and light in the cabin (cabin.js). It takes the same lights as the place around it. */
import * as T from '../../../three.js';
import {
  F_Schlick,
  attribute,
  cameraViewMatrix,
  cameraWorldMatrix,
  clearcoatNormalView,
  clearcoatRoughness,
  diffuseContribution,
  float,
  int,
  metalness,
  mix,
  normalView,
  normalWorld,
  positionViewDirection,
  positionWorld,
  pow,
  reflect,
  roughness,
  select,
  smoothstep,
  specularColorBlended,
  specularF90,
  step,
  varying,
  vec3
} from '../../../three.js';
import { cabin } from '../cabin.js';
import { surface } from '../inputs/editions.js';
import { alone, mover } from '../inputs/movers.js';
import { View } from '../inputs/view.js';
import { ON_MOVERS } from '../lights/index.js';
import { live, seenBehind, whose } from '../mirrors/rear.js';
import { refl } from '../screen/index.js';
import { own } from '../tools/nodes.js';

/* FLAKES: the metal in a paint lies in flakes that do not all face the same way */
const FLAKES = 0.6,
  SEEN = float(1),
  mirrors = own(1, ({ material }) => material.envMapIntensity),
  /* which mover it belongs to (inputs/movers.js), -1: none that shaders know */
  slot = own(-1, ({ material }) => material.slot),
  /* 1: it is the one that the picture is about.  how high a point lies above what it stands on */
  isMain = () => (alone() ? SEEN : step(slot.abs(), 0.5)),
  /* 1: the looking glasses of its mover are the ones that show what is behind */
  shows = () => (alone() ? SEEN : step(slot.sub(whose).abs(), 0.5)),
  height = () => (alone() ? mover(0).to(positionWorld).y : select(slot.lessThan(0), positionWorld.y, mover(slot.max(0)).to(positionWorld).y)),
  baked = varying(attribute('ao', 'float'));

class SkinLight extends T.PhysicalLightingModel {
  constructor(m) {
    super(m.useClearcoat);
    this.solid = !m.transparent && !m.looking;
    this.looking = m.looking;
    this.through = m.through;
  }
  start(b) {
    this.lamps = vec3(0).toVar();
    if (this.clearcoat) clearcoatNormalView.toVar(); // taken here, before any If (lights/lamp.js)
    super.start(b);
  }
  /* light that gets into coloured glass and comes out of it elsewhere: as three.js does it for leaves and the like (MeshSSSNodeMaterial), whose clear coat is not ours */
  direct(light, b) {
    super.direct(light, b);
    if (!this.through) return;
    const { bend, power, scale, all } = this.through,
      away = positionViewDirection.dot(light.lightDirection.add(normalView.mul(bend)).negate()).clamp();
    light.reflectedLight.directDiffuse.addAssign(pow(away, power).mul(scale).add(all).mul(diffuseContribution).mul(light.lightColor));
  }
  /* What the picture itself shows goes before what was taken of the place around (mirrors/around.js), in the paint as well as in the clear coat */
  indirect(b) {
    const c = b.context,
      away = (this.away = reflect(positionViewDirection.negate(), normalView).transformDirection(cameraWorldMatrix).toVar()),
      shown = this.solid && refl().toVar();
    c.irradiance.mulAssign(mirrors);
    if (this.looking) {
      const behind = seenBehind(positionWorld, away).toVar();
      c.radiance.assign(mix(c.radiance, behind.rgb, behind.a.mul(shows())));
    }
    for (const layer of [c.radiance, ...(this.clearcoat ? [this.clearcoatRadiance] : [])]) {
      layer.mulAssign(mirrors);
      if (shown) layer.assign(layer.mul(shown.a.oneMinus()).add(shown.rgb));
    }
    super.indirect(b);
  }
  ambientOcclusion(b) {
    super.ambientOcclusion(b);
    const L = b.context.reflectedLight,
      below = smoothstep(0.2, 0.85, normalWorld.y.negate())
        .mul(smoothstep(0.6, 0.25, height()))
        .mul(-0.8)
        .add(1)
        .toVar(),
      glass = metalness.mul(smoothstep(0.12, 0.04, roughness)).toVar(),
      so = (this.open = mix(smoothstep(0, 0.75, baked).mul(below), 1, glass).toVar()); // glass: a mirror shows what lies behind the vehicle, however deep it sits in its frame
    L.indirectDiffuse.mulAssign(mix(baked.mul(baked), baked, 0.5).mul(below));
    L.indirectSpecular.mulAssign(so);
    L.directDiffuse.mulAssign(mix(0.35, 1, so.max(View.inside.mul(isMain()))));
    L.directSpecular.mulAssign(so.max(View.inside.mul(isMain()))); // in the cabin the shadow maps alone decide where the sun and the lamps shine in
    if (this.clearcoat) {
      this.clearcoatSpecularIndirect.mulAssign(so);
      this.clearcoatSpecularDirect.mulAssign(so);
    }
    /* No open sky at all is baked into what lies inside a car: there the light of the cabin takes its place, and corners are dark only as far as the picture shows it (screen/corners.js) */
    const within = isMain()
      .mul(smoothstep(0.6, 0.15, baked))
      .mul(b.context.ambientOcclusion)
      .toVar();
    L.indirectDiffuse.addAssign(cabin(normalWorld).mul(diffuseContribution).mul(within));
    L.indirectSpecular.addAssign(cabin(this.away).mul(specularColorBlended).mul(within).mul(glass.oneMinus()));
  }
  finish(b) {
    super.finish(b);
    b.context.outgoingLight.addAssign(this.lamps.mul(this.open));
  }
}
/* looking: it is a looking glass, which shows what is behind (mirrors/rear.js). through: light comes through it, see kinds.js */
export class Skin extends T.MeshPhysicalNodeMaterial {
  constructor({ looking = false, through = null, ...o }) {
    super(o);
    this.isMover = true;
    this.slot = -1;
    this.looking = looking;
    this.through = through;
    this.lightsNode = ON_MOVERS;
    surface(this);
  }
  setupLightingModel() {
    return new SkinLight(this);
  }
  /* what the lights ask (lights/lamp.js): lamps are seen in the paint itself, or whatever it is made of, and once more in the clear coat on it */
  get seen() {
    return SEEN;
  }
  get mover() {
    return alone() ? int(0) : slot.toInt();
  }
  mirrors({ context }, N) {
    const model = context.lightingModel,
      coat = this.useClearcoat,
      layer = (rough, N, share) => ({ rough, N, add: L => model.lamps.addAssign(L.mul(this.looking ? share.mul(live.mul(shows()).oneMinus()) : share)) });
    const own = layer(
      coat ? roughness.max(metalness.mul(2).min(1).mul(FLAKES)) : roughness,
      N,
      specularColorBlended.mul(model.dfg.x).add(specularF90.mul(model.dfg.y)).toVar()
    );
    if (!coat) return [own];
    return [
      own,
      layer(
        clearcoatRoughness,
        clearcoatNormalView.transformNormalByInverseViewMatrix(cameraViewMatrix).toVar(),
        F_Schlick({ f0: vec3(0.04), f90: 1, dotVH: clearcoatNormalView.dot(positionViewDirection).clamp() }).toVar()
      )
    ];
  }
}
