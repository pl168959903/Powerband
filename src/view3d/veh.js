/* 3D vehicles: loads the finished models and gives them their materials. */
import * as T from '../../three.js';
import {
  Fn,
  abs,
  atan,
  cos,
  dot,
  float,
  floor,
  fract,
  length,
  materialColor,
  max,
  mix,
  mod,
  normalView,
  normalize,
  positionGeometry,
  select,
  sin,
  smoothstep,
  texture,
  varying,
  vec2,
  vec3
} from '../../three.js';
import { model } from '../io/models.js';
import { rider } from '../io/rider.js';
import { clamp } from '../util.js';
import { glasses } from './glasses.js';
import { LAMP, needles, unpack } from './packed.js';
import { lowest, panels } from './panel.js';
import { crisp } from './render/detail/crisp.js';
import { KINDS } from './render/matter/kinds.js';
import { Skin } from './render/matter/skin.js';
import { Mover } from './render/movers.js';
import { ready as slimmer, slim } from './render/shadows/slim.js';
import { C, own } from './render/tools/nodes.js';
import { sit } from './rider.js';
import { BODIES, occ } from './render/screen/index.js';

const cache = new Map();
/* the figures of a part as three.js takes them */
function shape({ pos, nor, ao, uv, ix, box, ball }) {
  const g = new T.BufferGeometry(),
    put = (k, a, n, unit) => g.setAttribute(k, new T.BufferAttribute(a, n, unit));
  put('position', pos, 3);
  put('normal', nor, 4, true);
  put('ao', ao, 1);
  if (uv) put('uv', uv, 2);
  g.setIndex(new T.BufferAttribute(ix, 1));
  g.boundingBox = new T.Box3(new T.Vector3(...box[0]), new T.Vector3(...box[1]));
  g.boundingSphere = new T.Sphere(new T.Vector3(ball[0], ball[1], ball[2]), ball[3]);
  return g;
}
const ready = async raw => {
  await slimmer();
  for (const p of raw.parts) {
    p.g = shape(p);
    p.g.userData.slim = slim(p.g);
    p.g.userData.rigid = true;
    for (const k of ['pos', 'nor', 'ao', 'uv', 'ix']) delete p[k];
  }
  return raw.glb ? unpack(raw) : raw;
};
/* one that says where to sit gets the rider that all share, in place of the one that is part of its own model */
const seated = async h => {
  if (h.meta.sit) {
    h.figure = await rider();
    h.parts = h.parts.filter(p => !p.rider);
  }
  return h;
};
/* tell: how much of the file is here, see io/models.js. The last few are kept */
const load = (url, tell) => {
  if (!cache.has(url)) {
    cache.set(url, model(url, tell).then(ready).then(seated));
    cache.get(url).catch(() => cache.delete(url));
    if (cache.size > 6) cache.delete(cache.keys().next().value);
  }
  return cache.get(url);
};

/* shared by every material: the baked soft shadow, moving reflections of lamps overhead, and patterns made from the position on the vehicle */
const radius = own(0.33, ({ material }) => material.userData.R ?? 0.33),
  vOb = varying(positionGeometry),
  open = occ(0.55); // open: the vehicle has occlusion baked in already, so less of the one from the picture
/* a material of the vehicle.  tint: a pattern, one of those below. All vehicles use the same few shaders; what differs are figures. That is why nothing may be exactly 0 which is above 0 elsewhere: three.js makes another shader for that */
const M = (o, tint, R) => {
    const m = new Skin({ ...o, metalness: o.metalness || 1e-6, emissiveIntensity: o.emissiveIntensity || 1e-6 }),
      { clearcoat: coat, metalness: metal, roughness: rough } = m;
    if (tint) m.colorNode = tint;
    if (!m.transparent) m.aoNode = open;
    Object.assign(m.userData, { R, shine: !m.transparent && (coat > 0.5 || (metal > 0.7 && rough < 0.36)) ? 1 : 0 });
    return m; // shine: whether reflections are looked for in the picture; only worth it where the surface is smooth
  },
  P = M;
const tinted = f => Fn(() => f(materialColor.rgb.toVar()))();
const HEX = tinted(() => {
  const q = vec2(vOb.z, vOb.y).mul(52),
    r = vec2(1, 1.732),
    h = r.mul(0.5),
    a = mod(q, r).sub(h).toVar(),
    b = mod(q.sub(h), r).sub(h).toVar(),
    g = abs(select(dot(a, a).lessThan(dot(b, b)), a, b)).toVar();
  return mix(vec3(0.045), vec3(0.002), smoothstep(0.07, 0.12, float(0.5).sub(max(dot(g, normalize(r)), g.x))));
});
const TREAD = tinted(c => {
  const r = length(vOb.xy).toVar(),
    g = fract(atan(vOb.y, vOb.x).mul(9.55).add(abs(vOb.z).mul(9))),
    rim = smoothstep(0.985, 1, r.div(radius)).toVar();
  return c
    .mul(
      rim
        .mul(0.55)
        .mul(smoothstep(0.12, 0, abs(g.sub(0.5))))
        .mul(smoothstep(0.03, 0.05, abs(vOb.z)))
        .oneMinus()
    )
    .mul(
      smoothstep(0.0008, 0, abs(fract(r.mul(45)).sub(0.5)).mul(0.02))
        .mul(0.35)
        .mul(rim.oneMinus())
        .add(1)
    );
});
const CARBON = tinted(c => {
  const q = select(abs(normalView.y).greaterThan(0.6), vOb.xz, vOb.xy.add(vOb.zz)).mul(190).toVar(),
    f = floor(q).toVar();
  return c.mul(
    select(mod(f.x.add(f.y), 4).lessThan(2), sin(q.x.mul(3.14)), cos(q.y.mul(3.14)))
      .mul(0.5)
      .add(0.5)
      .mul(1.1)
      .add(0.55)
  );
});
const DISC = tinted(c => {
  const r = length(vOb.xy).toVar(),
    q = vec2(atan(vOb.y, vOb.x).mul(5.73).add(r.mul(40)), r.mul(62)),
    h = length(
      fract(q)
        .sub(0.5)
        .mul(vec2(r.mul(((0.175 * 62) / 5.73) * 3.2), 1))
    );
  return c.mul(mix(0.2, 1, smoothstep(0.16, 0.22, h))).mul(sin(r.mul(2600)).mul(0.08).add(0.92));
});
const FLAKES = tinted(c =>
    c.mul(
      fract(sin(dot(floor(vOb.mul(900)), vec3(12.99, 78.23, 37.7))).mul(43758.5))
        .mul(0.22)
        .add(0.9)
    )
  ),
  BURNT = tinted(c => mix(c, vec3(0.16, 0.13, 0.3), smoothstep(0, 1, sin(vOb.x.mul(14)).mul(0.5).add(0.5)).mul(0.5)));
const paint = c => {
  const metal = c.finish === 'metal',
    matt = c.finish === 'matt',
    pearl = c.finish === 'pearl';
  return P(
    {
      color: C(c.hex),
      metalness: metal ? 0.55 : pearl ? 0.28 : 0,
      roughness: matt ? 0.55 : metal ? 0.34 : 0.42,
      clearcoat: matt ? 0.15 : 1,
      clearcoatRoughness: matt ? 0.6 : 0.025,
      envMapIntensity: 1
    },
    metal ? FLAKES : null
  );
};
function materials(col = {}) {
  const c = h => ({ hex: h, finish: col.finish }),
    two = 2,
    m = {
      paint: paint(col),
      paint2: paint({ hex: col.hex2 || '#111214', finish: col.finish2 || 'solid' }),
      paint3: paint({ hex: col.hex3 || '#c9cbcc', finish: col.finish3 || 'solid' }),
      paint4: paint({ hex: col.hex4 || '#b01018', finish: 'solid' }),
      glass: P({
        color: 0x0a0d0f,
        roughness: 0.04,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.01,
        transparent: true,
        opacity: 0.62,
        side: T.DoubleSide
      }),
      tint: P({ color: 0x040506, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.01 }),
      screen: P({
        color: 0x20262a,
        roughness: 0.04,
        clearcoat: 1,
        clearcoatRoughness: 0.01,
        transparent: true,
        opacity: 0.34,
        side: T.DoubleSide,
        depthWrite: false
      }),
      gloss: P({ color: 0x060607, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04 }),
      black: M({ color: 0x0d0d0e, roughness: 0.62 }),
      rubber: M({ color: 0x0a0a0a, roughness: 0.85 }),
      gap: M({ color: 0x010101, roughness: 1 }),
      well: M({ color: 0x050505, roughness: 1, side: T.DoubleSide }),
      grey: M({ color: 0x3b3d40, roughness: 0.5, metalness: 0.3 }),
      grille: M({ color: 0x0a0a0a, roughness: 0.6 }, HEX),
      carbon: P({ color: 0x1a1b1d, roughness: 0.35, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 }, CARBON),
      seat: M({ color: 0x111113, roughness: 0.78 }),
      leather: M({ color: C(col.seat || '#1a1614'), roughness: 0.62 }),
      inside: M({ color: 0x141416, roughness: 0.9 }),
      skin: M({ color: C(col.suit || '#16171a'), roughness: 0.68 }),
      skin2: M({ color: C(col.suit2 || '#d8d9da'), roughness: 0.62 }),
      shell: P({ color: C(col.helmet || '#e4e5e6'), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.02 }),
      cloth: M({ color: C('#1c2433'), roughness: 0.86 }),
      flesh: M({ color: C('#a57a60'), roughness: 0.6 }),
      tyre: M({ color: 0x0b0b0c, roughness: 0.82 }, TREAD, col.R || 0.33),
      rim: M({ color: C(col.rim || '#b9bcc0'), roughness: col.rimR || 0.28, metalness: col.rimM === undefined ? 0.85 : col.rimM }),
      rim2: M({ color: C(col.rim2 || '#17181a'), roughness: 0.35, metalness: 0.5 }),
      chrome: M({ color: 0xd8dadd, roughness: 0.06, metalness: 1 }),
      metal: M({ color: 0x9a9da1, roughness: 0.32, metalness: 1 }),
      alu: M({ color: 0x8d9094, roughness: 0.42, metalness: 0.9 }),
      dark: M({ color: 0x26282b, roughness: 0.4, metalness: 0.8 }),
      titan: M({ color: 0x8c8078, roughness: 0.28, metalness: 1 }, BURNT),
      burnt: M({ color: 0x3a2c26, roughness: 0.45, metalness: 0.9 }),
      gold: M({ color: C(col.gold || '#b8862e'), roughness: 0.3, metalness: 0.95 }),
      frame: M({ color: C(col.frame || '#121315'), roughness: 0.4, metalness: col.frameM === undefined ? 0.3 : col.frameM }),
      case: M({ color: C(col.case || '#2a2c2f'), roughness: 0.5, metalness: 0.55 }),
      spring: M({ color: C(col.spring || '#c8a21e'), roughness: 0.4, metalness: 0.3 }),
      disc: M({ color: 0xb4b7ba, roughness: 0.38, metalness: 0.8 }, DISC),
      caliper: P({ color: C(col.caliper || '#8f1016'), roughness: 0.4, clearcoat: 0.6 }),
      exh: M({ color: 0x0c0a09, roughness: 0.95, side: T.DoubleSide }),
      mirror: M({ color: 0xffffff, roughness: 0.02, metalness: 1, looking: true }),
      /* lamps by what they do: red never lights (reflectors, trim, unlit lens), tail with the lights, stop with the brakes, ledr with both; led whenever the ignition is on, bulb with the headlamps */
      red: P({ ...KINDS.lens, color: C('#7a0508'), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 }),
      ...Object.fromEntries(
        ['ledr', 'tail', 'stop'].map(k => [
          k,
          P({ ...KINDS.lens, color: C('#8a0808'), roughness: 0.25, clearcoat: 1, emissive: C('#ff0a04'), emissiveIntensity: 0 })
        ])
      ),
      needle: P({ color: C('#8a0808'), roughness: 0.4, emissive: C('#ff1a08'), emissiveIntensity: 0.9 }),
      amber: P({ ...KINDS.lens, color: C('#c25a06'), roughness: 0.25, clearcoat: 1 }),
      clear: P({ color: C('#9aa0a5'), roughness: 0.12, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.01 }),
      lens: P({ color: C('#1d2023'), roughness: 0.1, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.01 }),
      reflector: M({ color: 0xcfd3d6, roughness: 0.12, metalness: 1 }),
      led: P({ color: 0xffffff, roughness: 0.3, emissive: C('#eaf2ff'), emissiveIntensity: 0 }),
      bulb: P({ color: 0xffffff, roughness: 0.2, clearcoat: 1, emissive: C('#fff0d8'), emissiveIntensity: 0 }),
      plate: M({ color: 0xd9dadb, roughness: 0.5 }),
      white: M({ color: 0xc9cacb, roughness: 0.5 }),
      dash: M({ color: 0x000000, roughness: 0.3, emissive: C('#9fc4ff'), emissiveIntensity: 0.5 })
    };
  return m;
}
/* live instruments of a motorcycle, on the model's own display. Cars have theirs in panel.js */
function dials(body, m, p, eye) {
  if (!p) return null;
  const c = document.createElement('canvas'),
    W = 320,
    H = 200;
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  const a = p.g.boundingBox || (p.g.computeBoundingBox(), p.g.boundingBox),
    hz = p.n === 'half' ? a.max.z : (a.max.z - a.min.z) / 2,
    at = new T.Vector3((a.min.x + a.max.x) / 2, (a.min.y + a.max.y) / 2, p.n === 'half' ? 0 : (a.min.z + a.max.z) / 2),
    up = new T.Vector3(a.max.x - a.min.x, a.max.y - a.min.y, 0);
  let w = hz * 2,
    h = up.length();
  if (w < 0.03 || h < 0.02) return null;
  h = Math.min(Math.max(h, w * 0.5), w * 0.7);
  up.normalize();
  const n = new T.Vector3(-up.y, up.x, 0),
    mt = new T.MeshBasicNodeMaterial({ map: t, toneMapped: false });
  mt.color.setScalar(0.85);
  const q = new T.Mesh(new T.PlaneGeometry(w, h), mt);
  q.matrixAutoUpdate = false;
  q.matrix.makeBasis(new T.Vector3(0, 0, 1), up, n).setPosition(at.addScaledVector(n, 0.004));
  /* nothing of the vehicle may cover it: seen from the driver's eye it keeps its place and size, but comes nearer until it stands in front of the hood */
  if (eye) {
    const e = new T.Vector3(...eye),
      ray = new T.Raycaster(),
      d = new T.Vector3(),
      near = [];
    for (const k of body.children) {
      if (!k.material || !k.material.color || /glass|screen|skin|helmet|cloth|flesh|lining/.test(k.name)) continue;
      const I = k.geometry.index.array,
        V = k.geometry.attributes.position.array,
        z = k.scale.z;
      for (let i = 0; i < I.length; i++) {
        const o = I[i - (i % 3)] * 3,
          a = I[i] * 3;
        if (Math.abs(V[o] - at.x) < 0.3 && Math.abs(V[o + 1] - at.y) < 0.3 && Math.abs(V[o + 2] * z - at.z) < 0.3) near.push(V[a], V[a + 1], V[a + 2] * z);
      }
    }
    const on = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicNodeMaterial({ side: T.DoubleSide }));
    let f = 1;
    on.geometry.setAttribute('position', new T.Float32BufferAttribute(near, 3));
    const nx = 5,
      ny = 4;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        d.set((i / (nx - 1) - 0.5) * w * 0.98, (j / (ny - 1) - 0.5) * h * 0.98, 0)
          .applyMatrix4(q.matrix)
          .sub(e);
        const l = d.length();
        ray.set(e, d.divideScalar(l));
        ray.near = l * 0.72;
        ray.far = l;
        const k = ray.intersectObject(on, false)[0];
        if (k) f = Math.min(f, (k.distance - 0.004) / l);
      }
    if (f < 1) {
      at.sub(e).multiplyScalar(f).add(e);
      w *= f;
      h *= f;
      q.geometry = new T.PlaneGeometry(w, h);
      q.matrix.setPosition(at);
    }
  }
  if (eye) {
    const u = up
      .clone()
      .normalize()
      .multiplyScalar(-h / 2)
      .add(at);
    m.low = Math.atan2(u.y - eye[1], Math.hypot(u.x - eye[0], u.z - eye[2]));
  } // how far down its lower edge lies
  body.add(q);
  /* a real round clock in the middle of the display: figures left and right of it */
  const mid = (m.clk || []).some(q => Math.abs(q[2]) < 0.02 && Math.abs(q[0] - at.x) < 0.08 && w > q[3] * 3);
  if (mid)
    return o => {
      const F = '"Barlow Semi Condensed",sans-serif';
      g.fillStyle = '#05070a';
      g.fillRect(0, 0, W, H);
      g.textBaseline = 'alphabetic';
      g.textAlign = 'center';
      g.fillStyle = '#f4f8ff';
      g.font = `700 50px ${F}`;
      g.fillText(Math.round(o.v * 3.6), W * 0.125, H * 0.56);
      g.fillStyle = '#ffb02e';
      g.fillText(o.gear || 'N', W * 0.875, H * 0.56);
      g.fillStyle = '#8fa3b8';
      g.font = `600 19px ${F}`;
      g.fillText('km/h', W * 0.125, H * 0.7);
      t.needsUpdate = true;
    };
  return o => {
    const r = Math.min(1, o.rpm / (o.max || 8000)),
      red = (o.red || 7000) / (o.max || 8000),
      S = H / 128;
    g.fillStyle = '#05070a';
    g.fillRect(0, 0, W, H);
    const N = 40;
    for (let i = 0; i < N; i++) {
      const x = 12 + (i * (W - 24)) / N,
        on = i / N < r,
        hot = i / N >= red,
        hh = 20 * S + i * 0.5 * S;
      g.fillStyle = on ? (hot ? '#ff3a24' : '#e8f1ff') : hot ? '#4a1410' : '#1d242d';
      g.fillRect(x, 44 * S - hh + 6, (W - 24) / N - 2.5, hh);
    }
    g.fillStyle = '#f4f8ff';
    g.textBaseline = 'alphabetic';
    g.font = `700 ${58 * S}px "Barlow Semi Condensed",sans-serif`;
    g.textAlign = 'right';
    g.fillText(Math.round(o.v * 3.6), W * 0.6, 112 * S);
    g.font = `600 ${17 * S}px "Barlow Semi Condensed",sans-serif`;
    g.textAlign = 'left';
    g.fillStyle = '#8fa3b8';
    g.fillText('km/h', W * 0.625, 112 * S);
    g.fillText(Math.round(o.rpm / 10) * 10, 14, 112 * S);
    g.fillStyle = '#ffb02e';
    g.textAlign = 'right';
    g.font = `700 ${50 * S}px "Barlow Semi Condensed",sans-serif`;
    g.fillText(o.cvt ? 'D' : o.gear || 'N', W - 14, 110 * S);
    t.needsUpdate = true;
  };
}
/* round instruments with real needles.  list = [x, y, z, radius, tilt, 'v' speed | 'n' engine speed, top of the scale, sweep from, to, lift, inner radius, width, small window: 1 gear 2 distance 3 speed, look: f face, i ink, m panel round the hub, h needle].  kind 'l' is a flat display instead */
function clocks(body, list) {
  const S = 256,
    F = '"Barlow Semi Condensed","Arial Narrow",Arial,sans-serif',
    all = list.map(([x, y, z, r, tilt, kind, top, a0, a1, lift, ri, wide, win, st = {}]) => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d'),
        t = new T.CanvasTexture(c);
      t.colorSpace = T.SRGBColorSpace;
      crisp(t, 4);
      const s = Math.sin((tilt * Math.PI) / 180),
        k = Math.cos((tilt * Math.PI) / 180),
        n = new T.Vector3(-k, s, 0),
        G = new T.Group();
      G.matrixAutoUpdate = false;
      G.matrix.makeBasis(new T.Vector3(0, 0, wide), new T.Vector3(s, k, 0), n).setPosition(x + n.x * lift, y + n.y * lift, z);
      G.name = 'clock';
      const ao = q => {
          q.setAttribute('ao', new T.BufferAttribute(new Float32Array(q.attributes.position.count).fill(0.92), 1));
          return q;
        },
        flat = kind === 'l',
        face = new T.Mesh(
          ao(flat ? new T.PlaneGeometry(2 * r, 2 * r) : new T.RingGeometry(Math.max(1e-4, ri * r), r, 48)),
          M({ map: t, roughness: 0.5, emissive: C('#ffffff'), emissiveMap: t, emissiveIntensity: 0.32 })
        );
      const f = ri || -0.16,
        h = new T.Shape(
          [
            [-0.045, f],
            [0.045, f],
            [0.014, 0.84],
            [-0.014, 0.84]
          ].map(q => new T.Vector2(q[0] * r, q[1] * r))
        ),
        hand = new T.Mesh(ao(new T.ShapeGeometry(h)), M({ color: C('#e8391c'), roughness: 0.5, emissive: C('#ff3a1c'), emissiveIntensity: 0.55 }));
      hand.position.z = 0.0014;
      hand.visible = !flat;
      G.add(face, hand);
      if (!ri && !flat) {
        const b = new T.Mesh(ao(new T.CylinderGeometry(r * 0.11, r * 0.12, 0.0024, 20)), M({ color: 0x0b0b0c, roughness: 0.5 }));
        b.rotation.x = Math.PI / 2;
        b.position.z = 0.0012;
        G.add(b);
      }
      body.add(G);
      if (st.h) {
        hand.material.color = C(st.h);
        hand.material.emissive = C(st.h);
        hand.material.emissiveIntensity = 0.25;
      }
      return { g, t, hand, kind, top, a0, a1, ri, wide, win, st, key: '', u: 0 };
    });
  const paint = (q, max, red, txt) => {
    const { g } = q,
      R = S / 2,
      at = u => ((q.a0 + (q.a1 - q.a0) * u) * Math.PI) / 180,
      n = q.kind === 'n',
      N = n ? max / 1000 : max / 20,
      m = n ? 2 : 4,
      ink = q.st.i || '#eef1f3';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = q.st.f || '#07080a';
    g.fillRect(0, 0, S, S);
    g.translate(R, R);
    if (q.kind === 'l') {
      const [a, b] = txt.split(' ');
      g.scale(1 / q.wide, 1);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = ink;
      g.font = `700 104px ${F}`;
      g.fillText(a, 0, -R * 0.34);
      g.font = `700 62px ${F}`;
      g.fillText(b, 0, R * 0.36);
      g.font = `600 24px ${F}`;
      g.fillText('km/h', 0, R * 0.74);
      return;
    }
    if (q.st.m) {
      const w = R * 0.47;
      g.fillStyle = q.st.m;
      g.beginPath();
      g.arc(0, -R * 0.02, w, Math.PI, 0);
      g.lineTo(w, R * 0.72);
      g.quadraticCurveTo(0, R * 0.98, -w, R * 0.72);
      g.fill();
    }
    if (n) {
      g.strokeStyle = '#d3200f';
      g.lineWidth = 9;
      g.beginPath();
      g.arc(0, 0, R * 0.92, at(red / max) - Math.PI / 2, at(1) - Math.PI / 2);
      g.stroke();
    }
    for (let i = 0; i <= N * m; i++) {
      const big = i % m === 0,
        a = at(i / (N * m));
      g.save();
      g.rotate(a);
      g.fillStyle = ink;
      g.fillRect(big ? -2 : -1, -R * 0.965, big ? 4 : 2, R * (big ? 0.13 : 0.07));
      g.restore();
    }
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const every = n ? 1 : N > 11 ? 2 : 1,
      rr = q.ri || q.st.m ? 0.74 : 0.7;
    g.font = `600 ${q.ri || q.st.m ? 25 : n && N > 11 ? 27 : 30}px ${F}`;
    for (let i = 0; i <= N; i += every) {
      const a = at(i / N);
      g.save();
      g.translate(Math.sin(a) * R * rr, -Math.cos(a) * R * rr);
      g.scale(1 / q.wide, 1);
      g.fillText(n ? i : i * 20, 0, 0);
      g.restore();
    }
    if (q.ri) return;
    g.save();
    g.scale(1 / q.wide, 1);
    g.fillStyle = q.st.m ? '#f6e6c4' : '#aeb6bc';
    g.font = `600 19px ${F}`;
    g.fillText(n ? '×1000 r/min' : 'km/h', 0, -R * 0.34);
    if (q.win && q.st.m) {
      g.fillStyle = '#241a18';
      g.fillRect(-52, R * 0.2, 104, 58);
      g.fillStyle = '#f2e3c2';
      g.font = `700 46px ${F}`;
      g.fillText(txt, 0, R * 0.2 + 31);
    } else if (q.win) {
      const w = q.win === 1 ? 40 : 86,
        y = R * 0.46;
      g.fillStyle = q.win === 2 ? '#131517' : '#a9b7a4';
      g.fillRect(-w / 2, y - 17, w, 34);
      g.fillStyle = q.win === 2 ? '#e6e9ea' : '#12160f';
      g.font = `700 ${q.win === 2 ? 25 : 32}px ${F}`;
      g.fillText(txt, 0, y + 1);
    }
    g.restore();
  };
  return (o, dt) => {
    for (const q of all) {
      const max = q.kind === 'n' ? Math.ceil((o.max || 8000) / 1000) * 1000 : q.top,
        v = Math.abs(o.v) * 3.6,
        to = Math.max(0, Math.min(1.03, (q.kind === 'n' ? o.rpm : v) / max)),
        txt = q.kind === 'l' ? `${o.gear || 'N'} ${Math.round(v)}` : q.win === 1 ? String(o.gear || 'N') : q.win === 3 ? String(Math.round(v)) : '012846',
        key = [max, o.red, q.win || q.kind === 'l' ? txt : ''].join();
      if (key !== q.key) {
        q.key = key;
        paint(q, max, o.red || max, txt);
        q.t.needsUpdate = true;
      }
      q.u += (to - q.u) * (1 - Math.exp(-Math.min(0.1, dt) * 16));
      q.hand.rotation.z = (-(q.a0 + (q.a1 - q.a0) * q.u) * Math.PI) / 180;
    }
  };
}
const RED = /^(ledr|tail|stop)$/; // the lamps with coloured glass
/* returns the vehicle with +x ahead, +y up, +z to the right: body (moves on its springs) and wheels are separate */
function make(head, col) {
  const own = (head.own || []).map(d => {
      if (!d) return null;
      const m = M({ ...d.o, ...(RED.test(d.role) && KINDS.lens) });
      m.name = d.name;
      if (d.o.aoMap) m.aoNode = open.mul(texture(d.o.aoMap).r);
      return m;
    }),
    role = k => own.filter((m, i) => m && head.own[i].role === k);
  const root = new T.Group(),
    body = new T.Group(),
    M0 = head.meta,
    R = M0.R || [0.33],
    mats = materials({ ...col, R: R[0] }),
    hub = [0, 1].map(i => {
      const p = new T.Group();
      p.position.set(M0.ax[i], R[i], 0);
      root.add(p);
      return p;
    }),
    bb = new T.Box3(),
    lampB = { f: [], r: [] };
  own.forEach((m, i) => {
    if (m) mats['own' + i] = m;
  });
  mats.tyre2 = M({ color: 0x0b0b0c, roughness: 0.82 }, TREAD, R[1] || R[0]);
  root.add(body);
  /* what goes up and down with a wheel but does not turn: the lower half of the fork, mudguard, brake calipers; the swing arm (parts with arm: 0 front, 1 rear) */
  const arms = head.parts.some(p => p.arm !== undefined)
    ? [0, 1].map(() => {
        const g = new T.Group();
        root.add(g);
        return g;
      })
    : null;
  const spin = [[], []];
  /* parts that move on the body: pop-up headlamps (up with the lights) and a wing that rises with speed.  meta = [pivot x, pivot y, degrees, lift, from m/s] */
  const mv = {};
  for (const k of ['pop', 'wing'])
    if (M0[k]) {
      const g = new T.Group();
      g.name = k;
      g.position.set(M0[k][0], M0[k][1], 0);
      g.userData = { u: 0, a: (M0[k][2] * Math.PI) / 180, dy: M0[k][3] || 0, v: M0[k][4] || 0, y: M0[k][1] };
      body.add(g);
      mv[k] = g;
    }
  const hands = needles(body, M0.needles),
    shiny = []; // shiny: its looking glasses, see glasses.js
  for (const p of head.parts) {
    const w = p.n === 'wf' ? 0 : p.n === 'wr' ? 1 : -1,
      mt = own[p.own] || mats[w === 1 && p.m === 'tyre' ? 'tyre2' : p.m] || mats.black,
      twin = p.n !== 'full' && p.n !== 'needle' && !p.once,
      put = (g, flip) => {
        const m = new T.Mesh(p.g, mt);
        m.castShadow = !/glass|screen|gap/.test(p.m) && !(own[p.own] && mt.transparent);
        m.receiveShadow = true;
        m.name = p.m;
        if (flip) m.scale.z = -1;
        if (/glass|screen/.test(p.m)) m.renderOrder = 3;
        g.add(m);
        return m;
      };
    if (p.n === 'needle') put(hands.groups[p.needle]);
    else if (w < 0) {
      const G = p.arm !== undefined ? arms[p.arm] : mv[p.n] || body,
        put2 = f => {
          const q = put(G, f);
          if (mv[p.n]) q.position.set(-M0[p.n][0], -M0[p.n][1], 0);
        };
      if (mt === mats.mirror && G === body) shiny.push({ g: p.g, twin });
      else {
        put2();
        if (twin) put2(true);
      }
      if (!/skin|helmet|cloth|flesh/.test(p.m)) bb.union(p.g.boundingBox);
      const q = p.g.boundingBox,
        cz = twin ? (q.min.z + q.max.z) / 2 : 0,
        c = new T.Vector3((q.min.x + q.max.x) / 2, (q.min.y + q.max.y) / 2, cz);
      if (/^(led|bulb)$/.test(p.m) && q.max.x > 0) {
        c.setX(q.max.x);
        if (p.n === 'pop') {
          const s = Math.sin(mv.pop.userData.a),
            o = Math.cos(mv.pop.userData.a),
            X = c.x - M0.pop[0],
            Y = c.y - M0.pop[1];
          c.set(M0.pop[0] + X * o - Y * s, M0.pop[1] + X * s + Y * o, cz);
        }
        lampB.f.push([p.m === 'bulb' ? 2 : 1, c]);
      } else if (/^(ledr|tail|stop)$/.test(p.m) && q.min.x < 0) lampB.r.push([p.m === 'stop' ? 1 : 2, c.setX(q.min.x)]);
    } else if (M0.z && M0.z[w])
      for (const s of p.side ? [p.side] : [1, -1]) {
        let h = spin[w].find(q => q.userData.s === s);
        if (!h) {
          h = new T.Group();
          h.userData.s = s;
          h.position.z = s * M0.z[w];
          hub[w].add(h);
          spin[w].push(h);
        }
        put(h, s < 0 && !p.side);
      }
    else {
      let h = spin[w][0];
      if (!h) {
        h = new T.Group();
        hub[w].add(h);
        spin[w].push(h);
      }
      put(h);
    }
  }
  /* number plate: text painted over the blank plates, front and rear.  look.plate = [text, paper, ink] */
  if (col.plate)
    for (const p of head.parts)
      if (p.m === 'plate' && p.n === 'full') {
        const P = p.g.attributes.position,
          uv = new Float32Array(P.count * 2),
          B = [1, -1].map(s => {
            const b = new T.Box3(),
              q = new T.Vector3();
            for (let i = 0; i < P.count; i++) if (P.getX(i) * s > 0) b.expandByPoint(q.fromBufferAttribute(P, i));
            return b;
          }),
          z = b => [b.max.z - b.min.z, b.max.y - b.min.y],
          a = B.find(b => !b.isEmpty());
        if (!a || z(a)[0] < 0.1 || z(a)[1] < 0.05) break;
        for (let i = 0; i < P.count; i++) {
          const f = P.getX(i) > 0,
            b = B[f ? 0 : 1],
            u = (P.getZ(i) - b.min.z) / (z(b)[0] || 1);
          uv[2 * i] = f ? 1 - u : u;
          uv[2 * i + 1] = (P.getY(i) - b.min.y) / (z(b)[1] || 1);
        }
        p.g.setAttribute('uv', new T.BufferAttribute(uv, 2));
        const [text, paper, ink] = col.plate,
          c = document.createElement('canvas'),
          h = 128,
          w = (c.width = Math.round(h * Math.min(3.2, z(a)[0] / z(a)[1])));
        c.height = h;
        const g = c.getContext('2d');
        g.fillStyle = paper;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = g.fillStyle = ink;
        g.lineWidth = 3;
        g.strokeRect(5, 5, w - 10, h - 10);
        g.font = `700 ${h * 0.74}px "Barlow Semi Condensed","Arial Narrow",Arial,sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const k = Math.min(1, (w - 26) / g.measureText(text).width);
        g.translate(w / 2, h * 0.54);
        g.scale(k, 1);
        g.fillText(text, 0, 0);
        const t = (mats.plate.map = new T.CanvasTexture(c));
        t.colorSpace = T.SRGBColorSpace;
        crisp(t, 4);
        mats.plate.color.set(0xffffff);
        mats.plate.needsUpdate = true;
      }
  /* the shell seen from inside: roof lining, pillars and doors, only for the driver's view */
  for (const m of [mats.glass, ...role('glass')]) {
    m.userData.surface = BODIES[2];
    m.transparent = true;
  }
  const lining = M({ color: C('#3a3b3e'), roughness: 0.95, side: T.BackSide }),
    inner = [];
  for (const m of [...body.children])
    if (/^(paint\d?|gloss|black|carbon|chrome|grey|alu|gap|body)$/.test(m.name)) {
      const q = new T.Mesh(m.geometry, lining);
      q.scale.copy(m.scale);
      q.visible = false;
      q.name = 'lining';
      body.add(q);
      inner.push(q);
    }
  mats.lining = lining;
  const pick = l => (l.length ? l.sort((a, b) => b[0] - a[0])[0][1] : null);
  let was = false;
  /* where the picture is taken from in the driver's seat.  On a sports bike the head is right above the instruments, which would put them out of sight, so there it moves back */
  let eye = M0.eye ? [...M0.eye] : null;
  const face = head.parts.find(p => p.m === 'dash');
  if (eye && M0.bike) {
    eye[0] -= 0.1;
    eye[1] -= 0.1;
    if (face) {
      const a = face.g.boundingBox;
      eye[0] = Math.min(eye[0], (a.min.x + a.max.x) / 2 - Math.max(0.3, eye[1] - (a.min.y + a.max.y) / 2));
    }
    if (M0.hand) eye[0] = Math.min(eye[0], M0.hand[0] - 0.42 * (eye[1] - M0.hand[1]));
    else if (M0.bars) eye[0] = Math.min(eye[0], M0.bars[0] - 0.74 * (eye[1] - M0.bars[1])); /* far enough back to have both hands in view */
  }
  const seen = glasses(shiny, eye);
  if (seen.geometry) {
    const q = new T.Mesh(seen.geometry, mats.mirror);
    q.name = 'mirror';
    q.receiveShadow = true;
    body.add(q);
  }
  /* the rider's own head must not stand in their view: those faces are left out while the picture is taken from there */
  const heads = [];
  if (M0.bike && M0.eye)
    for (const q of body.children) {
      const g = q.geometry;
      if (!g) continue;
      const ud = g.userData || (g.userData = {});
      if (!ud.all) {
        const ix = g.index.array,
          P = g.attributes.position.array,
          E = M0.eye,
          keep = [];
        for (let i = 0; i < ix.length; i += 3) {
          const a = ix[i] * 3,
            b = ix[i + 1] * 3,
            c = ix[i + 2] * 3,
            x = (P[a] + P[b] + P[c]) / 3 - E[0] + 0.07,
            y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - E[1],
            z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - E[2];
          if (
            x * x + y * y + z * z > 0.0441 &&
            ((x - 0.17) / 0.19) ** 4 + (y / 0.18) ** 4 + (z / 0.155) ** 4 > 1 &&
            (P[a] - eye[0]) ** 2 + (P[a + 1] - eye[1]) ** 2 + (P[a + 2] - eye[2]) ** 2 > 0.04
          )
            keep.push(ix[i], ix[i + 1], ix[i + 2]);
        }
        ud.all = g.index;
        ud.own = keep.length === ix.length ? g.index : new T.BufferAttribute(new ix.constructor(keep), 1);
      }
      g.setIndex(ud.all);
      if (ud.own !== ud.all) heads.push(g);
    }
  /* the space it takes up, wheels and both sides included (bb knows only one side) */
  const wide = Math.max(-bb.min.z, bb.max.z),
    box = new T.Box3(
      new T.Vector3(Math.min(bb.min.x, ...hub.map((p, i) => p.position.x - R[i])), 0, -wide),
      new T.Vector3(Math.max(bb.max.x, ...hub.map((p, i) => p.position.x + R[i])), Math.max(bb.max.y, M0.top || 0), wide)
    );
  const man = head.figure ? sit(head.figure, M0, mats) : null;
  if (man) {
    body.add(man.group);
    man.along();
    const p = man.pos;
    for (let i = 0; i < p.length; i += 3) {
      box.min.x = Math.min(box.min.x, p[i]);
      box.max.y = Math.max(box.max.y, p[i + 1]);
      box.max.z = Math.max(box.max.z, Math.abs(p[i + 2]));
    }
    box.min.z = -box.max.z;
    man.pose({ v: 0, on: false }, 0, 0);
  }
  const drawn = M0.panels ? panels(body, M0.panels, M) : M0.clk ? clocks(body, M0.clk) : null,
    glow = Object.fromEntries(Object.keys(LAMP).map(k => [k, role(k)])),
    panes = [mats.glass, ...role('glass')].map(m => ({ m, opacity: m.opacity, mirrors: m.envMapIntensity, side: m.side }));
  /* The springs. front, rear: how far each end is pressed together, in metres, lift: how far the front wheel is off the road, in radians. The front wheel moves along the fork (meta.frontArm, a point and the way up; straight up without it), the rear one round the pivot of the swing arm (meta.rearArm). The rear wheel stays where it is, the front one on the road, and the body goes where that leaves it */
  const set = [0, 0, 0],
    F0 = M0.frontArm?.[0],
    P0 = M0.rearArm?.[0],
    fork = F0 ? [F0[3], F0[4]].map(v => v / Math.hypot(F0[3], F0[4])) : [0, 1],
    [x0, x1] = M0.ax,
    [y0, y1] = [R[0], R[1] ?? R[0]];
  function ride(front, rear, lift) {
    set[0] = front;
    set[1] = rear;
    set[2] = lift;
    let turn = 0,
      X = x1,
      Y = y1 + rear;
    if (P0) {
      const a = x1 - P0[0],
        b = y1 - P0[1],
        l = Math.hypot(a, b),
        g = Math.PI - Math.asin(clamp((b + rear) / l, -1, 1));
      turn = g - Math.PI + Math.asin(b / l);
      X = P0[0] + Math.cos(g) * l;
    }
    const fx = x0 + front * fork[0],
      fy = y0 + front * fork[1],
      dx = fx - X,
      dy = fy - Y,
      a = Math.asin((y0 - y1) / Math.hypot(dx, dy)) - Math.atan2(dy, dx) + lift,
      c = Math.cos(a),
      s = Math.sin(a),
      px = x1 - (c * X - s * Y),
      py = y1 - (s * X + c * Y),
      put = (g, r, x, y) => {
        g.rotation.z = r;
        g.position.set(x, y, 0);
      };
    put(body, a, px, py);
    hub[0].position.set(px + c * fx - s * fy, py + s * fx + c * fy, 0);
    if (arms) {
      put(arms[0], a, px + (c * fork[0] - s * fork[1]) * front, py + (s * fork[0] + c * fork[1]) * front);
      if (P0) {
        const C = Math.cos(a + turn),
          S = Math.sin(a + turn);
        put(arms[1], a + turn, px + c * P0[0] - s * P0[1] - (C * P0[0] - S * P0[1]), py + s * P0[0] + c * P0[1] - (S * P0[0] + C * P0[1]));
      } else put(arms[1], a, px, py + rear);
    }
  }
  let steps = 0;
  const V = {
    root,
    body,
    hub,
    spin,
    eye,
    arms,
    ride,
    stand: set,
    glasses: seen.list,
    /* where a point of the body is now */
    at(p, out) {
      const c = Math.cos(body.rotation.z),
        s = Math.sin(body.rotation.z);
      return out.set(body.position.x + c * p.x - s * p.y, body.position.y + s * p.x + c * p.y, p.z);
    },
    meta: M0,
    mats,
    half: Math.max(0.2, M0.bike ? 0.36 : wide * 0.93),
    top: man ? box.max.y : M0.top || bb.max.y,
    box,
    lamp: M0.lamp ? new T.Vector3(...M0.lamp) : pick(lampB.f),
    rearLamp: M0.lampR ? new T.Vector3(...M0.lampR) : pick(lampB.r),
    /* blurs: the wheel turns so fast that the picture before is of no use for smoothing this one */
    turn(a) {
      for (const k of [0, 1])
        for (const h of spin[k]) {
          const z = -a / R[k];
          h.userData.blurs = Math.abs(z - h.rotation.z) > 0.1;
          h.rotation.z = z;
        }
    },
    /* the rider, if the vehicle has one that moves: see rider.js */
    rider: man,
    /* on: headlamps and tail lamps, brake: on the brakes, key: ignition on (daytime running lights) */
    lights(on, brake, key) {
      const set = (k, x) => {
        for (const m of [mats[k], ...glow[k]]) m.emissiveIntensity = x || 1e-6;
      };
      set('led', on ? 9 : key ? 3 : 0);
      set('bulb', on ? 9 : 0);
      set('tail', on ? 2.5 : 0);
      set('stop', brake ? 7.5 : 0);
      set('ledr', brake ? 7.5 : on ? 2.5 : 0);
    },
    move(dt, on, v) {
      for (const k in mv) {
        const g = mv[k],
          u = g.userData,
          to = k === 'pop' ? +!!on : v > u.v ? 1 : v < u.v * 0.75 ? 0 : u.to || 0,
          d = dt / (k === 'pop' ? 0.7 : 1.6);
        u.to = to;
        u.u = dt ? u.u + Math.max(-d, Math.min(d, to - u.u)) : to;
        const s = u.u * u.u * (3 - 2 * u.u);
        g.rotation.z = u.a * s;
        g.position.y = u.y + u.dy * s;
      }
    },
    dials: M0.panels ? null : dials(body, M0, face, eye),
    low: M0.panels && eye ? lowest(M0.panels[0], eye) : M0.low || 0,
    clocks:
      drawn && hands.move
        ? (o, dt) => {
            drawn(o, dt);
            hands.move(o, dt);
          }
        : drawn || hands.move,
    driver(inside) {
      if (inside === was) return;
      was = inside;
      for (const q of inner) q.visible = inside && !M0.bike;
      for (const g of heads) g.setIndex(inside ? g.userData.own : g.userData.all);
      for (const { m: g, opacity, mirrors, side } of panes) {
        g.opacity = inside ? Math.min(0.1, opacity) : opacity;
        g.envMapIntensity = inside ? 0.35 : mirrors;
        g.side = inside ? T.FrontSide : side;
        g.needsUpdate = true;
        g.userData.surface = inside ? null : BODIES[2];
      }
    },
    /* how it stands on its springs, roughly: its shadows are drawn anew when this changes */
    stands() {
      const { position: p, rotation: r } = body,
        k = (x, n) => Math.round(x * n);
      return [k(p.x, 300), k(p.y, 300), k(r.z, 600), ...Object.values(mv).map(g => k(g.rotation.z, 60)), man?.moves ? ++steps >> 1 : 0].join();
    },
    /* gives back what the graphics chip holds for it */
    free() {
      this.mover.free();
      for (const m of Object.values(mats)) m.dispose();
      for (const t of head.pictures || []) t.dispose();
      seen.geometry?.dispose();
    }
  };
  /* as the lights see it: render/movers.js */
  V.mover = new Mover({
    root,
    body,
    box,
    glasses: V.glasses,
    stands: () => V.stands(),
    size: {
      half: [M0.L / 2, V.top, V.half],
      track: M0.bike ? 0 : M0.z?.[1] || V.half * 0.82,
      between: M0.bike ? [0, 0.11] : [V.half * 0.62, V.half * 1.02],
      wheels: [0, 1].map(i => ({ x: M0.ax[i], r: R[i] ?? R[0] })),
      head: V.lamp || new T.Vector3(M0.L / 2, 0.65, M0.bike ? 0 : 0.6),
      tail: V.rearLamp || new T.Vector3(-M0.L / 2, 0.8, M0.bike ? 0 : 0.6)
    }
  });
  return V;
}
/* Two vehicles, a car and a motorcycle, that are nothing but a scrap of every material in every place it can have. Whoever has the shaders for these two has them for all vehicles: scene.js makes them ready at the start (stock).
   dev/turns.mjs all tells when a vehicle needs one that is missing here */
export function scraps() {
  const at = (x, y, z) => ({
    pos: new Float32Array([x, y, z, x + 0.3, y + 0.2, z, x, y + 0.3, z + 0.3]),
    nor: new Int16Array([0, 0, 32767, 0, 0, 0, 32767, 0, 0, 0, 32767, 0]),
    ao: new Float32Array(3).fill(1),
    ix: new Uint16Array([0, 1, 2]),
    box: [
      [x, y, z],
      [x + 0.3, y + 0.3, z + 0.3]
    ],
    ball: [x + 0.15, y + 0.15, z + 0.15, 0.3]
  });
  return [false, true].map(bike => {
    const kinds = Object.keys(materials()),
      parts = [];
    for (const m of kinds) {
      if (m === 'dash' && !bike) continue;
      parts.push({ n: m === 'dash' || m === 'plate' ? 'full' : 'half', m, ...at(0.4, 0.5, 0.1) });
    }
    for (const n of ['pop', 'wing', 'wf', 'wr']) for (const m of ['paint', 'black', 'tyre', 'rim']) parts.push({ n, m, ...at(0, 0.1, 0) });
    const face = [0.3, 0.9, 0],
      meta = {
        L: 3,
        ax: [1, -1],
        z: bike ? undefined : [0.7, 0.7],
        R: [0.3, 0.3],
        nose: 1.5,
        tail: -1.5,
        eye: [-0.3, 1, -0.2],
        exh: [[-1.4, 0.3, 0.1, 0.04]],
        pop: [0.4, 0.5, 40],
        wing: [0.4, 0.5, 10, 0.05, 20],
        ...(bike
          ? {
              bike: 1,
              clk: [
                [...face, 0.04, 38, 'n', 0, -130, 130, 0.004, 0, 1, 1],
                [...face, 0.04, 38, 'l', 200, -130, 130, 0.004, 0, 1, 3]
              ]
            }
          : { panels: [{ at: face, tilt: 24, size: [200, 100], light: 0.5, draw: [] }] })
      };
    return make({ meta, parts: parts.map(p => ({ ...p, g: shape(p) })) }, { plate: ['A', '#fff', '#000'], finish: 'metal' }); // metal: the one paint with a pattern of its own
  });
}
export { load, make, materials };
