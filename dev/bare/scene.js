/* A scene without a vehicle and without a road, drawn with nothing but src/view3d/render/: an open square with pillars and a gate, and a few simple things that go round on it, each with lamps of its own.
   It shows that the renderer can be taken to another page, and how little that takes: a place made of mat(), what moves as Mover, and the steps of draw() for every picture. dev/bare.mjs draws it and looks whether the light is right; index.html shows it. */
import * as T from '../../three.js';
import { cameraPosition, dot, float, floor, fract, max, mix, normalize, select, smoothstep, step, vec2, vec3 } from '../../three.js';
import { skyAt } from '../../src/view3d/render/lights/dome.js';
import { Frames, Mover, lighting, picture, screen } from '../../src/view3d/render/index.js';
import { mat } from '../../src/view3d/render/matter/index.js';
import { many, solid } from '../../src/view3d/render/matter/placing.js';
import { Skin } from '../../src/view3d/render/matter/skin.js';
import { noise } from '../../src/view3d/render/tools/noise.js';

/* the light: the table that src/README.md describes */
export const LIGHT = {
  day: {
    sun: {
      at: [0.5, 0.62, 0.4],
      light: [4.4, 4.1, 3.6],
      sky: [0.62, 0.78, 1.02],
      horizon: [1.05, 1.12, 1.2],
      ground: [0.3, 0.28, 0.24],
      above: [
        [0.54, 0.8, 1.2],
        [0.21, 0.43, 0.92],
        [0.08, 0.21, 0.58]
      ],
      glow: [
        [0.42, 0.38, 0.28],
        [3, 2.8, 2.4]
      ]
    },
    fog: 0.002,
    exposure: 1.05,
    beam: 0
  },
  night: {
    sun: {
      at: [0.18, 0.95, 0.26],
      light: [0, 0, 0],
      sky: [0.03, 0.037, 0.06],
      horizon: [0.05, 0.05, 0.06],
      ground: [0.012, 0.011, 0.01],
      above: [
        [0.04, 0.045, 0.07],
        [0.02, 0.024, 0.045],
        [0.008, 0.012, 0.028]
      ],
      glow: [
        [0, 0, 0],
        [0, 0, 0]
      ]
    },
    fog: 0.002,
    dust: 0.004,
    exposure: 2.3,
    beam: 2.4
  }
};

/* ---------- the place ---------- */
const PILLARS = 12,
  RING = 17;
function square() {
  const G = new T.Group();
  /* slabs of stone, two metres wide, with joints between them */
  const floorOf = ({ W }) => {
    const q = W.xz.div(2).toVar(),
      slab = floor(q),
      at = fract(q).sub(0.5).abs(),
      joint = smoothstep(0.485, 0.495, max(at.x, at.y)).toVar(),
      n = noise(W.xz.mul(0.05)).toVar(),
      odd = fract(dot(slab, vec2(0.618, 0.382))).toVar();
    return { color: mix(vec3(0.34, 0.33, 0.31), vec3(0.27, 0.27, 0.28), odd).mul(n.g.mul(0.5).add(0.75)).mul(joint.mul(-0.6).add(1)), gloss: odd.mul(0.25).add(0.25), open: joint.mul(-0.5).add(1) };
  };
  const ground = solid(new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat(floorOf));
  ground.userData.endless = true;
  G.add(ground);
  const sky = solid(new T.SphereGeometry(900, 24, 12), mat(({ P }) => ({ glow: skyAt(normalize(P.sub(cameraPosition))) }), { kind: 'light', side: T.BackSide, nohaze: true, far: true }));
  sky.userData.sky = true;
  G.add(sky);
  /* k: 0 stone, 1 painted metal */
  const stone = mat(({ W, k }) => ({ color: select(k.lessThan(0.5), vec3(0.52, 0.49, 0.44), vec3(0.12, 0.2, 0.3)).mul(noise(W.xy.add(W.zz).mul(0.2)).g.mul(0.4).add(0.8)), gloss: k.mul(0.5).add(0.15), metal: k.mul(0.4) }), { inst: 1, casts: 1 });
  const box = new T.BoxGeometry(1, 1, 1),
    list = Array.from({ length: PILLARS }, (_, i) => {
      const a = (i / PILLARS) * 2 * Math.PI;
      return [RING * Math.cos(a), 2, RING * Math.sin(a), -a, 0.9, 4, 0.9, 0];
    });
  G.add(many(box, stone, [...list, [0, 4.6, -7, 0, 10, 0.5, 1.2, 1], [-4.7, 2.2, -7, 0, 0.5, 4.4, 1, 1], [4.7, 2.2, -7, 0, 0.5, 4.4, 1, 1]]));
  return G;
}

/* ---------- what moves ---------- */
/* a shape as movers take it: with the attribute ao, how much open sky each point sees */
const part = (g, x, y, z, sky = 1) => {
  g.translate(x, y, z);
  g.setAttribute('ao', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(sky), 1));
  return g;
};
/* A trolley: a body, a mast and four wheels.  long, high, wide: metres, colour */
function trolley({ long, high, wide, colour }) {
  const root = new T.Group(),
    R = 0.28,
    paint = new Skin({ color: new T.Color(...colour), metalness: 0.1, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06 }),
    rubber = new Skin({ color: new T.Color(0.02, 0.02, 0.02), roughness: 0.85 }),
    lit = [new T.Color(1, 0.95, 0.85), new T.Color(1, 0.04, 0.02)].map(emissive => new Skin({ color: new T.Color(0.1, 0.1, 0.1), emissive, emissiveIntensity: 0 })),
    add = (g, m) => {
      const q = new T.Mesh(g, m);
      q.castShadow = true;
      q.frustumCulled = false;
      root.add(q);
      return q;
    };
  add(part(new T.BoxGeometry(long, high * 0.45, wide), 0, high * 0.225 + 0.2, 0), paint);
  add(part(new T.BoxGeometry(long * 0.35, high * 0.5, wide * 0.8), -long * 0.1, high * 0.7 + 0.15, 0), paint);
  const x = long * 0.34,
    wheels = [x, -x].flatMap(x =>
      [1, -1].map(s => {
        const q = add(part(new T.CylinderGeometry(R, R, 0.2, 24).rotateX(Math.PI / 2), 0, 0, 0), rubber);
        q.position.set(x, R, s * (wide / 2));
        return q;
      })
    );
  const y = high * 0.3 + 0.2,
    z = wide * 0.36;
  for (const s of [1, -1]) {
    add(part(new T.BoxGeometry(0.04, 0.12, 0.2), long / 2 + 0.01, y, s * z), lit[0]);
    add(part(new T.BoxGeometry(0.04, 0.1, 0.16), -long / 2 - 0.01, y, s * z), lit[1]);
  }
  const box = new T.Box3(new T.Vector3(-long / 2 - 0.03, 0, -wide / 2 - 0.1), new T.Vector3(long / 2 + 0.03, high * 0.95 + 0.15, wide / 2 + 0.1)),
    mover = new Mover({
      root,
      box,
      size: {
        half: [long / 2, box.max.y, box.max.z],
        head: new T.Vector3(long / 2 + 0.03, y, z),
        tail: new T.Vector3(-long / 2 - 0.03, y, z),
        wheels: [x, -x].map(x => ({ x, r: R })),
        between: [wide / 2 - 0.1, wide / 2 + 0.1],
        track: wide / 2
      }
    });
  return {
    mover,
    root,
    /* at: x and z in the world, turn: which way it faces, v: metres a second, s: metres it has come, beam: how strong its headlamps are */
    go({ at, turn, v, s, beam }) {
      root.position.set(at[0], 0, at[1]);
      root.rotation.y = turn;
      for (const w of wheels) w.rotation.z = -s / R;
      Object.assign(mover, { speed: v, head: beam, tail: beam ? 0.8 : 0 });
      lit[0].emissiveIntensity = beam ? 9 : 0;
      lit[1].emissiveIntensity = beam ? 4 : 0;
    }
  };
}
const SET = [
  { long: 2.6, high: 1.5, wide: 1.3, colour: [0.55, 0.03, 0.02] },
  { long: 1.8, high: 1.8, wide: 1, colour: [0.02, 0.12, 0.5] },
  { long: 3.4, high: 1.2, wide: 1.4, colour: [0.5, 0.35, 0.02] }
];

/* ---------- drawing it ---------- */
export async function create(canvas, { webgl = false } = {}) {
  const R = new T.WebGPURenderer({ canvas, antialias: false, forceWebGL: webgl });
  await R.init();
  R.autoClear = false;
  R.outputColorSpace = T.LinearSRGBColorSpace;
  R.toneMapping = T.NoToneMapping;
  const S = new T.Scene(),
    cam = new T.PerspectiveCamera(42, 1, 0.1, 2000),
    G = square(),
    all = SET.map(trolley);
  S.add(G, ...all.map(q => q.root));
  /* parts of all there is, for pictures taken from elsewhere: render/index.js, lighting() */
  const alone = f => {
    const show = (c, pick) => {
      for (const q of S.children) q.visible = pick(q);
      R.render(S, c);
      for (const q of S.children) q.visible = true;
    };
    f({
      place: c => show(c, q => q === G),
      others: c => show(c, q => q !== all[0].root),
      mover: c => show(c, q => q === all[0].root),
      all: c => show(c, () => true)
    });
  };
  const light = lighting(R, alone),
    seen = screen(R),
    photo = picture(R),
    now = new T.Matrix4(),
    back = new T.Matrix4(),
    STILL = new T.Vector3();
  let on = null,
    first = true,
    table = null,
    time = 0;
  return {
    R,
    movers: all,
    set(name) {
      table = LIGHT[name];
      light.place(table, G);
      first = true;
    },
    size(w, h) {
      R.setPixelRatio(1);
      R.setSize(w, h, false);
      on?.dispose();
      on = new Frames(w, h);
      seen.size(w, h);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      first = true;
    },
    /* One picture.  dt: seconds since the one before.  from, at: where the camera stands and what it looks at.  spin: how far round the things have come, in parts of a whole turn.  there: how many of them there are */
    draw(dt, { from = [9, 4.2, 10], at = [0, 0.8, 0], spin = time * 0.05, there = all.length } = {}) {
      time += dt;
      const r = 5.2,
        v = first ? 0 : 2 * Math.PI * r * 0.05;
      all.forEach((q, i) => {
        const a = (spin + i / all.length) * 2 * Math.PI;
        q.mover.there = q.root.visible = i < there;
        q.go({ at: [r * Math.cos(a), -r * Math.sin(a)], turn: a + Math.PI / 2, v, s: spin * 2 * Math.PI * r, beam: table.beam });
      });
      cam.position.set(...from);
      cam.lookAt(...at);
      cam.updateMatrixWorld();
      light.moment({ at: [0, 0, 0], time });
      light.before({ cam, on, movers: all.slice(0, there).map(q => q.mover), first });
      now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      back.copy(now).invert();
      if (first) on.was.copy(now);
      light.view({ now, was: on.was, moved: STILL, since: first ? 0 : dt });
      seen.before(S, cam, { start: first });
      R.setRenderTarget(on.A);
      R.setClearColor(0, 0);
      R.clear();
      R.render(S, cam);
      const scene = seen.after(on.A, cam);
      for (const m of light.movers) m?.moved();
      photo.finish(on, null, {
        scene,
        depth: on.A.depthTexture,
        width: on.A.width,
        height: on.A.height,
        now,
        back,
        was: on.was,
        cam,
        lens: { soft: 0, blur: 0, clear: 1e4, fade: 40, edge: 0.2 },
        tall: 1,
        dt,
        time,
        first,
        about: STILL,
        speed: v,
        moved: STILL,
        lamps: [],
        pipes: [],
        warm: 0,
        exposure: table.exposure
      });
      on.was.copy(now);
      first = false;
    }
  };
}
