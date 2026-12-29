/* Motorway in the evening sun. */
import { LOOP, hash } from '../math.js';
import { ASPHALT, boxG, every, extrude, join, many, mat, solid } from '../surface.js';

const T = THREE;
export default {
  id: 'open', name: '公路',
  sound: { dry: 1, wet: 0, tail: .3, echo: [] },
  sun: {
    at: [.60, .24, .76], light: [3.1, 2.0, 1.05], body: [1, .74, .46], strong: 3.3, picture: 'sky.bin', bridge: 150,      // bridge: where a bridge throws its shadow across the road
    sky: [.30, .40, .60], horizon: [.92, .72, .50], ground: [.10, .085, .06], above: [[.42, .52, .66], [.19, .29, .50], [.095, .145, .26]], glow: [[1.5, .82, .34], [3, 2, 1]]
  },
  fog: .0011, back: [.13, .14, .145], exposure: 1.42,
  camera: { lane: [-8, 5.1], height: z => Math.max(1.35, z * .21), ground: z => up(z), top: 9 },
  build
};
/* how high the land is beside the road */
const up = z => z < -27 ? Math.min(5.5, (-27 - z) * .30) + Math.max(0, -48 - z) * .05 : z > 6.4 ? Math.min(3.2, (z - 6.4) * .16) + Math.max(0, z - 40) * .06 : 0;
function build() {
  const G = new T.Group(), X = 900;
  const zs = [420, 160, 90, 40, 26, 15, 9, 6.4, 5.6, 0, -10, -20, -26.2, -27, -32, -40, -46, -60, -110, -220, -420];
  const ground = solid(extrude(zs.reverse().map(z => [z, up(z) - (z > 5.6 || z < -26.2 ? .04 : 0)]), -X, X), mat(`
    float z = P.z; vec2 w = vec2(wx, z); float road = step(-26.2, z) * step(z, 5.6), g; vec3 al;
    if (road > .5) {
      float near = step(-10.2, z), lz = near > .5 ? mod(z + 1.825, 3.65) - 1.825 : mod(z + 12.9 + 1.825, 3.65) - 1.825; al = asphalt(w, lz, g);
      vec3 wh = vec3(.62), ye = vec3(.62, .38, .05); float ds = clamp((2. - abs(mod(wx, 10.) - 5.)) / max(fwidth(wx), .01) + .5, 0., 1.);
      paintLine(al, g, band(z, 1.93, .16) + band(z, -22.0, .16), wh, w); paintLine(al, g, (band(z, -1.825, .13) + band(z, -5.475, .13) + band(z, -14.7, .13) + band(z, -18.35, .13)) * ds, wh, w); paintLine(al, g, band(z, -9.05, .16) + band(z, -12.75, .16), ye, w);
      float seam = band(z, 2.25 + .02 * texture2D(nz, vec2(wx * .02, .5)).g, .02) + band(z, -5.62, .018); float jt = band(mod(wx, 100.) - 50., 0., .5); al *= 1. - .55 * seam - .45 * jt; float du = smoothstep(2.2, 5.2, z) + smoothstep(-22.2, -25.5, z); al = mix(al, vec3(.13, .115, .09) * (.6 + .6 * texture2D(nz, w * .5).g), du * .45);
      N = normalize(vec3((texture2D(nz, w * 1.7).r - .4) * .10, 1., (texture2D(nz, w * 1.7 + .5).r - .4) * .10) * vec3(smoothstep(40., 4., length(P - cameraPosition)), 1., smoothstep(40., 4., length(P - cameraPosition))));
    } else { vec4 a = texture2D(nz, w * .021), b = texture2D(nz, w * .17), d = texture2D(nz, w * vec2(1.3, 1.1)); al = mix(vec3(.060, .078, .020), vec3(.125, .115, .038), smoothstep(.35, .75, a.g * .7 + b.b * .3)) * (.45 + .75 * d.r + .35 * b.g); al = mix(al, vec3(.12, .09, .06), .5 * smoothstep(.72, .85, a.b)); g = 0.; N = normalize(N + vec3(b.r - .5, 0., b.b - .5) * .7); }
    float oc = road > .5 ? under(P) : 1.; c = lit(al, N, P, V, g, oc); if (road > .5) c = mix(c, skyAt(normalize(vec3(-V.x, .02, -V.z))) * .8, .85 * beyond(length(P - cameraPosition), length(cameraPosition)) * smoothstep(.0125, .0045, V.y + (texture2D(nz, vec2(wx * .011, uTime * .10)).g - .5) * .005));      /* mirage: at a grazing angle the hot road mirrors the sky, but never where the vehicle stands */`, { head: ASPHALT })); G.add(ground);
  /* crash barriers: W-beam on posts, both outer edges */
  const W = [[0, .52], [.055, .56], [.055, .60], [.012, .64], [.012, .67], [.055, .71], [.055, .75], [0, .79]], steel = mat(`N = gl_FrontFacing ? N : -N; vec4 a = texture2D(nz, vec2(wx * .13, P.y * 1.9)); vec3 al = vec3(.34, .345, .34) * (.72 + .4 * a.g); al = mix(al, vec3(.20, .12, .06), .5 * smoothstep(.75, .9, a.b)); float j = band(mod(wx, 4.) - 2., 0., .012); c = lit(al * (1. - .6 * j), N, P, V, .55, 1.);`, { side: T.DoubleSide });
  G.add(solid(extrude(W.map(([z, y]) => [5.55 - z, y]), -X, X), steel), solid(extrude(W.map(([z, y]) => [-26.1 + z, y]), -X, X), steel));
  const post = mat(`vec4 a = texture2D(nz, vec2(wx * .7, P.y * .7)); vec3 al = vK < .5 ? vec3(.30, .305, .30) * (.7 + .5 * a.g) : vK < 1.5 ? vec3(.05, .16, .09) * (.8 + .4 * a.g) : vK < 2.5 ? vec3(.62, .60, .52) : vK < 3.5 ? vec3(.33, .33, .32) * (.8 + .3 * a.g) : vK < 4.5 ? vec3(.9, .35, .02) : vec3(.26, .25, .235) * (.7 + .5 * a.g); c = lit(al, N, P, V, vK < 1.5 ? .4 : .15, 1.);`, { inst: 1 }), cube = boxG(1, 1, 1, 0, .5, 0);
  G.add(many(cube, post, [...every(4, (i, x) => [[x, 0, 5.62, 0, .12, .74, .10, 0], [x, 0, -26.2, 0, .12, .74, .10, 0]]), ...every(8, (i, x) => [[x, .79, 5.58, 0, .02, .10, .08, 4], [x, .79, -26.15, 0, .02, .10, .08, 4]]), ...every(2, (i, x) => [x, .98, -10.9, .5, .02, .62, .24, 1])]));
  /* concrete divider */
  G.add(solid(extrude([[-10.55, 0], [-10.74, .34], [-10.80, .98], [-11.0, .98], [-11.06, .34], [-11.25, 0]], -X, X), mat(`vec4 a = texture2D(nz, vec2(wx * .05, P.y * .4)), b = texture2D(nz, vec2(wx * .9, P.y * .22)); vec3 al = vec3(.30, .29, .27) * (.62 + .5 * a.g) * (.8 + .3 * b.b); al *= mix(.45, 1., smoothstep(0., .5, P.y + .25 * a.b)); al *= 1. - .6 * band(mod(wx, 6.) - 3., 0., .02); al = mix(al, vec3(.55, .5, .42), .6 * smoothstep(.8, .9, b.g) * step(P.y, .7)); c = lit(al, N, P, V, .05, 1.);`)));
  /* lamp posts in the middle, every 50 m */
  const pole = new T.CylinderGeometry(.06, .11, 11.5, 10, 1, true).translate(0, 5.75, 0), armG = z => new T.CylinderGeometry(.035, .05, 2.6, 8, 1, true).rotateX(Math.PI / 2 * .93 * z).translate(0, 11.55, 1.25 * z), headG = z => boxG(.30, .09, .72, 0, 11.68, 2.75 * z);
  G.add(many(join([pole, armG(1), armG(-1), headG(1), headG(-1)]), post, every(50, (i, x) => [x, .9, -10.9, 0, 1, 1, 1, 3], 20)));
  /* bridge across and sign gantry. On the listener's side the bridge rests on the bank, not on columns: they would hide the passing vehicle from someone standing 30 m away */
  G.add(many(cube, post, [[150, 6.1, -2.5, 0, 9.4, 1.5, 78, 5], [150, 7.6, -2.5, 0, 9.0, .06, 78, 5], [145.5, 7.6, -2.5, 0, .18, .95, 78, 5], [154.5, 7.6, -2.5, 0, .18, .95, 78, 5], [150, 2, 33.5, 0, 10.4, 4.1, 3, 5], ...[-10.9, -28.2].flatMap(z => [[147.4, 0, z, 0, 1.0, 6.2, 1.0, 5], [152.6, 0, z, 0, 1.0, 6.2, 1.0, 5]]), [150, 5.4, -10.9, 0, 7.6, .8, 1.2, 5], [150, 5.4, -28.2, 0, 7.6, .8, 1.2, 5],
    [420, 0, 6.6, 0, .34, 7.6, .34, 0], [420, 0, -10.9, 0, .34, 7.6, .34, 0], [420, 6.2, -2.1, 0, .16, .16, 17.6, 0], [420, 7.4, -2.1, 0, .16, .16, 17.6, 0], ...Array.from({ length: 12 }, (_, i) => [420, 6.2, -10.2 + i * 1.48, 0, .07, 1.3, .07, 0])]));
  const plate = mat(`vec2 u = vU; c = lit(hexSign(vec2((u.x + vK) * .5, .5 + u.y * .5)) * .8, N, P, V, .3, 1.) + hexSign(vec2((u.x + vK) * .5, .5 + u.y * .5)) * .10; if (!gl_FrontFacing) c = lit(vec3(.3), -N, P, V, .3, 1.);`, { inst: 1, side: T.DoubleSide }); G.add(many(new T.PlaneGeometry(1, 1).rotateY(-Math.PI / 2), plate, [[419.7, 7.1, .2, 0, 1, 2.6, 5.2, 0], [419.7, 7.1, -6.3, 0, 1, 2.6, 5.2, 1]]));
  /* trees and bushes on both banks. On the listener's side no leaf reaches nearer than 31.5 m, or it would hang in front of the camera */
  const L = []; for (let i = 0; i < 420; i++) { const l = i % 5 > 1, x = hash(i) * LOOP, z = l ? -34 - 44 * hash(i + .3) ** 1.5 : 34 + 50 * hash(i + .3) ** 1.4, h = 5.5 + 6.5 * hash(i + .6); L.push([x, up(z) - .9, z, 0, h * (.95 + .35 * hash(i + .8)), h, 1, Math.floor(hash(i + .1) * 4)]); } for (let i = 0; i < 420; i++) { const l = i % 5 > 1, z = l ? -29.5 - 14 * hash(i + 7.3) : 33 + 14 * hash(i + 7.3), h = 1.2 + 2.6 * hash(i + 7.6) ** 1.5; L.push([hash(i + 7) * LOOP, up(z) - .4, z, 0, h * 1.7, h * 1.5, 1, Math.floor(hash(i + 7.1) * 4)]); }
  for (const q of L) if (q[2] > 0) { q[2] = Math.max(q[2], 31.5 + q[4] / 2); q[1] = up(q[2]) - .6; }
  G.add(many(new T.PlaneGeometry(1, 1).translate(0, .5, 0), mat(`vec4 t = texture2D(tree, vec2((vU.x + vK) * .25, vU.y)); if (t.a < .45) discard; vec3 al = t.rgb * t.rgb * 1.5; float r = hash1(vK + floor(P.z)); al *= mix(vec3(1.), vec3(1.25, 1.05, .7), r * .6); c = lit(al, normalize(N * vec3(1., 1., 1.) + vec3(vU.x - .5, 0., 0.) * vec3(-1.2, 0., 0.)), P, V, 0., .45 + .6 * vU.y); c += al * sunC * .35 * pow(max(0., dot(-V, uSun)), 3.);`, { inst: 1, tall: 1, side: T.DoubleSide, head: 'float hash1(float x) { return fract(sin(x * 12.9898) * 43758.5453); }' }), L));
  /* sky with thin clouds, and hills far away */
  G.add(solid(new T.SphereGeometry(1400, 32, 24), mat(`vec3 d = normalize(P - cameraPosition); c = skyAt(d); if (d.y > .015) { vec2 q = d.xz / (d.y + .16); vec4 a = texture2D(nz, q * .05 + uTime * .0002), b = texture2D(nz, q * vec2(.21, .13) + .4); float m = smoothstep(.52, .86, a.g * .72 + b.b * .34) * smoothstep(.015, .16, d.y); vec3 cl = mix(vec3(.62, .60, .62), vec3(1.5, 1.05, .72), pow(max(0., dot(d, uSun)) * .5 + .5, 3.)); c = mix(c, cl, m * .62); }
    float az = atan(d.z, d.x), h1 = .010 + .030 * texture2D(nz, vec2(az * .32, .13)).g + .006 * texture2D(nz, vec2(az * 2.1, .7)).b, h2 = .004 + .018 * texture2D(nz, vec2(az * .53 + .4, .43)).b + .004 * texture2D(nz, vec2(az * 3.3, .2)).g; vec3 hz = skyAt(normalize(vec3(d.x, .02, d.z))); float e = max(fwidth(d.y), 2e-4); c = mix(c, hz * vec3(.50, .56, .68), smoothstep(h1 + e, h1 - e, d.y)); c = mix(c, hz * vec3(.27, .31, .33), smoothstep(h2 + e, h2 - e, d.y));`, { side: T.BackSide, nohaze: 1, set: { depthWrite: false } })));
  G.children[G.children.length - 1].renderOrder = -5; return G;
}
