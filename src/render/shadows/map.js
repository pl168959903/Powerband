/* One shadow map: what a light sees, kept as distances. It is drawn before the picture, on purpose and by itself (draw), from a scene that holds nothing but what throws shadows; after that every shader may look things up in it (at).
   Not the shadow maps that three.js makes for a light by itself: those are drawn anew in every picture, in the middle of it, with all that is in the scene. Here a map stays as it is until something has changed. */
import * as T from '../../../three.js';
import { Loop, float, max, positionGeometry, step, texture, vec2, vec4 } from '../../../three.js';
import { Q } from '../quality.js';
import { shared } from '../tools/nodes.js';

/* from clip space to a place in the picture */
const FIT = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1),
  HALF = new T.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
/* A soft edge: the mean of what at(d) finds at four points d around the middle, each a quarter turn further than the last, or only in the middle (Q.shade). A loop, not four lines: the lookup then stands in the shader once, and shaders take long to build */
export const soften = at => {
  const sum = float(0).toVar(),
    d = vec2(-0.7, -0.3).mul(step(2, Q.shade)).toVar();
  Loop(Q.shade.toInt(), () => {
    sum.addAssign(at(d));
    d.assign(vec2(d.y.negate(), d.x));
  });
  return sum.div(max(Q.shade, 1));
};
/* what every thrower of shadows is drawn with: nothing but its place counts */
export function thrower(set) {
  const m = new T.NodeMaterial();
  Object.assign(m, { colorWrite: false, side: T.DoubleSide, ...set });
  m.userData.surface = null;
  return m;
}
/* makes a part of a map empty again: clearing would take all of it. Drawn with R.render, not with its own render(): that one puts another vertexNode in, with the depth 0, and then all of the part lies in the shade */
const wiper = new T.QuadMesh(thrower({ depthFunc: T.AlwaysDepth, vertexNode: vec4(positionGeometry.xy, 1, 1) }));

export class ShadowMap {
  /* w, h: its size in points.  plain: distances to be read as they are, not to be compared */
  constructor(w, h, plain) {
    this.plain = plain;
    this.make(w, h);
    this.node = texture(this.depth);
    this.matrix = shared(new T.Matrix4());
  }
  make(w, h) {
    const z = (this.depth = new T.DepthTexture(w, h));
    if (this.plain) z.minFilter = z.magFilter = T.NearestFilter;
    else {
      z.compareFunction = T.LessEqualCompare;
      z.minFilter = z.magFilter = T.LinearFilter;
    }
    this.target = new T.RenderTarget(w, h, { count: 0, depthBuffer: true, depthTexture: z });
    this.size = [w, h];
  }
  /* another size: nothing is in it any more */
  resize(w, h) {
    this.target.dispose();
    this.depth.dispose();
    this.make(w, h);
    this.node.value = this.depth;
  }
  /* the matrix that takes a point of the world to its place in the map, for a camera that is in place */
  static toMap(cam, out) {
    const gpu = cam.coordinateSystem === T.WebGPUCoordinateSystem;
    out.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).premultiply(FIT);
    return gpu ? out : out.premultiply(HALF);
  }
  /* nothing is in it */
  clear(R) {
    R.setRenderTarget(this.target);
    R.clear();
    R.setRenderTarget(null);
  }
  /* views: [[scene, camera, [x, y, w, h] in parts of the map, y from below]], usually one.  some: only these parts are drawn anew, the others stay */
  draw(R, views, some) {
    R.setRenderTarget(this.target);
    if (!some) R.clear();
    const [w, h] = this.size,
      v = this.target.viewport;
    for (const [scene, cam, [x, y, a, b] = [0, 0, 1, 1]] of views) {
      v.set(x * w, (1 - y - b) * h, a * w, b * h);
      if (some) R.render(wiper, wiper.camera);
      R.render(scene, cam);
    }
    v.set(0, 0, w, h);
    R.setRenderTarget(null);
  }
  /* q: a point in the map, from the matrix. 1 where the light gets there, 0 where not, softly in between */
  at(q) {
    return this.node.sample(vec2(q.x, q.y.oneMinus())).compare(q.z);
  }
}
