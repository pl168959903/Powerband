/* The place seen from one point to all sides: six square pictures, one for every side of a box around it, next to each other on one sheet. Each can be drawn by itself. a: how far away that is which is seen there, metres: with that one can also tell what it looks like from a little further on.
   Not a cube texture of three.js: that one cannot say how far things are, and its smaller editions are made anew for all six sides whenever one is drawn */
import * as T from '../../../three.js';
import { abs, clamp, float, floor, length, min, mod, select, texture, uv, vec2, vec3, vec4 } from '../../../three.js';
import { drawn, sheet } from '../tools/nodes.js';

/* which way each side looks, and what is up in its picture */
export const SIDES = [
    [
      [1, 0, 0],
      [0, 1, 0]
    ],
    [
      [-1, 0, 0],
      [0, 1, 0]
    ],
    [
      [0, 1, 0],
      [1, 0, 0]
    ],
    [
      [0, -1, 0],
      [1, 0, 0]
    ],
    [
      [0, 0, 1],
      [0, 1, 0]
    ],
    [
      [0, 0, -1],
      [0, 1, 0]
    ]
  ];
const NEAR = 0.1,
  FAR = 3000;
/* the furthest that is told: the sky */
export const MOST = 1000;

/* where the direction D is found: side, and the place in the picture of that side */
export const sideOf = D => {
  const a = abs(D).toVar(),
    x = a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z)),
    y = a.y.greaterThanEqual(a.z),
    pick = (i, j, k) => select(x, i, select(y, j, k)),
    on = pick(D.x, D.y, D.z).toVar(),
    s = select(on.greaterThanEqual(0), float(1), float(-1)).toVar();
  return {
    side: pick(float(0), float(2), float(4))
      .add(select(s.greaterThan(0), float(0), float(1)))
      .toVar(),
    at: vec2(pick(D.z, D.z.negate(), D.x.negate()).mul(s), pick(D.y, D.x, D.y))
      .div(abs(on))
      .toVar()
  };
};
/* what the sheet (a texture node, its sides `size` points wide) shows there */
export const fromSheet = (node, { side, at }, size) => {
  const edge = 0.5 / size,
    q = clamp(vec2(at.x, at.y.negate()).mul(0.5).add(0.5), edge, 1 - edge);
  return node.sample(vec2(q.x.add(mod(side, 3)).div(3), q.y.add(floor(side.div(3))).div(2))).level(0);
};

const from = drawn(),
  depth = texture(new T.DepthTexture(1, 1));
const keep = sheet(() => {
  const at = uv(), // not screenUV: that one counts from the corner of the whole sheet
    ray = at.mul(2).sub(1),
    z = float(NEAR * FAR).div(float(FAR).sub(depth.sample(at).r.mul(FAR - NEAR)));
  return vec4(from.sample(at).rgb.min(vec3(200)), min(z.mul(length(vec3(ray, 1))), MOST));
});

/* size: points of one side. One camera and one picture to draw on are enough for all that have the same size */
export class SixCamera {
  constructor(R, size) {
    const cam = (this.cam = new T.PerspectiveCamera(90, 1, NEAR, FAR));
    Object.assign(cam, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, coordinateSystem: R.coordinateSystem });
    cam.updateProjectionMatrix();
    this.R = R;
    this.size = size;
    /* made like the picture itself (picture/frames.js), so that the same shaders will do */
    this.one = new T.RenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: true, depthTexture: new T.DepthTexture(size, size) });
  }
  sheet() {
    return new T.RenderTarget(3 * this.size, 2 * this.size, { type: T.HalfFloatType, depthBuffer: false });
  }
  /* side i, seen from `at`, onto the sheet `to`. draw(cam): draws the place */
  take(to, i, at, draw) {
    const { R, cam, one, size } = this,
      [way, up] = SIDES[i].map(v => new T.Vector3(...v)),
      right = new T.Vector3().crossVectors(way, up);
    cam.matrixWorld.makeBasis(right, up, way.negate()).setPosition(at);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    R.setRenderTarget(one);
    R.setClearColor(0, 0);
    R.clear();
    draw(cam);
    from.value = one.texture;
    depth.value = one.depthTexture;
    to.viewport.set((i % 3) * size, Math.floor(i / 3) * size, size, size);
    R.setRenderTarget(to);
    keep.render(R);
  }
}
