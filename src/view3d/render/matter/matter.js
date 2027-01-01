/* The material of everything that is not the vehicle. It is the one of three.js (MeshSSSNodeMaterial, a physical material that also lets light through); what is ours is only that a place describes a surface with one function, its look:
     look({ W, P, N, V, wx, k, uv, front }) => { color, gloss, … }
   W: where in the world, wx: W.x, the metres along a straight road.  P: the same place in the picture, for what has to do with the camera or the vehicle (inputs/origin.js).  N: which way it faces, V: towards the camera, k: the kind of a thing in many(), uv, front: seen from the front.
   What it may give, all but the colour can be left out:
     color    how it is coloured in white light
     gloss    0 dull .. 1 like a wet stone.  Or rough, as three.js takes it
     metal    0 .. 1, where that differs from its kind
     normal   which way it faces, when that is not N: from relief()
     open     how much of the light from all around gets there: less in corners and joints
     seen     how much of the light of the lamps does
     through  the colour of the light that comes through from behind, for kinds that let it through
     glow     light that it gives by itself
     film     water that stands on it: from pool() in wet.js
   It never works out light. The lights do that (lights/), the same ones for every surface */
import * as T from '../../../../three.js';
import {
  cameraPosition,
  cameraViewMatrix,
  diffuseColor,
  float,
  frontFacing,
  mix,
  normalize,
  output,
  positionWorld,
  property,
  roughness,
  specularColorBlended,
  specularF90,
  uv,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { haze } from '../air/haze.js';
import { Air } from '../inputs/air.js';
import { world } from '../inputs/origin.js';
import { skyAt } from '../lights/dome.js';
import { surface } from '../inputs/movers.js';
import { ON_PLACE } from '../lights/index.js';
import { occ } from '../screen/index.js';
import { KINDS, roughOf } from './kinds.js';
import { kind, placed } from './placing.js';

/* what the look gave, for the steps of three.js that come after it */
const ROUGH = property('float', 'mRough'),
  METAL = property('float', 'mMetal'),
  OPEN = property('float', 'mOpen'),
  SEEN = property('float', 'mSeen'),
  GLOW = property('vec3', 'mGlow'),
  THROUGH = property('vec3', 'mThrough'),
  FILM = property('vec2', 'mFilm'),
  UP = vec3(0, 1, 0);
const SOAKED = 0.74; // so much of its colour is left when it is wet
let made = 0;
/* laid over what is behind it, as much as there is of it */
const THIN = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.SrcAlphaFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneFactor
};

export class Matter extends T.MeshSSSNodeMaterial {
  constructor(look, o) {
    super();
    const { metal = 0, through, dark } = KINDS[o.kind || 'dull'],
      [place, turned] = placed(o);
    this._look = look;
    this._turned = turned;
    this._cut = o.cut;
    this._inst = !!o.inst;
    this._id = ++made;
    this.apart = o.apart || 0;
    this.side = o.side ?? T.FrontSide;
    if (place) this.positionNode = place;
    this.roughnessNode = ROUGH;
    this.metalnessNode = METAL;
    this._metal = metal;
    this.aoNode = dark ? null : OPEN.mul(occ(0.85));
    this.emissiveNode = GLOW;
    if (through)
      Object.assign(this, {
        thicknessColorNode: THROUGH,
        thicknessDistortionNode: float(through.bend),
        thicknessPowerNode: float(through.power),
        thicknessScaleNode: float(through.scale),
        thicknessAmbientNode: float(through.all),
        thicknessAttenuationNode: float(1)
      });
    if (dark) this.lights = false;
    else this.lightsNode = ON_PLACE;
    surface(this);
    const seen = o.nohaze ? output.rgb : haze(output.rgb, positionWorld);
    const all = o.clear ? mix(seen, skyAt(normalize(positionWorld.sub(cameraPosition))), o.clear({ P: positionWorld, W: world(positionWorld) })) : seen;
    /* the alpha of the picture stays 0: picture/ and screen/ keep figures of their own there */
    this.outputNode = vec4(
      all,
      o.share
        ? o.share({ P: positionWorld, W: world(positionWorld), V: normalize(cameraPosition.sub(positionWorld)), uv: uv(), k: o.inst ? kind : float(0) })
        : 0
    );
    if (o.share) Object.assign(this, THIN);
    Object.assign(this, o.set);
  }
  /* two materials with other looks are never the same shader, though they have the same nodes */
  customProgramCacheKey() {
    return 'Matter' + this._id;
  }

  /* the first step of three.js: the colour. Here all of the look is taken */
  setupDiffuseColor(builder) {
    const at = { k: this._inst ? kind : float(0), uv: uv(), front: frontFacing };
    if (this._cut) this._cut(at).discard();
    const P = positionWorld.toVar(),
      W = world(P).toVar(),
      V = normalize(cameraPosition.sub(P)).toVar(),
      N = normalize(this._turned).toVar();
    const s = this._look({ ...at, P, W, V, N, wx: W.x }),
      faces = normalize(vec3(s.normal || N)).toVar();
    diffuseColor.assign(vec4(vec3(s.color ?? 0).mul(mix(1, SOAKED, Air.wet)), 1));
    METAL.assign(s.metal ?? this._metal);
    ROUGH.assign(s.rough ?? roughOf(float(s.gloss ?? 0)));
    OPEN.assign(s.open ?? 1);
    SEEN.assign(s.seen ?? 1);
    THROUGH.assign(s.through ?? vec3(0));
    GLOW.assign(s.glow ?? vec3(0));
    this._film = !!s.film;
    if (s.film) {
      GLOW.addAssign(s.film.light);
      FILM.assign(vec2(s.film.share, s.film.rough));
    }
    builder.context.setupNormal = () => normalize(cameraViewMatrix.mul(vec4(faces, 0)).xyz);
  }
  /* the light from all around is a light like the others (lights/sky.js), not a picture */
  setupEnvironment() {
    return null;
  }

  /* what the lights ask (lights/lamp.js) */
  get seen() {
    return SEEN;
  }
  mirrors({ context }, N) {
    const add = L => context.reflectedLight.directSpecular.addAssign(L),
      { dfg } = context.lightingModel;
    return [
      { rough: roughness, N, add: L => add(L.mul(specularColorBlended.mul(dfg.x).add(specularF90.mul(dfg.y)))) },
      ...(this._film ? [{ rough: FILM.y, N: UP, level: true, when: FILM.x.greaterThan(0), add: L => add(L.mul(FILM.x)) }] : [])
    ];
  }
}
