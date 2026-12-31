/* What is in the air when it rains: falling drops, their splashes on the road, and the spray that the wheels throw up. (The wet road itself is in surface.js: water, soaked.)
   It is drawn by itself onto a picture of its own and laid over the finished scene in render/picture/, because the smoothing of edges (screen.js) would wipe out things that small and fast. Drops and splashes keep their place on the road while the vehicle drives through them. */
import * as T from '../../three.js';
import { Fn, abs, attribute, cameraProjectionMatrix, cameraViewMatrix, clamp, float, floor, fract, length, max, min, mix, mod, normalize, positionGeometry, screenUV, select, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from '../../three.js';
import { hash } from './math.js';
import { shared } from './nodes.js';
import { shadeAt } from './kit/bridge.js';
import { noise } from './kit/patterns.js';
import { U } from './kit/state.js';
import { inAir } from './render/air/lit.js';

/* DROPS, SPLASH, PUFFS: how many. BOX: the drops fill a box around the camera, metres; its length goes into the 600 m after which the world repeats. After AGAIN seconds all of it repeats, so that the clock never gets large. OPEN: how long the shutter is open, seconds */
const DROPS = 2600, SPLASH = 900, PUFFS = 460, BOX = [24, 10, 18], AGAIN = 40, OPEN = 1 / 60;
export function rain() {
  const S = new T.Scene(), Z = texture(new T.DepthTexture(1, 1)), clock = shared(0), eye = shared(new T.Vector3()), mid = shared(new T.Vector3()), own = shared(0), nf = shared(new T.Vector2(.06, 3000)), px = shared(new T.Vector2()), much = shared(0), slow = shared(1), wheel = shared(new T.Vector4()), body = shared(new T.Vector3());
  const seed = attribute('seed', 'vec4'), lie = z => nf.x.mul(nf.y).div(nf.y.sub(nf.y.sub(nf.x).mul(z))), NOWHERE = vec4(0, 0, 2, 1), project = p => cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(p, 1)));
  /* f: the place of a corner in the picture. g: colour and cover */
  function make(n, corners, f, g) {
    const o = new T.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = hash(i * 1.17 + n); o.setAttribute('position', new T.Float32BufferAttribute(corners.flatMap(([x, y]) => [x, y, 0]), 3)); o.setIndex([0, 1, 2, 2, 1, 3]); o.setAttribute('seed', new T.InstancedBufferAttribute(a, 4)); o.instanceCount = n;
    const m = new T.NodeMaterial(); Object.assign(m, { transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }); m.vertexNode = f; m.fragmentNode = g; const q = new T.Mesh(o, m); q.frustumCulled = false; S.add(q); return q;
  }
  const at = varying(positionGeometry.xy);

  /* a drop is a streak: as long as it moves, seen from the camera, while the shutter is open. Thinner than a pixel it gets fainter instead. None in the vehicle, and none under the bridge */
  { const cover = varying(float(0)), col = varying(vec3(0)), deep = varying(float(1));
    make(DROPS, [[-1, 0], [1, 0], [-1, 1], [1, 1]], Fn(() => {
      const box = vec3(...BOX), fall = floor(seed.w.mul(10)).add(28).mul(BOX[1] / AGAIN).toVar(), wind = 1.35, p = mod(vec3(seed.x.mul(BOX[0]).sub(U.uS), seed.y.mul(BOX[1]).sub(fall.mul(clock)), seed.z.mul(BOX[2]).add(clock.mul(wind))).sub(mid).add(box.mul(.5)), box).sub(box.mul(.5)).add(mid).toVar(), go = vec3(own.sub(U.uV), fall.negate(), wind).mul(OPEN);
      const a = project(p).toVar(), b = project(p.add(go)).toVar(), near = min(a.w, b.w).toVar(), d = b.xy.div(b.w).sub(a.xy.div(a.w)).mul(vec2(px.y.div(px.x), 1)).toVar(), n = vec2(d.y.negate(), d.x).div(max(length(d), 1e-6)).mul(vec2(px.x.div(px.y), 1)).toVar(), real = float(.0026).mul(cameraProjectionMatrix.element(1).y).div(max(near, .1)).toVar(), w = max(real, px.y.mul(1.1)).toVar(), c = mix(a, b, positionGeometry.y).toVar();
      const inside = step(abs(p.x), body.x).mul(step(abs(p.z), body.z)).mul(step(p.y, body.y)), out = length(p.sub(mid).div(box.mul(.5)).xz); cover.assign(real.div(w).mul(.8).add(.2).mul(smoothstep(.8, 1.7, near)).mul(smoothstep(1, .7, out)).mul(inside.oneMinus()).mul(shadeAt(p.x.add(U.uS))).mul(step(.05, p.y))); deep.assign(near); col.assign(inAir(p));
      return select(near.lessThan(.5).or(cover.lessThan(.002)), NOWHERE, vec4(c.xy.add(n.mul(positionGeometry.x).mul(w).mul(c.w)), c.zw));
    })(), Fn(() => { const k = cover.mul(smoothstep(1, .2, abs(at.x))).mul(smoothstep(0, .2, at.y)).mul(smoothstep(1, .8, at.y)).mul(step(deep, lie(Z.sample(screenUV).r))).mul(.32).toVar(); return vec4(col.mul(1.15).mul(k), k.mul(.55)); })()); }

  /* where a drop hits the road: half of them a ring in the water, half a small crown. On a road that rushes past they are not seen */
  const LIFE = .20, splash = (() => { const cover = varying(float(0)), col = varying(vec3(0)), deep = varying(float(1)), age = varying(float(0)), flat = varying(float(0));
    return make(SPLASH, [[-1, -1], [1, -1], [-1, 1], [1, 1]], Fn(() => {
      const t = clock.div(LIFE).add(seed.w).toVar(), k = floor(t).toVar(), u = fract(t).toVar(), x = mod(fract(seed.x.add(k.mul(.381966))).mul(15).sub(U.uS).sub(mid.x).add(7.5), 15).sub(7.5).add(mid.x).toVar(), z = fract(seed.y.add(k.mul(.7548777))).mul(15.4).sub(10).toVar(), ring = step(.5, seed.z).toVar(), r = mix(.012, .045, u).mul(ring.mul(.5).add(.5)).mul(seed.z.mul(.6).add(.7)).toVar();
      const g = vec3(x.add(positionGeometry.x.mul(r)), .006, z.add(positionGeometry.y.mul(r))), v = cameraViewMatrix.mul(vec4(x, r.mul(.55), z, 1)).toVar(), c = select(ring.greaterThan(.5), project(g), cameraProjectionMatrix.mul(vec4(v.xy.add(positionGeometry.xy.mul(vec2(.8, .55)).mul(r)), v.zw))).toVar(), under = step(abs(x), body.x).mul(step(abs(z), body.z));
      age.assign(u); flat.assign(ring); deep.assign(c.w); cover.assign(u.oneMinus().mul(slow).mul(under.oneMinus()).mul(smoothstep(.6, 1.4, c.w)).mul(smoothstep(15, 6, c.w)).mul(shadeAt(x.add(U.uS)))); col.assign(inAir(vec3(x, .05, z))); return select(cover.lessThan(.004), NOWHERE, c);
    })(), Fn(() => { const r = length(at).toVar(), ring = smoothstep(.22, .04, abs(r.sub(.76))), crown = smoothstep(.45, .1, abs(r.sub(.62))).mul(smoothstep(-.5, .2, at.y)).add(smoothstep(.3, 0, length(at.sub(vec2(0, age.mul(1.4).sub(.6))))).mul(.8)), k = mix(crown, ring, flat).mul(cover).mul(step(deep, lie(Z.sample(screenUV).r).add(.05))).mul(.30).toVar(); return vec4(col.mul(1.2).mul(k), k.mul(.4)); })()); })();

  /* spray: puffs of fine water that a wheel leaves behind. They stay back with the road, but are dragged along a little, rise no higher than the wheels and spread out. wheel: x of the axles, half of the track, radius */
  const FLY = .85, spray = (() => { const cover = varying(float(0)), col = varying(vec3(0)), deep = varying(float(1)), key = varying(vec2(0));
    return make(PUFFS, [[-1, -1], [1, -1], [-1, 1], [1, 1]], Fn(() => {
      const t = clock.div(FLY).add(seed.x).toVar(), u = fract(t).toVar(), k = fract(floor(t).mul(.618034).add(seed.y)).toVar(), old = u.mul(u.mul(.75).add(.25)).toVar(), i = floor(seed.w.mul(4)).toVar(), rear = step(i, 2.5).toVar(), side = mod(i, 2).mul(2).sub(1), age = old.mul(FLY), v = U.uV, s = old.mul(.85).mul(clamp(v.div(30), .4, 1.3)).add(.12).toVar();
      const p = vec3(mix(wheel.x, wheel.y, rear).sub(wheel.w.mul(.75)).sub(v.mul(age).mul(.72)), s.mul(.55).add(.03).add(sin(old.mul(2.6)).mul(k.mul(.34).add(.05)).mul(clamp(v.div(28), 0, 1.2))), side.mul(wheel.z).add(k.sub(.5).mul(old.mul(2.2).add(.22)))).toVar(), q = cameraViewMatrix.mul(vec4(p, 1)).toVar(), go = cameraViewMatrix.mul(vec4(1, 0, 0, 0)).xy.toVar(), l = length(go).toVar(), e = go.div(max(l, 1e-3)).toVar(), c = cameraProjectionMatrix.mul(vec4(q.xy.add(e.mul(positionGeometry.x.mul(s).mul(l.mul(1.6).add(1)))).add(vec2(e.y.negate(), e.x).mul(positionGeometry.y.mul(s))), q.zw)).toVar();      // drawn out along the road
      deep.assign(c.w); key.assign(vec2(seed.y.mul(7).add(k), seed.z.mul(5))); cover.assign(much.mul(u.oneMinus().pow(1.3)).mul(smoothstep(0, .06, u)).mul(smoothstep(.7, 2.2, c.w)).mul(shadeAt(p.x.add(U.uS)).mul(.7).add(.3))); col.assign(inAir(p)); return select(cover.lessThan(.002).or(c.w.lessThan(.3)), NOWHERE, c);
    })(), Fn(() => { const r = length(at), n = noise(at.mul(.09).add(key)), soft = smoothstep(0, .35, lie(Z.sample(screenUV).r).sub(deep)), k = smoothstep(1, .1, r).mul(smoothstep(.12, .85, n.g.mul(.6).add(n.b.mul(.4)))).mul(cover).mul(soft).mul(.058).toVar(); return vec4(col.mul(.85).mul(k), k); })()); })();

  return {
    /* onto the picture `to`, as large as the scene A.  time: seconds. o: the state of the vehicle; V: the vehicle; still: the camera stands beside the road */
    draw(R, to, A, cam, V, o, time, still) {
      const m = V.meta, f = cam.matrixWorld.elements, flat = Math.hypot(f[8], f[10]) || 1; clock.value = time % AGAIN; Z.value = A.depthTexture; eye.value.copy(cam.position); mid.value.set(cam.position.x - f[8] / flat * 7, Math.max(3.4, cam.position.y + 1), cam.position.z - f[10] / flat * 5); own.value = still ? o.v : 0; nf.value.set(cam.near, cam.far); px.value.set(2 / A.width, 2 / A.height);
      body.value.set(m.L / 2, V.top, V.half); wheel.value.set(m.ax[0], m.ax[1], m.bike ? 0 : m.z?.[1] || V.half * .82, m.R[0] || .33); const q = Math.min(1, Math.max(0, (o.v - 5) / 24)); much.value = q * q * (3 - 2 * q); spray.visible = q > 0 || !!o.all; slow.value = still ? 1 : 1 - Math.min(1, Math.max(0, (o.v - 3) / 11)); splash.visible = slow.value > 0 || !!o.all;
      R.setRenderTarget(to); R.setClearColor(0, 0); R.clear(); R.render(S, cam);
    }
  };
}
