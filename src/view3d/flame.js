/* Exhaust flames. Each is a small volume of burning gas, marched through ray by ray. */
import * as Veh from './veh.js';
import { clamp } from '../util.js';
import { smooth } from './math.js';
import { U, boxG } from './surface.js';

const T = THREE;
const flameMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.BackSide, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
  uniforms: { t: { value: 0 }, e: { value: 0 }, seed: { value: 0 }, len: { value: 1 }, rad: { value: .1 }, rich: { value: .7 }, eye: { value: new T.Vector3() }, up: { value: new T.Vector4(0, 1, 0, .3) }, nz: U.nz },
  /* the whole flame counts as being as far away as its middle: the far side of its box lies under the road, which would cut it off */
  vertexShader: 'uniform float len; varying vec3 vL; void main() { vL = position; mat4 m = projectionMatrix * modelViewMatrix; gl_Position = m * vec4(position, 1.); vec4 c = m * vec4(len * .3, 0., 0., 1.); if (c.w > .01) gl_Position.z = c.z / c.w * gl_Position.w; }',
  fragmentShader: `precision highp float; uniform float t, e, seed, len, rad, rich; uniform vec3 eye; uniform vec4 up; uniform sampler2D nz; varying vec3 vL;
    float n3(vec3 p) { vec2 a = p.xy + floor(p.z) * vec2(.37, .71), b = a + vec2(.37, .71); return mix(texture2D(nz, a * .25).g, texture2D(nz, b * .25).g, fract(p.z)); }
    void main() { vec3 ro = eye, rd = normalize(vL - eye), lo = vec3(-.6 * rad, -4. * rad, -4. * rad), hi = vec3(len * 1.15, 5. * rad, 4. * rad), a = (lo - ro) / rd, b = (hi - ro) / rd, mn = min(a, b), mx = max(a, b); float t0 = max(0., max(mn.x, max(mn.y, mn.z))), t1 = min(mx.x, min(mx.y, mx.z)), fall = dot(up.xyz, rd); if (fall < 0.) t1 = min(t1, -(dot(up.xyz, ro) + up.w) / fall); if (t1 <= t0) discard;
      const int K = 22; float dt = (t1 - t0) / float(K), j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + seed) * 43758.5); vec3 c = vec3(0.); float tr = 1.;
      float front = len * (1. - exp(-t * 5.)), back = len * .85 * smoothstep(.42, 1.1, t), cool = smoothstep(1.05, .35, t);
      for (int i = 0; i < K; i++) { vec3 p = ro + rd * (t0 + (float(i) + j) * dt); float x = p.x / len; vec3 q = p; q.y -= .10 * x * x * len; vec3 w = vec3(p.x / rad * .55 - t * 5., p.yz / rad * .8) + seed; float n = n3(w) * .65 + n3(w * 2.3 + 3.) * .35;
        float r = length(q.yz), R = rad * (.42 + 1.75 * pow(clamp(x, 0., 1.), .6)) * (.55 + .9 * n), d = smoothstep(R, R * .25, r) * smoothstep(front, front * .55, p.x + (n - .5) * len * .5) * smoothstep(back - .02, back + .10 * len, p.x + (n - .5) * len * .35) * step(-rad * .5, p.x); d *= .35 + 1.3 * n;
        if (d > .003) { float core = smoothstep(R * .85, 0., r) * cool, blue = smoothstep(.34, .0, x) * (1. - .45 * rich); float T = clamp(core * 1.05 + .30 * n - .5 * x * (1. - core), 0., 1.); vec3 hot = mix(vec3(1.0, .10, .008), vec3(1.0, .36, .05), smoothstep(.12, .5, T)); hot = mix(hot, vec3(1.0, .74, .36), smoothstep(.45, .95, T)); hot *= .35 + 6.0 * T * T; vec3 col = mix(hot, vec3(.10, .26, 1.0) * (1.2 + 2.6 * core), blue * .85); float k = d * dt / rad * 1.15; c += tr * col * k * e; tr *= exp(-k * .5); } }
      gl_FragColor = vec4(c, (1. - tr) * .55); }` });
/* the flames of the vehicle shown in the scene S */
export function flames(S) {
  const list = [], tmp = new T.Vector3(), im = new T.Matrix4(); let bike = false;
  /* one at every outlet of the vehicle described by m */
  function fit(m) {
    bike = !!m.bike; for (const f of list) S.remove(f.mesh); list.length = 0;
    for (const [i, e] of (m.exh || []).slice(0, 8).entries()) { const dir = new T.Vector3(...((m.exhd || [])[i] || m.exdir || [-1, 0, 0])); dir.x = -Math.abs(dir.x); dir.normalize(); const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), flameMat()); mesh.visible = false; mesh.renderOrder = 6; mesh.frustumCulled = false; const p = new T.Vector3(e[0], e[1], e[2]); mesh.position.copy(p); mesh.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), dir); S.add(mesh); list.push({ mesh, d: e[3] || .06, p, dir, t: 9, dur: .1, e: 0, len: .4 }); }
    list.sort((a, b) => a.p.z - b.p.z);
  }
  /* bang: energy 0..1.  The burning charge reaches every outlet, one a little more and a few milliseconds sooner than the other */
  function bang(e) { if (e < .12 || !list.length) return; const m = Math.floor(Math.random() * list.length); list.forEach((f, i) => { const k = i === m ? 1 : .72 + .28 * Math.random(), q = clamp(e * k, 0, 1.3); if (f.t < f.dur * .3 && f.e > q) return; f.t = i === m ? 0 : -.014 * Math.random(); f.e = .55 + .75 * q; f.dur = .045 + .075 * q * (.7 + .6 * Math.random()); f.len = (.14 + .62 * q) * (bike ? .72 : 1) * (.8 + .4 * Math.random()); f.rad = clamp(f.d, .035, .10) * (.55 + .45 * q); f.mesh.material.uniforms.seed.value = Math.random() * 40; f.mesh.material.uniforms.rich.value = .45 + .55 * Math.random(); }); }
  function burn(dt, v, cam) {
    let F = 0; const E = Veh.env; for (const f of list) { f.t += dt; const u = f.t / f.dur, on = u >= 0 && u < 1.15; f.mesh.visible = on; if (!on) continue; const n = f.mesh.material.uniforms, l = f.len * (1 + Math.min(.5, v / 90)), r = f.rad; n.t.value = u; n.e.value = f.e * smooth(1.15, .7, u); n.len.value = l; n.rad.value = r; f.mesh.geometry.dispose(); f.mesh.geometry = boxG(l * 1.15 + .6 * r, 9 * r, 8 * r, (l * 1.15 - .6 * r) / 2, .5 * r, 0); f.mesh.updateMatrixWorld(); { const w = f.mesh.matrixWorld.elements; n.up.value.set(w[1], w[5], w[9], w[13]); } n.eye.value.copy(cam.position).applyMatrix4(im.copy(f.mesh.matrixWorld).invert()); const w = f.e * smooth(1.1, .1, u) * (.4 + f.len); if (w > 0) { if (!F) E.flashP.value.set(0, 0, 0); E.flashP.value.addScaledVector(tmp.copy(f.p).addScaledVector(f.dir, l * .45), w); F += w; } }
    if (F) E.flashP.value.multiplyScalar(1 / F); E.flash.value = F * 2.6 / Math.max(1, list.length * .6);
  }
  return { list, fit, bang, burn };
}
