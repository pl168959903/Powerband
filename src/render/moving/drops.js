/* Small things that fly, fall or float, thousands of them: drops of rain, splashes, spray. What there is of them stands in a table, one entry for each kind (rain.js); this file moves, lights and draws them, and knows none of them.
   Each is a small sheet with four corners. Where it is follows from the time and from a few random figures of its own; nothing is kept from one picture to the next, and nothing is worked out on the processor.
   They are drawn by themselves, onto a picture of their own that is laid over the finished scene (picture/index.js): the smoothing of edges (screen/settle.js) puts several pictures together and would wipe out things that small and fast.

   An entry of the table:
     count        how many, on the best level (Q.drops)
     each         there are so many for each mover (inputs/movers.js)
     much(shot)   how much of it there is now, 0 .. 1: with 0 nothing is drawn. Read in put() as `much`
     put(f)       where one is: { at, clip, cover, keep }.  f: what is given to it, see FLY below.  at: its place in the picture, there the light is taken.  clip: where this corner of it comes to lie in the picture, from streak(), flat(), upright() or along().  cover: how much it hides and shines, 0: it is not drawn.  keep: up to four figures for look()
     look(f)      how much of it is at a point of the sheet, 0 .. 1.  f: { corner, keep }, corner: -1 .. 1, or 0 .. 1 along a streak
     light, hides how bright it is, in parts of the light that falls on it, and how much of what is behind it that takes away
     sky, turns   how much of the light from all around shows on it (1), and whether it lets light through as a drop does (0): see inAir(), air/lit.js
     soft         metres over which it fades where it meets something solid. 0: it is cut off there */
import * as T from '../../../three.js';
import {
  Fn,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  length,
  max,
  mix,
  min,
  positionGeometry,
  screenUV,
  select,
  smoothstep,
  step,
  texture,
  varying,
  vec2,
  vec3,
  vec4
} from '../../../three.js';
import { inAir, lit } from '../air/lit.js';
import { MOST, each, mover } from '../inputs/movers.js';
import { Q } from '../quality.js';
import { underSky } from '../shadows/world.js';
import { hash } from '../tools/math.js';
import { shared } from '../tools/nodes.js';

/* After AGAIN seconds all of it comes again, so that the clock never gets large.  OPEN: how long the shutter is open, seconds.  LEAST: fainter than that is nothing */
export const AGAIN = 40;
const OPEN = 1 / 60,
  LEAST = 0.002,
  NOWHERE = vec4(0, 0, 2, 1);

const project = p => cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1))),
  corner = positionGeometry.xy,
  px = shared(new T.Vector2()); // two points of the picture, in parts of its width and height
/* The four shapes.
   streak: as long as it moves while the shutter is open: from p by go, seen from the camera, wide metres across. Thinner than a point of the picture it is drawn as wide as one, and fainter: thin says by how much.  near: how far in front of the camera its nearer end is */
export function streak(p, go, wide) {
  const a = project(p).toVar(),
    b = project(p.add(go)).toVar(),
    near = min(a.w, b.w).toVar(),
    flat = vec2(px.y.div(px.x), 1),
    d = b.xy.div(b.w).sub(a.xy.div(a.w)).mul(flat).toVar(),
    n = vec2(d.y.negate(), d.x)
      .div(max(length(d), 1e-6))
      .div(flat)
      .toVar(),
    real = float(wide).mul(cameraProjectionMatrix.element(1).y).div(max(near, 0.1)).toVar(),
    w = max(real, px.y.mul(1.1)).toVar(),
    c = mix(a, b, corner.y.mul(0.5).add(0.5)).toVar();
  return { clip: select(near.lessThan(0.3), NOWHERE, vec4(c.xy.add(n.mul(corner.x).mul(w).mul(c.w)), c.zw)), near, thin: real.div(w) };
}
/* flat on the road, r metres to each side */
export const flat = (p, r) => project(p.add(vec3(corner.x.mul(r), 0, corner.y.mul(r))));
/* facing the camera, wide and high metres to each side */
export const upright = (p, wide, high) => {
  const v = cameraViewMatrix.mul(vec4(p, 1)).toVar();
  return cameraProjectionMatrix.mul(vec4(v.xy.add(corner.mul(vec2(wide, high))), v.zw));
};
/* facing the camera, r metres to each side, and drawn out in the direction `way` by so much more where that is seen from the side */
export const along = (p, r, more, way) => {
  const v = cameraViewMatrix.mul(vec4(p, 1)).toVar(),
    go = cameraViewMatrix.mul(vec4(way, 0)).xy.toVar(),
    l = length(go).toVar(),
    e = go.div(max(l, 1e-3)).toVar();
  return cameraProjectionMatrix.mul(vec4(v.xy.add(e.mul(corner.x.mul(r).mul(l.mul(more).add(1)))).add(vec2(e.y.negate(), e.x).mul(corner.y.mul(r))), v.zw));
};

const BLEND = {
  transparent: true,
  depthTest: false,
  depthWrite: false,
  side: T.DoubleSide,
  blending: T.CustomBlending,
  blendEquation: T.AddEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.OneFactor,
  blendDstAlpha: T.OneMinusSrcAlphaFactor
};
/* count: of one mover, or altogether, n: how many there can be at all */
function sheets(count, n) {
  const g = new T.InstancedBufferGeometry(),
    a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) a[i] = hash(i * 1.17 + count);
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('seed', new T.InstancedBufferAttribute(a, 4));
  g.setAttribute(
    'number',
    new T.InstancedBufferAttribute(
      Float32Array.from({ length: n }, (_, i) => i),
      1
    )
  );
  g.instanceCount = n;
  return g;
}

export function drops(table) {
  const S = new T.Scene(),
    Z = texture(new T.DepthTexture(1, 1)),
    range = shared(new T.Vector2(0.06, 3000)),
    far = range.x.mul(range.y).div(range.y.sub(range.y.sub(range.x).mul(Z.sample(screenUV).r))); // how far away what stands there is
  /* FLY: what put() gets.  seed: four random figures between 0 and 1.  clock: seconds.  past: how fast the camera goes through the world, metres a second along x, y and z.  ahead: a point some metres in front of the camera.  open: seconds that the shutter is open.
     its: the mover that it belongs to, if there are some for each.  outside(p): 1 but inside the movers and under them.  rained(p): 1 but where something hangs over the road */
  const clock = shared(0),
    past = shared(new T.Vector3()),
    ahead = shared(new T.Vector3());
  const FLY = {
    seed: attribute('seed', 'vec4'),
    clock,
    past,
    ahead,
    open: OPEN,
    outside: P => {
      const o = float(1).toVar();
      each(m => {
        const p = m.to(P).toVar();
        o.mulAssign(step(p.x.abs(), m.half.x).mul(step(p.z.abs(), m.half.z)).mul(step(p.y, m.half.y)).oneMinus());
      });
      return o;
    },
    rained: underSky
  };
  const kinds = table.map(row => {
    const much = shared(0),
      many = shared(row.count), // of one mover
      its = row.each && mover(attribute('number', 'float').div(many).floor()),
      cover = varying(float(0)),
      light = varying(vec3(0)),
      deep = varying(float(1)),
      keep = varying(vec4(0)),
      m = new T.NodeMaterial();
    Object.assign(m, BLEND);
    m.vertexNode = Fn(() => {
      const o = row.put({ ...FLY, much, its }),
        clip = vec4(o.clip).toVar();
      cover.assign(o.cover);
      keep.assign(o.keep ?? vec4(0));
      deep.assign(o.near ?? clip.w);
      light.assign(inAir(vec3(o.at), row.sky, row.turns).mul(row.light));
      return select(cover.lessThan(LEAST).or(clip.w.lessThan(0.3)), NOWHERE, clip);
    })();
    m.fragmentNode = Fn(() => {
      const gap = far.sub(deep),
        k = float(row.look({ corner: varying(corner), keep }))
          .mul(cover)
          .mul(row.soft ? smoothstep(0, row.soft, gap) : step(-0.05, gap))
          .toVar();
      return vec4(light.mul(k), k.mul(row.hides));
    })();
    lit(m);
    const mesh = new T.Mesh(sheets(row.count, row.count * (row.each ? MOST : 1)), m);
    mesh.frustumCulled = false;
    S.add(mesh);
    return { row, much, many, mesh };
  });
  return {
    /* Onto the picture `to`, as large as the scene A (with what it knows of distances).
       shot: cam; time in seconds; speed of what the picture is about, metres a second; way: the same along x, y and z; rides: the camera goes along with it.  movers: who has the slots (movers.js one folder up).  all: also what there is none of now, to make everything ready */
    draw(R, to, A, { cam, time, speed, way, rides, movers, all }) {
      const f = cam.matrixWorld.elements,
        { x, y, z } = cam.position,
        level = Math.hypot(f[8], f[10]) || 1;
      clock.value = time % AGAIN;
      past.value.copy(way).multiplyScalar(rides ? 1 : 0);
      ahead.value.set(x - (f[8] / level) * 7, y, z - (f[10] / level) * 5);
      Z.value = A.depthTexture;
      range.value.set(cam.near, cam.far);
      px.value.set(2 / A.width, 2 / A.height);
      const fastest = Math.max(0, ...movers.map(m => (m?.there && m.speed) || 0)),
        slots = movers.findLastIndex(Boolean) + 1;
      for (const { row, much, many, mesh } of kinds) {
        much.value = row.much({ speed, rides, fastest });
        mesh.visible = !!all || much.value > 0;
        many.value = Math.ceil(row.count * Q.drops.value);
        mesh.geometry.instanceCount = many.value * (row.each ? slots : 1);
      }
      R.setRenderTarget(to);
      R.setClearColor(0, 0);
      R.clear();
      R.render(S, cam);
    }
  };
}
