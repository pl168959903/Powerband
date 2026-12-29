/* What the places are made of: one light model for all surroundings, and the shapes. A place describes its light in figures (see src/README.md) and never in here. */
import * as Veh from './veh.js';
import { LOOP } from './math.js';

const T = THREE;
const c3 = () => ({ value: new T.Color() });
export const U = { uS: { value: 0 }, uV: { value: 0 }, uTime: { value: 0 }, uPlace: { value: 0 }, nz: { value: null }, tree: { value: null }, sign: { value: null }, uSun: { value: new T.Vector3(0, 1, 0) }, sunC: c3(), skyC: c3(), horC: c3(), groC: c3(), sky1: c3(), sky2: c3(), sky3: c3(), glow1: c3(), glow2: c3(), brX: { value: 0 }, hazeC: c3(), lampA: { value: new T.Vector4() }, lampO: { value: 0 }, lampK: { value: 1 }, fogD: { value: .0016 }, lampC: { value: new T.Color(1, .82, .58) }, lampI: { value: 1 }, head: { value: 0 }, headP: { value: new T.Vector3(2, .65, .62) }, tail: { value: 0 }, tailP: { value: new T.Vector3(-2, .8, .6) }, car: { value: new T.Vector3(2.2, .95, .9) }, mirT: { value: null }, mirS: { value: new T.Vector4() }, flash: Veh.env.flash, flashP: Veh.env.flashP, flashC: Veh.env.flashC };
/* 0 around the vehicle and 1 far behind it, for a point so far from the camera, with the vehicle at the distance car. Hot air and mirages belong there: closer by, the vehicle would seem to stand on ground that moves */
export const BEYOND = 'float beyond(float far, float car) { return smoothstep(1.6 * car + 30., 3. * car + 80., far); }';
export const COMMON = `
  precision highp float; uniform float uS, uV, uTime, uPlace, fogD, lampI, lampO, lampK, brX, head, tail, flash; uniform vec4 lampA; uniform sampler2D nz, tree, sign; uniform vec3 uSun, sunC, skyC, horC, groC, sky1, sky2, sky3, glow1, glow2, hazeC, lampC, headP, tailP, car, flashP, flashC;
  const float PI = 3.14159265;
  float sq(float x) { return x * x; }
  float band(float x, float c, float w) { float f = max(fwidth(x), 1e-4) * .75; return clamp((w * .5 - abs(x - c)) / f * .5 + .5, 0., 1.) * min(1., w / f * .7); }
  float shadeAt(float wx) { return 1. - smoothstep(-6., -4.6, wx - brX) * smoothstep(6., 4.6, wx - brX); }              // the bridge across the road
  vec3 skyAt(vec3 d) { float h = max(d.y, 0.), g = max(0., dot(d, uSun)); vec3 c = mix(horC, sky1, smoothstep(0., .14, h)); c = mix(c, sky2, smoothstep(.08, .55, h)); c = mix(c, sky3, smoothstep(.5, 1., h)); return c + glow1 * pow(g, 14.) * .55 + glow2 * pow(g, 220.) * 1.2; }
  /* lamps in two rows above the road; far ones melt into a steady glow */
  vec3 lampLight(vec3 P, vec3 N, vec3 V, float gl, vec4 L, float O) {          // L = height, half distance of the rows, spacing, length
    float k = (P.x + uS) / L.z, c = floor(k), e = 0.;
    for (int r = -1; r < 2; r += 2) for (int i = -1; i < 2; i++) { vec3 D = vec3((c + float(i) + .5) * L.z - uS - P.x, L.x - P.y, O + float(r) * L.y - P.z); float d2 = dot(D, D) + .7; D *= inversesqrt(d2); e += max(0., dot(D, N)) * (.25 + .75 * max(0., D.y)) / d2; }
    vec3 o = lampC * (e * 13. + .42 + .16 * max(0., N.y));
    vec3 R = reflect(-V, N); float up = max(.03, R.y), t = (L.x - P.y) / up; vec2 h = P.xz + R.xz * t; float w = .06 + t * (.02 + (1. - gl) * .30), px = abs(fract((h.x + uS) / L.z) - .5) * L.z, far = smoothstep(L.z * .5, L.z * 2., w * 2.);
    float on = mix(smoothstep(L.w * .5 + w, L.w * .5 - w, px), L.w / L.z, far) * smoothstep(.15 + w, .15 - w * .6, abs(abs(h.y - O) - L.y)) * step(.02, R.y), fr = .04 + .96 * pow(1. - max(0., dot(N, V)), 5.);
    return o + lampC * on * fr * gl * 26. / (1. + 9. * w * (1. - gl)); }
  vec3 beams(vec3 P, vec3 N) { if (head <= 0.) return vec3(0.); float e = 0.; for (int i = -1; i < 2; i += 2) { vec3 D = P - vec3(headP.xy, headP.z * float(i)); float d2 = dot(D, D), d = sqrt(d2); D /= d; float a = atan(D.z, D.x), v = D.y; e += step(0., D.x) * exp(-a * a * 9.) * smoothstep(.02, -.02, v) * (.35 + .65 * smoothstep(-.35, -.03, v)) * (.12 + max(0., -dot(D, N))) / (.6 + d2 * .028); } return vec3(1., .97, .9) * e * head * smoothstep(75., 20., P.x); }
  vec3 sparks(vec3 P, vec3 N) { vec3 o = vec3(0.); if (flash > 0.) { vec3 D = flashP - P; float d2 = dot(D, D) + .03; o += flashC * flash * (max(0., dot(D, N)) * inversesqrt(d2) * .8 + .2) / d2 * .32; } if (tail > 0.) for (int i = -1; i < 2; i += 2) { vec3 D = vec3(tailP.xy, tailP.z * float(i)) - P; float d2 = dot(D, D) + .05; o += vec3(1., .03, .015) * tail * step(P.x, tailP.x + .3) * (max(0., dot(D, N)) * inversesqrt(d2) + .1) / d2 * .10; } return o; }
  ${BEYOND}
  float under(vec3 P) { vec2 q = max(abs(P.xz) - car.xz + .12, 0.); return 1. - .82 * exp(-dot(q, q) * 7. / (car.z * car.z + .15)) * smoothstep(.6, 0., P.y); }
  vec3 lit(vec3 al, vec3 N, vec3 P, vec3 V, float gl, float occ) {              // gl: 0 dull .. 1 mirror-like
    vec3 E, S = vec3(0.); float fr = pow(1. - max(0., dot(N, V)), 5.);
    if (uPlace < .5) { float sh = shadeAt(P.x + uS); E = sunC * max(0., dot(N, uSun)) * sh + mix(groC, skyC, N.y * .5 + .5) * occ * mix(.35, 1., sh); vec3 H = normalize(uSun + V); float p = mix(10., 90., gl); S = sunC * sh * pow(max(0., dot(N, H)), p) * (p + 8.) / 48. * (.04 + .96 * pow(1. - max(0., dot(V, H)), 5.)) * step(0., dot(N, uSun)); vec3 R = reflect(-V, N); R.y = abs(R.y) + .02; S += skyAt(normalize(R)) * (.02 + (.25 + .75 * gl) * fr * .55) * occ * mix(.3, 1., sh); }
    else E = lampLight(P, N, V, gl, lampA, lampO) * lampI * occ * lampK;
    return al * (E + beams(P, N) + sparks(P, N)) + S; }
  vec3 haze(vec3 c, vec3 P) { vec3 d = P - cameraPosition; float l = length(d), f = 1. - exp(-l * fogD); vec3 a = uPlace < .5 ? skyAt(normalize(vec3(d.x, max(d.y, 0.) * .3, d.z))) * .82 : hazeC; return mix(c, a, f); }
  vec3 hexSign(vec2 u) { vec3 c = texture2D(sign, u).rgb; return c * c; }
`;
const VERT = (inst, tall) => `varying vec3 vP, vN; varying vec2 vU; varying float vK; uniform float uS; ${inst ? 'attribute vec4 iP; attribute vec4 iS;' : ''}
  void main() { vec3 p = position, n = normal; vU = uv; vK = 0.;
    ${inst ? `vK = iS.w; p *= iS.xyz; ${tall ? 'vec3 c = vec3(mod(iP.x - uS + 300., 600.) - 300., iP.yz); vec2 f = normalize(cameraPosition.xz - c.xz); p = vec3(-p.x * f.y, p.y, p.x * f.x); n = normalize(vec3(f.x, .6, f.y));' : 'float a = iP.w, co = cos(a), si = sin(a); p.xz = vec2(co * p.x + si * p.z, -si * p.x + co * p.z); n.xz = vec2(co * n.x + si * n.z, -si * n.x + co * n.z);'}
    p += vec3(mod(iP.x - uS + 300., 600.) - 300., iP.yz);` : ''}
    vP = p; vN = n; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
export const mat = (body, o = {}) => new T.ShaderMaterial(Object.assign({ uniforms: Object.assign({}, U, o.uniforms), vertexShader: VERT(o.inst, o.tall), fragmentShader: COMMON + (o.head || '') + `varying vec3 vP, vN; varying vec2 vU; varying float vK; void main() { vec3 P = vP, V = normalize(cameraPosition - P), N = normalize(vN), c = vec3(0.); float wx = P.x + uS, A = 0.; ${body} gl_FragColor = vec4(${o.nohaze ? 'c' : 'haze(c, P)'}, A);\n#include <encodings_fragment>\n }`, side: o.side === undefined ? T.FrontSide : o.side, extensions: { derivatives: true } }, o.set || {}));

export const boxG = (x, y, z, cx = 0, cy = 0, cz = 0) => new T.BoxGeometry(x, y, z).translate(cx, cy, cz);
export function join(gs) {   // several simple shapes into one; colour index in uv is not needed
  let nv = 0, ni = 0; for (const g of gs) { nv += g.attributes.position.count; ni += g.index.count; } const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Q = new Float32Array(nv * 2), I = new Uint16Array(ni); let v = 0, i = 0;
  for (const g of gs) { P.set(g.attributes.position.array, v * 3); N.set(g.attributes.normal.array, v * 3); Q.set(g.attributes.uv.array, v * 2); for (const k of g.index.array) I[i++] = k + v; v += g.attributes.position.count; }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3)); o.setAttribute('uv', new T.BufferAttribute(Q, 2)); o.setIndex(new T.BufferAttribute(I, 1)); return o;
}
/* a cross-section (z, y) drawn out along the road */
/* cut across every so often: one triangle a few centimetres high and hundreds of metres long gets a depth so rough that it shines through the vehicle */
export function extrude(prof, x0, x1, closed) {
  const xs = [x0, ...[-150, -70, -34, -16, -7, 0, 7, 16, 34, 70, 150].filter(x => x > x0 && x < x1), x1], P = [], N = [], Q = [], I = [], n = prof.length - (closed ? 0 : 1); for (let i = 0; i < n; i++) { const [z0, y0] = prof[i], [z1, y1] = prof[(i + 1) % prof.length], l = Math.hypot(z1 - z0, y1 - y0) || 1, nz = -(y1 - y0) / l, ny = (z1 - z0) / l, b = P.length / 3; xs.forEach((x, j) => { P.push(x, y0, z0, x, y1, z1); N.push(0, ny, nz, 0, ny, nz); Q.push(x, 0, x, 1); const k = b + 2 * j; if (j) I.push(k - 2, k - 1, k, k, k - 1, k + 1); }); }
  const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new T.Float32BufferAttribute(Q, 2)); o.setIndex(I); return o;
}
/* list = [x, y, z, turn, sx, sy, sz, kind] */
export function many(g, m, list) { const o = new T.InstancedBufferGeometry(); o.index = g.index; for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]); const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4); list.forEach((q, i) => { a.set([q[0], q[1], q[2], q[3] || 0], i * 4); b.set([q[4] || 1, q[5] || 1, q[6] || 1, q[7] || 0], i * 4); }); o.setAttribute('iP', new T.InstancedBufferAttribute(a, 4)); o.setAttribute('iS', new T.InstancedBufferAttribute(b, 4)); o.instanceCount = list.length; const s = new T.Mesh(o, m); s.frustumCulled = false; return s; }
export const every = (d, f, off = 0) => { const o = []; for (let i = 0; i < LOOP / d; i++) { const r = f(i, i * d + off); if (r) Array.isArray(r[0]) ? o.push(...r) : o.push(r); } return o; };
export const solid = (g, m) => { const s = new T.Mesh(g, m); s.frustumCulled = false; return s; };
/* the light of a place, handed to the surroundings and to the bodywork of the vehicle */
export function light(p) {
  const s = p.sun, l = { ...NO_LAMPS, ...p.lamps }, E = Veh.env, b = l.body; U.uPlace.value = s ? 0 : 1; U.fogD.value = p.fog; if (p.haze) U.hazeC.value.setRGB(...p.haze);
  E.lampC.value.setRGB(...l.color); U.lampC.value.copy(E.lampC.value); U.lampA.value.set(l.high, l.side, l.every, l.long); U.lampO.value = l.middle; U.lampK.value = l.share;
  E.lamps.value = b.strong; E.lampH.value = b.high; E.lampZ.value = l.side; if (E.lampO) E.lampO.value = l.middle; E.lampP.value = l.every; E.lampL.value = b.long;
  if (s) { U.uSun.value.set(...s.at).normalize(); U.brX.value = s.bridge === undefined ? 1e5 : s.bridge; [[U.sunC, s.light], [U.skyC, s.sky], [U.horC, s.horizon], [U.groC, s.ground], [U.sky1, s.above[0]], [U.sky2, s.above[1]], [U.sky3, s.above[2]], [U.glow1, s.glow[0]], [U.glow2, s.glow[1]]].forEach(([u, c]) => u.value.setRGB(...c)); }
}
const NO_LAMPS = { color: [1, .96, .88], high: 2.6, side: 1.9, every: 5, long: 1.2, middle: 0, share: 1, body: { strong: 0, high: 2.6, long: 1.2 } };

/* asphalt: grains, patches, polished wheel tracks, seams and worn paint */
export const ASPHALT = `
  vec3 asphalt(vec2 w, float lane, out float g) {
    vec4 a = texture2D(nz, w * 1.7), b = texture2D(nz, w * vec2(.043, .19) + .3), c = texture2D(nz, w * vec2(.011, .06)), d = texture2D(nz, w * .37);
    float tr = exp(-sq((abs(lane) - .82) * 3.2)), oil = exp(-sq(lane * 2.6)); vec3 al = vec3(.092, .089, .085) * (.62 + .85 * a.r) * (.78 + .44 * b.g) * (.86 + .28 * c.b); al *= 1. - .16 * tr - .20 * oil * (.5 + .5 * b.b); al *= mix(1., .72, smoothstep(.62, .68, c.g) * .8); g = .10 + .16 * tr + .06 * d.g; return al; }
  void paintLine(inout vec3 al, inout float g, float m, vec3 col, vec2 w) { float worn = texture2D(nz, w * vec2(.047, .31) + .17).g * .75 + texture2D(nz, w * 1.9).r * .38; m *= .55 + .45 * smoothstep(.22, .52, worn); al = mix(al, col * (.72 + .4 * worn), m); g = mix(g, .22, m); }`;
