/* Exhaust flames. Each is a small volume of burning gas, marched through ray by ray. */
import * as T from '../../three.js';
import {
  Discard,
  Fn,
  If,
  Loop,
  cameraProjectionMatrix,
  dot,
  exp,
  float,
  floor,
  fract,
  length,
  max,
  min,
  mix,
  modelViewMatrix,
  normalize,
  positionGeometry,
  pow,
  screenCoordinate,
  select,
  sin,
  smoothstep,
  step,
  varying,
  vec2,
  vec3,
  vec4
} from '../../three.js';
import { clamp } from '../util.js';
import { boxG } from './kit/shapes.js';
import { smooth } from './math.js';
import { noiseAt } from './render/tools/noise.js';
import { own } from './render/tools/nodes.js';

/* t: how far it has burnt, e: how bright, rich: how much fuel there was, eye: the camera seen from the flame, up: the road, likewise. Each flame has these for itself, in userData.fire */
const its = (v, k) => own(v, ({ object }) => object.userData.fire[k]),
  start = () => ({ t: 0, e: 0, seed: 0, len: 1, rad: 0.1, rich: 0.7, eye: new T.Vector3(), up: new T.Vector4(0, 1, 0, 0.3) });
const burning = (() => {
  const { t, e, seed, len, rad, rich, eye, up } = Object.fromEntries(Object.entries(start()).map(([k, v]) => [k, its(v, k)])),
    L = varying(positionGeometry),
    STEPS = 22,
    m = new T.NodeMaterial();
  Object.assign(m, {
    transparent: true,
    depthWrite: false,
    side: T.BackSide,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor
  });
  m.userData.surface = null;
  /* the whole flame counts as being as far away as its middle: the far side of its box lies under the road, which would cut it off */
  m.vertexNode = Fn(() => {
    const a = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionGeometry, 1)).toVar(),
      c = cameraProjectionMatrix
        .mul(modelViewMatrix)
        .mul(vec4(len.mul(0.3), 0, 0, 1))
        .toVar();
    return vec4(a.xy, select(c.w.greaterThan(0.01), c.z.div(c.w).mul(a.w), a.z), a.w);
  })();
  const n3 = p => {
    const a = p.xy.add(floor(p.z).mul(vec2(0.37, 0.71))).toVar();
    return mix(noiseAt(a.mul(0.25), 0).g, noiseAt(a.add(vec2(0.37, 0.71)).mul(0.25), 0).g, fract(p.z));
  };
  m.fragmentNode = Fn(() => {
    const rd = normalize(L.sub(eye)).toVar(),
      a = vec3(rad.mul(-0.6), rad.mul(-4), rad.mul(-4)).sub(eye).div(rd).toVar(),
      b = vec3(len.mul(1.15), rad.mul(5), rad.mul(4)).sub(eye).div(rd).toVar(),
      mn = min(a, b),
      mx = max(a, b),
      t0 = max(0, max(mn.x, max(mn.y, mn.z))).toVar(),
      t1 = min(mx.x, min(mx.y, mx.z)).toVar(),
      fall = dot(up.xyz, rd).toVar();
    If(fall.lessThan(0), () => {
      t1.assign(min(t1, dot(up.xyz, eye).add(up.w).negate().div(fall)));
    });
    Discard(t1.lessThanEqual(t0));
    const dt = t1.sub(t0).div(STEPS).toVar(),
      j = fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233)).add(seed)).mul(43758.5)).toVar(),
      c = vec3(0).toVar(),
      tr = float(1).toVar(),
      front = len.mul(exp(t.mul(-5)).oneMinus()).toVar(),
      back = len
        .mul(0.85)
        .mul(smoothstep(0.42, 1.1, t))
        .toVar(),
      cool = smoothstep(1.05, 0.35, t).toVar();
    Loop(STEPS, ({ i }) => {
      const p = eye.add(rd.mul(t0.add(float(i).add(j).mul(dt)))).toVar(),
        x = p.x.div(len).toVar(),
        w = vec3(p.x.div(rad).mul(0.55).sub(t.mul(5)), p.yz.div(rad).mul(0.8))
          .add(seed)
          .toVar(),
        n = n3(w)
          .mul(0.65)
          .add(n3(w.mul(2.3).add(3)).mul(0.35))
          .toVar();
      const r = length(vec2(p.y.sub(x.mul(x).mul(len).mul(0.1)), p.z)).toVar(),
        R = rad
          .mul(pow(x.clamp(0, 1), 0.6).mul(1.75).add(0.42))
          .mul(n.mul(0.9).add(0.55))
          .toVar(),
        d = smoothstep(R, R.mul(0.25), r)
          .mul(smoothstep(front, front.mul(0.55), p.x.add(n.sub(0.5).mul(len).mul(0.5))))
          .mul(smoothstep(back.sub(0.02), back.add(len.mul(0.1)), p.x.add(n.sub(0.5).mul(len).mul(0.35))))
          .mul(step(rad.mul(-0.5), p.x))
          .mul(n.mul(1.3).add(0.35))
          .toVar();
      If(d.greaterThan(0.003), () => {
        const core = smoothstep(R.mul(0.85), 0, r).mul(cool).toVar(),
          blue = smoothstep(0.34, 0, x).mul(rich.mul(0.45).oneMinus()),
          T0 = core.mul(1.05).add(n.mul(0.3)).sub(x.mul(0.5).mul(core.oneMinus())).clamp(0, 1).toVar(),
          hot = mix(mix(vec3(1, 0.1, 0.008), vec3(1, 0.36, 0.05), smoothstep(0.12, 0.5, T0)), vec3(1, 0.74, 0.36), smoothstep(0.45, 0.95, T0)).mul(
            T0.mul(T0).mul(6).add(0.35)
          ),
          k = d.mul(dt).div(rad).mul(1.15).toVar();
        c.addAssign(
          tr
            .mul(mix(hot, vec3(0.1, 0.26, 1).mul(core.mul(2.6).add(1.2)), blue.mul(0.85)))
            .mul(k)
            .mul(e)
        );
        tr.mulAssign(exp(k.mul(-0.5)));
      });
    });
    return vec4(c, tr.oneMinus().mul(0.55));
  })();
  return m;
})();
const X = new T.Vector3(1, 0, 0);
/* the flames of the vehicle shown in the scene S */
/* They stand in the scene S by themselves, not on the vehicle: a looking glass shows that without them.  How brightly they light what is around, and from where, is written down in its mover (render/movers.js).  list: p, dir: where each comes out and which way, as the vehicle sees it, at, way: the same in the picture */
export function flames(S) {
  const box = boxG(1, 1, 1, 0, 0, 0),
    sets = new WeakMap(),
    tmp = new T.Vector3(),
    heart = new T.Vector3(),
    im = new T.Matrix4();
  let list = [],
    bike = false;
  /* one at every outlet of the vehicle described by m */
  function fit(m) {
    bike = !!m.bike;
    for (const f of list) S.remove(f.mesh);
    list = sets.get(m) || [];
    for (const f of list) S.add(f.mesh);
    if (sets.has(m)) return;
    sets.set(m, list);
    for (const [i, e] of (m.exh || []).slice(0, 8).entries()) {
      const dir = new T.Vector3(...((m.exhd || [])[i] || m.exdir || [-1, 0, 0]));
      dir.x = -Math.abs(dir.x);
      dir.normalize();
      const mesh = new T.Mesh(box, burning);
      mesh.userData.fire = start();
      mesh.visible = false;
      mesh.renderOrder = 6;
      mesh.frustumCulled = false;
      const p = new T.Vector3(e[0], e[1], e[2]);
      mesh.position.copy(p);
      mesh.quaternion.setFromUnitVectors(X, dir);
      S.add(mesh);
      list.push({ mesh, d: e[3] || 0.06, p, dir, at: new T.Vector3(), way: new T.Vector3(), t: 9, dur: 0.1, e: 0, len: 0.4 });
    }
    list.sort((a, b) => a.p.z - b.p.z);
  }
  /* bang: energy 0..1.  The burning charge reaches every outlet, one a little more and a few milliseconds sooner than the other */
  function bang(e) {
    if (e < 0.12 || !list.length) return;
    const m = Math.floor(Math.random() * list.length);
    list.forEach((f, i) => {
      const k = i === m ? 1 : 0.72 + 0.28 * Math.random(),
        q = clamp(e * k, 0, 1.3);
      if (f.t < f.dur * 0.3 && f.e > q) return;
      f.t = i === m ? 0 : -0.014 * Math.random();
      f.e = 0.55 + 0.75 * q;
      f.dur = 0.045 + 0.075 * q * (0.7 + 0.6 * Math.random());
      f.len = (0.14 + 0.62 * q) * (bike ? 0.72 : 1) * (0.8 + 0.4 * Math.random());
      f.rad = clamp(f.d, 0.035, 0.1) * (0.55 + 0.45 * q);
      f.mesh.userData.fire.seed = Math.random() * 40;
      f.mesh.userData.fire.rich = 0.45 + 0.55 * Math.random();
    });
  }
  function burn(dt, v, cam, V) {
    let F = 0;
    for (const f of list) {
      f.at.copy(f.p).applyMatrix4(V.root.matrixWorld);
      f.way.copy(f.dir).transformDirection(V.root.matrixWorld);
      f.t += dt;
      const u = f.t / f.dur,
        on = u >= 0 && u < 1.15;
      f.mesh.visible = on;
      if (!on) continue;
      const n = f.mesh.userData.fire,
        l = f.len * (1 + Math.min(0.5, v / 90)),
        r = f.rad;
      n.t = u;
      n.e = f.e * smooth(1.15, 0.7, u);
      n.len = l;
      n.rad = r;
      f.mesh.geometry.dispose();
      f.mesh.geometry = boxG(l * 1.15 + 0.6 * r, 9 * r, 8 * r, (l * 1.15 - 0.6 * r) / 2, 0.5 * r, 0);
      V.at(f.p, f.mesh.position).applyMatrix4(V.root.matrixWorld);
      f.mesh.quaternion.setFromUnitVectors(X, f.way);
      f.mesh.updateMatrixWorld();
      {
        const w = f.mesh.matrixWorld.elements;
        n.up.set(w[1], w[5], w[9], w[13] - V.root.position.y);
      }
      n.eye.copy(cam.position).applyMatrix4(im.copy(f.mesh.matrixWorld).invert());
      const w = f.e * smooth(1.1, 0.1, u) * (0.4 + f.len);
      if (w > 0) {
        if (!F) heart.set(0, 0, 0);
        heart.addScaledVector(tmp.copy(f.p).addScaledVector(f.dir, l * 0.45), w);
        F += w;
      }
    }
    V.mover.flash.strong = (F * 2.6) / Math.max(1, list.length * 0.6);
    if (F) V.mover.flash.at.copy(heart.multiplyScalar(1 / F));
  }
  return {
    get list() {
      return list;
    },
    fit,
    bang,
    burn
  };
}
