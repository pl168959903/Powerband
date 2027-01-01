/* The scene around the vehicle: places, vehicle, cameras, flames, and the finished picture.
   Everything is drawn around an origin that goes through the world with the vehicle (render/inputs/origin.js). s = metres past the listener, at = where that is in the world, turn = which way the vehicle faces there (place.js). */
import * as T from '../../three.js';
import { positionGeometry, vec4 } from '../../three.js';
import * as Veh from './veh.js';
import { lines } from '../io/lines.js';
import { modelUrl } from '../io/models.js';
import { clamp } from '../util.js';
import { ahead } from './ahead.js';
import { TIME, arrival } from './arrive.js';
import { camera } from './camera.js';
import { chassis } from './chassis.js';
import { company } from './company.js';
import { steady } from './lens.js';
import { flames } from './flame.js';
import { RING, round } from './math.js';
import { own, shared } from './render/tools/nodes.js';
import { along as going, place as put } from './place.js';
import { PLACES } from './places/index.js';
import { setMood } from './kit/mood.js';
import { paint } from './kit/patterns.js';
import { Frames, RAIN, drops, fine, lighting, picture, quality, screen, sharpen } from './render/index.js';
import { Q } from './render/quality.js';
import { turnover } from './turnover.js';
import { watch } from './watch.js';

/* what is beyond everything: the end of a tunnel */
const back = shared(new T.Color()),
  end = (() => {
    const m = new T.NodeMaterial();
    Object.assign(m, { depthTest: false, depthWrite: false, side: T.DoubleSide });
    m.userData.surface = null;
    m.vertexNode = vec4(positionGeometry.xy, 1, 1);
    m.fragmentNode = vec4(back, 0);
    return m;
  })();
/* what was read back from a picture, the top row first: WebGL begins at the bottom */
function pixels(b, w, h, gpu) {
  const row = w * 4,
    d = new Uint8ClampedArray(row * h);
  for (let y = 0; y < h; y++) d.set(b.subarray(y * row, (y + 1) * row), (gpu ? y : h - 1 - y) * row);
  return d;
}
/* whoever does not listen still finds in the console of the browser what has gone wrong */
const aloud = (level, what, data) => {
  if (level === 'error' || level === 'warn') console.warn('3D', what, data);
};
/* cv = canvas. o.webgl: draw with WebGL 2 even where there is WebGPU, for tests. o.say(level, what, data): what goes wrong here and what takes a while (levels: src/log.js) */
export async function create(cv, shots, o = {}) {
  const say = o.say || aloud;
  let R;
  try {
    R = new T.WebGPURenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'high-performance', forceWebGL: !!o.webgl });
    await R.init();
  } catch (e) {
    say('error', '繪圖晶片打不開', e);
    return null;
  }
  const gpu = R.backend.isWebGPUBackend === true;
  if (!gpu && !R.getContext().getExtension('EXT_color_buffer_float')) {
    say('error', '繪圖晶片太舊，少了浮點數的畫布');
    R.dispose();
    return null;
  }
  R.autoClear = false;
  R.outputColorSpace = T.LinearSRGBColorSpace;
  R.toneMapping = T.NoToneMapping;
  const S = new T.Scene(),
    cam = new T.PerspectiveCamera(40, 1, 0.06, 3000),
    way = arrival(gpu),
    over = turnover(gpu),
    seen = screen(R),
    early = ahead(R),
    shine = lighting(R, alone),
    photo = picture(R),
    cost = watch(R, gpu),
    grade = quality(
      what => say('warn', '跟不上，自動降低', what),
      name => name === 'movers' && !others.roots.length
    ),
    shapes = fine(say);
  say(gpu || o.webgl ? 'note' : 'warn', gpu ? '用 WebGPU 畫' : '沒有 WebGPU，改用 WebGL 畫', {
    晶片: cost.figures.chip,
    量得到時間: cost.figures.gpu !== undefined
  });
  paint();
  {
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), end);
    q.frustumCulled = false;
    q.renderOrder = -9;
    S.add(q);
  }
  const built = {},
    raining = drops(RAIN),
    others = company(S);
  let here = null,
    air = null,
    V = null,
    next = null,
    sheet = null,
    want = '',
    state = 'empty',
    W = 0,
    H = 0,
    ratio = 0,
    dead = false,
    lit0 = 0;
  const fire = flames(S),
    springs = chassis(),
    eye = camera(cam, shots),
    { C } = eye;
  let fresh = 1,
    time = 0,
    hand = 0;
  const now = new T.Matrix4(),
    inv = new T.Matrix4();
  R.onDeviceLost = q => {
    dead = true;
    say('error', '繪圖晶片斷線了，3D 畫面停掉', { reason: q?.reason, message: q?.message });
  };
  let mine = null; // what the picture in use is made on: render/picture/frames.js
  function size(w, h, r) {
    if (w === W && h === H && r === ratio) return;
    fresh = 1;
    if (entry && (w !== W || h !== H)) entry.fit = false;
    W = w;
    H = h;
    ratio = r;
    R.setPixelRatio(r);
    R.setSize(w, h, false);
    if (mine) {
      mine.dispose();
      shine.drop();
    }
    const x = Math.max(2, Math.floor(w * r)),
      y = Math.max(2, Math.floor(h * r));
    mine = new Frames(x, y);
    seen.size(x, y);
  }
  /* a camera as the vehicle sees it: what goes along the vehicle, such as a beam or its lines, is worked out in its own metres, wherever it stands */
  const beside = Object.assign(new T.PerspectiveCamera(), { matrixAutoUpdate: false, matrixWorldAutoUpdate: false }),
    fromCar = c => {
      beside.copy(c, false);
      beside.matrixWorld.premultiply(V.mover.into);
      beside.matrixWorldInverse.copy(beside.matrixWorld).invert();
      beside.matrixWorldAutoUpdate = false;
      return beside;
    };
  const lampsOf = G => (G.userData.lamps ||= G.children.filter(q => q.userData.lamp));

  /* place: build once. set: its settings, by name; air: the light that follows from them */
  const lightOf = (p, set) => (p.light ? p.light(set) : p);
  function enter(p, set) {
    const l = lightOf(p, set);
    if (here === p && air === l) return;
    if (here && here !== p) S.remove(built[here.id]);
    here = p;
    air = l;
    const G = (built[p.id] ||= p.build());
    if (G.parent !== S) S.add(G);
    setMood(l);
    shine.place(l, G, p.loop);
    back.value.setRGB(...l.back);
    fresh = 1;
  }
  /* The place by itself, that with the other vehicles, the vehicle, or all there is, for pictures that are taken from elsewhere (render/mirrors/). f gets { place(cam, lamps), others(cam, lamps), mover(cam), all(cam, lamps) }. Without `lamps` those of the place are left out. Things move between two pictures, not while these are drawn: so they are put in their places once */
  function alone(f) {
    const G = built[here.id],
      roots = new Set(others.roots),
      around = q => q === G || q.material === end,
      list = S.children.filter(q => q.visible),
      lit = lampsOf(G).filter(q => q.visible);
    let begun = false;
    const draw = (cam, show, lamps) => {
      if (!begun) {
        begun = true;
        S.updateMatrixWorld();
        S.matrixWorldAutoUpdate = false;
      }
      list.forEach(q => {
        q.visible = show(q);
      });
      lit.forEach(q => {
        q.visible = !!lamps;
      });
      R.render(S, cam);
    };
    try {
      f({
        place: (cam, lamps) => draw(cam, around, lamps),
        others: (cam, lamps) => draw(cam, q => around(q) || roots.has(q), lamps),
        mover: cam => draw(cam, q => q === V.root),
        all: (cam, lamps) => draw(cam, () => true, lamps)
      });
    } finally {
      if (begun) {
        S.matrixWorldAutoUpdate = true;
        for (const q of [...list, ...lit]) q.visible = true;
      }
    }
  }

  /* vehicle */
  /* V is the one in the picture; next has been read and gets ready behind it, see frame() */
  async function fetched(id, url, tell) {
    const t0 = performance.now(),
      took = () => Math.round(performance.now() - t0);
    say('begin', '讀模型', { id });
    try {
      const hd = await Veh.load(url, tell);
      say('note', '讀模型：好了', { id, ms: took() });
      return hd;
    } catch (e) {
      say('error', '讀模型：失敗', { id, ms: took(), at: e.message });
      throw e;
    }
  }
  async function load(id, col, url = modelUrl(id)) {
    if (want === id) return true;
    want = id;
    leave(id);
    if (next) next.free();
    next = null;
    if (V && V.id === id) {
      state = 'ready';
      return true;
    }
    if (spares.has(id)) {
      next = spares.get(id);
      spares.delete(id);
      state = 'ready';
      return true;
    }
    state = 'loading';
    read = { done: 0, all: 0 };
    try {
      const hd = await fetched(id, url, (done, all) => {
        if (want === id) read = { done, all };
      });
      if (want !== id) return true;
      next = Object.assign(Veh.make(hd, col || hd.look || {}), { id, known: new Set() });
      if (frame.fixed) change();
      state = 'ready';
      return true;
    } catch (e) {
      if (want !== id) return true;
      state = 'none';
      want = '';
      finish();
      return false;
    }
  }
  /* Behind the start screen: a vehicle that may be the one to go in with is read and made ready for that view (o: { place, air, seat }), so that load() has it at once. keep: another one that is to stay at hand; the rest is let go, without an id all of them. Resolves to whether it is ready; without an id, when nothing is being made ready any more */
  const spares = new Map();
  let asked = 0;
  async function spare(id, o, keep) {
    const mine = ++asked;
    for (const [k, v] of spares)
      if (k !== id && k !== keep) {
        spares.delete(k);
        if (job && job.v === v) {
          job.off = true;
          job = null;
        }
        v.free();
      }
    if (!id) return void (await row);
    if (dead || (V && V.id === id) || spares.has(id)) return true;
    const hd = await fetched(id, modelUrl(id));
    if (dead || mine !== asked) return false;
    const v = Object.assign(Veh.make(hd, hd.look || {}), { id, known: new Set() }),
      p = placeOf(o.place),
      k = needs(p, o.air, o.seat);
    spares.set(id, v);
    await inTurn(() => spares.get(id) === v && prepare({ v, p, set: o.air, seat: o.seat, k }));
    return v.known.has(k);
  }
  function bring(v) {
    if (V) S.remove(V.root);
    V = v;
    dialT = 1;
    if (!V) return;
    const m = V.meta,
      first = !V.met;
    V.met = true;
    S.add(V.root);
    fire.fit(m);
    if (first) V.move(0, lit0, 0);
  }
  function change() {
    const old = V;
    bring(next);
    next = null;
    fresh = 1;
    if (old) old.free();
    lines(V.id).catch(() => {});
  } // its lines are at hand for when it goes

  /* the headlamps, for a camera that looks into them (render/picture/dazzle.js) */
  const heads = [1, -1].map(side => ({ side, at: new T.Vector3(), way: new T.Vector3(1, 0, 0), bright: 0 }));
  let lamps = [];
  function glare(lit) {
    lamps = lit && V.lamp ? heads.filter(h => h.side > 0 || Math.abs(V.lamp.z) > 0.03) : [];
    for (const h of lamps) {
      V.at(V.lamp, h.at);
      h.at.x += 0.06;
      h.at.z *= h.side;
      h.at.applyMatrix4(V.root.matrixWorld);
      h.way.set(1, 0, 0).transformDirection(V.root.matrixWorld);
      h.bright = air.dark ? 2.6 : 0.9;
    }
  }

  /* x metres along the road of the place p, by the shorter way where it comes again */
  const along = (p, x) => (p.loop ? round(p.loop)(x) : x);
  /* the one of these places along x that is nearest to `at` */
  const nearest = (at, places) => at - places.map(x => along(here, at - x)).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  /* how the vehicle goes, metres a second along x, y and z */
  const course = new T.Vector3(),
    STILL = new T.Vector3();
  /* light on the vehicle and on the place, for a view from outside or inside. dt: 0 leaves alone what moves by itself, such as lamps that fold out */
  function dress(o, inside, dt) {
    const m = V.meta,
      lit = (air.dark || air.wet || m.bike) && o.on ? 1 : 0,
      brakes = o.brk > 0.05 ? 1 : 0,
      at = o.at || [o.s, 0, 0],
      turn = o.turn || 0,
      from = o.from || at,
      beam = air.beam || 0;
    going(o.v, turn, course);
    put(V.root, at, turn, from);
    Object.assign(V.mover, { speed: o.v, head: lit * beam, tail: (lit ? 0.5 : 0) + 1.6 * brakes });
    if (o.others) others.go(o.others, dt, { from, beam, place: put });
    shine.moment({ at: from, time, inside: inside && !m.bike, bridge: air.sun?.bridge && nearest(from[0], air.sun.bridge) });
    V.lights(lit, brakes, o.on);
    if (dt) {
      V.move(dt, lit, o.v);
      lit0 = lit;
    }
    V.driver(inside);
    return lit;
  }
  /* The finished picture: the scene is drawn on the frames `on`, and render/picture/ makes a photograph of it, onto `to` (null: the page).  C, cam: the camera. h: height in page pixels, of which F is the free part. first: nothing to streak from.
     Only the picture in use (mine) gets what takes several pictures: see render/screen/index.js */
  function develop(on, to, C, cam, F, h, o, dt, first) {
    const { A, was } = on,
      live = on === mine,
      m = V.meta,
      inside = !!C.use.inside && !!m.eye,
      there = V.root.visible && !gone;
    V.mover.there = there;
    shine.before({
      cam,
      on,
      movers: [V.mover, ...others.movers],
      first,
      seat: inside,
      every: o.all,
      ground: here.mirror ? 'painted' : air.wet && 'wet',
      key: live && [here.id, air.lamps?.street].join()
    });
    now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    inv.copy(now).invert();
    if (first) was.copy(now);
    const moved = first ? STILL : shine.since(lastAt);
    shine.view({ now, was, moved, since: first ? 0 : time - lastTime });
    lastTime = time;
    lastAt = shine.at;
    if (live) seen.before(S, cam, { start: !!first, hands: C.use.inside && o.rpm });
    R.setRenderTarget(A);
    R.setClearColor(0, 0);
    R.clear();
    R.render(S, cam);
    const scene = live ? seen.after(A, cam) : A.texture;
    if (live) for (const m of shine.movers) m?.moved();
    /* the exhaust gets hot in a second and takes longer to cool down */
    C.hot += ((o.on ? 0.35 + 0.65 * o.thr * Math.min(1, o.rpm / (o.max || 8000)) : 0) - C.hot) * (1 - Math.exp(-dt / (o.on ? 0.8 : 5)));
    /* rain goes on falling while the vehicle stands, but not when the device is set to less motion */
    let rain = null;
    if (air.wet && Q.drops.value && (!o.calm || o.still)) {
      const wet = on.other('rain');
      raining.draw(R, wet, A, {
        cam,
        time: o.still ? 3 : hand,
        speed: o.v,
        way: course,
        rides: C.use.rig !== 'road',
        all: o.all,
        movers: shine.movers
      });
      rain = wet.texture;
    }
    photo.finish(on, to, {
      scene,
      depth: A.depthTexture,
      width: A.width,
      height: A.height,
      now,
      back: inv,
      was,
      cam,
      lens: { soft: C.soft, blur: C.blur, clear: C.clear, fade: C.fade, edge: C.use.edge },
      tall: F.h / h,
      dt,
      time,
      first: !!first,
      about: V.root.position,
      speed: o.v,
      moved,
      lamps: there ? lamps : [],
      pipes: fire.list,
      warm: C.hot,
      hot: air.hot,
      exposure: air.exposure,
      rain,
      inside,
      calm: o.calm,
      rough: live && Q.edges.value === 1
    });
    was.copy(now);
  }
  /* ---------- from one picture to the next (turnover.js) ----------
     tr: what is under way. kind: what changes. step, for another vehicle: hold (the old one is drawn once more, to be kept), out (the beam takes it away), fly (only lines), in (the beam puts the new one there). For another place or light: near (the camera first goes where it has room in the new place too), hold, in.
     was: what was shown before (for place and light). x: 0 to 1, how far the step is. pose: the place by which the camera stands, meanwhile.  gone: the vehicle is not in the picture
     With the device set to less motion, behind the start screen and in tests there is none of this */
  const OUT = 0.32,
    FLY = 0.62,
    COME = 0.72,
    IN = 0.34,
    LONG = { place: 1.35, time: 1.5, rain: 1.6, clear: 1.5, dip: 0.5 },
    GLIDE = 0.6,
    DIM = 0.42;
  let tr = null,
    gone = false,
    mild = true;
  const tight = p => p.camera.far || 1e3;
  function wiresFor(q, id) {
    q.to = id;
    q.lines = null;
    lines(id).then(
      D => {
        if (tr === q && q.to === id) over.come((q.lines = D));
      },
      () => {
        if (q.to === id) q.lines = 0;
      }
    );
  }
  /* another vehicle has been asked for: the old one goes at once, whatever the new one still needs */
  function leave(id) {
    if ((tr && tr.kind !== 'car') || tr?.step === 'in') finish();
    if (tr) {
      if (tr.step === 'fly') {
        if (tr.b) over.out(tr.lines);
        tr.a = tr.b ? 0 : tr.a;
        tr.b = undefined;
      }
      return wiresFor(tr, id);
    }
    if (!V || !shown || entry || mild || full || frame.fixed || V.id === id || (C.use.inside && V.meta.eye)) return;
    const q = (tr = { kind: 'car', step: 'hold', x: 0, box: V.box, half: V.half });
    wiresFor(q, id);
    lines(V.id).then(
      D => {
        if (tr === q && !q.a) over.out(D);
      },
      () => {}
    );
  }
  /* another place or light, or another vehicle seen from the driver's seat: when all of it is ready */
  function begin(o, p) {
    mild = !!o.calm;
    if (!shown || !V || entry || mild || frame.fixed || shown.seat !== o.seat) return false;
    const old = placeOf(shown.place),
      a = lightOf(old, shown.air),
      b = lightOf(p, o.air),
      same = old === p && a === b;
    if (next ? !C.use.inside : same) return false;
    const kind = next ? 'dip' : old !== p ? 'place' : !!a.wet !== !!b.wet ? (b.wet ? 'rain' : 'clear') : 'time';
    tr = { kind, was: shown, x: 0, step: 'hold', pose: tight(p) < tight(old) ? p : old };
    shown = { place: o.place, air: o.air, seat: o.seat, set: o.set };
    if (old !== p && tight(p) < tight(old)) {
      tr.step = 'near';
      eye.leap(GLIDE);
    }
    return true;
  }
  /* what is drawn meanwhile: the view stays as it is */
  function underWay(o) {
    const q = tr,
      { was } = q,
      now = was && q.step !== 'in' ? was : shown;
    if (q.kind === 'car') {
      const v = next || V,
        p = placeOf(shown.place),
        k = needs(p, shown.air, shown.seat);
      if (!v.known.has(k)) {
        if (!job || job.v !== v || job.k !== k) prepare({ v, p, set: shown.air, seat: shown.seat, k });
        if (job) job.main = true;
      }
      q.ready = !next && V.id === q.to && V.known.has(k);
    }
    gone = q.kind === 'car' && (q.step === 'out' || q.step === 'fly');
    return { ...o, ...now, set: o.seat === shown.seat ? o.set : shown.set };
  }
  function finish() {
    if (!tr) return;
    const q = tr;
    tr = null;
    gone = false;
    for (const t of q.sheets || []) {
      t.pic.dispose();
      t.spot.dispose();
    }
    if (q.aux) {
      q.aux.dispose();
      shine.drop();
    }
    if (q.pose && q.pose !== placeOf(shown.place)) eye.leap(GLIDE);
    fresh = 1;
  }
  /* The picture before is kept as it was while nothing moves. When the vehicle drives or the camera is turned it has to go on as well, and is drawn a second time, smaller */
  function between(o, F, h, dt, inside) {
    const q = tr,
      car = q.kind === 'car',
      at0 = lastAt,
      sheets = (q.sheets ||= over.sheets(mine.A.width, mine.A.height)),
      [b, a] = sheets,
      keep = q.step === 'hold',
      d = Math.min(dt, 1 / 24);
    if (q.step === 'near') {
      develop(mine, null, C, cam, F, h, o, dt, fresh);
      if (!eye.gliding) q.step = 'hold';
      return;
    }
    develop(mine, keep ? b.pic : a.pic, C, cam, F, h, o, dt, fresh);
    over.note(R, mine.A, fromCar(cam), keep ? b : a);
    const sees = [...cam.matrixWorld.elements, cam.fov];
    if (keep) q.sees = sees;
    else if (q.step !== 'fly' && (q.live ||= q.kind !== 'dip' && (o.v > 0.01 || sees.some((x, i) => Math.abs(x - q.sees[i]) > 2e-3)))) {
      const was = q.was || shown,
        g = gone,
        at1 = lastAt,
        first = !q.aux;
      q.aux ||= new Frames(Math.max(2, (mine.A.width * 0.6) | 0), Math.max(2, (mine.A.height * 0.6) | 0));
      aside({ v: V, p: placeOf(was.place), set: was.air }, () => {
        lastAt = at0;
        gone = car && q.step === 'in';
        V.root.visible = !gone;
        dress(o, inside, 0);
        develop(q.aux, b.pic, C, cam, F, h, o, dt, first);
        over.note(R, q.aux.A, fromCar(cam), b);
        gone = g;
      });
      lastAt = at1;
      V.root.visible = !gone;
    }
    const { min, max } = q.box || V.box,
      x = max.x + 0.2 + (min.x - max.x - 0.4) * q.x,
      lit = car ? (q.step === 'fly' ? DIM : q.step === 'in' ? DIM * (1 - q.x) : keep ? 0 : DIM * q.x) : 0;
    over.blend(
      R,
      b,
      keep ? b : a,
      car
        ? { kind: 'car', k: q.step === 'fly' ? -1e5 : keep ? 1e5 : x, from: q.step === 'in' ? -1 : 1, dim: lit, half: q.half }
        : { kind: q.kind, k: keep ? 0 : q.kind === 'place' ? 0.7 * (Math.exp(8 * q.x ** 1.5) - 1) : q.x },
      fromCar(cam),
      null
    );
    if (car && !keep)
      over.lines(
        R,
        fromCar(cam),
        {
          a: q.step === 'in' || q.a >= 1 ? undefined : q.a || 0,
          b: q.step === 'in' ? 1 : q.b,
          beam: q.step === 'fly' ? -99 : x,
          part: q.step === 'in' ? -1 : 1,
          on: q.step === 'in' ? a : b,
          W: mine.A.width,
          H: mine.A.height,
          fine: ratio * 0.8
        },
        null
      );
    /* on to the next */
    if (!car) {
      if (keep) {
        q.step = 'in';
        if (next) change();
      } else if ((q.x += d / LONG[q.kind]) >= 1) finish();
      return;
    }
    if (keep) q.step = 'out';
    else if (q.step === 'out') {
      if ((q.x += d / OUT) >= 1) {
        q.step = 'fly';
        q.a = 0;
        q.live = false;
      }
    } else if (q.step === 'fly') {
      q.a = Math.min(1, q.a + d / FLY);
      if (next && next.id === q.to) {
        eye.leap(GLIDE);
        change();
        q.box = V.box;
        q.half = V.half;
      }
      if (q.lines && q.a > 0.3) q.b = Math.min(1, (q.b || 0) + d / COME);
      if (q.ready && !eye.gliding && (q.lines === 0 || q.b >= 1)) {
        q.step = 'in';
        q.x = 0;
        q.sheets = [a, b];
        q.sees = sees;
      }
    } else if ((q.x += d / IN) >= 1) finish();
  }
  /* o = { s, v, thr, brk, gear, rpm, boost (bar), seat (which shot), set (its settings, by name), place, air (the settings of the place, by name), bangs, on } ; and for another way than straight along the road: at, where in the world it is, turn, which way it faces (place.js), from, where the origin is, if not there, others: how the vehicles asked for with invite() go (company.js); F = the free part of the picture, see camera.js */
  /* Slower devices are given less to do (render/quality.js). at: when a picture was finished.
     WebGPU does not wait for the pictures it was given, so there it asks when they are done, and does not hand over a third while two are not; busy: it had another to finish first, so a long time is not a pause */
  /* resolves when the graphics chip has done all it was given */
  const idle = async () => {
    if (queue) return queue.onSubmittedWorkDone();
    const gl = R.backend.gl,
      s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    while (s && !gl.isContextLost() && gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise(ok => setTimeout(ok, 4));
    gl.deleteSync(s);
  };
  const queue = gpu && R.backend.device.queue;
  let given = 0,
    owed = 0;
  function pace(at, busy, easy) {
    if (easy || job || entry || tr) grade.pause();
    else grade.pace(at, busy);
  }
  function frame(o, dt, w, h, F) {
    if (dead || !(V || next)) return false;
    if (full) return true;
    if (given > 1 && !frame.fixed) {
      owed += dt;
      return true;
    }
    dt += owed;
    owed = 0;
    const t0 = performance.now(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    size(w, h, clamp(dpr * grade.pixels, 0.5, 2));
    {
      const p = placeOf(o.place),
        v = next || V,
        k = needs(p, o.air, o.seat);
      if (tr) o = underWay(o);
      else if (frame.fixed || v.known.has(k)) {
        const to = { place: o.place, air: o.air, seat: o.seat, set: o.set };
        if (begin(o, p)) o = underWay(o);
        else {
          if (next) change();
          shown = to;
        }
      } else {
        if (!job || job.v !== v || job.k !== k) prepare({ v, p, set: o.air, seat: o.seat, k });
        job.main = true;
        if (!shown || !V) {
          go();
          return true;
        }
        o = { ...o, ...shown };
      }
    }
    /* s runs round the ring; the road through the world goes along x, and is several rings long */
    laps += Math.round(((frame.s ?? o.s) - o.s) / RING);
    o = { ...o, at: o.at || [along(placeOf(o.place), o.s + laps * RING), 0, 0] };
    mild = !!o.calm;
    steady(o.calm);
    last = o.air;
    if (eye.pick(o.seat)) fresh = 1;
    enter(placeOf(o.place), o.air);
    const m = V.meta,
      inside = !!C.use.inside && !!m.eye;
    dt = clamp(dt, 0.001, 0.1);
    if (o.on || o.v > 0.001 || C.hot > 0.05) time += dt;
    if (!tr) hand += dt; // with the engine off and nothing moving the scene stands still; only the hand that holds the camera goes on
    if (Math.abs(o.s - (frame.s === undefined ? o.s : frame.s)) > 20) fresh = 1;
    frame.s = o.s;
    /* on its springs: chassis.js */
    const ax = clamp((o.v - C.lv) / dt, -14, 14);
    C.lv = o.v;
    C.ax += ((fresh ? 0 : ax) - C.ax) * (1 - Math.exp(-dt / 0.12));
    springs.go(V, o, dt, C.ax, fresh);
    C.pit = V.body.rotation.z;
    V.turn(o.s);
    if (V.rider) V.rider.pose(o, dt, fresh ? 0 : C.ax, { fresh: !!fresh, inside });
    const lit = dress(o, inside, dt);
    shapes.use(V.root, Q.shape.value);
    sharpen(Q.maps.value);
    if (V.dials && (dialT += dt) > 0.045) {
      dialT = 0;
      V.dials(o);
    }
    if (V.clocks) V.clocks(o, dt);
    eye.aim(o, dt, F, { V, here: tr?.pose || here, time: hand, fresh, busy: !!tr, W, H });
    if (C.cut) fresh = 1;
    if (o.bangs) fire.bang(o.bangs);
    fire.burn(dt, o.v, cam, V);
    glare(lit);
    /* the way in: until it has begun there is nothing but white */
    if (entry && !entry.fit) {
      entry.fit = true;
      way.fit(fromCar(cam), V.box, inside, W, H);
    }
    const whiteout = entry && mine.other('way in', 1, { light: false });
    if (tr) {
      V.root.visible = !gone;
      try {
        between(o, F, h, dt, inside);
      } finally {
        V.root.visible = true;
      }
    } else develop(mine, whiteout, eye.C, cam, F, h, o, dt, fresh);
    if (entry) {
      if (entry.go) entry.t += Math.min(dt, 1 / 24) / TIME;
      way.move(fromCar(cam));
      way.draw(R, whiteout.texture, mine.A, entry.t, null);
      if (entry.t > 0.36) entry.stands?.();
      if (entry.t >= 1) entry = null;
    }
    fresh = 0;
    drawn++;
    go();
    if (queue) {
      const busy = given++;
      queue
        .onSubmittedWorkDone()
        .catch(() => {})
        .then(() => {
          given--;
          pace(performance.now(), busy, o.easy);
        });
    } else pace(t0, false, o.easy);
    return true;
  }
  /* a still of w by h pixels: the vehicle parked in a place, by one of the shots with its default settings: for the buttons of the menus (ui/pages/listen/previews.js) and the list of vehicles (dev/pics.mjs); here everything is made ready with it (whole). The picture in use does not notice.  Gives the pixels, or nothing when it cannot be done now. It is drawn twice as large: that smooths the edges.
     of: another vehicle that is at hand (spare). Nothing is made ready for it beforehand: behind the start screen the shaders of every place and view have been made (stock), and what is left takes a few thousandths of a second */
  const cam2 = new T.PerspectiveCamera(40, 1, 0.06, 3000),
    eye2 = camera(cam2, shots);
  const still = (seat, t, out, w, h, all) => grade.best(() => park(seat, t, out, w, h, all), !!all); // as good as it gets, however slow the device is
  function park(seat, t, out, w, h, all) {
    const o = { s: 0, v: 0, thr: 0, brk: 0, on: true, calm: true, still: true, all: !!all, set: {} },
      F = { x: w * 0.02, y: h * 0.04, w: w * 0.96, h: h * 0.92 },
      set = [...V.stand];
    V.ride(0, 0, 0);
    V.turn(0);
    steady(true);
    eye2.pick(seat);
    const back = V.rider?.along(!!eye2.C.use.inside && !!V.meta.eye);
    try {
      const lit = dress(o, !!eye2.C.use.inside && !!V.meta.eye, 0);
      if (!t) return;
      eye2.aim(o, 1 / 60, F, { V, here, time: 0, fresh: 1, W: w, H: h });
      glare(lit);
      if (all) all();
      develop(t, out, eye2.C, cam2, F, h, o, 1 / 60, 1);
    } finally {
      V.ride(...set);
      back?.();
    }
  }
  async function snap(shot, place, w, h, set, of = V?.id) {
    const v = V?.id === of ? V : spares.get(of);
    if (dead || tr || state !== 'ready' || !V || !v || !here) return null;
    const p = placeOf(place);
    if (sheet?.w !== w || sheet.h !== h)
      sheet = { w, h, t: new Frames(2 * w, 2 * h), outs: [1, 2, 3].map(() => new T.RenderTarget(w, h, { depthBuffer: false })) };
    const { t, outs } = sheet,
      out = outs.pop();
    if (!out) return null; // reading one takes a while; the next can be drawn meanwhile, up to three of them
    try {
      aside({ v, p, set }, () => still(shot, t, out, w, h));
      return pixels(await R.readRenderTargetPixelsAsync(out, 0, 0, w, h), w, h, gpu);
    } finally {
      outs.push(out);
    }
  }

  /* ---------- getting ready ----------
     Another vehicle, place, light or shot is shown when all it needs is there; until then the picture goes on as it was. needs: what makes a difference to that. known: what each vehicle has been made ready for. shown: what the picture in use shows. job: what is being made ready, a few thousandths of a second after every picture; main: the picture waits for it, it is not just for a button */
  let entry = null;
  const ids = new Map(),
    placeOf = id => PLACES.find(p => p.id === id) || PLACES[0],
    needs = (p, set, seat) => {
      const l = lightOf(p, set),
        c = (shots.find(c => c.id === seat) || shots[0]).shot;
      if (!ids.has(l)) ids.set(l, ids.size);
      return [ids.get(l), !!c.inside, c.rig].join();
    };
  let job = null,
    shown = null,
    read = null,
    drawn = 0,
    full = 0,
    row = Promise.resolve();
  const turns = [],
    turn = () => new Promise(ok => (full ? setTimeout(ok) : turns.push(ok))),
    go = () => {
      for (const f of turns.splice(0)) f();
    };
  /* one after the other, and at full speed: no picture is drawn meanwhile */
  const inTurn = f => {
    full++;
    const p = row
      .then(f)
      .then(idle)
      .finally(() => {
        if (!--full) {
          fresh = 1;
          grade.pause();
        }
      });
    row = p.catch(() => {});
    return p;
  };
  /* does f with another vehicle or in another place, without the picture in use noticing */
  function aside(q, f) {
    const was = here,
      had = last,
      v = V,
      cut = fresh,
      at0 = lastAt;
    if (q.v !== V) bring(q.v);
    enter(q.p, q.set);
    shine.aside(true);
    try {
      return f();
    } finally {
      R.setRenderTarget(null);
      if (v !== V) bring(v);
      if (was && shown) enter(was, had);
      shine.aside(false);
      shine.forget();
      fresh = cut;
      lastAt = at0;
      grade.pause();
    } // the time this took says nothing about how fast the device is
  }
  /* everything there is, also what is out of sight at the moment, and flames */
  const bench = { t: new Frames(16, 16), out: new T.RenderTarget(8, 8, { depthBuffer: false }) };
  function whole(q) {
    const cut = [];
    S.traverse(m => {
      if (m.isMesh && m.frustumCulled) {
        cut.push(m);
        m.frustumCulled = false;
      }
    });
    const hid = fire.list.map(f => f.mesh);
    try {
      still(q.seat, bench.t, bench.out, 8, 8, () => {
        for (const m of hid) m.visible = true;
        seen.rehearse(S, cam2);
      });
      if (!shown) {
        photo.rehearse(bench.out);
        way.fit(fromCar(cam2), V.box, false, 1, 1);
        way.draw(R, bench.out.texture, bench.t.A, 0.5, null);
        const [a, b] = (bench.over ||= over.sheets(8, 8));
        over.note(R, bench.t.A, fromCar(cam2), a);
        over.blend(R, a, b, { kind: 'car', k: 0 }, fromCar(cam2), null);
        over.lines(R, fromCar(cam2), { a: 0, b: 0, beam: 0, part: 1, on: a, W: 8, H: 8, fine: 1 }, null);
      }
    } finally {
      for (const m of cut) m.frustumCulled = true;
      for (const m of hid) m.visible = false;
    }
  }
  const nameOf = (m, q) => {
    if (m.isQuadMesh) return 'film';
    let r = m;
    while (r.parent && r !== q.v.root) r = r.parent;
    return r === q.v.root ? m.name : 'place';
  };
  async function prepare(q) {
    if (job) job.off = true;
    job = Object.assign(q, { done: 0, all: 0, part: 0, what: '' });
    const t0 = performance.now(),
      had = early.made;
    try {
      /* What only shows once something else is there, such as shadows, is found by looking again */
      for (let round = 0; round < 5; round++) {
        await turn();
        if (q.off) return;
        const made = early.made,
          todo = aside(q, () => {
            shine.forget(true);
            try {
              return early.look(() => whole(q));
            } finally {
              shine.forget(true);
            }
          }),
          n = todo.length;
        q.all += n;
        if (n && !round) say('begin', '編譯著色器', { 車: q.v.id || '其他車的材質', 場景: q.p.id, ...q.set, 視角: q.seat, 要做: n });
        while (todo.length) {
          const until = performance.now() + (shown && !full ? 7 : 45);
          aside(q, () => {
            still(q.seat);
            do {
              const t = todo.shift();
              q.what = nameOf(t.object, q);
              early.make(t);
              q.done++;
              if (!round) q.part = 0.95 * (1 - todo.length / n);
            } while (todo.length && performance.now() < until);
          });
          await turn();
          if (q.off) return;
        }
        await early.settled();
        if (q.off) return;
        if (early.made === made) break;
      }
    } catch (e) {
      console.error('3D', e);
    } // then the picture itself will tell
    if (q.done) say('note', '編譯著色器：好了', { 做了: q.done, 新的: early.made - had, ms: Math.round(performance.now() - t0) });
    q.v.known.add(q.k);
    if (job === q) job = null;
  }
  /* Behind the start screen: whatever can be chosen, for the vehicle in use, and then the shaders that only other vehicles need. No picture is drawn meanwhile.  list: { place, air, seat } of all there is; Of the lights of a place only those are gone through that differ in what is drawn at all: under the sun or not, with a wet road, with lamps. The others take the same shaders with other figures (dev/turns.mjs all looks after that).  tell({ part, done, all, q }): how far it is, q: one of the list, or nothing for the other vehicles. alone: without those for other vehicles */
  async function stock(list, tell, alone) {
    if (!V || dead) return;
    const todo = new Map(),
      kinds = new Map(),
      same = new Map();
    for (const q of list) {
      const p = placeOf(q.place),
        k = needs(p, q.air, q.seat),
        l = lightOf(p, q.air),
        c = !!shots.find(c => c.id === q.seat).shot.inside;
      todo.set(k, { v: V, p, set: q.air, seat: q.seat, k, q, kind: [p.id, !!l.wet, !!l.lamps, !!l.dark, c, shots.find(c => c.id === q.seat).shot.rig].join() });
      kinds.set([!!p.mirror, !!l.wet, !!l.sun, c].join(), k);
    }
    const other = alone ? [] : Veh.scraps().map(v => Object.assign(v, { id: '', known: new Set() })),
      mine = [...todo.values()].filter(j => !V.known.has(j.k)),
      own = V,
      jobs = [
        ...mine.filter(j => {
          const l = same.get(j.kind);
          if (l) l.push(j.k);
          else same.set(j.kind, [j.k]);
          return !l;
        }),
        ...other.flatMap(v => [...kinds.values()].map(k => ({ ...todo.get(k), v, q: null })))
      ];
    let i = 0;
    full++;
    try {
      for (const j of jobs) {
        if (dead) break;
        await tell({ part: i / jobs.length, done: i, all: jobs.length, q: j.q });
        await inTurn(() => prepare(j));
        if (j.v === own && own.known.has(j.k)) for (const k of same.get(j.kind) || []) own.known.add(k);
        i++;
      }
    } finally {
      if (!--full) {
        fresh = 1;
        grade.pause();
      }
      for (const v of other) v.free();
    }
  }
  const report = () => {
      const m = lacks();
      return tr ? { step: 'make', part: 1, ...m, quiet: true } : m;
    },
    lacks = () =>
      state === 'loading'
        ? { step: 'read', ...read }
        : job && job.main
          ? { step: 'make', part: job.part, done: job.done, all: job.all, what: job.what, place: job.p.name }
          : drawn && !next
            ? null
            : { step: 'wait' };
  /* tune: how good and how fluent the picture is to be: render/quality.js, set(). cap: for tests, a small share of the pixels and nothing that takes long; fix: the same with everything, and nothing changes by itself */
  const tune = o => {
    grade.set(o);
    fresh = 1;
  };
  let laps = 0,
    dialT = 1,
    lastAt = new T.Vector3(),
    lastTime = 0,
    last;
  /* busy: something is changing or being made ready. alive: something in the picture moves though the vehicle stands: rain, the hand that holds the camera beside the road, or the rider and the springs that have not come to rest yet */
  const busy3 = () => !!(tr || entry || job || next || full || !drawn || eye.gliding || state === 'loading'),
    alive = () => !mild && (!!air?.wet || C.use?.rig === 'road' || springs.moves || !!V?.rider?.moves);
  /* one picture, and what it costs. A shader that only shows to be missing while the picture is drawn holds it up */
  let told = 0;
  const shoot = (...a) => {
    const n = drawn;
    let ok = false;
    cost.picture(() => {
      ok = frame(...a);
      return drawn > n;
    });
    if (early.late.length > told) {
      say('warn', '畫到一半才發現少了著色器', {
        缺的: early.late.slice(told, told + 8).join('、'),
        共: early.late.length - told,
        場景: here?.id,
        視角: a[0].seat
      });
      told = early.late.length;
    }
    return ok;
  };
  const stats = () => {
    const { level, pixels, down, own } = grade.given;
    return {
      ...cost.figures,
      shaders: early.made,
      size: mine ? `${mine.A.width}×${mine.A.height}` : '',
      level,
      share: pixels,
      down,
      own,
      shapes: shapes.now,
      eye: cam.matrixWorld.elements.slice(12, 15)
    };
  };
  return {
    load,
    spare,
    invite: others.invite,
    frame: shoot,
    stats,
    clock: cost.clock,
    snap,
    stock,
    report,
    busy: busy3,
    alive,
    get drawn() {
      return drawn;
    },
    lens: () => ({
      view: [...cam.matrixWorldInverse.elements],
      proj: [...cam.projectionMatrix.elements],
      eye: cam.matrixWorld.elements.slice(12, 15),
      s: lastAt.x
    }),
    grab: eye.grab,
    turn: eye.turn,
    zoom: eye.zoom,
    home: eye.home,
    ear: eye.ear,
    state: () => (dead ? 'none' : state),
    wants: () => want,
    cap: x => grade.cap(x),
    tune,
    gpu,
    ready: () => !dead && state === 'ready',
    debug: () => ({
      V,
      S,
      cam,
      C,
      at: shine.at,
      get A() {
        return mine && mine.A;
      },
      R,
      gpu,
      seen: seen.debug,
      shine: shine.debug,
      flames: fire.list,
      quality: grade.given,
      info: R.info.render,
      late: early.late,
      made: early.made
    }),
    pause() {
      grade.pause();
      fresh = 1;
      if (next && tr) change();
      finish();
    },
    /* whether that vehicle stands there, all of it, and nothing is on its way any more */ stands: id =>
      !!V && V.id === id && !next && !tr && !!shown && drawn > 0,
    bang: fire.bang,
    /* the way in: arrive() shows the white void, arrive(true) lets the picture come together in it, and resolves when the vehicle stands. arriving: whether that is still going on */ arrive(
      go
    ) {
      if (!go) entry = { t: 0, go: false, fit: false };
      else if (entry)
        return new Promise(ok => {
          entry.go = true;
          entry.stands = ok;
        });
    },
    arriving: () => !!entry,
    fix(x) {
      grade.fix(x);
      frame.fixed = true;
    }
  };
}
