/* Underground car park. */
import { boxG, every, extrude, many, mat, solid } from '../surface.js';

const T = THREE;
export default {
  id: 'garage', name: '車庫',
  sound: { dry: .85, wet: .5, tail: .9, echo: [[7, .8], [13, .6], [23, .45], [31, .3]] },
  lamps: { high: 2.62, long: 1.25, share: .62, body: { strong: 1.3, high: 2.6, long: 1.2 } },
  fog: .005, haze: [.13, .14, .145], back: [.13, .14, .145], exposure: 1.3, mirror: true,      // mirror: the floor reflects the vehicle, softly
  camera: { lane: [-3.2, 3.2], far: 3.05, height: () => 1.45, ground: () => 0, top: 2.1, side: [-7.8, 7.8], ceiling: 2.5 },
  build
};
function build() {
  const G = new T.Group(), M = new T.Group(), X = 420, both = (g, m) => M.add(solid(g, m));
  const wall = mat(`vec2 w = vec2(wx, P.y); vec4 a = texture2D(nz, w * vec2(.03, .11)), b = texture2D(nz, w * .6); vec3 al = P.y < 1.05 ? vec3(.045, .16, .13) : vec3(.60, .60, .57); al *= (.82 + .26 * a.g) * (.92 + .12 * b.r); al = mix(al, vec3(.62, .45, .05), band(P.y, 1.08, .07)); al *= 1. - .5 * smoothstep(.25, 0., P.y) * (.5 + a.b); c = lit(al, N, P, V, P.y < 1.05 ? .45 : .12, .75 + .25 * smoothstep(0., .5, P.y));`);
  both(extrude([[8.8, 0], [8.8, 2.95]], -X, X), wall); both(extrude([[-8.8, 2.95], [-8.8, 0]], -X, X), wall);
  both(extrude([[8.8, 2.95], [-8.8, 2.95]], -X, X), mat(`vec2 w = vec2(wx, P.z); vec4 a = texture2D(nz, w * .07), f = texture2D(nz, w * 1.3); c = lit(vec3(.34, .335, .32) * (.7 + .35 * a.g) * (.8 + .3 * f.r) * (1. - .35 * band(mod(wx, 1.2) - .6, 0., .02)), N, P, V, .02, 1.) + vec3(.012, .012, .011);`));
  const cube = boxG(1, 1, 1, 0, .5, 0), part = mat(`vec4 a = texture2D(nz, vec2(wx * .4 + P.z, P.y * .3)); vec3 al = vec3(.60, .60, .57) * (.8 + .3 * a.g); float g = .15; if (vK < .5) { if (P.y < 1.25) { float s = step(.5, fract((P.y + (abs(N.x) > .5 ? P.z : wx)) * 2.2)); al = mix(vec3(.68, .45, .02), vec3(.02), s) * (.8 + .3 * a.g); g = .35; } al = mix(al, vec3(.05, .2, .16), band(P.y, 2.2, .5) * 0.); } else if (vK < 1.5) al = vec3(.38, .375, .36) * (.75 + .3 * a.g); else if (vK < 2.5) { al = vec3(.45, .04, .03); g = .6; } else if (vK < 3.5) { al = vec3(.42, .43, .44); g = .5; } else { al = vec3(.02, .02, .02); al = mix(al, vec3(.65, .5, .05), step(.5, fract(P.z * 3.))); } c = lit(al, N, P, V, g, .7 + .3 * smoothstep(0., .4, P.y));`, { inst: 1 });
  M.add(many(cube, part, [...every(8, (i, x) => [[x, 0, 3.75, 0, .62, 2.95, .62, 0], [x, 0, -3.75, 0, .62, 2.95, .62, 0], [x, 2.62, 0, 0, .42, .34, 17.6, 1]], 4), ...every(2.5, (i, x) => (x + .2) % 8 < 1.4 && 0 ? null : [[x + .6, 0, 8.0, 0, 1.6, .11, .16, 4], [x + .6, 0, -8.0, 0, 1.6, .11, .16, 4]])]));
  const cyl = (z, y, r) => { const p = []; for (let i = 0; i <= 10; i++) { const a = -i / 10 * 6.2832; p.push([z + r * Math.cos(a), y + r * Math.sin(a)]); } return extrude(p, -X, X); }, tube = k => mat(`c = lit(${k}, N, P, V, .5, 1.) * (1. - .5 * band(mod(wx, 4.) - 2., 0., .05));`);
  both(cyl(2.95, 2.42, .055), tube('vec3(.42, .03, .02)')); both(cyl(2.72, 2.45, .035), tube('vec3(.42, .42, .42)')); both(cyl(-2.9, 2.44, .045), tube('vec3(.03, .12, .32)')); both(extrude([[-5.6, 2.35], [-5.6, 2.80], [-4.8, 2.80], [-4.8, 2.35]], -X, X, true), tube('vec3(.40, .41, .42)'));
  const glow = mat(`c = vK < .5 ? lampC * 15. * lampI * step(N.y, .5) : vK < 1.5 ? vec3(.0, 1.6, .5) : vec3(1.5, .1, .05);`, { inst: 1 }), fit = mat(`c = lit(vec3(.5), N, P, V, .3, 1.) + .03;`, { inst: 1 }), bx = boxG(1, 1, 1);
  M.add(many(bx, glow, [...every(5, (i, x) => [[x, 2.60, 1.9, 0, 1.2, .032, .032, 0], [x, 2.60, -1.9, 0, 1.2, .032, .032, 0]], 2.5)]), many(bx, fit, every(5, (i, x) => [[x, 2.655, 1.9, 0, 1.3, .05, .11], [x, 2.655, -1.9, 0, 1.3, .05, .11]], 2.5)));
  const pl = new T.PlaneGeometry(1, 1), num = mat(`vec2 o = vK < 3.5 ? vec2(.375 + vK * .125, .25) : vK < 4.5 ? vec2(0., .25) : vec2(0., 0.), z = vK > 3.5 && vK < 4.5 ? vec2(.25, .25) : vec2(.125, .25); vec3 t = hexSign(o + vU * z); c = lit(t, N, P, V, .3, 1.) + t * (vK > 3.5 && vK < 4.5 ? 1.3 : .03);`, { inst: 1 });
  M.add(many(pl, num, [...every(8, (i, x) => [[x - .316, 1.72, 3.75, -Math.PI / 2, .5, .5, 1, i % 4], [x - .316, 1.72, -3.75, -Math.PI / 2, .5, .5, 1, i % 4], [x, 1.72, 3.434, Math.PI, .5, .5, 1, i % 4], [x, 1.72, -3.434, 0, .5, .5, 1, i % 4]], 4), ...every(40, (i, x) => [x, 2.42, -.4, -Math.PI / 2, .9, .42, 1, 4], 20)]));
  G.add(M);
  /* painted concrete, dulled by tyres and dust: the paint, and what little it reflects. The vehicle comes from a picture of its mirror image (scene.js: mirT; mirS: size of a pixel, how much of the picture's height one unit at one unit's distance takes, and its shape), the rest is worked out here.
     Like on any floor that is not polished, a thing is clear where it touches the floor and gets softer the further it is away; softer upwards more than sideways.  GLOSS: how strongly it reflects at the most. ROUGH: how fast it gets soft */
  const floor = solid(extrude([[-8.8, 0], [8.8, 0]], -X, X), mat(`vec2 w = vec2(wx, P.z); vec4 a = texture2D(nz, w * .06), b = texture2D(nz, w * vec2(.5, .43)), d = texture2D(nz, w * 1.6); float az = abs(P.z), ai = smoothstep(3.32, 3.28, az); vec3 al = mix(vec3(.035, .135, .105), vec3(.165, .17, .17), ai) * (.80 + .30 * a.g) * (.93 + .14 * d.r); vec3 wh = vec3(.58); float bay = band(mod(wx + 1.25, 8.) - 1.25 - 0., 0., .1); float k = mod(wx, 8.); float ln = (band(k, .4, .1) + band(k, 2.8, .1) + band(k, 5.2, .1) + band(k, 7.6, .1)) * step(3.3, az); ln += band(az, 3.3, .1); al = mix(al, wh, clamp(ln, 0., 1.) * (.75 + .2 * b.g));
    { float q = mod(wx, 20.) - 10., t = abs(P.z + .0); float ar = step(abs(q), .9) * step(t, .07) + step(.5, q) * step(q, 1.4) * step(t, (1.4 - q) * .42); al = mix(al, wh, clamp(ar, 0., 1.) * .8); } float tr = exp(-sq((abs(P.z) - .8) * 3.)); al *= 1. - .28 * tr * (.4 + .8 * a.b); al *= 1. - .25 * smoothstep(.7, .9, b.b); N = vec3(0., 1., 0.); c = haze(lit(al, N, P, V, .0, under(P)), P);
    if (mirS.z > 0.) {
    vec4 e = texture2D(nz, vec2(wx, P.z) * .23); vec3 M = normalize(vec3((d.g - .5) * .03 + (e.g - .5) * .02, 1., (d.b - .5) * .03)), R = reflect(-V, M); R.y = max(R.y, .004); float sg = R.z < 0. ? -1. : 1., rz = max(abs(R.z), 1e-3), t1 = (3.44 - sg * P.z) / rz, t2 = (8.8 - sg * P.z) / rz, tc = (2.62 - P.y) / R.y;
    vec3 q; { float t = min(t2, tc), y = P.y + R.y * t, b = .05 + t * .10; q = mix(vec3(.05, .15, .12), vec3(.46, .46, .43), smoothstep(1.05 - b, 1.05 + b, y)) * (t2 < tc ? 1. : .42) * .62; }
    if (tc < t2) { float hx = P.x + uS + R.x * tc, hz = P.z + R.z * tc, b = .06 + tc * .05, px = abs(fract(hx / 5.) - .5) * 5., far = smoothstep(2., 12., b * 8.); float on = mix(smoothstep(.6 + b, .6 - b, px), .24, far) * smoothstep(.03 + b, .03 - b * .5, abs(abs(hz) - 1.9)) * .09 / (.03 + b * .5); q += lampC * on * 7.; }
    if (t1 > 0.) { float hx = P.x + uS + R.x * t1, y = P.y + R.y * t1, b = .05 + t1 * .11, px = abs(fract(hx / 8.) - .5) * 8., m = smoothstep(.31 + b, .31 - b, px) * step(y, 2.95), st = mix(step(.5, fract((y + hx) * 2.2)), .5, smoothstep(.02, .16, b)); vec3 k = mix(mix(vec3(.60, .40, .02), vec3(.02), st), vec3(.55, .55, .52), smoothstep(1.25 - b, 1.25 + b, y)) * .75; q = mix(q, k, m); }
    float far = length(cameraPosition - P), off = length(max(abs(P.xz) - car.xz * vec2(.86, .9), 0.)), r = (.006 + ROUGH * off) / (far + off) * mirS.z, turn = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); vec4 s = vec4(0.);
    for (int i = 0; i < 16; i++) { float k = float(i), an = k * 2.39996 + turn; s += texture2D(mirT, gl_FragCoord.xy * mirS.xy + vec2(cos(an) * mirS.w, sin(an) * 2.2) * sqrt((k + .5) / 16.) * r); } s /= 16.;
    float worn = clamp(.62 + 1.3 * (a.b - .5) + .9 * (b.r - .5) - .25 * tr, .22, 1.); c += (q * (1. - s.a) * mix(.35, 1., under(P)) + s.rgb) * (.02 + GLOSS * pow(1. - max(0., dot(N, V)), 4.5)) * worn * exp(-far * fogD); }`, { nohaze: 1, head: 'uniform sampler2D mirT; uniform vec4 mirS; const float GLOSS = .58, ROUGH = .13;\n' })); G.add(floor);
  return G;
}
