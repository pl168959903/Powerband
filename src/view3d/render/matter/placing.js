/* Where things stand: one thing (solid), or a whole list of them (many). Their places are those of the world; drawn they are around the origin (inputs/origin.js).
   A thing that is solid goes along with the origin in x, as it is the same all along: a road, a wall, a rail. What is not, but stands in one place, says so (userData.stands); what is the same everywhere, goes along in z as well: a plain (userData.endless), and the sky in y, too (userData.sky) */
import * as T from '../../../../three.js';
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
} from '../../../../three.js';
import { Clock } from '../inputs/clock.js';
import { Origin, shorter } from '../inputs/origin.js';
import { own } from '../tools/nodes.js';

/* many: iP place and turn, iS size and kind. They stand as they are turned, or face the camera (boards: trees). again: after how many metres along x the list comes again: as the world does, or sooner for small things that are only seen nearby; from: nearer than that they are left out, because something finer stands there.  shut: 1 for doors that hang down: they are open where the vehicle is, where the camera is, and everywhere between the two */
const again = own(0, ({ object }) => object.userData.loop || Origin.loop.value),
  from = own(0, ({ object }) => object.userData.from || 0),
  shut = own(0, ({ object }) => object.userData.shut || 0);
const iP = attribute('iP', 'vec4'),
  iS = attribute('iS', 'vec4'),
  stands = x => vec3(shorter(x.sub(Origin.at.x), again), iP.yz.sub(Origin.at.yz)),
  base = stands(iP.x),
  twist = q => {
    const c = cos(iP.w),
      s = sin(iP.w);
    return vec3(c.mul(q.x).add(s.mul(q.z)), q.y, c.mul(q.z).sub(s.mul(q.x)));
  };
/* above: seen from below the road, as in a puddle (scene.js, below), nothing hangs down under it: it would hide what stands on the road */
const facing = normalize(cameraPosition.xz.sub(base.xz)),
  sized = p =>
    p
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
const back = new T.Vector3(),
  moved = own(new T.Vector3(), ({ object: { userData: o } }) => {
    const { x, y, z } = Origin.at.value;
    return back.set(o.stands ? -x : 0, o.sky ? 0 : -y, o.sky || o.endless ? 0 : -z);
  }),
  SOLID = [positionGeometry.add(moved), varying(normalGeometry)],
  above = q => vec3(q.x, select(cameraPosition.y.lessThan(0), max(q.y, 0), q.y), q.z),
  turnedN = varying(twist(normalGeometry)),
  BLOCK = [above(twist(size).add(base)), turnedN],
  BOARD = [vec3(size.x.negate().mul(facing.y), size.y, size.x.mul(facing.x)).add(base), varying(normalize(vec3(facing.x, 0.6, facing.y)))],
  kind = varying(iS.w);
/* how a material finds its place: [position, normal].  shape: { at, normal, was }, where the points of a thing in many() are instead of where its geometry has them, which way it faces there, and where they were in the picture before: what moves by itself, such as cloth (moving/cloth.js). o: see mat() in index.js */
export const placed = o =>
  !o.inst
    ? SOLID
    : o.tall
      ? BOARD
      : o.sail
        ? [above(twist(size).add(stands(iP.x.add(Clock.now.mul(o.sail).mul(cos(iP.w)))))), turnedN]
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

/* list = [x, y, z, turn, sx, sy, sz, kind].  o: { loop, from }, see again */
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
export const solid = (g, m) => {
  const s = new T.Mesh(g, m);
  s.frustumCulled = false;
  return s;
};
