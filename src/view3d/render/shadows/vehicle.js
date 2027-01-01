/* The shadows that the vehicle throws: on itself, into its cabin, and in the sun also on the road. (What the lamps and the sky leave below it on the road is softer and comes from shade.js.)
   sun: one map.  lamps: a sheet with six small ones, for the three nearest lamps of each row. The lamps stand and the vehicle moves, so these are drawn anew as it drives; when it stands they stay.  Without Q.shadows nothing here is drawn */
import * as T from '../../../../three.js';
import { Fn, If, abs, float, max, mod, select, step, uniformArray, vec3, vec4 } from '../../../../three.js';
import { Lamps } from '../inputs/lamps.js';
import { Sky } from '../inputs/sky.js';
import { Origin } from '../inputs/origin.js';
import { Vehicle } from '../inputs/vehicle.js';
import { Q } from '../quality.js';
import { shared } from '../tools/nodes.js';
import { ShadowMap, soften, thrower } from './map.js';
import { gather } from './slim.js';

/* LIFT: metres a point is moved off its surface before it is looked up: about as much as the simple shape differs from the true one.  STEP: how many metres a lamp has to have moved before its map is drawn again, and at speed no more than Q.shadows times a second: nobody sees the difference, and a phone stays cooler */
const LIFT = 0.022,
  STEP = 0.25,
  SUN = 1024,
  TILE = 256,
  NEAREST = [-1, 0, 1];
const sunMap = new ShadowMap(SUN, SUN),
  soft = shared(0),
  lampMap = new ShadowMap(TILE * 3, TILE * 2),
  tiles = uniformArray(
    Array.from({ length: 6 }, () => new T.Matrix4()),
    'mat4'
  ),
  on = shared(0);
const material = thrower();

/* how much of the sun gets past the vehicle to P */
export const sunOnVehicle = Fn(
  ([P, N]) => {
    const o = float(1).toVar(),
      q = sunMap.matrix.mul(vec4(P.add(N.mul(LIFT)).add(Sky.sun.mul(LIFT)), 1)).xyz.toVar();
    If(on.greaterThan(0).and(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))).lessThan(0.5)), () => {
      o.assign(soften(d => sunMap.at(vec3(q.xy.add(d.mul(soft)), q.z))));
    });
    return o;
  },
  { P: 'vec3', N: 'vec3', return: 'float' }
);

/* the same in the air (air/shafts.js) */
export const sunPastVehicle = P => {
  const o = float(1).toVar();
  If(on.greaterThan(0), () => {
    const q = sunMap.matrix.mul(vec4(P, 1)).xyz.toVar();
    If(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))).lessThan(0.5), () => {
      o.assign(sunMap.at(q));
    });
  });
  return o;
};
/* how much of a lamp gets past it. D: the way to it, one metre long; k, r: which one, as in lights/rows.js. A lamp is long and its shadow soft along the road (WIDE, metres to either side): points beside P stand for that */
const WIDE = [0.13, 0.04];
export const lampOnVehicle = Fn(
  ([P, N, D, k, r]) => {
    const m = tiles.element(mod(k, 3).add(step(0, r).mul(3)).add(0.5).toInt()).toVar(),
      Q = P.add(N.add(D).mul(LIFT * 1.4)).toVar();
    const past = soften(d => {
      const q = m.mul(vec4(Q.add(vec3(d.x.mul(WIDE[0]), 0, d.y.mul(WIDE[1]))), 1)).toVar();
      return lampMap.at(q.xyz.div(q.w));
    });
    return select(on.greaterThan(0), past, float(1));
  },
  { P: 'vec3', N: 'vec3', D: 'vec3', k: 'float', r: 'float', return: 'float' }
);

const corners = (b, f) => {
  for (let i = 0; i < 8; i++) f(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
};
export function vehicleShadows(R) {
  const scene = new T.Scene(),
    sunCam = new T.OrthographicCamera(),
    eyes = Array.from({ length: 6 }, () => ({ cam: new T.PerspectiveCamera(), at: new T.Vector3(1e9, 0, 0) })),
    p = new T.Vector3(),
    way = new T.Vector3();
  let V = null,
    held = '';
  for (const c of [sunCam, ...eyes.map(e => e.cam)]) {
    c.coordinateSystem = R.coordinateSystem;
    c.updateProjectionMatrix();
  }
  scene.matrixWorldAutoUpdate = false;
  /* the simple shape goes where the parts of the vehicle are now */
  function follow() {
    V.root.updateMatrixWorld(true);
    for (const m of scene.children) m.matrixWorld.copy(m.userData.like.matrixWorld);
  }
  /* the narrowest picture from there that holds all of the vehicle */
  function aimSun() {
    const c = sunCam,
      b = V.box;
    way.copy(Sky.sun.value);
    c.position.copy(way).multiplyScalar(12);
    c.up.set(0, 1, 0);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    let x0 = 9,
      x1 = -9,
      y0 = 9,
      y1 = -9,
      z0 = 99,
      z1 = -99;
    corners(b, (x, y, z) => {
      p.set(x, y, z).applyMatrix4(c.matrixWorldInverse);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
      z0 = Math.min(z0, -p.z);
      z1 = Math.max(z1, -p.z);
    });
    const e = 0.12;
    Object.assign(c, { left: x0 - e, right: x1 + e, bottom: y0 - e, top: y1 + e, near: z0 - e, far: z1 + 24 });
    c.updateProjectionMatrix();
    ShadowMap.toMap(c, sunMap.matrix.value);
    soft.value = 1.9 / SUN;
  }
  function aimLamp({ cam, at }, tile) {
    const b = V.box;
    cam.position.copy(at);
    cam.up.set(1, 0, 0);
    cam.lookAt(0, b.max.y / 2, 0);
    cam.updateMatrixWorld();
    let l = 9,
      r = -9,
      t = -9,
      d = 9,
      near = 99,
      far = 0;
    corners(b, (x, y, z) => {
      p.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
      const w = Math.max(0.25, -p.z);
      l = Math.min(l, p.x / w);
      r = Math.max(r, p.x / w);
      d = Math.min(d, p.y / w);
      t = Math.max(t, p.y / w);
      near = Math.min(near, w);
      far = Math.max(far, w);
    });
    near = Math.max(0.1, near * 0.8);
    const e = 0.05 * Math.max(r - l, t - d);
    cam.projectionMatrix.makePerspective((l - e) * near, (r + e) * near, (t + e) * near, (d - e) * near, near, far + 1, cam.coordinateSystem);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const [x, y, w, h] = tile,
      m = tiles.array[eyes.findIndex(q => q.cam === cam)];
    ShadowMap.toMap(cam, m);
    m.premultiply(new T.Matrix4().set(w, 0, 0, x, 0, h, 0, y, 0, 0, 1, 0, 0, 0, 0, 1));
  }
  return {
    fit(v) {
      V = v;
      for (const m of [...scene.children]) scene.remove(m);
      if (v) for (const m of (v.throwers ||= gather(v.root, material))) scene.add(m);
      held = '';
    },
    /* there: whether the vehicle is in the picture. key: something that changes when it moves on its springs or its wheels turn: at speed the shadows of the lamps are too soft to show that */
    draw(there, key) {
      on.value = there && V && Q.shadows.value && Q.shade.value ? 1 : 0;
      if (!on.value) return void (held = '');
      let moved = false;
      const pose = () => {
          if (!moved) follow();
          moved = true;
        },
        k = [key, Sky.sun.value.x, Sky.sun.value.y, Sky.sun.value.z].join(),
        still = held.endsWith(k),
        fresh = !held || (!still && Vehicle.speed.value < 1);
      if (Sky.sunlight.value.r > 0 && !(still && held[0] === 's')) {
        pose();
        aimSun();
        sunMap.draw(R, scene, [[sunCam]]);
      }
      if (Lamps.strength.value > 0) {
        const { x: high, y: side, z: every } = Lamps.rows.value,
          at = Origin.at.value,
          first = Lamps.first.value - at.x,
          n = Math.round(-first / every),
          far = Math.max(STEP, Vehicle.speed.value / Q.shadows.value),
          views = [];
        let any = false;
        for (const r of [0, 1])
          for (const i of NEAREST) {
            const j = ((((n + i) % 3) + 3) % 3) + 3 * r,
              e = eyes[j],
              tile = [(j % 3) / 3, r / 2, 1 / 3, 1 / 2];
            p.set((n + i) * every + first, high - at.y, Lamps.middle.value + side * (r ? 1 : -1) - at.z);
            if (Math.abs(p.x) > every + V.box.max.x) continue;
            if (fresh || p.distanceTo(e.at) > far) any = true;
            views.push([e, tile, p.clone()]);
          }
        /* all of them at once: a map is wiped as a whole. Lamps further away than to the next one do not shine on it (rows.js) */
        if (any) {
          pose();
          lampMap.draw(
            R,
            scene,
            views.map(([e, tile, at]) => {
              e.at.copy(at);
              aimLamp(e, tile);
              return [e.cam, tile];
            })
          );
        }
      }
      held = (Sky.sunlight.value.r > 0 ? 's' : '-') + k;
    },
    /* what is in the maps may be wrong from here on */
    forget() {
      held = '';
    }
  };
}
