/* What the world is like at this moment, in figures that every shader can read. Nothing is worked out here: the scene (scene.js) says how far the vehicle has come, and the light table (render/table.js) what shines. */
import * as T from '../../../three.js';
import { smoothstep, texture } from '../../../three.js';
import { drawn, shared } from '../nodes.js';

const V3 = (...a) => new T.Vector3(...a),
  V4 = () => shared(new T.Vector4()),
  c3 = (...a) => shared(new T.Color(...a));
const pic = () => texture(new T.DataTexture(new Uint8Array(4), 1, 1));
export const U = {
  /* the way and the time. uS: metres past the listener, uV: speed, uTime: seconds */
  uS: shared(0),
  uV: shared(0),
  uTime: shared(0),
  /* the pictures in textures.js */
  nz: pic(),
  stone: pic(),
  tree: pic(),
  sign: pic(),
  /* the sun and the sky. at first the light on things: sun, whether there is a sky (1) or a roof (0), sky, horizon, ground; then what the sky itself looks like, from low to high, and its glow around the sun */
  uSun: shared(V3(0, 1, 0)),
  sunC: c3(),
  sky: shared(1),
  skyC: c3(),
  horC: c3(),
  groC: c3(),
  sky1: c3(),
  sky2: c3(),
  sky3: c3(),
  glow1: c3(),
  glow2: c3(),
  /* cloud: from which figure of the noise on there are clouds, from which they are thick, how much they cover, how blotchy an overcast sky is; clouds: their colours away from the sun and towards it */
  cloud: V4(),
  cloud1: c3(),
  cloud2: c3(),
  /* The lamps in two rows above the road, in a tunnel or along a street. All of it is filled in by the light table (render/table.js).
     where: lampX the first one, lampA how high, how far to the side, one every so many metres, how long; lampO the middle of the two rows.
     how strong: lampC their colour, lampE how bright one makes a white surface at a distance of 1 m, lampS how much of that also goes to the side (0: only down), lampL how bright one is to look at, lampM no brighter than that in a mirror. All 0 while they are off */
  lampX: shared(0),
  lampA: V4(),
  lampO: shared(0),
  lampC: c3(1, 0.82, 0.58),
  lampE: shared(0),
  lampS: shared(0),
  lampL: shared(0),
  lampM: shared(0),
  /* the same for places that still have the old light (surface.js).  street: how strong the street lamps are, 0 off; lampK, lampI: how strong lamps under a roof are */
  street: shared(0),
  lampK: shared(1),
  lampI: shared(1),
  /* the lamps of the vehicle, how strong and where: head, tail, and a flame from the exhaust (flash) */
  head: shared(0),
  headP: shared(V3(2, 0.65, 0.62)),
  tail: shared(0),
  tailP: shared(V3(-2, 0.8, 0.6)),
  flash: shared(0),
  flashP: shared(V3()),
  flashC: c3(1, 0.55, 0.22),
  /* town: lights far away.  wet: 1 rain.  hot: 1 the road is hot.  hazeC, fogD: the colour of the air under a roof, and how thick the air is.  brX: the bridge across the road that is nearest */
  town: shared(0),
  wet: shared(0),
  hot: shared(0),
  hazeC: c3(),
  fogD: shared(0.0016),
  brX: shared(0),
  /* water below the place: how high it lies, how strongly it throws the sun up at things (0: there is none), how far up, and how wide the meshes of the net of light are; waterX: from where to where along the road it lies (render/lights/ripples.js) */
  water: V4(),
  waterX: shared(new T.Vector2()),
  /* what hangs in the air, and shows the light that falls through it (render/air/).  dust: how much of that light a metre of it sends on.  mist: on the ground, x how much light a metre of it takes, y how high it lies, z how patchy it is, 0 to 1 */
  dust: shared(0),
  mist: V4(),
  /* inside: 1 while the picture is taken from inside a closed car */
  inside: shared(0),
  /* how long the picture is exposed */
  expo: shared(1),
  /* car: half its length, height and half its width.  blob: 1 the shade of the vehicle lies on the ground, 0 it does not: always as the vehicle itself. foot, footS: that shade in the light from all around, and where on the ground the picture lies (x, z, one by its length, one by its width); slices: the shape of the vehicle; castT, castS: its shade in the light of the lamps, cast: whether there are lamps: all from shade.js */
  car: shared(V3(2.2, 0.95, 0.9)),
  blob: shared(1),
  foot: pic(),
  footS: V4(),
  slices: [pic(), pic()],
  castT: drawn(),
  castS: V4(),
  cast: shared(0),
  /* render/mirrors/road.js: mirT, mirZ: the mirror image of what stands on the floor and its depth, mirS: size of a pixel, how much of the picture's height one unit at one unit's distance takes, and its shape; mirN: nearest and farthest depth */
  mirT: drawn(),
  mirZ: texture(new T.DepthTexture(1, 1)),
  mirS: V4(),
  mirN: shared(new T.Vector2(0.06, 3000))
};
/* 0 around the vehicle and 1 far behind it, for a point so far from the camera, with the vehicle at the distance car. Hot air and mirages belong there: closer by, the vehicle would seem to stand on ground that moves */
export const beyond = (far, car) => smoothstep(car.mul(1.6).add(30), car.mul(3).add(80), far);
