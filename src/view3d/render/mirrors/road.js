/* What the ground mirrors of everything that stands on it: a picture taken by a camera as far below the ground as the true one stands above it, looking up. It is upside down, and half as large, or smaller (Q.floor).
   It shows all there is, but for the lamps of the place: those are worked out (lights/rows.js).
   Neither is polished: a thing is clear where it touches the ground, and gets softer the further away it is: much more so up and down than sideways, because one looks along the road. So every point of the picture is spread as far as its own distance asks for, first up and down, then sideways. Looking for it from the road, with a few looks for each point, left a grid of dots below the headlamps, and hard edges where something near ends before something far */
import * as T from '../../../../three.js';
import {
  Fn,
  If,
  Loop,
  abs,
  cos,
  exp,
  float,
  length,
  log2,
  max,
  normalize,
  pow,
  screenCoordinate,
  sin,
  texture,
  uv,
  vec2,
  vec3,
  vec4
} from '../../../../three.js';
import { Q } from '../quality.js';
import { dither, drawn, shared, sheet, sq } from '../tools/nodes.js';

/* FILM, PUDDLE: how rough the water is, where it is only a film and where it stands, PAINT: how rough a painted floor is.  DOWN, ASIDE: so many looks to one side, up and down and sideways.  BRIGHT: lamps are no brighter than that in it */
const FILM = 0.085,
  PUDDLE = 0.014,
  PAINT = 0.1,
  DOWN = 14,
  ASIDE = 5,
  BRIGHT = 12,
  TAPS = 8;
/* pool, poolDepth: the mirror image of what stands on the ground, and its depth, range: its nearest and farthest depth.  scale: size of a pixel (x, y), how much of the picture's height one unit at one unit's distance takes (z; 0: nothing is mirrored), and the shape of the picture (w) */
const pool = drawn(),
  poolDepth = texture(new T.DepthTexture(1, 1)),
  scale = shared(new T.Vector4()),
  range = shared(new T.Vector2(0.06, 3000));
/* more than 0 while the ground mirrors */
export const mirroring = () => scale.z;
/* spread: the picture as a film of water or the paint shows it, rough: how rough that is.  lens: from a place in the picture to the direction of a line of sight, up, high: which way is up for the camera, and how high it stands */
const spread = drawn(),
  tall = drawn(),
  lens = shared(new T.Vector4()),
  up = shared(new T.Vector3()),
  high = shared(0),
  rough = shared(FILM),
  rows = shared(1);

const deep = at => {
  const [n, f] = [range.x, range.y];
  return n.mul(f).div(f.sub(f.sub(n).mul(poolDepth.sample(at).level(0).r)));
};
/* the point of the road that is seen at q. z: how deep it lies in the picture, less than 0 where there is no road; steep: how steeply one looks down on it */
const road = q => {
  const way = vec3(q.mul(2).sub(1).add(lens.zw).div(lens.xy), -1).toVar(),
    z = high.negate().div(up.dot(way)).toVar();
  return { z, steep: high.div(max(z.mul(length(way)), 1e-3)) };
};
/* What is seen from a point of the road that does not mirror in one direction only, but in a narrow lobe around it: looks along a line, to both sides, from the middle outwards. What lies `reach` wide at most is met by the part of the lobe that is d / reach off its middle. What was met nearer to the middle stands in front of what comes after it: each look gets only the part of the lobe that is still free.
   n: so many looks to a side. far: how far the lobe goes at most. line(d, wide): what is seen at the distance d (c), and its reach; wide: how far it is to the next look */
const lobe = x => exp(sq(x).mul(-2.55)).oneMinus().sqrt();
const gather = (n, far, line) => {
  const o = vec4(0).toVar(),
    all = float(0).toVar();
  for (const side of [-1, 1]) {
    const taken = float(0).toVar();
    Loop(n + 1, ({ i }) => {
      const x = float(i),
        at = x => sq(x.div(n)).mul(far), // close together in the middle
        edge = at(x.add(0.5)).toVar(),
        wide = edge.sub(at(max(x.sub(0.5), 0))).toVar(),
        { c, reach } = line(at(x).mul(side), wide),
        now = max(taken, lobe(edge.div(reach))).toVar(),
        w = now.sub(taken).toVar();
      o.addAssign(c.mul(w));
      all.addAssign(w);
      taken.assign(now);
    });
  }
  return o.div(max(all, 1e-6));
};
/* how far the thing at `at` is spread over a road that lies z deep */
const reach = (at, z, far) => {
  const off = max(deep(at).sub(z), 0).toVar();
  return off.div(z.add(off)).mul(far).add(scale.y.mul(0.5));
};
const down = sheet(() => {
  const q = uv().toVar(),
    o = pool.sample(q).level(0).toVar(),
    { z } = road(q);
  If(z.greaterThan(0), () => {
    const far = scale.z.mul(rough).mul(2).toVar();
    o.assign(
      gather(DOWN, far, (d, wide) => {
        const at = q.add(vec2(0, d)).toVar();
        return {
          reach: reach(at, z, far).toVar(),
          c: pool
            .sample(at)
            .level(log2(max(wide.mul(rows), 1)))
            .min(vec4(BRIGHT))
        };
      })
    );
  });
  return o;
});
const aside = sheet(() => {
  const q = uv().toVar(),
    o = tall.sample(q).toVar(),
    { z, steep } = road(q);
  If(z.greaterThan(0), () => {
    const far = scale.z.mul(rough).mul(2).mul(max(steep, 0.07)).toVar();
    o.assign(
      gather(ASIDE, far, d => {
        const at = q.add(vec2(d.mul(scale.w), 0)).toVar();
        return { reach: reach(at, z, far).toVar(), c: tall.sample(at) };
      })
    );
  });
  return o;
});

const water = Fn(
  ([q, z, puddle, steep, turn]) => {
    const o = spread.sample(q).toVar();
    If(puddle.greaterThan(0.02), () => {
      const off = max(deep(q).sub(z), 0).toVar(),
        r = off
          .div(z.add(off))
          .mul(scale.z)
          .mul(2 * PUDDLE)
          .toVar(),
        wide = vec2(r.mul(scale.w).mul(max(steep, 0.07)), r).toVar(),
        l = max(0, log2(r.mul(rows).div(TAPS / 2))).toVar(),
        s = vec4(0).toVar();
      for (let i = 0; i < TAPS; i++) {
        const a = turn.add(i * 2.39996);
        const at = vec2(cos(a), sin(a))
          .mul(wide)
          .mul(Math.sqrt((i + 0.5) / TAPS));
        s.addAssign(pool.sample(q.add(at)).level(l).min(vec4(BRIGHT)));
      }
      o.assign(o.mul(puddle.oneMinus()).add(s.div(TAPS).mul(puddle)));
    });
    return o;
  },
  { q: 'vec2', z: 'float', puddle: 'float', steep: 'float', turn: 'float', return: 'vec4' }
);
/* What is seen at q (0 .. 1, in the picture from below) on a road that lies z deep. puddle: how much of it is a puddle, the rest is a film of water. steep: how steeply one looks down.  a: how much of it hides what is behind */
export const inWater = (q, z, puddle, steep) => water(q, z, puddle, steep, dither(screenCoordinate.xy).mul(6.2832)); // a function of its own in WebGPU does not know which point of the picture it is at
/* the same on a painted floor */
export const inPaint = q => spread.sample(q);
/* how rough the water is there, as a whole */
export const waterRough = puddle => puddle.mul(PUDDLE - FILM).add(FILM);

const FLIP = new T.Matrix4().makeScale(1, -1, 1),
  NONE = [pool.value, poolDepth.value];
export class Ground {
  constructor(R) {
    this.R = R;
    this.cam = Object.assign(new T.PerspectiveCamera(), {
      matrixAutoUpdate: false,
      matrixWorldAutoUpdate: false,
      coordinateSystem: R.coordinateSystem
    });
  }
  /* nothing is mirrored */
  none() {
    [pool.value, poolDepth.value] = NONE;
    scale.value.z = 0;
  }
  /* does f while nothing is mirrored: what is drawn for a mirror does not mirror in its turn */
  without(f) {
    const was = scale.value.z;
    scale.value.z = 0;
    try {
      return f();
    } finally {
      scale.value.z = was;
    }
  }
  /* For the picture of cam, which is made on `on` (picture/frames.js). wet: a road, otherwise a painted floor.  all(cam): draws all there is */
  take(on, cam, all, wet) {
    const { R, cam: under } = this,
      by = Math.round(2 / Q.floor.value), // so many times smaller than the picture
      name = n => `${n}, ${by}`,
      to = on.other(name('pool'), by, { deep: true, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true });
    under.matrixWorld.multiplyMatrices(FLIP, cam.matrixWorld).multiply(FLIP);
    under.matrixWorldInverse.copy(under.matrixWorld).invert();
    under.projectionMatrix.copy(cam.projectionMatrix);
    under.projectionMatrix.elements[9] *= -1;
    under.projectionMatrixInverse.copy(under.projectionMatrix).invert();
    under.near = cam.near;
    under.far = cam.far;
    this.none();
    R.setRenderTarget(to);
    R.setClearColor(0, 0);
    R.clear();
    all(under);
    const { width, height } = on.A,
      e = cam.projectionMatrix.elements;
    pool.value = to.texture;
    /* the angle of the lens is that of the whole picture, also where only a part of it is free */
    scale.value.set(1 / width, 1 / height, e[5] / 2, height / width);
    poolDepth.value = to.depthTexture;
    range.value.set(cam.near, cam.far);
    lens.value.set(e[0], e[5], e[8], e[9]);
    up.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse);
    high.value = cam.matrixWorld.elements[13];
    rows.value = to.height;
    rough.value = wet ? FILM : PAINT;
    const [a, b] = ['tall', 'spread'].map(n => on.other(name(n), by));
    R.setRenderTarget(a);
    down.render(R);
    tall.value = a.texture;
    R.setRenderTarget(b);
    aside.render(R);
    spread.value = b.texture;
    R.setRenderTarget(null);
  }
}
