/* The shadows of what stands along the road: bridges, signs, posts, trees, rails. Place and vehicle take them alike.
   The road runs under a vehicle that stays in one spot, but nothing on it changes. So a map is drawn once and then goes along with the road; only after some metres (step) is it drawn anew, a bit further on. There are two, a fine one around the vehicle and a coarse one for the distance. three.js has its own way for wide views (SunLight, two maps that follow the camera): there everything is drawn twice more in every picture.
   sky: how much of the sky is open above the road: a picture of what hangs over it, seen from below, from which the share that it hides is worked out */
import * as T from '../../../../three.js';
import { Fn, If, abs, float, max, min, mix, screenUV, select, smoothstep, step, vec2, vec3, vec4 } from '../../../../three.js';
import { LOOP } from '../inputs/way.js';
import { Q } from '../quality.js';
import { U } from '../state.js';
import { round } from '../tools/math.js';
import { drawn, shared, sheet } from '../tools/nodes.js';
import { shadeAt } from './bridge.js';
import { ShadowMap, soften } from './map.js';

/* long: metres of road to either side, wide, high: how far to the side and up things are that take a shadow, step: metres until it is drawn anew; points; lift: metres a point is moved off its surface */
const LEVELS = [
  { long: 68, wide: 44, high: 13, step: 26, size: [2048, 1024], lift: 0.07 },
  { long: 520, wide: 90, high: 16, step: 230, size: [2048, 1024], lift: 0.5 }
];
const levels = LEVELS.map(l => ({ ...l, map: new ShadowMap(...l.size), moved: shared(0), at: NaN })),
  on = shared(0), // there is a place
  shines = shared(0), // and its shadows in the sun are wanted
  ring = round(LOOP);

const look = (l, P, N) => l.map.matrix.mul(vec4(P.add(N.mul(l.lift)).add(vec3(l.moved, 0, 0)), 1)).xyz;
/* how much of the sun arrives at P */
export const sunOnWorld = Fn(
  ([P, N]) => {
    const o = float(1).toVar();
    If(shines.greaterThan(0), () => {
      const [a, b] = levels,
        p = look(a, P, N).toVar(),
        q = look(b, P, N).toVar(),
        [w, h] = a.size,
        edge = m => max(abs(m.x.sub(0.5)), abs(m.y.sub(0.5)));
      const near = soften(d => a.map.at(vec3(p.xy.add(d.mul(vec2(1.3 / w, 1.3 / h))), p.z))),
        far = select(edge(q).lessThan(0.499), b.map.at(q), float(1));
      o.assign(mix(near, far, smoothstep(0.45, 0.495, edge(p))));
    });
    return o;
  },
  { P: 'vec3', N: 'vec3', return: 'float' }
);
/* The same in the air, where P lies on no surface. One look at the map is enough: many points are taken together (air/shafts.js) */
export const sunPastWorld = P => {
  const o = float(1).toVar();
  If(shines.greaterThan(0), () => {
    const [p, q] = levels.map(l => l.map.matrix.mul(vec4(P.add(vec3(l.moved, 0, 0)), 1)).xyz.toVar()),
      inside = m => max(abs(m.x.sub(0.5)), abs(m.y.sub(0.5))).lessThan(0.49);
    If(inside(p), () => {
      o.assign(levels[0].map.at(p));
    }).ElseIf(inside(q), () => {
      o.assign(levels[1].map.at(q));
    });
  });
  return o;
};
/* whether the bridge lets the light of a street lamp through to P, D: the way to the lamp. Its underside is ROOF metres up */
const ROOF = 6.5;
export const bridge = (P, D) => shadeAt(P.x.add(U.uS).add(D.x.div(max(0.05, D.y)).mul(max(0, float(ROOF).sub(P.y)))));

/* the sky: FIELD metres of road and land, seen from LOW metres up (what is lower hides none of it), HIGH: how high to look, NONE: so high hangs what is not there. x of the result: how much of the sky is open at the ground, y: how high the thing hangs that is above */
const FIELD = [2 * 68, 2 * 24],
  LOW = 2.6,
  HIGH = 22,
  NONE = 99,
  SKY = [136, 48],
  ABOVE = new ShadowMap(544, 192, true),
  openT = drawn(),
  skyMoved = shared(0);
const open = sheet(() => {
  const at = vec2(screenUV.x, screenUV.y).toVar(),
    roof = q => ABOVE.node.sample(q).r.toVar(),
    size = vec2(...FIELD),
    hid = float(0).toVar(),
    all = float(0).toVar(),
    over = roof(at);
  /* 32 ways up, each for the same share of the light on flat ground. A way ends where it meets the height at which something hangs; that is guessed from the last one */
  for (let i = 0; i < 32; i++) {
    const r = Math.sqrt((i + 0.5) / 32),
      a = i * 2.39996,
      t = Math.min(6, r / Math.sqrt(1 - r * r)),
      way = vec2(Math.cos(a) * t, Math.sin(a) * t).div(size),
      z = roof(at.add(way.mul(6))).toVar(),
      h = mix(6, z.mul(HIGH - LOW).add(LOW), step(z, 0.999)),
      q = at.add(way.mul(h)),
      inside = step(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))), 0.5);
    hid.addAssign(step(roof(q), 0.999).mul(inside));
    all.addAssign(1);
  }
  return vec4(hid.div(all).oneMinus(), select(over.lessThan(0.999), over.mul(HIGH - LOW).add(LOW), float(NONE)), 0, 1);
});
/* DARK: what is left where nothing is open: light that comes in from the sides */
const DARK = 0.22;
export const skyOver = Fn(
  ([P]) => {
    const o = float(1).toVar();
    If(on.greaterThan(0), () => {
      const q = vec2(P.x.add(skyMoved), P.z)
          .div(vec2(...FIELD))
          .add(0.5)
          .toVar(),
        edge = max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))),
        s = openT.sample(q).toVar();
      o.assign(mix(1, s.x, smoothstep(0.5, 0.46, edge).mul(select(P.y.lessThan(min(s.y, 90).sub(0.6)), float(1), smoothstep(8.4, 7, P.y)))));
      o.assign(mix(DARK, 1, o));
    });
    return o;
  },
  { P: 'vec3', return: 'float' }
);

/* Whether it rains at P, or anything else falls there from the sky: 1, and 0 below something that hangs above, such as a bridge. What is at most LOW metres up hides nothing. It may be asked for a corner of a sheet as well as for a point of the picture */
export const underSky = Fn(
  ([P]) => {
    const o = float(1).toVar();
    If(on.greaterThan(0), () => {
      const q = vec2(P.x.add(skyMoved), P.z)
          .div(vec2(...FIELD))
          .add(0.5)
          .toVar(),
        high = openT.sample(q).level(0).y.toVar(); // NONE where nothing hangs; at an edge the figures run into each other
      o.assign(select(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))).lessThan(0.49).and(P.y.lessThan(high)), smoothstep(HIGH * 1.5, NONE * 0.9, high), float(1)));
    });
    return o;
  },
  { P: 'vec3', return: 'float' }
);

/* the camera that sees a stretch of road from the sun. It stands far away, so that trees, which are boards that face the camera, are all seen broadside: x of its picture runs along the road, so that a map drawn further on fits the last one point by point.  TALL: nothing is higher, metres */
const TALL = 100;
function aim(cam, l, sun) {
  const X = new T.Vector3(1, 0, 0),
    back = sun.clone(),
    side = X.addScaledVector(back, -X.dot(back)).normalize(),
    up = new T.Vector3().crossVectors(back, side),
    per = side.x,
    half = l.long * per;
  let y0 = 1e9,
    y1 = -1e9;
  for (const z of [-l.wide, l.wide])
    for (const y of [0, l.high]) {
      const v = up.y * y + up.z * z;
      y0 = Math.min(y0, v);
      y1 = Math.max(y1, v);
    }
  const D = 6000,
    deep = l.long * Math.abs(back.x) + 100 * Math.abs(back.z) + 30,
    tall = TALL / Math.max(0.1, back.y); // so far towards the sun something may stand that throws its shadow here
  cam.matrixAutoUpdate = false;
  cam.matrix.makeBasis(side, up, back).setPosition(back.clone().multiplyScalar(D));
  cam.matrixWorld.copy(cam.matrix);
  cam.matrixWorldInverse.copy(cam.matrix).invert();
  cam.matrixWorldAutoUpdate = false;
  Object.assign(cam, { left: -half, right: half, bottom: y0, top: y1, near: D - deep - tall, far: D + deep });
  cam.updateProjectionMatrix();
  ShadowMap.toMap(cam, l.map.matrix.value);
  return (l.long * 2) / l.size[0]; // metres of road that one point of the map stands for
}
export function worldShadows(R) {
  const cam = new T.OrthographicCamera(),
    up = new T.OrthographicCamera(FIELD[0] / 2, -FIELD[0] / 2, FIELD[1] / 2, -FIELD[1] / 2, 0, HIGH - LOW),
    scenes = new Map(),
    out = new T.RenderTarget(...SKY, { type: T.HalfFloatType, depthBuffer: false });
  let scene = null,
    key = '',
    skyAt0 = NaN;
  cam.coordinateSystem = up.coordinateSystem = R.coordinateSystem;
  up.position.set(0, LOW, 0);
  up.up.set(0, 0, -1);
  up.lookAt(0, 9, 0);
  up.updateMatrixWorld();
  up.updateProjectionMatrix();
  openT.value = out.texture;
  /* everything of the place that throws a shadow, a second time, with nothing but its shape */
  const throwers = G => {
    const s = new T.Scene();
    G.updateMatrixWorld(true);
    G.traverse(m => {
      const t = m.isMesh && m.material.userData.thrower;
      if (!t) return;
      const q = new T.Mesh(m.geometry, t);
      q.userData = m.userData;
      q.frustumCulled = false;
      q.matrixAutoUpdate = false;
      q.matrixWorld.copy(m.matrixWorld);
      s.add(q);
    });
    s.matrixWorldAutoUpdate = false;
    return s;
  };
  const at = (s, f) => {
    const now = U.uS.value;
    U.uS.value = s;
    try {
      f();
    } finally {
      U.uS.value = now;
    }
  };
  return {
    /* the place is now G */
    place(G) {
      if (!scenes.has(G)) scenes.set(G, throwers(G));
      scene = scenes.get(G);
      if (!scene.children.length) scene = null;
      this.forget();
    },
    forget() {
      for (const l of levels) l.at = NaN;
      skyAt0 = NaN;
    },
    /* before a picture: draws what is out of date. key: something that changes with the light */
    draw() {
      const s = U.uS.value,
        sun = U.sunC.value.r > 0 && Q.shade.value > 0;
      on.value = scene ? 1 : 0;
      shines.value = scene && sun ? 1 : 0;
      if (!scene) return;
      const k = [U.uSun.value.x, U.uSun.value.y, U.uSun.value.z].join();
      if (k !== key) {
        key = k;
        for (const l of levels) l.at = NaN;
      }
      if (sun)
        for (const l of levels) {
          if (Math.abs(ring(s - l.at)) <= l.step) {
            l.moved.value = ring(s - l.at);
            continue;
          }
          const per = aim(cam, l, U.uSun.value);
          l.at = Math.round(s / per) * per;
          l.moved.value = ring(s - l.at);
          at(l.at, () => l.map.draw(R, scene, [[cam]]));
        }
      if (!(Math.abs(ring(s - skyAt0)) <= levels[0].step)) {
        skyAt0 = s;
        at(s, () => {
          ABOVE.draw(R, scene, [[up]]);
          R.setRenderTarget(out);
          open.render(R);
          R.setRenderTarget(null);
        });
      }
      skyMoved.value = ring(s - skyAt0);
    }
  };
}
