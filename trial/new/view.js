/* The picture with the new renderer: WebGPU where there is one, else WebGL 2 with the same shaders.
   Order: what the surfaces are like (normals, depth, movement) → occlusion and reflections from the picture → the scene → anti-aliasing over time → streaks → glow and film */
import * as T from 'three/webgpu';
import { pass, mrt, sample, uniform, texture, screenUV, uv, vec2, vec3, vec4, float, Fn, mix, step, pow, max, clamp, fract, sin, dot, luminance, smoothstep, exp, atan, length, normalView, velocity, velocityViewZ, packNormalToOctahedral, unpackOctahedralToNormal, builtinAOContext, builtinIndirectSpecularContext, screenCoordinate, If, Loop, int } from 'three/tsl';
import { ao } from '../lib/tsl/display/GTAONode.js';
import { ssr } from '../lib/tsl/display/SSRNode.js';
import { traa } from '../lib/tsl/display/TRAANode.js';
import { bloom } from '../lib/tsl/display/BloomNode.js';
import { reprojectedBeauty } from '../lib/tsl/display/ReprojectedBeautyNode.js';
import { model, noiseTex, signTex } from './base.js';
import { make } from './car.js';
import { build } from './garage.js';
import { U, CAR } from './light.js';

/* the film curve and the last step to the screen, as in src/view3d/post.js */
const rows = (x, m) => vec3(...m.map(r => dot(x, vec3(...r))));
const film = Fn(([c]) => { const x = rows(c.mul(.6), [[.59719, .35458, .04823], [.07600, .90834, .01566], [.02840, .13383, .83777]]).toVar(); x.assign(x.mul(x.add(.0245786)).sub(.000090537).div(x.mul(x.mul(.983729).add(.4329510)).add(.238081))); return clamp(rows(x, [[1.60475, -.53108, -.07367], [-.10208, 1.10813, -.00605], [-.00327, -.07276, 1.07602]]), 0, 1); }, { c: 'vec3', return: 'vec3' });
const srgb = o => mix(o.mul(12.92), pow(max(o, 1e-5), vec3(1 / 2.4)).mul(1.055).sub(.055), step(.0031308, o));

/* cv: canvas. on: { ao, ssr, aa } which effects. webgl: use WebGL 2 even where there is WebGPU */
export async function create(cv, url, { webgl = false, step: said = () => {} } = {}) {
  const R = new T.WebGPURenderer({ canvas: cv, antialias: false, alpha: false, forceWebGL: webgl, powerPreference: 'high-performance' }); await R.init(); R.toneMapping = T.NoToneMapping; R.outputColorSpace = T.LinearSRGBColorSpace;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .06, 600), gpu = !!R.backend.isWebGPUBackend, back = new T.Color().setRGB(.13, .14, .145); S.background = back;
  U.nz = texture(noiseTex()); U.sign = texture(signTex()); const glass = new T.RenderTarget(2, 2, { type: T.HalfFloatType }); U.mirrorT = texture(glass.texture);
  said('車輛'); const head = await model(url), V = make(head), full = uniform(0);
  /* the passes */
  const shine = uniform(0).onObjectUpdate(({ material }) => material.userData.shine || 0), pre = pass(S, cam); pre.transparent = false; pre.setMRT(mrt({ output: vec4(packNormalToOctahedral(normalView), shine, 1), velocity: vec3(velocity, velocityViewZ) }));
  const surf = pre.getTextureNode(), depth = pre.getTextureNode('depth'), speed = pre.getTextureNode('velocity'), normal = sample(p => unpackOctahedralToNormal(surf.sample(p).xy), screenUV), beauty = pass(S, cam);
  const occ = ao(depth, normal, cam); occ.resolutionScale = .5; occ.radius.value = .55; occ.thickness.value = .9; occ.scale.value = 1.15; occ.samples.value = 18; occ.useTemporalFiltering = true;
  const was = reprojectedBeauty(beauty, pre), dim = uniform(1), shown = sample(p => { const c = was.sample(p).toVar(); return vec4(c.rgb, c.a.mul(mix(1, smoothstep(1.4, .8, luminance(c.rgb)), dim))); }, screenUV);   // not the lamps: thin and bright, they come out as white specks, and car.js draws their reflections smoothly anyway
  const refl = ssr(shown, depth, normal, { camera: cam, metalnessNode: surf.b }); refl.resolutionScale = 1; refl.maxDistance.value = 7; refl.thickness.value = .12; refl.quality.value = .5;
  const uSsr = uniform(1), much = uniform(1).onObjectUpdate(({ material }) => material.userData.occ ?? .55), aoV = mix(1, occ.getTextureNode().sample(screenUV).r, much);   // the vehicle has occlusion baked in already: less there
  const G = build(); S.add(G, V.root); V.lights(false); U.tail.value = .5; U.car.value.set(head.meta.L / 2, 1, head.meta.wide || .95);
  /* the vehicle upside down below the floor, by itself: what the floor shows softly */
  const S2 = new T.Scene(), mir = new T.Group(), copy = V.root.clone(true); mir.scale.y = -1; mir.add(copy); S2.add(mir);
  const glare = [1, -1].map(s => { const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }), e = uniform(0), u = uv().mul(2).sub(1), r = length(u), a = atan(u.y, u.x), g = max(0, r.oneMinus()); m.colorNode = vec3(1, .95, .86).mul(g.mul(g).mul(r.mul(r).mul(9).add(.02).reciprocal().mul(.10).add(.10)).mul(sin(a.mul(9).add(1)).mul(.2).add(.8)).add(exp(r.mul(r).mul(-160)).mul(.5))).mul(e); const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.renderOrder = 7; q.frustumCulled = false; q.userData = { s, e }; S.add(q); return q; });
  /* reflections for the bodywork that the picture itself cannot give: the empty garage, once */
  said('車庫'); { const pm = new T.PMREMGenerator(R); V.root.visible = false; glare.forEach(q => { q.visible = false; }); U.mirror.value.set(0, 1, 0, 1); S.environment = S2.environment = pm.fromScene(S, .02, .1, 400, { size: 512, position: new T.Vector3(0, .9, 0) }).texture; V.root.visible = true; U.mirror.value.x = 1; }
  const expo = 1.3, time = uniform(0), shut = uniform(0), pipes = {};
  /* one chain for each choice of effects: what is off costs nothing */
  function chain(on) {
    const key = `${+on.ao}${+on.ssr}${+on.aa}`; if (pipes[key]) return pipes[key]; let ctx = null; if (on.ao) ctx = builtinAOContext(aoV); if (on.ssr) ctx = builtinIndirectSpecularContext(refl.getTextureNode().sample(screenUV).mul(uSsr), ctx);
    const P = new T.RenderPipeline(R); P.outputColorTransform = false; const src = beauty.getTextureNode(), smooth = on.aa ? traa(src, depth, speed, cam) : src, tex = on.aa ? smooth.getTextureNode() : src, glow = bloom(tex, .16, .55, 1.5);
    P.outputNode = Fn(() => {
      const v = speed.sample(screenUV).xy.mul(vec2(.5, -.5)).mul(shut).toVar(), c = vec3(0).toVar(), j = fract(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))).mul(52.9829189));
      If(dot(v, v).greaterThan(1e-7), () => { Loop(9, ({ i }) => { c.addAssign(smooth.sample(screenUV.add(v.mul(float(i).add(j).div(9).sub(.5)))).rgb.min(24)); }); c.divAssign(9); }).Else(() => { c.assign(smooth.sample(screenUV).rgb); });
      c.addAssign(glow.rgb); const e = screenUV.sub(.5); c.mulAssign(dot(e, e).mul(.5).oneMinus()); const o = srgb(film(c.mul(expo))).add(fract(sin(dot(screenCoordinate.xy.add(time.mul(61)), vec2(12.9898, 78.233))).mul(43758.5)).sub(.5).mul(.012)); return vec4(o, 1);
    })();
    return pipes[key] = { P, ctx };
  }
  let W = 0, H = 0, pr = 0, n = 0, on = { ao: true, ssr: true, aa: true }, last = '';
  return {
    R, S, cam, V, gpu, occ, refl, pre, CAR, U, uSsr, dim, set on(x) { on = { ...on, ...x }; }, get on() { return on; }, pixels: () => [cv.width, cv.height],
    /* from: a camera of the old three.js, the one that the old picture uses. s: metres driven, v: metres a second */
    frame(from, s, v, w, h, ratio, dt, brake, lamp) {
      if (w !== W || h !== H || ratio !== pr) { W = w; H = h; pr = ratio; R.setPixelRatio(pr); R.setSize(W, H, false); glass.setSize(Math.max(2, W * pr >> 1), Math.max(2, H * pr >> 1)); }
      cam.position.set(from.position.x, from.position.y, from.position.z); cam.quaternion.set(from.quaternion.x, from.quaternion.y, from.quaternion.z, from.quaternion.w); cam.fov = from.fov; cam.aspect = from.aspect; const q = from.view; cam.setViewOffset(q.fullWidth, q.fullHeight, q.offsetX, q.offsetY, q.width, q.height); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      s = (s % 600 + 600) % 600; U.s.value = s; G.position.x = -s; V.turn(s); copy.children.forEach((c, i) => { V.root.children[i].children.forEach((d, j) => { if (c.children[j]) c.children[j].rotation.z = d.rotation.z; }); }); V.lights(brake); U.tail.value = brake ? 2.1 : .5; time.value = (time.value + dt) % 10; n++; CAR.shift.value = on.aa ? n % 8 * .618034 % 1 : 0; shut.value = v > .3 ? .5 * Math.min(1 / 60, dt) / dt : 0; CAR.blob.value = on.ao ? CAR.keep ?? .8 : 1;
      U.mirror.value.set(1, 1, .5 / Math.tan(cam.fov * Math.PI / 360), H / W);
      glare.forEach(g => { const p = lamp, { s: k, e } = g.userData; g.position.set(p.x + .06, p.y, k * Math.abs(p.z)); const d = cam.position.clone().sub(g.position), l = d.length(), c = d.x / l; g.visible = c > .25; if (!g.visible) return; g.quaternion.copy(cam.quaternion); g.scale.setScalar(clampN(l * Math.tan(cam.fov * Math.PI / 360) * .34, .1, 1.1)); e.value = ((c - .25) / .75) ** 3 * 2.6; });
      const t = R.getRenderTarget(), bg = S.background; R.setRenderTarget(glass); R.setClearColor(0x000000, 0); R.clear(); R.render(S2, cam); R.setRenderTarget(t);
      const { P, ctx } = chain(on); if (beauty.contextNode !== ctx) beauty.contextNode = ctx; P.render();
    },
    dispose() { R.dispose(); }
  };
}
const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
