/* What vehicles are made of: paint, glass, rubber, metal, lamps, and the patterns on some of them */
import * as T from '../../../three.js';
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
  varying,
  vec2,
  vec3
} from '../../../three.js';
import { KINDS } from '../render/matter/kinds.js';
import { Skin } from '../render/matter/skin.js';
import { occ } from '../render/screen/index.js';
import { C, own } from '../render/tools/nodes.js';

/* shared by every material: the baked soft shadow, moving reflections of lamps overhead, and patterns made from the position on the vehicle */
export const radius = own(0.33, ({ material }) => material.userData.R ?? 0.33),
  vOb = varying(positionGeometry),
  open = occ(0.55); // open: the vehicle has occlusion baked in already, so less of the one from the picture
/* a material of the vehicle.  tint: a pattern, one of those below. All vehicles use the same few shaders; what differs are figures. That is why nothing may be exactly 0 which is above 0 elsewhere: three.js makes another shader for that */
export const M = (o, tint, R) => {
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
export const TREAD = tinted(c => {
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
export function materials(col = {}) {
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
