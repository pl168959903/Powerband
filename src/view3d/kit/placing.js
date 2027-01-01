/* Where things stand: once (solid), or again and again along the road (many). The road runs, the vehicle stays: everything is moved by the metres it has come. */
import * as T from '../../../three.js';
import {
  abs,
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cos,
  float,
  length,
  max,
  min,
  mix,
  mod,
  normalGeometry,
  normalize,
  positionGeometry,
  pow,
  select,
  sin,
  smoothstep,
  step,
  varying,
  vec3
} from '../../../three.js';
import { LOOP, NEAR } from '../math.js';
import { own } from '../nodes.js';
import { U } from './state.js';

/* things that stand again and again along the road: iP place and turn, iS size and kind. They go round with the road, or face the camera (boards: trees). turnsAt: after how many metres a set comes again (LOOP, or less for small things that are only seen nearby); from: nearer than that they are left out, because something finer stands there.  shut: 1 for doors that hang down: they are open where the vehicle is, where the camera is, and everywhere between the two */
const turnsAt = own(LOOP, ({ object }) => object.userData.loop || LOOP),
  from = own(0, ({ object }) => object.userData.from || 0),
  shut = own(0, ({ object }) => object.userData.shut || 0);
const iP = attribute('iP', 'vec4'),
  iS = attribute('iS', 'vec4'),
  stands = x => vec3(mod(x.sub(U.uS).add(turnsAt.mul(0.5)), turnsAt).sub(turnsAt.mul(0.5)), iP.yz),
  base = stands(iP.x),
  twist = q => {
    const c = cos(iP.w),
      s = sin(iP.w);
    return vec3(c.mul(q.x).add(s.mul(q.z)), q.y, c.mul(q.z).sub(s.mul(q.x)));
  };
/* above: seen from below the road, as in a puddle (scene.js, below), nothing hangs down under it: it would hide what stands on the road */
const facing = normalize(cameraPosition.xz.sub(base.xz)),
  sized = p => p
    .mul(iS.xyz)
    .mul(step(from, abs(base.x)))
    .mul(
      vec3(
        1,
        mix(
          1,
          smoothstep(45, 100, max(base.x.sub(max(cameraPosition.x, 0)), min(cameraPosition.x, 0).sub(base.x)))
            .mul(0.985)
            .add(0.015),
          shut
        ),
        1
      )
    ),
  size = sized(positionGeometry);
const SOLID = [null, varying(normalGeometry)],
  above = q => vec3(q.x, select(cameraPosition.y.lessThan(0), max(q.y, 0), q.y), q.z),
  turnedN = varying(twist(normalGeometry)),
  BLOCK = [above(twist(size).add(base)), turnedN],
  BOARD = [vec3(size.x.negate().mul(facing.y), size.y, size.x.mul(facing.x)).add(base), varying(normalize(vec3(facing.x, 0.6, facing.y)))],
  kind = varying(iS.w);
/* how a material finds its place: [position, normal].  shape: { at, normal, was }, where the points of a thing in many() are instead of where its geometry has them, which way it faces there, and where they were in the picture before: what moves by itself, such as cloth (render/moving/cloth.js). o: see mat() in render/matter/index.js */
export const placed = o =>
  !o.inst
    ? SOLID
    : o.tall
      ? BOARD
      : o.sail
        ? [above(twist(size).add(stands(iP.x.add(U.uTime.mul(o.sail).mul(cos(iP.w)))))), turnedN]
        : o.bend
          ? [
              above(
                twist(size)
                  .add(base)
                  .add(o.bend({ x: iP.x.add(size.x), base }))
              ),
              turnedN
            ]
          : o.shape
            ? [above(twist(sized(o.shape.at)).add(base)), varying(twist(o.shape.normal))]
            : BLOCK;
/* how far it has moved by itself since the picture before */
export const moving = ({ shape }) => shape && varying(twist(sized(shape.at.sub(shape.was))));
export { kind };
/* Something as thin as a rope, r: half as wide as it is, at: where.  wide: how wide it is to be drawn: never narrower than a point of the picture, or it would break up into dots, and share: so much of it is then really there.  A map of shadows, whose rays run in parallel, shows it as it is, and leaves it out where the points of the map are wider than it.  LINES: about so many a picture has, POINTS: so many a map */
const LINES = 720,
  POINTS = 2048;
export const slender = (r, at) => {
  const point = length(at.sub(cameraPosition)).div(cameraProjectionMatrix.element(1).y.mul(LINES)),
    ofMap = float(2 / POINTS).div(cameraProjectionMatrix.element(0).x),
    wide = select(cameraProjectionMatrix.element(3).w.greaterThan(0.5), select(ofMap.mul(0.35).greaterThan(r), float(0), float(r)), max(r, point));
  return { wide, share: pow(float(r).div(max(wide, 1e-4)), 0.75).min(1) };
};

/* list = [x, y, z, turn, sx, sy, sz, kind].  o: { loop, from }, see turnsAt */
export function many(g, m, list, o_) {
  const o = new T.InstancedBufferGeometry();
  o.index = g.index;
  for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]);
  const a = new Float32Array(list.length * 4),
    b = new Float32Array(list.length * 4);
  list.forEach((q, i) => {
    a.set([q[0], q[1], q[2], q[3] || 0], i * 4);
    b.set([q[4] || 1, q[5] || 1, q[6] || 1, q[7] || 0], i * 4);
  });
  o.setAttribute('iP', new T.InstancedBufferAttribute(a, 4));
  o.setAttribute('iS', new T.InstancedBufferAttribute(b, 4));
  o.instanceCount = list.length;
  const s = new T.Mesh(o, m);
  Object.assign(s.userData, o_);
  s.frustumCulled = false;
  return s;
}
/* every d metres, from off on, f(which one, where). near(): the same for a set that only stands nearby, to be drawn with { loop: NEAR } */
export const near = (d, f, off = 0) => every(d, f, off, NEAR),
  every = (d, f, off = 0, loop = LOOP) => {
    const o = [];
    for (let i = 0; i < loop / d; i++) {
      const r = f(i, i * d + off);
      if (r) Array.isArray(r[0]) ? o.push(...r) : o.push(r);
    }
    return o;
  };
export const solid = (g, m) => {
  const s = new T.Mesh(g, m);
  s.frustumCulled = false;
  return s;
};
