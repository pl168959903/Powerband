/* The light that the ground, the walls and everything else along the road throw back onto each other: why the underside of a bridge is bright above sunlit road and dark in its middle, and why a wall beside grass is a little green.
   It is measured at points in a row above the road, EVERY metres apart: the place is drawn from there to six sides, very small, and from that follows how much light comes from each of six directions. Nothing along the road changes, so a point is measured once and then goes by; only those that come into reach ahead are measured, one side a picture.
   What is measured there was lit by the sky, the sun and the lamps, and for what was thrown back before that, by the figures of the light table. So one throw is worked out, and those after it are estimated; and a point never sees its own light, which would make it grow.
   The sky is not in it: what of that arrives depends on the spot, and is worked out there (lights/sky.js).
   three.js has a grid of such points (LightProbeGrid). A road needs only a row; a grid must be looked up seven times for every point of the picture, and would hold the sky as well */
import * as T from '../../../three.js';
import {
  Fn,
  If,
  Loop,
  cos,
  cross,
  dot,
  float,
  floor,
  max,
  mix,
  normalize,
  select,
  sin,
  smoothstep,
  sqrt,
  step,
  uv,
  vec2,
  vec3,
  vec4
} from '../../../three.js';
import { Sky } from '../inputs/sky.js';
import { withoutLamps } from '../inputs/movers.js';
import { Origin, since, world } from '../inputs/origin.js';
import { MOST, fromSheet, sideOf } from '../mirrors/six.js';
import { Q } from '../quality.js';
import { drawn, shared, sheet } from '../tools/nodes.js';

/* COUNT points, EVERY metres apart along x (a world that comes again must hold a round number of rows), at the height HIGH, a little beside the middle of the road, which is at z = 0: nothing may stand exactly there. A place may ask for another row: lie().  SIZE: points of one side of a picture, RAYS: looks for each direction
   ECHO: under a roof light does not get away: it is thrown to and fro until it has become so many times what one throw gives
   REACH: so far ahead and behind they are used, metres; further on there is the mean of them all.  FIRST: so many sides are drawn at once after everything has changed */
const COUNT = 10,
  EVERY = 12,
  HIGH = 2.4,
  BESIDE = -0.4,
  SIZE = 32,
  RAYS = 128,
  ECHO = 2.6,
  REACH = [28, 46],
  FIRST = 3;
const seen = drawn(),
  light = drawn(),
  mean = drawn(),
  on = shared(0);

/* One point: for each of the directions +x, -x, +y, -y, +z, -z the light that falls on a white surface which faces there */
const added = sheet(() => {
  const n = floor(uv().x.mul(6)).toVar(),
    axis = floor(n.div(2)).toVar(),
    one = i => step(axis.sub(i).abs(), 0.5),
    N = vec3(one(0), one(1), one(2))
      .mul(select(n.sub(axis.mul(2)).lessThan(0.5), float(1), float(-1)))
      .toVar(),
    A = normalize(cross(vec3(N.y, N.z, N.x), N)).toVar(),
    B = cross(N, A).toVar(),
    o = vec3(0).toVar();
  Loop(RAYS, ({ i }) => {
    const u = float(i).add(0.5).div(RAYS).toVar(),
      a = float(i).mul(2.39996).toVar(),
      D = N.mul(sqrt(u.oneMinus())).add(
        A.mul(cos(a))
          .add(B.mul(sin(a)))
          .mul(sqrt(u))
      ),
      c = fromSheet(seen, sideOf(D.toVar()), SIZE).toVar();
    o.addAssign(c.rgb.mul(step(c.a, MOST * 0.9)));
  });
  return vec4(o.div(RAYS), 1);
});
const meant = sheet(() => {
  const o = vec3(0).toVar();
  for (let i = 0; i < COUNT; i++) o.addAssign(light.sample(vec2(uv().x, (i + 0.5) / COUNT)).level(0).rgb);
  return vec4(o.div(COUNT), 1);
});

/* how much of it falls at P on what faces N. a: 1, or 0 as long as nothing was measured */
export const thrownBack = Fn(
  ([P, N]) => {
    const o = vec4(0).toVar();
    If(on.greaterThan(0), () => {
      const W = world(P).toVar(),
        row = W.x.div(EVERY).add(0.5).div(COUNT).toVar(),
        far = smoothstep(...REACH, P.x.abs()).toVar(),
        n = N.mul(N).toVar();
      for (const [i, k] of ['x', 'y', 'z'].entries()) {
        const at = select(N[k].greaterThanEqual(0), float((2 * i + 0.5) / 6), float((2 * i + 1.5) / 6)).toVar();
        /* the higher up something is, the wider the piece of road is that shines at it from below: more than the nearest point has seen */
        const wide = k === 'y' ? max(W.y, 0).div(EVERY * COUNT) : null,
          near = d => light.sample(vec2(at, d ? row.add(d) : row)).level(0).rgb,
          here = (wide ? near(wide).add(near(wide.negate())).mul(0.5) : near()).toVar();
        If(far.greaterThan(0), () => {
          here.assign(mix(here, mean.sample(vec2(at, 0.5)).level(0).rgb, far));
        });
        o.addAssign(vec4(here.mul(n[k]), 0));
      }
      o.assign(vec4(o.rgb.mul(mix(ECHO, 1, Sky.open)), 1));
    });
    return o;
  },
  { P: 'vec3', N: 'vec3', return: 'vec4' }
);

const AT = new T.Vector3(),
  turn = (a, n) => ((a % n) + n) % n,
  /* the point k of the way, which is the same as some others in a world that comes again */
  named = k => (Origin.loop.value ? turn(k, Origin.loop.value / EVERY) : k);
/* One row; there are two, as of what lies around the vehicle (mirrors/around.js) */
export class Row {
  static SIZE = SIZE;
  constructor(camera) {
    const target = h => {
      const t = new T.RenderTarget(6, h, { type: T.HalfFloatType, depthBuffer: false });
      t.texture.wrapT = T.RepeatWrapping;
      return t;
    };
    this.camera = camera;
    this.sheet = camera.sheet();
    this.light = target(COUNT);
    this.mean = target(1);
    this.lie();
    this.forget();
  }
  use() {
    light.value = this.light.texture;
    mean.value = this.mean.texture;
  }
  /* where the row lies: metres above the ground and beside z = 0 */
  lie({ high = HIGH, beside = BESIDE } = {}) {
    Object.assign(this, { high, beside });
  }
  forget() {
    /* has: which point of the way each of them was measured at. now: the one that is being measured: [its place in the row, its point, the sides that are done] */
    this.has = Array(COUNT).fill(NaN);
    this.now = null;
    this.key = null;
    this.due = 0;
  }
  /* Before a picture.  draw(cam): draws the place.  key: another place or another light.  few: for a picture that is taken only once the nearest point is enough */
  update(R, draw, key, few) {
    if (!Q.bounce.value) return void (on.value = 0);
    const k0 = Math.round(Origin.at.value.x / EVERY);
    if (key !== this.key || (few && this.has[turn(k0, COUNT)] !== named(k0))) {
      this.forget();
      this.key = key;
      this.measure(R, draw, turn(k0, COUNT), k0, true);
    }
    on.value = 1;
    if (few) return;
    const full = this.has.every(k => !Number.isNaN(k));
    /* no more than what one picture may take: what is left over while there is nothing to measure must not pile up, or a whole point would be drawn at once */
    const many = full ? Q.bounce.value : FIRST;
    this.due = Math.min(this.due + many, Math.max(many, 1));
    while (this.due >= 1) {
      if (!this.now) {
        const next = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5].map(d => k0 + d).find(k => this.has[turn(k, COUNT)] !== named(k));
        if (next === undefined) break;
        this.now = { i: turn(next, COUNT), k: next, done: 0 };
      }
      this.due--;
      const { now } = this;
      this.side(R, draw, now.k, now.done++);
      if (now.done === 6) {
        this.now = null;
        this.put(R, now.i, now.k);
      }
    }
  }
  /* one side of what is seen from the point k of the way. Without the lamps of the vehicle: those go on, this stays */
  side(R, draw, k, i) {
    on.value = 0;
    withoutLamps(() => this.camera.take(this.sheet, i, since(AT.set(k * EVERY, this.high, this.beside), AT).negate(), draw));
    on.value = 1;
  }
  put(R, i, k, all) {
    seen.value = this.sheet.texture;
    this.light.viewport.set(0, all ? 0 : i, 6, all ? COUNT : 1);
    R.setRenderTarget(this.light);
    added.render(R);
    if (!all) this.has[i] = named(k);
    light.value = this.light.texture;
    R.setRenderTarget(this.mean);
    meant.render(R);
    R.setRenderTarget(null);
  }
  /* a whole point at once; for all of them until they have their own */
  measure(R, draw, i, k, all) {
    for (let n = 0; n < 6; n++) this.side(R, draw, k, n);
    this.put(R, i, k, all);
    this.has[i] = named(k);
  }
}
