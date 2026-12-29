/* The scene around the vehicle: places, vehicle, cameras, flames, and the finished picture. Needs three.js.
   Everything is drawn relative to the vehicle: it stays at the origin pointing to +x, and the world slides past. s = metres past the listener. */
import * as Veh from './veh.js';
import { modelUrl } from '../io/models.js';
import { clamp } from '../util.js';
import { camera } from './camera.js';
import { rolling, steady, wander } from './lens.js';
import { flames } from './flame.js';
import { mix, smooth, wrap } from './math.js';
import { PLACES } from './places/index.js';
import { posts } from './post.js';
import { U, light } from './surface.js';
import { noiseTex, signTex, treeTex } from './textures.js';

const T = THREE;
/* cv = canvas */
export function create(cv, shots) {
  let R; try { R = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' }); } catch (e) { return null; } const gl = R.getContext(), g2 = R.capabilities.isWebGL2 && gl.getExtension('EXT_color_buffer_float'); if (!g2) { R.dispose(); return null; } gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_color_buffer_half_float');
  R.autoClear = false; R.outputEncoding = T.LinearEncoding; R.toneMapping = T.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.info.autoReset = true;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .06, 3000), post = posts(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), post.last), Q = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; Q.add(quad);
  U.nz.value = noiseTex(); U.tree.value = treeTex(); U.sign.value = signTex();
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 2.4, bottom: -2.4, near: 1, far: 18 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .02; S.add(sun);
  const shade = new T.Mesh(new T.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: .74, color: 0x000000 })); shade.receiveShadow = true; shade.position.y = .004; shade.renderOrder = 2; Object.assign(shade.material, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); S.add(shade);
  const built = {}, envs = {}, skies = {}, back = new T.Color(), pm = new T.PMREMGenerator(R); let here = null, V = null, sheet = null, mir = null, want = '', state = 'empty', W = 0, H = 0, ratio = 0, top = 1, slow = 0, dead = false, lit0 = 0;
  const fire = flames(S), eye = camera(cam, shots), { C } = eye, tmp = new T.Vector3(); let fresh = 1, time = 0, hand = 0; const now = new T.Matrix4(), inv = new T.Matrix4();
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; });
  const half = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }; let mine = null;
  /* what a picture of x by y pixels is made on: A the scene, g smaller ones for glow and blur; was: how the camera stood the time before */
  function targets(x, y, samples) {
    const A = new T.WebGLMultisampleRenderTarget(x, y, Object.assign({ depthBuffer: true, stencilBuffer: false }, half)); A.samples = samples; A.depthTexture = new T.DepthTexture(x, y, T.UnsignedIntType); const t = k => new T.WebGLRenderTarget(Math.max(2, x / k | 0), Math.max(2, y / k | 0), Object.assign({ depthBuffer: false }, half)); return { A, g: [t(4), t(4), t(16), t(16), t(4)], was: new T.Matrix4() };
  }
  function size(w, h, r) {
    if (w === W && h === H && r === ratio) return; if (w !== W || h !== H) fresh = 1; W = w; H = h; ratio = r; R.setPixelRatio(r); R.setSize(w, h, false); if (mine) { mine.A.depthTexture.dispose(); mine.A.dispose(); mine.g.forEach(t => t.dispose()); mine.glass?.dispose(); }
    const last = mine; mine = targets(Math.max(2, Math.floor(w * r)), Math.max(2, Math.floor(h * r)), r > 1.6 ? 2 : 4); if (last) mine.was.copy(last.was);      // the camera has not moved only because the picture has more or fewer pixels now
  }
  /* the vehicle upside down below the floor, by itself on a smaller picture (glass), which the floor of the place softens and shows */
  function mirror(on, cam) {
    const { A } = on, auto = R.shadowMap.autoUpdate; on.glass ||= new T.WebGLRenderTarget(A.width >> 1, A.height >> 1, Object.assign({ depthBuffer: true }, half));
    V.reflect(mir); const rest = S.children.filter(q => q.visible && !q.isLight); rest.forEach(q => { q.visible = false; }); mir.visible = true; R.shadowMap.autoUpdate = false; R.setRenderTarget(on.glass); R.setClearColor(0, 0); R.clear(); R.render(S, cam); mir.visible = false; rest.forEach(q => { q.visible = true; }); R.shadowMap.autoUpdate = auto;
    U.mirT.value = on.glass.texture; U.mirS.value.set(1 / A.width, 1 / A.height, .5 / Math.tan(cam.fov * Math.PI / 360), A.height / A.width);
  }
  const run = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(Q, qc); };

  /* place: build once, and take the reflections for the bodywork from it */
  function enter(p) {
    if (here === p) return; if (here) S.remove(built[here.id]); here = p; const G = built[p.id] ||= p.build(); S.add(G); light(p); back.setRGB(...p.back); fresh = 1;
    sun.visible = shade.visible = !!p.sun; if (p.sun) { sun.color.setRGB(...p.sun.body); sun.position.copy(U.uSun.value).multiplyScalar(9); }
    if (!envs[p.id]) { if (!p.sun) { const hid = V && V.root.visible; if (V) V.root.visible = false; if (mir) mir.visible = false; const s0 = U.uS.value, cp = G.position.clone(); G.position.y = -.9; U.mirS.value.z = 0; envs[p.id] = pm.fromScene(S, .02, .1, 400).texture; G.position.copy(cp); U.uS.value = s0; if (V) V.root.visible = hid; } else if (skies[p.id]) envs[p.id] = pm.fromEquirectangular(skies[p.id]).texture; } S.environment = envs[p.id];
  }

  /* vehicle */
  async function load(id, col) {
    if (want === id) return true; want = id; state = 'loading';
    try { for (const p of PLACES) if (p.sun && !skies[p.id]) skies[p.id] = await Veh.sky(p.sun.picture); const hd = await Veh.load(modelUrl(id)); if (want !== id) return true; if (V) { S.remove(V.root); if (mir) S.remove(mir); for (const m of Object.values(V.mats)) m.dispose(); } V = Veh.make(hd, col || hd.look || {}); S.add(V.root); dialT = 1; prep(); state = 'ready'; fresh = 1; if (here && here.sun && !envs[here.id]) { S.remove(built[here.id]); here = null; } return true; } catch (e) { console.warn('3D', id, e.message); if (want !== id) return true; state = 'none'; want = ''; return false; }
  }
  function prep() {
    const m = V.meta, bk = !!m.bike; mir = V.mirror(); mir.visible = false; S.add(mir); U.car.value.set(m.L / 2, 1, bk ? .22 : V.half); U.headP.value.copy(V.lamp || new T.Vector3(m.L / 2, .65, bk ? 0 : .6)); U.tailP.value.copy(V.rearLamp || new T.Vector3(-m.L / 2, .8, bk ? 0 : .6));
    fire.fit(m); V.move(0, lit0, 0);
  }

  /* lit headlamps dazzle a camera that looks into them */
  const gl2 = [0, 1].map(() => { const q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { e: { value: 0 } }, vertexShader: 'varying vec2 u; void main() { u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 u; uniform float e; void main() { float r = length(u), a = atan(u.y, u.x), g = max(0., 1. - r); g = g * g * (.10 + .10 / (.02 + r * r * 9.)) * (.8 + .2 * sin(a * 9. + 1.)) + .5 * exp(-r * r * 160.); gl_FragColor = vec4(vec3(1., .95, .86) * g * e, 0.); }', transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor })); q.renderOrder = 7; q.frustumCulled = false; q.visible = false; S.add(q); return q; });
  function glare(lit, k, cam) { const p = V.lamp; gl2.forEach((q, i) => { q.visible = false; if (!lit || !p || i && Math.abs(p.z) < .12) return; q.position.set(p.x + .06, p.y, i ? -p.z : p.z); tmp.copy(cam.position).sub(q.position); const ds = tmp.length(), c = tmp.x / ds; if (c < .25) return; const e = Math.pow((c - .25) / .75, 3); q.visible = true; q.quaternion.copy(cam.quaternion); q.scale.setScalar(clamp(ds * Math.tan(cam.fov * Math.PI / 360) * .34, .10, 1.1)); q.material.uniforms.e.value = e * (k ? 2.6 : .9); }); }

  /* light on the vehicle and on the place, for a view from outside or inside. dt: 0 leaves alone what moves by itself, such as lamps that fold out */
  function dress(o, inside, dt) {
    const m = V.meta, sunny = !!here.sun, E = Veh.env; U.uS.value = o.s; U.uV.value = o.v; U.uTime.value = time; E.roll.value = o.s % E.lampP.value; const lit = (!sunny || m.bike) && o.on ? 1 : 0; U.head.value = sunny ? 0 : lit * 1.15; U.tail.value = (lit ? .5 : 0) + (o.brk > .05 ? 1.6 : 0); E.cab.value = inside ? (sunny ? .45 : .8) : 0; E.trim.value = inside && m.panels ? (sunny ? .8 : 1.2) : 0; V.lights(lit, o.brk > .05 ? 1 : 0, o.on); if (dt) { V.move(dt, lit, o.v); lit0 = lit; }
    if (sunny) { const u = wrap(o.s - here.sun.bridge), b = here.sun.bridge === undefined ? 1 : 1 - smooth(-6.5, -4, u) * smooth(6.5, 4, u); sun.intensity = here.sun.strong * b; shade.material.opacity = .74 * b; }
    V.driver(inside); return lit;
  }
  /* the finished picture: the scene is drawn on the targets t, then come depth of field, glow, the streaks of what moves, hot air and film, onto `to` (null: the page).  C, cam: the camera. h: height in page pixels, of which F is the free part. first: nothing to streak from */
  function develop(on, to, C, cam, F, h, o, dt, first) {
    const { A, g, was } = on; if (here.mirror) mirror(on, cam); R.setRenderTarget(A); R.setClearColor(back, 0); R.clear(); R.render(S, cam);
    const m = V.meta, sunny = !!here.sun, inside = !!C.use.inside && !!m.eye, p = post, x = A.width, y = A.height; p.down.uniforms.a.value = A.texture; p.down.uniforms.px.value.set(1 / x, 1 / y); p.down.uniforms.cut.value = 1.5; run(p.down, g[0]); const bl = (f, a, b, r) => { p.blur.uniforms.a.value = f.texture; p.blur.uniforms.d.value.set(r / f.width, 0); run(p.blur, a); p.blur.uniforms.a.value = a.texture; p.blur.uniforms.d.value.set(0, r / a.height); run(p.blur, b); }; p.last.uniforms.foc.value.set(C.soft * F.h * y / h, C.blur * F.h * y / h, C.clear, C.fade); if (C.blur) { const e = p.rest.uniforms; e.a.value = A.texture; e.z.value = A.depthTexture; e.px.value.set(1 / x, 1 / y); e.foc.value.copy(p.last.uniforms.foc.value); e.inv.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert(); run(p.rest, g[4]); bl(g[4], g[1], g[4], .6); } bl(g[0], g[1], g[0], 1); p.down.uniforms.a.value = g[0].texture; p.down.uniforms.px.value.set(1.5 / g[0].width, 1.5 / g[0].height); p.down.uniforms.cut.value = 0; run(p.down, g[2]); bl(g[2], g[3], g[2], 1.1);
    now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); inv.copy(now).invert(); const n = p.last.uniforms, sh = .5 * Math.min(1 / 60, dt) / dt; n.a.value = A.texture; n.z.value = A.depthTexture; n.g1.value = g[0].texture; n.far.value = g[4].texture; n.g2.value = g[2].texture; n.now.value.copy(now); n.inv.value.copy(inv); if (first) was.copy(now);
    /* only the time the shutter is open counts: half of a sixtieth */
    for (let i = 0; i < 16; i++) n.was.value.elements[i] = mix(now.elements[i], was.elements[i], sh); n.dx.value = first ? 0 : o.v * dt * sh; n.turn.value = o.v / (m.R[0] || .33) / 120; n.wheel.value.set(m.ax[0], m.R[0], m.ax[1], m.R[1]); n.wz.value.set(m.bike ? 0 : V.half * .62, m.bike ? .11 : V.half * 1.02, 0); n.px.value.set(1 / x, 1 / y); n.time.value = time % 10; n.expo.value = here.exposure; n.taps.value = top < .75 ? 7 : 11; n.maxB.value = Math.min(x, y) * .22; n.vig.value = C.use.edge;
    { const fy = F.h / h / 2 / Math.tan(cam.fov * Math.PI / 360); n.nz.value = U.nz.value; n.haz.value.set(!sunny || o.calm ? 0 : Math.min(.020, 1.5e-3 * fy) * rolling(o.v), 26 / fy, cam.position.y, cam.position.length()); C.hot += ((o.on ? .35 + .65 * o.thr * Math.min(1, o.rpm / (o.max || 8000)) : 0) - C.hot) * (1 - Math.exp(-dt / (o.on ? .8 : 5)));
      /* the plume: rises at a standstill, is drawn out behind when moving. For a camera right beside the pipe there is none: so large, it would fray the edges of the vehicle */
      n.heat.value = 0; const l = fire.list; if (C.hot > .05 && l.length && !inside && !o.calm) { const f0 = l[0], f1 = l[l.length - 1], lm = .6 + Math.min(.5, o.v * .02), up = .3 / (1 + o.v * .25); let ok = 1, ds = 0; [f0, f1].forEach((f, i) => { const q = tmp.copy(f.p); ds = q.distanceTo(cam.position); q.project(cam); if (q.z > 1) ok = 0; const x0 = q.x * .5 + .5, y0 = q.y * .5 + .5; q.copy(f.p).addScaledVector(f.dir, lm); q.y += up; q.project(cam); if (q.z > 1) ok = 0; n.pl.value[i].set(x0, y0, q.x * .5 + .5, q.y * .5 + .5); }); if (ok) { n.pr.value.set(.04 / ds * fy, .15 / ds * fy, ds); n.heat.value = (.006 + .016 * C.hot) / ds * fy * smooth(1.6, 3.4, ds); } } }
    run(p.last, to); was.copy(now);
  }
  /* o = { s, v, thr, brk, gear, rpm, boost (bar), seat (which shot), set (its settings, by name), place, bangs, on } ; F = the free part of the picture, see camera.js */
  function frame(o, dt, w, h, F) {
    if (dead || !V) return false; const t0 = performance.now(), dpr = Math.min(devicePixelRatio || 1, 2); steady(o.calm); size(w, h, clamp(dpr * top * lim, .5, 2)); if (eye.pick(o.seat)) fresh = 1; enter(PLACES.find(p => p.id === o.place) || PLACES[0]); const m = V.meta, inside = !!C.use.inside && !!m.eye; dt = clamp(dt, .001, .1); if (o.on || o.v > .001 || C.hot > .05) time += dt; hand += dt;      // with the engine off and nothing moving the scene stands still; only the hand that holds the camera goes on
    if (Math.abs(o.s - (frame.s === undefined ? o.s : frame.s)) > 20) fresh = 1; frame.s = o.s;
    /* body: squats and dives a little, trembles with the road */
    const ax = clamp((o.v - C.lv) / dt, -14, 14); C.lv = o.v; C.ax += ((fresh ? 0 : ax) - C.ax) * (1 - Math.exp(-dt / .12)); const aim0 = clamp(C.ax * .0022, -.022, .016); C.pv += ((aim0 - C.pit) * 130 - C.pv * 13) * dt; C.pit += C.pv * dt; if (fresh) { C.pit = C.pv = 0; } V.body.rotation.z = C.pit + wander(time * 11, 4) * Math.min(1, o.v / 50) * .0012; V.body.position.y = wander(time * 9, 6) * Math.min(1, o.v / 50) * .003; V.turn(o.s);
    const lit = dress(o, inside, dt);
    if (V.dials && (dialT += dt) > .045) { dialT = 0; V.dials(o); } if (V.clocks) V.clocks(o, dt); eye.aim(o, dt, F, { V, here, time: hand, fresh, W, H }); if (o.bangs) fire.bang(o.bangs); fire.burn(dt, o.v, cam); glare(lit, !here.sun, cam);
    develop(mine, null, eye.C, cam, F, h, o, dt, fresh); fresh = 0;
    /* keep up on slower devices: fewer pixels rather than fewer frames */
    if (frame.last) { const q = t0 - frame.last; if (q < 200) slow += ((q > 24 ? 1 : q < 18.5 ? -.35 : 0) - slow * .02); if (slow > 14 && top > .4) { top = Math.max(.4, top * .82); slow = 0; } else if (slow < -60 && top < 1 && !frame.capped) { top = Math.min(1, top * 1.12); slow = 0; if (++tries > 2) frame.capped = true; } } frame.last = t0; return true;
  }
  /* a still of w by h pixels: the vehicle parked in a place, by one of the shots with its default settings, for the buttons that offer them. The picture in use does not notice.  Returns the pixels, the lowest row first, or nothing when it cannot be done now */
  const cam2 = new T.PerspectiveCamera(40, 1, .06, 3000), eye2 = camera(cam2, shots);
  function snap(shot, place, w, h) {
    if (dead || state !== 'ready' || !V || !here) return null; if (!sheet || sheet.w !== w || sheet.h !== h) sheet = { w, h, t: targets(w, h, 4), out: new T.WebGLRenderTarget(w, h, { depthBuffer: false }), bits: new Uint8Array(w * h * 4) };
    const was = here, cut = fresh, o = { s: 0, v: 0, thr: 0, brk: 0, on: true, calm: true, set: {} }, F = { x: w * .02, y: h * .04, w: w * .96, h: h * .92 }, B = V.body, tilt = B.rotation.z, up = B.position.y; enter(PLACES.find(p => p.id === place) || was); B.rotation.z = B.position.y = 0; V.turn(0);
    steady(true); eye2.pick(shot); const lit = dress(o, !!eye2.C.use.inside && !!V.meta.eye, 0); eye2.aim(o, 1 / 60, F, { V, here, time: 0, fresh: 1, W: w, H: h }); glare(lit, !here.sun, cam2); develop(sheet.t, sheet.out, eye2.C, cam2, F, h, o, 1 / 60, 1);
    R.readRenderTargetPixels(sheet.out, 0, 0, w, h, sheet.bits); R.setRenderTarget(null); B.rotation.z = tilt; B.position.y = up; enter(was); fresh = cut; frame.last = 0; return sheet.bits;      // frame.last: the time this took says nothing about how fast the device is
  }
  let tries = 0, dialT = 1, lim = 1;
  return { load, frame, snap, grab: eye.grab, turn: eye.turn, zoom: eye.zoom, home: eye.home, ear: eye.ear, state: () => dead ? 'none' : state, wants: () => want, cap(x) { lim = x; }, ready: () => !dead && state === 'ready', debug: () => ({ V, S, cam, C, U, get A() { return mine && mine.A; }, R, flames: fire.list, top, info: R.info.render }), pause() { frame.last = 0; fresh = 1; }, bang: fire.bang, fix(x) { top = x; frame.capped = true; } };
}
