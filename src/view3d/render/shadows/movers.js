/* The shadows that movers throw: on themselves, on each other, into a cabin, and in the sun also on the ground. (What the lamps and the sky leave below them on the ground is softer and comes from ground.js.)
   sun: one map for all of them, a sheet with a tile for each slot, that of the one in the picture twice as fine.  lamps: a sheet with six small maps, for the three nearest lamps of each row: only for the one in the picture, on itself.
   Each is drawn as seen from its mover. So it stays good wherever that goes, as long as it does not turn, and its parts do not move against each other.  Lamps stand and the mover goes, so theirs are drawn anew on the way; when it stands they stay.  Without Q.shadows nothing here is drawn */
import * as T from '../../../../three.js';
import { Fn, If, abs, float, max, mod, renderGroup, select, step, uniformArray, vec2, vec3, vec4 } from '../../../../three.js';
import { Lamps } from '../inputs/lamps.js';
import { Sky } from '../inputs/sky.js';
import { Origin } from '../inputs/origin.js';
import { MOST, each, eachOnThis, twofold } from '../inputs/movers.js';
import { Q } from '../quality.js';
import { rooms } from '../tools/math.js';
import { shared } from '../tools/nodes.js';
import { ShadowMap, soften, thrower } from './map.js';
import { gather } from './slim.js';

/* LIFT: metres a point is moved off its surface before it is looked up: about as much as the simple shape differs from the true one.  STEP: how many metres a lamp has to have moved before its map is drawn again, and at speed no more than Q.shadows times a second: nobody sees the difference, and a phone stays cooler.  TURN: the same for the sun when a mover turns, in parts of a right angle, about */
const LIFT = 0.022,
  STEP = 0.25,
  TURN = 1 / 400,
  SUN = 1024,
  TILE = 256,
  NEAREST = [-1, 0, 1];
/* the sheet for the sun. Slot 0 takes a square as high as the sheet, the others half of that, two above each other.  In parts of the sheet, y from below */
const across = many => SUN * (1 + (many > 1 ? Math.ceil((many - 1) / 2) / 2 : 0)),
  tileOf = (i, many) => {
    const w = across(many);
    return i ? [(SUN * (1 + ((i - 1) >> 1) / 2)) / w, ((i - 1) % 2) / 2, SUN / 2 / w, 0.5] : [0, 0, SUN / w, 1];
  };
/* suns: for each slot the three rows of the matrix from the picture to its tile, and where that lies on the sheet.  soft: how far apart the looks at a soft edge are, in parts of the tile of slot 0 */
const sunMap = new ShadowMap(SUN, SUN),
  suns = Array.from({ length: MOST * 4 }, () => new T.Vector4()),
  sunAt = uniformArray(suns, 'vec4').setGroup(renderGroup),
  SOFT = 1.9 / SUN,
  lampMap = new ShadowMap(TILE * 3, TILE * 2),
  tiles = uniformArray(
    Array.from({ length: 6 }, () => new T.Matrix4()),
    'mat4'
  ).setGroup(renderGroup), // without it three.js would send them again for every single thing that is drawn
  on = shared(0);
const material = thrower();

/* f(look) for every mover whose tile holds the point P: look(d) is how much of the sun gets there, d: a little aside.  go: how to go through them (inputs/movers.js) */
const casters = (go, P, f) =>
  go((m, i) => {
    const row = k => sunAt.element(i.toInt().mul(4).add(k)),
      q = vec3(...[0, 1, 2].map(k => dotted(row(k), P))).toVar();
    If(max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5))).lessThan(0.5), () => {
      const tile = row(3).toVar();
      f(d => sunMap.at(vec3(tile.xy.add((d ? q.xy.add(d) : q.xy).mul(tile.zw)), q.z)), select(i.greaterThan(0), float(2), float(1)));
    });
  });
const dotted = (row, P) => row.x.mul(P.x).add(row.y.mul(P.y)).add(row.z.mul(P.z)).add(row.w);
/* how much of the sun gets past them to P */
export const sunOnMovers = twofold(() =>
  Fn(
    ([P, N]) => {
      const o = float(1).toVar(),
        at = P.add(N.mul(LIFT)).add(Sky.sun.mul(LIFT)).toVar();
      If(on.greaterThan(0), () => {
        casters(eachOnThis, at, (look, coarse) => {
          const wide = coarse.mul(SOFT).toVar();
          o.mulAssign(soften(d => look(d.mul(wide))));
        });
      });
      return o;
    },
    { P: 'vec3', N: 'vec3', return: 'float' }
  )
);

/* the same in the air (air/shafts.js) */
export const sunPastMovers = P => {
  const o = float(1).toVar();
  If(on.greaterThan(0), () => {
    casters(each, P, look => o.mulAssign(look()));
  });
  return o;
};
/* how much of a lamp gets past the one in slot 0 to itself. D: the way to the lamp, one metre long; k, r: which one, as in lights/rows.js. A lamp is long and its shadow soft along the road (WIDE, metres to either side): points beside P stand for that */
const WIDE = [0.13, 0.04];
export const lampOnItself = Fn(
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
/* the simple shape of a mover, in its own metres */
class Shape extends T.Scene {
  constructor(mover) {
    super();
    this.matrixWorldAutoUpdate = false;
    this.mover = mover;
    for (const m of (mover.throwers ||= gather(mover.root, material))) this.add(m);
  }
  /* its parts go where those of the mover are now */
  follow() {
    for (const m of this.children) m.matrixWorld.multiplyMatrices(this.mover.into, m.userData.like.matrixWorld);
  }
}
export function moverShadows(R) {
  const eyes = Array.from({ length: 6 }, () => ({ cam: new T.PerspectiveCamera(), at: new T.Vector3(1e9, 0, 0), toMap: new T.Matrix4() })),
    p = new T.Vector3(),
    way = new T.Vector3(),
    M = new T.Matrix4();
  /* for each slot: who has it, its shape, key: how its parts stand, the sun as a camera, by: what that saw it by, and the matrix from the mover to its tile */
  const held = Array.from({ length: MOST }, () => ({ mover: null, shape: null, key: '', cam: new T.OrthographicCamera(), by: '', toMap: new T.Matrix4() }));
  let many = 1,
    lamps = '';
  for (const { cam: c } of [...held, ...eyes]) {
    c.coordinateSystem = R.coordinateSystem;
    c.updateProjectionMatrix();
  }
  const forget = () => {
    for (const h of held) h.by = '';
    lamps = '';
  };
  /* the narrowest picture from the sun, in the direction `way`, that holds all of the mover */
  function aimSun(c, b, toMap) {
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
    ShadowMap.toMap(c, toMap);
  }
  function aimLamp({ cam, at, toMap }, b, [x, y, w, h]) {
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
    ShadowMap.toMap(cam, toMap);
    toMap.premultiply(M.set(w, 0, 0, x, 0, h, 0, y, 0, 0, 1, 0, 0, 0, 0, 1));
  }
  function sun(pose) {
    const due = [];
    held.forEach((h, i) => {
      const { mover: m } = h;
      if (!m?.there) return;
      way.copy(Sky.sun.value).transformDirection(m.into);
      const by = [h.key, ...way.toArray().map(x => Math.round(x / TURN))].join();
      if (by !== h.by) {
        h.by = by;
        pose(h);
        aimSun(h.cam, m.box, h.toMap);
        due.push([h.shape, h.cam, tileOf(i, many)]);
      }
    });
    /* a sheet with one tile is wiped as a whole: that is faster */
    if (due.length) sunMap.draw(R, due, many > 1);
    held.forEach(({ mover: m, toMap }, i) => {
      if (!m) return;
      const e = M.multiplyMatrices(toMap, m.into).elements;
      for (let k = 0; k < 3; k++) suns[i * 4 + k].set(e[k], e[k + 4], e[k + 8], e[k + 12]);
      suns[i * 4 + 3].set(...tileOf(i, many));
    });
  }
  /* when its parts move at speed, the shadows of the lamps are too soft to show that */
  function rows(h, pose) {
    const { mover: m, key } = h,
      { x: high, y: side, z: every } = Lamps.rows.value,
      at = Origin.at.value,
      here = m.place.elements[12],
      fresh = !lamps || (lamps !== key + '.' && m.speed < 1),
      first = Lamps.first.value - at.x,
      n = Math.round((here - first) / every),
      far = Math.max(STEP, m.speed / Q.shadows.value),
      views = [];
    let any = false;
    for (const r of [0, 1])
      for (const i of NEAREST) {
        const j = ((((n + i) % 3) + 3) % 3) + 3 * r,
          e = eyes[j],
          tile = [(j % 3) / 3, r / 2, 1 / 3, 1 / 2];
        p.set((n + i) * every + first, high - at.y, Lamps.middle.value + side * (r ? 1 : -1) - at.z);
        if (Math.abs(p.x - here) > every + m.box.max.x) continue;
        p.applyMatrix4(m.into);
        if (fresh || p.distanceTo(e.at) > far) any = true;
        views.push([e, tile, p.clone()]);
      }
    lamps = key + '.';
    /* all of them at once: a map is wiped as a whole. Lamps further away than to the next one do not shine on it (rows.js) */
    if (any) {
      pose(h);
      lampMap.draw(
        R,
        views.map(([e, tile, at]) => {
          e.at.copy(at);
          aimLamp(e, m.box, tile);
          return [h.shape, e.cam, tile];
        })
      );
    }
    eyes.forEach((e, i) => tiles.array[i].multiplyMatrices(e.toMap, m.into));
  }
  return {
    /* taken: who has the slots (movers.js) */
    draw(taken) {
      on.value = Q.shadows.value && Q.shade.value && taken.some(m => m?.there) ? 1 : 0;
      if (!on.value) return forget();
      const n = rooms(taken.findLastIndex(Boolean) + 1);
      if (n !== many) {
        many = n;
        forget();
        sunMap.resize(across(n), SUN);
      }
      taken.forEach((m, i) => {
        const h = held[i];
        if (h.mover !== m) {
          h.shape?.clear();
          Object.assign(h, { mover: m, shape: m && new Shape(m), by: '' });
          if (!i) lamps = '';
        }
        if (m) h.key = m.stands();
      });
      const posed = new Set(),
        pose = h => posed.has(h) || (posed.add(h), h.shape.follow());
      if (Sky.sunlight.value.r > 0) sun(pose);
      if (Lamps.strength.value > 0 && taken[0]?.there) rows(held[0], pose);
      else lamps = '';
    },
    /* what is in the maps may be wrong from here on */
    forget
  };
}
