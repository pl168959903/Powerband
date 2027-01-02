/* What the looking glasses show to whoever sits in the mover that the picture is about, a vehicle: the road behind, as it is at this moment. Each has a camera of its own that stands where the glass is and looks where it looks; the glasses take turns, one a picture, and nothing is drawn while the vehicle stands.
   The vehicle itself is seen in them as well: the flank, the seats and the rear window. That never changes as seen from a glass, and vehicles have many more points than places. So it is drawn once, by itself, and laid over each picture of the road.
   A glass is small: its picture is, too. Seen from outside the vehicle, glasses show what the paint does (around.js) */
import * as T from '../../../three.js';
import { Fn, abs, dot, float, max, min, mix, select, smoothstep, uniformArray, uv, vec2, vec3, vec4 } from '../../../three.js';
import { mover } from '../inputs/movers.js';
import { origin, since } from '../inputs/origin.js';
import { Q } from '../quality.js';
import { drawn, shared, sheet } from '../tools/nodes.js';

/* MOST: so many glasses; W, H: points of the picture of one.  CLEAR: how much of the light they send back.  AWAY: what is seen is about so far away, metres: that matters for how it shifts from one end of the glass to the other */
const MOST = 3,
  W = 320,
  H = 160,
  CLEAR = 0.93,
  AWAY = 15,
  NEAR = 0.1,
  FAR = 3000;
const all = drawn(),
  place = drawn(),
  vehicle = drawn(),
  on = shared(0),
  which = shared(0),
  middles = uniformArray(
    Array.from({ length: MOST }, () => new T.Vector3()),
    'vec3'
  ),
  looks = uniformArray(
    Array.from({ length: MOST }, () => new T.Matrix4()),
    'mat4'
  );
const tile = (i, at) => vec2(at.x.add(i).div(MOST), at.y);

/* whose: the slot of the mover that the glasses belong to (inputs/movers.js) */
export const whose = shared(0);
/* middles, looks: as the vehicle sees them: it turns, and they with it */
const car = mover(whose);
/* what the glass at P shows in the direction D. a: 1 if there is a picture of that */
export const seenBehind = Fn(
  ([P, D]) => {
    const p = car.to(P).toVar(),
      way = car.turned(D).toVar();
    const far = i => {
      const d = p.sub(middles.element(i)).toVar();
      return dot(d, d);
    };
    const [a, b, c] = [0, 1, 2].map(i => far(float(i).toInt()).toVar()),
      i = select(a.lessThan(min(b, c)), float(0), select(b.lessThan(c), float(1), float(2))).toVar(),
      q = looks
        .element(i.toInt())
        .mul(vec4(way.add(p.sub(middles.element(i.toInt())).div(AWAY)), 0))
        .toVar(),
      at = q.xy.div(max(q.w, 1e-3)).toVar(),
      edge = max(abs(at.x), abs(at.y)),
      there = on.mul(smoothstep(1, 0.97, edge)).mul(select(q.w.greaterThan(0), float(1), float(0)));
    const pad = vec2(0.5 / W, 0.5 / H),
      to = at.mul(vec2(0.5, -0.5)).add(0.5).clamp(pad, pad.oneMinus());
    return vec4(all.sample(tile(i, to)).level(0).rgb.mul(CLEAR), there);
  },
  { P: 'vec3', D: 'vec3', return: 'vec4' }
);
/* 1 while the glasses have pictures of their own: lamps are seen in those, and need not be worked out */
export const live = on;

const copied = sheet(() => place.sample(uv()));
/* the vehicle over the road. Its windows are not quite clear: they let through what they do not cover */
const laid = sheet(() => {
  const over = vehicle.sample(tile(which, uv()));
  return vec4(mix(place.sample(uv()).rgb, vec3(0), over.a.clamp(0, 1)).add(over.rgb).min(vec3(200)), 1);
});

/* One camera is enough for all glasses */
export class RearCamera {
  constructor(R) {
    this.R = R;
    this.cam = Object.assign(new T.PerspectiveCamera(), {
      matrixAutoUpdate: false,
      matrixWorldAutoUpdate: false,
      coordinateSystem: R.coordinateSystem,
      near: NEAR,
      far: FAR
    });
    /* made like the picture itself (picture/frames.js), so that the same shaders will do */
    this.one = new T.RenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: true, depthTexture: new T.DepthTexture(W, H) });
  }
  sheet() {
    return new T.RenderTarget(MOST * W, H, { type: T.HalfFloatType, depthBuffer: false });
  }
  /* the glass g of the vehicle, whose body stands at `body` now. draw(cam) draws onto this.one, and `step` puts that into the place i of the sheet `to` */
  take(g, body, draw, step, to, i) {
    const { R, cam, one } = this;
    cam.matrixWorld.makeBasis(g.right, g.up, g.way.clone().negate()).setPosition(g.at).premultiply(body);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrix.makePerspective(...[g.x[0], g.x[1], g.y[1], g.y[0]].map(v => v * NEAR), NEAR, FAR, cam.coordinateSystem);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    R.setRenderTarget(one);
    R.setClearColor(0, 0);
    R.clear();
    draw(cam);
    place.value = one.texture;
    which.value = i;
    to.viewport.set(i * W, 0, W, H);
    R.setRenderTarget(to);
    step.render(R);
    R.setRenderTarget(null);
  }
  /* from a direction, as the vehicle sees it, to a place in the picture just taken: -1 .. 1, divided by w */
  look(g, out, into) {
    const e = M.multiplyMatrices(into, this.cam.matrixWorld).elements,
      axis = (k, s = 1) => [e[k] * s, e[k + 1] * s, e[k + 2] * s],
      [r, u, f] = [axis(0), axis(4), axis(8, -1)],
      fit = (a, [lo, hi]) => a.map((v, k) => (2 * v - (lo + hi) * f[k]) / (hi - lo)),
      [x, y] = [fit(r, g.x), fit(u, g.y)];
    return out.set(...x, 0, ...y, 0, 0, 0, 0, 0, ...f, 0);
  }
}

/* WIDE: how far a glass reaches from its middle, metres, where it does not say so itself (wide).  TURNED: when the vehicle has turned, or others have moved, a picture is as much out of date as if it had come so many metres */
const TURNED = 1,
  WIDE = 0.12,
  P = new T.Vector3(),
  AT = new T.Vector3(),
  FROM = new T.Vector3(),
  SIGHT = new T.Frustum(),
  M = new T.Matrix4();
/* One set of pictures; there are two, as of what lies around (around.js) */
export class Rear {
  constructor(camera) {
    this.camera = camera;
    this.all = camera.sheet();
    this.own = camera.sheet();
    this.forget();
  }
  use() {
    all.value = this.all.texture;
    vehicle.value = this.own.texture;
    this.show();
  }
  forget() {
    /* at: where in the world the glass was when its picture was taken, and way: how the vehicle and the other movers stood, nothing: there is none; kept: which glasses have their picture of the vehicle */
    this.at = Array(MOST).fill(null);
    this.way = [];
    this.kept = new Set();
    this.key = '';
    this.due = 0;
  }
  show() {
    this.middle?.forEach((v, i) => middles.array[i].copy(v));
    this.look?.forEach((m, i) => looks.array[i].copy(m));
  }
  /* Before a picture from the seat (cam). V: the mover.  draw: { others(cam, lamps), mover(cam) }.  key: another place or another light, lit, stirs: something that changes when the lamps of movers do, or when others move.  every: also glasses that are out of sight */
  update(V, slot, cam, draw, [key, lit, stirs], every) {
    whose.value = slot;
    const list = V.glasses.slice(0, MOST);
    on.value = list.length ? 1 : 0;
    if (!list.length) return;
    if (key !== this.key || V !== this.V || lit !== this.lit) {
      this.forget();
      Object.assign(this, { key, V, lit });
      this.due = MOST;
      this.middle = Array.from({ length: MOST }, () => new T.Vector3(0, -1e3, 0));
      this.look = Array.from({ length: MOST }, () => new T.Matrix4());
    }
    this.due = Math.min(this.due + Q.rear.value, MOST);
    SIGHT.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem);
    const body = V.body.matrixWorld,
      place = V.place.elements,
      ahead = [place[0], place[2], stirs].join(),
      old = i =>
        this.at[i] ? since(FROM.copy(this.at[i]).sub(AT.setFromMatrixPosition(V.place)), P).length() + (this.way[i] === ahead ? 0 : TURNED) : Infinity,
      seen = list.map((g, i) => i).filter(i => every || SIGHT.intersectsSphere(new T.Sphere(P.copy(list[i].at).applyMatrix4(body), list[i].wide || WIDE)));
    for (const i of seen.sort((a, b) => old(b) - old(a))) {
      if (this.due < 1 || !old(i)) break;
      this.due--;
      const g = list[i],
        { camera } = this;
      if (!this.kept.has(i)) {
        camera.take(g, body, draw.mover, copied, this.own, i);
        this.kept.add(i);
      }
      vehicle.value = this.own.texture;
      camera.take(g, body, c => draw.others(c, true), laid, this.all, i);
      this.at[i] = origin().add(AT.setFromMatrixPosition(V.place));
      this.way[i] = ahead;
      this.middle[i].copy(g.at).applyMatrix4(body).applyMatrix4(V.into);
      camera.look(g, this.look[i], V.into);
    }
    this.show();
  }
}
/* there is nobody in the seat: glasses show what the paint does */
export const notBehind = () => {
  whose.value = 0;
  on.value = 0;
};
