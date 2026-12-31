/* The scene around the vehicle: places, vehicle, cameras, flames, and the finished picture.
   Everything is drawn relative to the vehicle: it stays at the origin pointing to +x, and the world slides past. s = metres past the listener. */
import * as T from '../../three.js';
import { Fn, atan, exp, length, max, mix as blend, output, pmremTexture, positionGeometry, positionWorld, sin, varying, vec3, vec4 } from '../../three.js';
import * as Veh from './veh.js';
import { lines } from '../io/lines.js';
import { modelUrl } from '../io/models.js';
import { clamp } from '../util.js';
import { ahead } from './ahead.js';
import { TIME, arrival } from './arrive.js';
import { camera } from './camera.js';
import { chassis } from './chassis.js';
import { rolling, steady, wander } from './lens.js';
import { flames } from './flame.js';
import { RING, far, mix, smooth } from './math.js';
import { own, shared } from './nodes.js';
import { PLACES } from './places/index.js';
import { posts } from './post.js';
import { rain } from './rain.js';
import { S as SEEN, screen } from './screen.js';
import { shades } from './shade.js';
import { U, light, under as shaded } from './surface.js';
import { noiseTex, signTex, treeTex } from './textures.js';
import { turnover } from './turnover.js';

/* what is beyond everything: the end of a tunnel */
const back = shared(new T.Color()), end = (() => { const m = new T.NodeMaterial(); Object.assign(m, { depthTest: false, depthWrite: false, side: T.DoubleSide }); m.userData.surface = null; m.vertexNode = vec4(positionGeometry.xy, 1, 1); m.fragmentNode = vec4(back, 0); return m; })();
/* lit headlamps dazzle a camera that looks into them */
const dazzle = (() => { const m = new T.NodeMaterial(), e = own(0, ({ object }) => object.userData.strong), u = varying(positionGeometry.xy); Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }); m.userData.surface = null; m.fragmentNode = Fn(() => { const r = length(u).toVar(), g = max(0, r.oneMinus()).toVar(); return vec4(vec3(1, .95, .86).mul(g.mul(g).mul(r.mul(r).mul(9).add(.02).reciprocal().mul(.10).add(.10)).mul(sin(atan(u.y, u.x).mul(9).add(1)).mul(.2).add(.8)).add(exp(r.mul(r).mul(-160)).mul(.5))).mul(e), 0); })(); return m; })();
/* what was read back from a picture, the top row first: WebGL begins at the bottom */
function pixels(b, w, h, gpu) { const row = w * 4, d = new Uint8ClampedArray(row * h); for (let y = 0; y < h; y++) d.set(b.subarray(y * row, (y + 1) * row), (gpu ? y : h - 1 - y) * row); return d; }
/* cv = canvas. o.webgl: draw with WebGL 2 even where there is WebGPU, for tests */
export async function create(cv, shots, o = {}) {
  let R; try { R = new T.WebGPURenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'high-performance', forceWebGL: !!o.webgl }); await R.init(); } catch (e) { return null; } const gpu = R.backend.isWebGPUBackend === true; if (!gpu && !R.getContext().getExtension('EXT_color_buffer_float')) { R.dispose(); return null; }
  R.autoClear = false; R.outputColorSpace = T.LinearSRGBColorSpace; R.toneMapping = T.NoToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .06, 3000), post = posts(gpu), way = arrival(gpu), over = turnover(gpu), seen = screen(R), early = ahead(R), cast = shades(R);
  U.nz.value = noiseTex(); U.tree.value = treeTex(); U.sign.value = signTex();
  const sun = new T.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 2.4, bottom: -2.4, near: 1, far: 18 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .02; S.add(sun);
  /* where the sun does not come, the ground keeps the light of the sky, less what the vehicle hides of that: so the shadow has the colour of the sky, and is black under the vehicle.  It has to be a node of the material: three.js only looks after what has one in every picture, otherwise the pictures of the last vehicle would stay in it */
  const shade = new T.Mesh(new T.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), new T.ShadowNodeMaterial({ opacity: 1, color: 0x000000 })); shade.receiveShadow = true; shade.position.y = .004; shade.renderOrder = 2; Object.assign(shade.material, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); shade.material.userData.surface = null; S.add(shade);
  { const sky = U.skyC.mul(shaded(vec3(positionWorld.x, 0, positionWorld.z)).x), left = sky.div(sky.add(U.sunC.mul(max(U.uSun.y, .01)))); shade.material.outputNode = vec4(blend(vec3(1), left, output.a.mul(U.blob)), 0); }
  { const q = new T.Mesh(new T.PlaneGeometry(2, 2), end); q.frustumCulled = false; q.renderOrder = -9; S.add(q); }
  const built = {}, envs = new Map(), pm = new T.PMREMGenerator(R), wetness = rain(), under = new T.PerspectiveCamera(); Object.assign(under, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, coordinateSystem: R.coordinateSystem }); let here = null, air = null, V = null, next = null, sheet = null, mir = null, want = '', state = 'empty', W = 0, H = 0, ratio = 0, top = 1, slow = 0, dead = false, lit0 = 0;
  const fire = flames(S), springs = chassis(), eye = camera(cam, shots), { C } = eye, tmp = new T.Vector3(); let fresh = 1, time = 0, hand = 0; const now = new T.Matrix4(), inv = new T.Matrix4();
  R.onDeviceLost = () => { dead = true; };
  const half = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; let mine = null;
  /* what a picture of x by y pixels is made on: A the scene, g smaller ones for glow and blur; was: how the camera stood the time before */
  function targets(x, y) {
    const A = new T.RenderTarget(x, y, { ...half, depthBuffer: true }); A.depthTexture = new T.DepthTexture(x, y); const t = k => new T.RenderTarget(Math.max(2, x / k | 0), Math.max(2, y / k | 0), { ...half, depthBuffer: false }); return { A, g: [t(4), t(4), t(16), t(16), t(4)], was: new T.Matrix4() };
  }
  function size(w, h, r) {
    if (w === W && h === H && r === ratio) return; fresh = 1; if (entry && (w !== W || h !== H)) entry.fit = false; W = w; H = h; ratio = r; R.setPixelRatio(r); R.setSize(w, h, false); if (mine) { mine.A.depthTexture.dispose(); mine.A.dispose(); mine.g.forEach(t => t.dispose()); mine.glass?.dispose(); mine.pool?.depthTexture.dispose(); mine.pool?.dispose(); mine.rain?.dispose(); mine.last?.dispose(); U.mirT.value = blank; U.mirZ.value = blankZ; }
    const x = Math.max(2, Math.floor(w * r)), y = Math.max(2, Math.floor(h * r)); mine = targets(x, y); seen.size(x, y);
  }
  /* the vehicle upside down below the floor, by itself on a smaller picture (glass), which the floor of the place softens and shows */
  function mirror(on, cam) {
    const { A } = on; on.glass ||= new T.RenderTarget(A.width >> 1, A.height >> 1, { ...half, depthBuffer: true });
    V.reflect(mir); const rest = S.children.filter(q => q.visible && !q.isLight); rest.forEach(q => { q.visible = false; }); mir.visible = !gone && V.root.visible; R.setRenderTarget(on.glass); R.setClearColor(0, 0); R.clear(); R.render(S, cam); mir.visible = false; rest.forEach(q => { q.visible = true; });
    U.mirT.value = on.glass.texture; U.mirS.value.set(1 / A.width, 1 / A.height, .5 / Math.tan(cam.fov * Math.PI / 360), A.height / A.width);
  }
  /* The same for a wet road, which mirrors all there is: the scene taken by a camera as far below the road as the true one stands above it, looking up. It has a target of its own (pool): unlike the floor's (glass) it needs the depth. Its picture is upside down (surface.js, soaked). Lamps are left out, they are worked out there */
  const flip = new T.Matrix4().makeScale(1, -1, 1), blank = U.mirT.value, blankZ = U.mirZ.value;
  function below(on, cam) {
    const { A } = on; if (!on.pool) { on.pool = new T.RenderTarget(A.width >> 1, A.height >> 1, { ...half, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: true }); on.pool.depthTexture = new T.DepthTexture(on.pool.width, on.pool.height); }
    under.matrixWorld.multiplyMatrices(flip, cam.matrixWorld).multiply(flip); under.matrixWorldInverse.copy(under.matrixWorld).invert(); under.projectionMatrix.copy(cam.projectionMatrix); under.projectionMatrix.elements[9] *= -1; under.projectionMatrixInverse.copy(under.projectionMatrix).invert(); under.near = cam.near; under.far = cam.far;
    const off = [shade, ...gl2, ...lampsOf(built[here.id])].filter(q => q.visible); off.forEach(q => { q.visible = false; }); U.mirT.value = blank; U.mirZ.value = blankZ; U.mirS.value.z = 0; sun.shadow.autoUpdate = false; R.setRenderTarget(on.pool); R.setClearColor(0, 0); R.clear(); R.render(S, under); sun.shadow.autoUpdate = true; off.forEach(q => { q.visible = true; });
    U.mirT.value = on.pool.texture; U.mirZ.value = on.pool.depthTexture; U.mirN.value.set(cam.near, cam.far); U.mirS.value.set(1 / A.width, 1 / A.height, .5 / Math.tan(cam.fov * Math.PI / 360) * reach(cam), A.height / A.width);
  }
  /* the angle of the lens is that of the free part of the picture; how much of it the whole canvas is */
  const reach = cam => cam.view?.enabled ? cam.view.fullHeight / cam.view.height : 1, lampsOf = G => G.userData.lamps ||= G.children.filter(q => q.userData.lamp);
  const run = (q, to) => { R.setRenderTarget(to); q.render(R); };

  /* place: build once. set: its settings, by name; air: the light that follows from them. For every light the reflections for the bodywork are taken from the place itself, seen from where the vehicle stands and without it (around); the last few are kept. bare: without them, only to see what they need */
  const lightOf = (p, set) => p.light ? p.light(set) : p;
  function enter(p, set, bare) {
    const l = lightOf(p, set); if (here === p && air === l && !bare) return; if (here && here !== p) S.remove(built[here.id]); here = p; air = l; light(l); const G = built[p.id] ||= p.build(); if (G.parent !== S) S.add(G); back.value.setRGB(...l.back); fresh = 1;
    sun.visible = shade.visible = !!l.sun; if (l.sun) { sun.color.setRGB(...l.sun.body); sun.position.copy(U.uSun.value).multiplyScalar(9); }
    if (bare) { air = null; return; }
    if (!envs.has(l)) { envs.set(l, around(l, G)); if (envs.size > 12) { const [old, t] = envs.entries().next().value; envs.delete(old); t.dispose(); } }
    const E = envs.get(l); envs.delete(l); envs.set(l, E); if (S.environmentNode) S.environmentNode.value = E.texture; else S.environmentNode = pmremTexture(E.texture);
  }
  function around(l, G) {
    const off = [...S.children.filter(q => q !== G && q.material !== end), ...l.street || l.sun ? lampsOf(G) : []].filter(q => q.visible), keep = [U.mirS.value.z, U.uS.value, U.head.value, U.tail.value, U.blob.value]; off.forEach(q => { q.visible = false; }); U.mirS.value.z = U.uS.value = U.head.value = U.tail.value = U.blob.value = 0;
    try { return pm.fromScene(S, .02, .1, 3000, { position: new T.Vector3(.31, .9, .013) }); /* not at 0: the surfaces are cut there (extrude), and corners exactly beside the camera spoil the picture on some chips */ } finally { off.forEach(q => { q.visible = true; }); [U.mirS.value.z, U.uS.value, U.head.value, U.tail.value, U.blob.value] = keep; }
  }

  /* vehicle */
  /* V is the one in the picture; next has been read and gets ready behind it, see frame() */
  async function load(id, col, url = modelUrl(id)) {
    if (want === id) return true; want = id; leave(id); if (next) next.free(); next = null; if (V && V.id === id) { state = 'ready'; return true; } if (spares.has(id)) { next = spares.get(id); spares.delete(id); state = 'ready'; return true; } state = 'loading'; read = { done: 0, all: 0 };
    try { const hd = await Veh.load(url, (done, all) => { if (want === id) read = { done, all }; }); if (want !== id) return true; next = Object.assign(Veh.make(hd, col || hd.look || {}), { id, known: new Set() }); if (frame.fixed) change(); state = 'ready'; return true; } catch (e) { console.warn('3D', id, e.message); if (want !== id) return true; state = 'none'; want = ''; finish(); return false; }
  }
  /* Behind the start screen: a vehicle that may be the one to go in with is read and made ready for that view (o: { place, air, seat }), so that load() has it at once. keep: another one that is to stay at hand; the rest is let go, without an id all of them. Resolves to whether it is ready; without an id, when nothing is being made ready any more */
  const spares = new Map(); let asked = 0; async function spare(id, o, keep) {
    const mine = ++asked;
    for (const [k, v] of spares) if (k !== id && k !== keep) { spares.delete(k); if (job && job.v === v) { job.off = true; job = null; } v.free(); } if (!id) return void await row; if (dead || V && V.id === id || spares.has(id)) return true; const hd = await Veh.load(modelUrl(id)); if (dead || mine !== asked) return false;
    const v = Object.assign(Veh.make(hd, hd.look || {}), { id, known: new Set() }), p = placeOf(o.place), k = needs(p, o.air, o.seat); spares.set(id, v); await inTurn(() => spares.get(id) === v && prepare({ v, p, set: o.air, seat: o.seat, k })); return v.known.has(k);
  }
  function bring(v) {
    if (V) S.remove(V.root, mir); V = v; dialT = 1; if (!V) return; const m = V.meta, bk = !!m.bike, first = !V.twin; mir = V.twin ||= V.mirror(); mir.visible = false; S.add(V.root, mir); U.car.value.set(m.L / 2, 1, bk ? .22 : V.half); U.headP.value.copy(V.lamp || new T.Vector3(m.L / 2, .65, bk ? 0 : .6)); U.tailP.value.copy(V.rearLamp || new T.Vector3(-m.L / 2, .8, bk ? 0 : .6)); cast.fit(V);
    fire.fit(m); if (first) V.move(0, lit0, 0);
  }
  function change() { const old = V; bring(next); next = null; fresh = 1; if (old) old.free(); lines(V.id).catch(() => { }); }      // its lines are at hand for when it goes

  const lampAt = new T.Vector3(), gl2 = [0, 1].map(() => { const q = new T.Mesh(new T.PlaneGeometry(2, 2), dazzle); q.userData.strong = 0; q.renderOrder = 7; q.frustumCulled = false; q.visible = false; S.add(q); return q; });
  function glare(lit, k, cam) { const p = V.lamp && V.at(V.lamp, lampAt); gl2.forEach((q, i) => { q.visible = false; if (!lit || gone || !p || i && Math.abs(p.z) < .12) return; q.position.set(p.x + .06, p.y, i ? -p.z : p.z); tmp.copy(cam.position).sub(q.position); const ds = tmp.length(), c = tmp.x / ds; if (c < .25) return; const e = Math.pow((c - .25) / .75, 3); q.visible = true; q.quaternion.copy(cam.quaternion); q.scale.setScalar(clamp(ds * Math.tan(cam.fov * Math.PI / 360) * .34, .10, 1.1)); q.userData.strong = e * (k ? 2.6 : .9); }); }

  /* light on the vehicle and on the place, for a view from outside or inside. dt: 0 leaves alone what moves by itself, such as lamps that fold out */
  function dress(o, inside, dt) {
    const m = V.meta, E = Veh.env, L = air.lamps, lit = (air.dark || air.wet || m.bike) && o.on ? 1 : 0, at = o.x ?? o.s; U.uS.value = at; U.uV.value = o.v; U.uTime.value = time; E.roll.value = (o.s - E.lampX.value + E.lampP.value * 1.5) % E.lampP.value; U.head.value = lit * (air.beam || 0); U.tail.value = (lit ? .5 : 0) + (o.brk > .05 ? 1.6 : 0); { const [cab, trim] = air.cabin; E.cab.value = inside ? cab : 0; E.trim.value = inside && m.panels ? trim : 0; } E.roof.value = inside && !m.bike ? 0 : 1; V.lights(lit, o.brk > .05 ? 1 : 0, o.on); if (dt) { V.move(dt, lit, o.v); lit0 = lit; }
    if (air.sun) {
      const ways = (air.sun.bridge || []).map(x => far(at - x)), u = ways.length ? ways.reduce((a, b) => Math.abs(b) < Math.abs(a) ? b : a) : 1e5, b = 1 - smooth(-6.5, -4, u) * smooth(6.5, 4, u); U.brX.value = at - u; let bright = air.sun.strong, deep = air.sun.shade;      // on the ground the lamps have shadows of their own (shade.js); this one is for the vehicle
      /* street lamps: the one that is nearest throws the shadow, by as much as it is brighter than the next one, so that nothing jumps halfway between the two */
      if (L && L.street) { const g = L.every, x = ((L.first - o.s) % g + g * 1.5) % g - g / 2, z = L.middle + L.side, e = x => L.street * L.high ** 2 / (x * x + L.high ** 2 + z * z) ** 2, a = e(x), c = e(g - Math.abs(x)); if (a - c > bright) { bright = a - c; deep = 0; sun.color.setRGB(...L.color); sun.position.set(x, L.high, z).setLength(9); } else { sun.color.setRGB(...air.sun.body); sun.position.copy(U.uSun.value).multiplyScalar(9); } }
      sun.intensity = Math.max(1e-6, bright * b * Math.PI); shade.material.opacity = deep * b; shade.visible = V.root.visible && (deep * b > 0 || !!o.all);      // all: while things are made ready it has to be there, or the shadow map would not be gone through
    }
    if (gone) U.head.value = U.tail.value = 0; V.driver(inside); return lit;
  }
  /* the finished picture: the scene is drawn on the targets t, then come depth of field, glow, the streaks of what moves, hot air and film, onto `to` (null: the page).  C, cam: the camera. h: height in page pixels, of which F is the free part. first: nothing to streak from.
     Only the picture in use (mine) gets what takes several pictures: see screen.js */
  function develop(on, to, C, cam, F, h, o, dt, first) {
    const { A, g, was } = on, live = on === mine; now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); inv.copy(now).invert(); if (first) was.copy(now); if (here.mirror) mirror(on, cam); else if (air.wet) below(on, cam);
    SEEN.now.value.copy(now); SEEN.was.value.copy(was); SEEN.dx.value = first ? 0 : far((o.x ?? o.s) - lastS); lastS = o.x ?? o.s; const extra = { ao: less < 2 && lim > .7, ssr: less < 1 && lim > .7 }; const there = V.root.visible && !gone; U.blob.value = there ? 1 : 0; cast.cast(!!air.lamps && there, live && [V.id, o.s, here.id, U.street.value].join()); if (live) seen.before(S, cam, !!first, extra, [o.s, U.head.value, U.tail.value, Veh.env.flash.value, U.blob.value].join(), C.use.inside && o.rpm);
    R.setRenderTarget(A); R.setClearColor(0, 0); R.clear(); R.render(S, cam); const done = live ? seen.after(A, cam) : A.texture; if (live) V.moved();
    const m = V.meta, inside = !!C.use.inside && !!m.eye, p = post, x = A.width, y = A.height, bl = (f, a, b, r) => { const { v } = p.blur; v.a.value = f.texture; v.d.value.set(r / f.width, 0); run(p.blur, a); v.a.value = a.texture; v.d.value.set(0, r / a.height); run(p.blur, b); }, n = p.last.v, { blur: streak, focus } = opts, foc = n.foc.value.set(focus ? C.soft * F.h * y / h : 0, focus ? C.blur * F.h * y / h : 0, C.clear, C.fade);
    { const { v } = p.down; v.a.value = done; v.px.value.set(1 / x, 1 / y); v.cut.value = 1.5; run(p.down, g[0]); } if (C.blur) { const { v } = p.rest; v.a.value = done; v.z.value = A.depthTexture; v.px.value.set(1 / x, 1 / y); v.foc.value.copy(foc); v.inv.value.copy(inv); run(p.rest, g[4]); bl(g[4], g[1], g[4], .6); }
    bl(g[0], g[1], g[0], 1); { const { v } = p.down; v.a.value = g[0].texture; v.px.value.set(1.5 / g[0].width, 1.5 / g[0].height); v.cut.value = 0; run(p.down, g[2]); } bl(g[2], g[3], g[2], 1.1);
    const sh = streak ? .5 * Math.min(1 / 60, dt) / dt : 0; n.a.value = done; n.z.value = A.depthTexture; n.g1.value = g[0].texture; n.far.value = g[4].texture; n.g2.value = g[2].texture; n.now.value.copy(now); n.inv.value.copy(inv);
    /* only the time the shutter is open counts: half of a sixtieth */
    for (let i = 0; i < 16; i++) n.was.value.elements[i] = mix(now.elements[i], was.elements[i], sh); n.dx.value = first ? 0 : o.v * dt * sh; n.turn.value = streak ? o.v / (m.R[0] || .33) / 120 : 0; n.wheel.value.set(m.ax[0], m.R[0], m.ax[1], m.R[1]); n.wz.value.set(m.bike ? 0 : V.half * .62, m.bike ? .11 : V.half * 1.02, 0); n.px.value.set(1 / x, 1 / y); n.time.value = time % 10; n.expo.value = air.exposure; n.taps.value = top < .75 ? 7 : 11; n.maxB.value = Math.min(x, y) * .22; n.vig.value = C.use.edge;
    { const fy = F.h / h / 2 / Math.tan(cam.fov * Math.PI / 360); n.haz.value.set(!air.hot || o.calm ? 0 : Math.min(.020, 1.5e-3 * fy) * rolling(o.v), 26 / fy, cam.position.y, cam.position.length()); C.hot += ((o.on ? .35 + .65 * o.thr * Math.min(1, o.rpm / (o.max || 8000)) : 0) - C.hot) * (1 - Math.exp(-dt / (o.on ? .8 : 5)));
      /* the plume: rises at a standstill, is drawn out behind when moving. For a camera right beside the pipe there is none: so large, it would fray the edges of the vehicle */
      n.heat.value = 0; const l = fire.list; if (C.hot > .05 && l.length && !inside && !o.calm) { const f0 = l[0], f1 = l[l.length - 1], lm = .6 + Math.min(.5, o.v * .02), up = .3 / (1 + o.v * .25); let ok = 1, ds = 0; [f0, f1].forEach((f, i) => { const q = tmp.copy(f.p); ds = q.distanceTo(cam.position); q.project(cam); if (q.z > 1) ok = 0; const x0 = q.x * .5 + .5, y0 = q.y * .5 + .5; q.copy(f.p).addScaledVector(f.dir, lm); q.y += up; q.project(cam); if (q.z > 1) ok = 0; n.pl.array[i].set(x0, y0, q.x * .5 + .5, q.y * .5 + .5); }); if (ok) { n.pr.value.set(.04 / ds * fy, .15 / ds * fy, ds); n.heat.value = (.006 + .016 * C.hot) / ds * fy * smooth(1.6, 3.4, ds); } } }
    /* rain goes on falling while the vehicle stands, but not when the device is set to less motion */
    n.wet.value = air.wet && (!o.calm || o.still) ? 1 : 0; if (n.wet.value) { on.rain ||= new T.RenderTarget(x, y, { ...half, depthBuffer: false }); wetness.draw(R, on.rain, A, cam, V, o, o.still ? 3 : hand, C.use.rig === 'road'); n.rain.value = on.rain.texture; }
    run(p.last, to); was.copy(now);
  }
  /* ---------- from one picture to the next (turnover.js) ----------
     tr: what is under way. kind: what changes. step, for another vehicle: hold (the old one is drawn once more, to be kept), out (the beam takes it away), fly (only lines), in (the beam puts the new one there). For another place or light: near (the camera first goes where it has room in the new place too), hold, in.
     was: what was shown before (for place and light). x: 0 to 1, how far the step is. pose: the place by which the camera stands, meanwhile.  gone: the vehicle is not in the picture
     With the device set to less motion, behind the start screen and in tests there is none of this */
  const OUT = .32, FLY = .62, COME = .72, IN = .34, LONG = { place: 1.35, time: 1.5, rain: 1.6, clear: 1.5, dip: .5 }, GLIDE = .6, DIM = .42; let tr = null, gone = false, mild = true;
  const tight = p => p.camera.far || 1e3;
  function wiresFor(q, id) { q.to = id; q.lines = null; lines(id).then(D => { if (tr === q && q.to === id) over.come(q.lines = D); }, () => { if (q.to === id) q.lines = 0; }); }
  /* another vehicle has been asked for: the old one goes at once, whatever the new one still needs */
  function leave(id) {
    if (tr && tr.kind !== 'car' || tr?.step === 'in') finish(); if (tr) { if (tr.step === 'fly') { if (tr.b) over.out(tr.lines); tr.a = tr.b ? 0 : tr.a; tr.b = undefined; } return wiresFor(tr, id); }
    if (!V || !shown || entry || mild || full || frame.fixed || V.id === id || C.use.inside && V.meta.eye) return; const q = tr = { kind: 'car', step: 'hold', x: 0, box: V.box, half: V.half }; wiresFor(q, id); lines(V.id).then(D => { if (tr === q && !q.a) over.out(D); }, () => { });
  }
  /* another place or light, or another vehicle seen from the driver's seat: when all of it is ready */
  function begin(o, p) {
    mild = !!o.calm; if (!shown || !V || entry || mild || frame.fixed || shown.seat !== o.seat) return false; const old = placeOf(shown.place), a = lightOf(old, shown.air), b = lightOf(p, o.air), same = old === p && a === b; if (next ? !C.use.inside : same) return false;
    const kind = next ? 'dip' : old !== p ? 'place' : !!a.wet !== !!b.wet ? b.wet ? 'rain' : 'clear' : 'time'; tr = { kind, was: shown, x: 0, step: 'hold', pose: tight(p) < tight(old) ? p : old }; shown = { place: o.place, air: o.air, seat: o.seat, set: o.set }; if (old !== p && tight(p) < tight(old)) { tr.step = 'near'; eye.leap(GLIDE); } return true;
  }
  /* what is drawn meanwhile: the view stays as it is */
  function underWay(o) {
    const q = tr, { was } = q, now = was && q.step !== 'in' ? was : shown; if (q.kind === 'car') { const v = next || V, p = placeOf(shown.place), k = needs(p, shown.air, shown.seat); if (!v.known.has(k)) { if (!job || job.v !== v || job.k !== k) prepare({ v, p, set: shown.air, seat: shown.seat, k }); if (job) job.main = true; } q.ready = !next && V.id === q.to && V.known.has(k); }
    gone = q.kind === 'car' && (q.step === 'out' || q.step === 'fly'); return { ...o, ...now, set: o.seat === shown.seat ? o.set : shown.set };
  }
  function finish() { if (!tr) return; const q = tr; tr = null; gone = false; for (const t of q.sheets || []) { t.pic.dispose(); t.spot.dispose(); } if (q.aux) { q.aux.A.depthTexture.dispose(); q.aux.A.dispose(); q.aux.g.forEach(t => t.dispose()); q.aux.glass?.dispose(); q.aux.pool?.depthTexture.dispose(); q.aux.pool?.dispose(); q.aux.rain?.dispose(); U.mirT.value = blank; U.mirZ.value = blankZ; } if (q.pose && q.pose !== placeOf(shown.place)) eye.leap(GLIDE); fresh = 1; }
  /* The picture before is kept as it was while nothing moves. When the vehicle drives or the camera is turned it has to go on as well, and is drawn a second time, smaller */
  function between(o, F, h, dt, inside) {
    const q = tr, car = q.kind === 'car', s0 = lastS, sheets = q.sheets ||= over.sheets(mine.A.width, mine.A.height), [b, a] = sheets, keep = q.step === 'hold', d = Math.min(dt, 1 / 24);
    if (q.step === 'near') { develop(mine, null, C, cam, F, h, o, dt, fresh); if (!eye.gliding) q.step = 'hold'; return; }
    develop(mine, keep ? b.pic : a.pic, C, cam, F, h, o, dt, fresh); over.note(R, mine.A, cam, keep ? b : a); const sees = [...cam.matrixWorld.elements, cam.fov];
    if (keep) q.sees = sees; else if (q.step !== 'fly' && (q.live ||= q.kind !== 'dip' && (o.v > .01 || sees.some((x, i) => Math.abs(x - q.sees[i]) > 2e-3)))) {
      const was = q.was || shown, g = gone, s1 = lastS, first = !q.aux; q.aux ||= targets(Math.max(2, mine.A.width * .6 | 0), Math.max(2, mine.A.height * .6 | 0)); aside({ v: V, p: placeOf(was.place), set: was.air }, () => { lastS = s0; gone = car && q.step === 'in'; V.root.visible = !gone; dress(o, inside, 0); develop(q.aux, b.pic, C, cam, F, h, o, dt, first); over.note(R, q.aux.A, cam, b); gone = g; }); lastS = s1; V.root.visible = !gone;
    }
    const { min, max } = q.box || V.box, x = max.x + .2 + (min.x - max.x - .4) * q.x, lit = car ? q.step === 'fly' ? DIM : q.step === 'in' ? DIM * (1 - q.x) : keep ? 0 : DIM * q.x : 0;
    over.blend(R, b, keep ? b : a, car ? { kind: 'car', k: q.step === 'fly' ? -1e5 : keep ? 1e5 : x, from: q.step === 'in' ? -1 : 1, dim: lit, half: q.half } : { kind: q.kind, k: keep ? 0 : q.kind === 'place' ? .7 * (Math.exp(8 * q.x ** 1.5) - 1) : q.x }, cam, null);
    if (car && !keep) over.lines(R, cam, { a: q.step === 'in' || q.a >= 1 ? undefined : q.a || 0, b: q.step === 'in' ? 1 : q.b, beam: q.step === 'fly' ? -99 : x, part: q.step === 'in' ? -1 : 1, on: q.step === 'in' ? a : b, W: mine.A.width, H: mine.A.height, fine: ratio * .8 }, null);
    /* on to the next */
    if (!car) { if (keep) { q.step = 'in'; if (next) change(); } else if ((q.x += d / LONG[q.kind]) >= 1) finish(); return; }
    if (keep) q.step = 'out'; else if (q.step === 'out') { if ((q.x += d / OUT) >= 1) { q.step = 'fly'; q.a = 0; q.live = false; } }
    else if (q.step === 'fly') {
      q.a = Math.min(1, q.a + d / FLY); if (next && next.id === q.to) { eye.leap(GLIDE); change(); q.box = V.box; q.half = V.half; } if (q.lines && q.a > .3) q.b = Math.min(1, (q.b || 0) + d / COME);
      if (q.ready && !eye.gliding && (q.lines === 0 || q.b >= 1)) { q.step = 'in'; q.x = 0; q.sheets = [a, b]; q.sees = sees; }
    } else if ((q.x += d / IN) >= 1) finish();
  }
  /* o = { s, v, thr, brk, gear, rpm, boost (bar), seat (which shot), set (its settings, by name), place, air (the settings of the place, by name), bangs, on } ; F = the free part of the picture, see camera.js */
  /* keep up on slower devices: first without reflections in the picture, then without shade in corners, then with fewer pixels; not with fewer frames. at: when a picture was finished.
     WebGPU does not wait for the pictures it was given, so there it asks when they are done, and does not hand over a third while two are not; busy: it had another to finish first, so a long time is not a pause */
  /* resolves when the graphics chip has done all it was given */
  const idle = async () => { if (queue) return queue.onSubmittedWorkDone(); const gl = R.backend.gl, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); while (s && !gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise(ok => setTimeout(ok, 4)); gl.deleteSync(s); };
  const queue = gpu && R.backend.device.queue; let given = 0, owed = 0;
  function pace(at, busy, easy) {
    if (easy || job || entry || tr || !opts.free) { frame.last = 0; return; } const q = at - frame.last, g = 1e3 / opts.goal(); if (frame.last && (busy || q < 200)) { slow += (q > g * 1.44 ? 1 : q < g * 1.11 ? -.35 : 0) - slow * .02; if (slow > 14 && (less < 2 || top > .4) && !frame.fixed) { if (less < 2 && lim > .7) less++; else top = Math.max(.4, top * .82); slow = 0; } else if (slow < -60 && (top < 1 || less > opts.less) && !frame.capped) { if (top < 1) top = Math.min(1, top * 1.12); else less--; slow = 0; if (++tries > 2) frame.capped = true; } } frame.last = at;
  }
  function frame(o, dt, w, h, F) {
    if (dead || !(V || next)) return false; if (full) return true; if (given > 1 && !frame.fixed) { owed += dt; return true; } dt += owed; owed = 0; const t0 = performance.now(), dpr = Math.min(devicePixelRatio || 1, 2); size(w, h, clamp(dpr * top * lim, .5, 2));
    { const p = placeOf(o.place), v = next || V, k = needs(p, o.air, o.seat);
      if (tr) o = underWay(o);
      else if (frame.fixed || v.known.has(k)) { const to = { place: o.place, air: o.air, seat: o.seat, set: o.set }; if (begin(o, p)) o = underWay(o); else { if (next) change(); shown = to; } }
      else { if (!job || job.v !== v || job.k !== k) prepare({ v, p, set: o.air, seat: o.seat, k }); job.main = true; if (!shown || !V) { go(); return true; } o = { ...o, ...shown }; } }
    /* s runs round the ring; x is the same place in the world, which is several rings long */
    laps += Math.round(((frame.s ?? o.s) - o.s) / RING); o = { ...o, x: far(o.s + laps * RING) }; mild = !!o.calm; steady(o.calm); last = o.air; if (eye.pick(o.seat)) fresh = 1; enter(placeOf(o.place), o.air); const m = V.meta, inside = !!C.use.inside && !!m.eye; dt = clamp(dt, .001, .1); if (o.on || o.v > .001 || C.hot > .05) time += dt; if (!tr) hand += dt;      // with the engine off and nothing moving the scene stands still; only the hand that holds the camera goes on
    if (Math.abs(o.s - (frame.s === undefined ? o.s : frame.s)) > 20) fresh = 1; frame.s = o.s;
    /* on its springs: chassis.js */
    const ax = clamp((o.v - C.lv) / dt, -14, 14); C.lv = o.v; C.ax += ((fresh ? 0 : ax) - C.ax) * (1 - Math.exp(-dt / .12)); springs.go(V, o, dt, C.ax, fresh); C.pit = V.body.rotation.z; V.turn(o.s); if (V.rider) V.rider.pose(o, dt, fresh ? 0 : C.ax, { fresh: !!fresh, inside });
    const lit = dress(o, inside, dt);
    if (V.dials && (dialT += dt) > .045) { dialT = 0; V.dials(o); } if (V.clocks) V.clocks(o, dt); eye.aim(o, dt, F, { V, here: tr?.pose || here, time: hand, fresh, busy: !!tr, W, H }); if (C.cut) fresh = 1; if (o.bangs) fire.bang(o.bangs); fire.burn(dt, o.v, cam, V); glare(lit, air.dark, cam);
    /* the way in: until it has begun there is nothing but white */
    if (entry && !entry.fit) { entry.fit = true; way.fit(cam, V.box, inside, W, H); } if (entry) mine.last ||= new T.RenderTarget(mine.A.width, mine.A.height, { depthBuffer: false });
    if (tr) { V.root.visible = !gone; try { between(o, F, h, dt, inside); } finally { V.root.visible = true; } } else develop(mine, entry ? mine.last : null, eye.C, cam, F, h, o, dt, fresh); if (entry) { if (entry.go) entry.t += Math.min(dt, 1 / 24) / TIME; way.move(cam); way.draw(R, mine.last.texture, mine.A, entry.t, null); if (entry.t > .36) entry.stands?.(); if (entry.t >= 1) entry = null; } fresh = 0; drawn++; go();
    if (queue) { const busy = given++; queue.onSubmittedWorkDone().catch(() => { }).then(() => { given--; pace(performance.now(), busy, o.easy); }); } else pace(t0, false, o.easy); return true;
  }
  /* a still of w by h pixels: the vehicle parked in a place, by one of the shots with its default settings: for the buttons of the menus (ui/pages/listen/previews.js) and the list of vehicles (dev/pics.mjs); here everything is made ready with it (whole). The picture in use does not notice.  Gives the pixels, or nothing when it cannot be done now. It is drawn twice as large: that smooths the edges.
     of: another vehicle that is at hand (spare). Nothing is made ready for it beforehand: behind the start screen the shaders of every place and view have been made (stock), and what is left takes a few thousandths of a second */
  const cam2 = new T.PerspectiveCamera(40, 1, .06, 3000), eye2 = camera(cam2, shots);
  function still(seat, t, out, w, h, all) {
    const o = { s: 0, v: 0, thr: 0, brk: 0, on: true, calm: true, still: true, all: !!all, set: {} }, F = { x: w * .02, y: h * .04, w: w * .96, h: h * .92 }, set = [...V.stand]; V.ride(0, 0, 0); V.turn(0); steady(true); eye2.pick(seat); const back = V.rider?.along(!!eye2.C.use.inside && !!V.meta.eye);
    try { const lit = dress(o, !!eye2.C.use.inside && !!V.meta.eye, 0); if (!t) return; eye2.aim(o, 1 / 60, F, { V, here, time: 0, fresh: 1, W: w, H: h }); glare(lit, air.dark, cam2); if (all) all(); develop(t, out, eye2.C, cam2, F, h, o, 1 / 60, 1); } finally { V.ride(...set); back?.(); }
  }
  async function snap(shot, place, w, h, set, of = V?.id) {
    const v = V?.id === of ? V : spares.get(of); if (dead || tr || state !== 'ready' || !V || !v || !here) return null; const p = placeOf(place);
    if (sheet?.w !== w || sheet.h !== h) sheet = { w, h, t: targets(2 * w, 2 * h), outs: [1, 2, 3].map(() => new T.RenderTarget(w, h, { depthBuffer: false })) }; const { t, outs } = sheet, out = outs.pop(); if (!out) return null;      // reading one takes a while; the next can be drawn meanwhile, up to three of them
    try { aside({ v, p, set }, () => still(shot, t, out, w, h)); return pixels(await R.readRenderTargetPixelsAsync(out, 0, 0, w, h), w, h, gpu); } finally { outs.push(out); }
  }

  /* ---------- getting ready ----------
     Another vehicle, place, light or shot is shown when all it needs is there; until then the picture goes on as it was. needs: what makes a difference to that. known: what each vehicle has been made ready for. shown: what the picture in use shows. job: what is being made ready, a few thousandths of a second after every picture; main: the picture waits for it, it is not just for a button */
  let entry = null; const ids = new Map(), placeOf = id => PLACES.find(p => p.id === id) || PLACES[0], needs = (p, set, seat) => { const l = lightOf(p, set), c = (shots.find(c => c.id === seat) || shots[0]).shot; if (!ids.has(l)) ids.set(l, ids.size); return [ids.get(l), !!c.inside, c.rig].join(); };
  let job = null, shown = null, read = null, drawn = 0, full = 0, row = Promise.resolve(); const turns = [], turn = () => new Promise(ok => full ? setTimeout(ok) : turns.push(ok)), go = () => { for (const f of turns.splice(0)) f(); };
  /* one after the other, and at full speed: no picture is drawn meanwhile */
  const inTurn = f => { full++; const p = row.then(f).then(idle).finally(() => { if (!--full) { fresh = 1; frame.last = 0; } }); row = p.catch(() => { }); return p; };
  /* does f with another vehicle or in another place, without the picture in use noticing */
  function aside(q, f, bare) {
    const was = here, had = last, v = V, cut = fresh, s0 = lastS; if (q.v !== V) bring(q.v); enter(q.p, q.set, bare);
    try { return f(); } finally { R.setRenderTarget(null); if (v !== V) bring(v); if (was && shown) enter(was, had); fresh = cut; lastS = s0; frame.last = 0; }      // frame.last: the time this took says nothing about how fast the device is
  }
  /* everything there is, also what is out of sight at the moment, flames and dazzling lamps */
  const bench = { t: targets(16, 16), out: new T.RenderTarget(8, 8, { depthBuffer: false }) };
  function whole(q) {
    const cut = []; S.traverse(m => { if (m.isMesh && m.frustumCulled) { cut.push(m); m.frustumCulled = false; } }); const hid = [...fire.list.map(f => f.mesh), ...gl2];
    try { still(q.seat, bench.t, bench.out, 8, 8, () => { for (const m of hid) m.visible = true; seen.rehearse(S, cam2); }); if (!shown) { run(post.last, null); way.fit(cam2, V.box, false, 1, 1); way.draw(R, bench.out.texture, bench.t.A, .5, null); const [a, b] = bench.over ||= over.sheets(8, 8); over.note(R, bench.t.A, cam2, a); over.blend(R, a, b, { kind: 'car', k: 0 }, cam2, null); over.lines(R, cam2, { a: 0, b: 0, beam: 0, part: 1, on: a, W: 8, H: 8, fine: 1 }, null); } } finally { for (const m of cut) m.frustumCulled = true; for (const m of hid) m.visible = false; }
  }
  const nameOf = (m, q) => { if (m.isQuadMesh) return 'film'; let r = m; while (r.parent && r !== q.v.root) r = r.parent; return r === q.v.root ? m.name : 'place'; };
  async function prepare(q) {
    if (job) job.off = true; job = Object.assign(q, { sky: true, done: 0, all: 0, part: 0, what: '' });
    try {
      /* first the surroundings that the bodywork mirrors, then the picture. What only shows once something else is there, such as shadows, is found by looking again */
      for (const sky of [true, false]) {
        Object.assign(q, { sky, done: 0, all: 0, part: 0 });
        for (let round = 0; round < 5; round++) {
          await turn(); if (q.off) return; const made = early.made, l = lightOf(q.p, q.set); if (sky && envs.has(l)) break;
          const todo = aside(q, () => early.look(() => { if (sky) around(l, built[q.p.id]).dispose(); else whole(q); }), sky), n = todo.length; q.all += n;
          while (todo.length) {
            const until = performance.now() + (shown && !full ? 7 : 45); aside(q, () => { if (!sky) still(q.seat); do { const t = todo.shift(); q.what = nameOf(t.object, q); early.make(t); q.done++; if (!round) q.part = .95 * (1 - todo.length / n); } while (todo.length && performance.now() < until); }, sky);
            await turn(); if (q.off) return;
          }
          await early.settled(); if (q.off) return; if (early.made === made) break;
        }
        if (sky) { await turn(); if (q.off) return; aside(q, () => { }); }
      }
    } catch (e) { console.error('3D', e); }      // then the picture itself will tell
    q.v.known.add(q.k); if (job === q) job = null;
  }
  /* Behind the start screen: whatever can be chosen, for the vehicle in use, and then the shaders that only other vehicles need. No picture is drawn meanwhile.  list: { place, air, seat } of all there is; Of the lights of a place only those are gone through that differ in what is drawn at all: under the sun or not, with a wet road, with lamps. The others take the same shaders with other figures (dev/turns.mjs all looks after that), and making the surroundings that the bodywork mirrors for each of them would be most of the work.  tell({ part, done, all, q }): how far it is, q: one of the list, or nothing for the other vehicles. alone: without those for other vehicles */
  async function stock(list, tell, alone) {
    if (!V || dead) return; const todo = new Map(), kinds = new Map(), same = new Map(); for (const q of list) { const p = placeOf(q.place), k = needs(p, q.air, q.seat), l = lightOf(p, q.air), c = !!shots.find(c => c.id === q.seat).shot.inside; todo.set(k, { v: V, p, set: q.air, seat: q.seat, k, q, kind: [p.id, !!l.wet, !!l.sun?.shade, !!l.lamps, !!l.dark, c, shots.find(c => c.id === q.seat).shot.rig].join() }); kinds.set([!!p.mirror, !!l.wet, !!l.sun, c].join(), k); }
    const other = alone ? [] : Veh.scraps().map(v => Object.assign(v, { id: '', known: new Set() })), mine = [...todo.values()].filter(j => !V.known.has(j.k)), own = V, jobs = [...mine.filter(j => { const l = same.get(j.kind); if (l) l.push(j.k); else same.set(j.kind, [j.k]); return !l; }), ...other.flatMap(v => [...kinds.values()].map(k => ({ ...todo.get(k), v, q: null })))]; let i = 0; full++;
    try { for (const j of jobs) { if (dead) break; await tell({ part: i / jobs.length, done: i, all: jobs.length, q: j.q }); await inTurn(() => prepare(j)); if (j.v === own && own.known.has(j.k)) for (const k of same.get(j.kind) || []) own.known.add(k); i++; } } finally { if (!--full) { fresh = 1; frame.last = 0; } for (const v of other) v.free(); }
  }
  const report = () => { const m = lacks(); return tr ? { step: 'make', part: 1, ...m, quiet: true } : m; }, lacks = () => state === 'loading' ? { step: 'read', ...read } : job && job.main ? { step: job.sky ? 'sky' : 'make', part: job.part, done: job.done, all: job.all, what: job.what, place: job.p.name } : drawn && !next ? null : { step: 'wait' };
  /* tune: how good and how fluent the picture is to be, see ui/pages/listen/picture.js */
  const opts = { less: 0, free: true, blur: true, focus: true, goal: () => 60 }; function tune({ most, ...o }) { Object.assign(opts, o); if (most !== lim || !o.free) top = 1; lim = most; less = o.free ? Math.max(less, o.less) : o.less; slow = tries = 0; frame.capped = false; fresh = 1; }
  let laps = 0, tries = 0, dialT = 1, lim = 1, less = 0, lastS = 0, last;
  /* busy: something is changing or being made ready. alive: something in the picture moves though the vehicle stands: rain, the hand that holds the camera beside the road, or the rider and the springs that have not come to rest yet */
  const busy3 = () => !!(tr || entry || job || next || full || !drawn || eye.gliding || state === 'loading'), alive = () => !mild && (!!air?.wet || C.use?.rig === 'road' || springs.moves || !!V?.rider?.moves);
  return { load, spare, frame, snap, stock, report, busy: busy3, alive, get drawn() { return drawn; }, lens: () => ({ view: [...cam.matrixWorldInverse.elements], proj: [...cam.projectionMatrix.elements], eye: cam.matrixWorld.elements.slice(12, 15), s: lastS }), grab: eye.grab, turn: eye.turn, zoom: eye.zoom, home: eye.home, ear: eye.ear, state: () => dead ? 'none' : state, wants: () => want, cap(x) { lim = x; }, tune, gpu, ready: () => !dead && state === 'ready', debug: () => ({ V, S, cam, C, U, get A() { return mine && mine.A; }, R, gpu, seen: seen.debug, flames: fire.list, top, less, info: R.info.render, late: early.late, made: early.made }), pause() { frame.last = 0; fresh = 1; if (next && tr) change(); finish(); }, /* whether that vehicle stands there, all of it, and nothing is on its way any more */ stands: id => !!V && V.id === id && !next && !tr && !!shown && drawn > 0, bang: fire.bang, /* the way in: arrive() shows the white void, arrive(true) lets the picture come together in it, and resolves when the vehicle stands. arriving: whether that is still going on */ arrive(go) { if (!go) entry = { t: 0, go: false, fit: false }; else if (entry) return new Promise(ok => { entry.go = true; entry.stands = ok; }); }, arriving: () => !!entry, fix(x, y = 0) { top = x; less = y; frame.capped = frame.fixed = true; } };
}
