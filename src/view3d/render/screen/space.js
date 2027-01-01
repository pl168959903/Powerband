/* The first drawing (first.js) as the others ask it: what lies at a place of the picture. Everything here is as the camera sees it: metres to the right, up, and towards it. */
import * as T from '../../../../three.js';
import { step, texture, vec2, vec4 } from '../../../../three.js';
import { drawn, shared, unfold } from '../tools/nodes.js';
import { APART, draw } from './first.js';

/* the eight neighbours of a point */
export const AROUND = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1]
];
export const SOFT = { type: T.HalfFloatType, depthBuffer: false },
  EXACT = { ...SOFT, minFilter: T.NearestFilter, magFilter: T.NearestFilter };

export class Space {
  constructor(R) {
    const gpu = R.coordinateSystem === T.WebGPUCoordinateSystem,
      to = (this.target = new T.RenderTarget(2, 2, EXACT));
    to.depthBuffer = true;
    to.depthTexture = new T.DepthTexture(2, 2);
    const depth = texture(to.depthTexture),
      figures = texture(to.texture);
    this.gpu = gpu;
    /* proj: of the camera, back: the other way round.  px: the size of a point of the picture.  turn: a figure between 0 and 1 that is another one in every picture.  past: the finished picture before */
    this.proj = shared(new T.Matrix4());
    this.back = shared(new T.Matrix4());
    this.px = shared(new T.Vector2());
    this.turn = shared(0);
    this.past = drawn();
    /* u: a place in the picture, 0 to 1.  z: how deep, as the camera counts it */
    this.deep = u => depth.sample(u).r;
    this.look = u => figures.sample(u);
    /* u.x and u.y, of whatever u is: some versions of Chrome cannot make a shader out of q.xy.x, where q is a variable */
    this.clip = (u, z) => vec4(u.x.mul(2).sub(1), u.y.mul(-2).add(1), gpu ? z : z.mul(2).sub(1), 1);
    this.place = (u, z) => {
      const q = this.back.mul(this.clip(u, z));
      return q.xyz.div(q.w);
    };
    this.normal = u => {
      const q = this.look(u);
      return unfold(vec2(q.x.sub(step(2, q.x).add(step(6, q.x)).mul(APART)), q.y));
    };
  }
  size(x, y) {
    this.target.setSize(x, y);
    this.px.value.set(1 / x, 1 / y);
  }
  /* the camera of this picture */
  set(cam) {
    this.proj.value.copy(cam.projectionMatrix);
    this.back.value.copy(cam.projectionMatrixInverse);
  }
  draw(R, scene, cam, clear) {
    R.setRenderTarget(this.target);
    if (clear) {
      R.setClearColor(0, 0);
      R.clear();
    }
    draw(R, scene, cam);
  }
}
