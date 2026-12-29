/* The vehicle for the new renderer: materials and assembly as in src/view3d/veh.js, for a car seen from outside. */
import * as T from 'three/webgpu';
import { Fn, float, vec2, vec3, abs, max, floor, fract, mod, mix, step, smoothstep, dot, normalize, reflect, pow, sin, cos, atan, length, clamp, attribute, varying, positionGeometry, positionWorld, normalWorld, normalView, cameraPosition, uniform, diffuseContribution, specularColorBlended, select } from 'three/tsl';
import { U } from './light.js';

const C = h => new T.Color(h), raw = h => new T.Color().setHex(h, T.LinearSRGBColorSpace), vAo = varying(attribute('ao', 'float')), vOb = varying(positionGeometry);
const BODY = { strong: 1.3, high: 2.6, long: 1.2, side: 1.9, every: 5, c: vec3(1, .96, .88) };      // the lamps as the bodywork shows them, see lamps.body in src/view3d/places/garage.js
/* the standard light model, and on top of it the occlusion baked into the model and the rows of lamps that slide over the body.
   three.js gives reflections from the picture (SSR) only to the base layer; paint shows them in its clear coat, so they go there too */
class Light extends T.PhysicalLightingModel {
  constructor(m) { super(m.useClearcoat); this.m = m; }
  indirectSpecular(b) { const s = b.context.indirectSpecular; if (this.clearcoat && s && !this.m.transparent) { const r = s.toVar(); this.clearcoatRadiance.assign(this.clearcoatRadiance.mul(r.a.oneMinus()).add(r.rgb)); } super.indirectSpecular(b); }
  ambientOcclusion(b) {
    super.ambientOcclusion(b); const { reflectedLight: L } = b.context, { m } = this, so = smoothstep(0, .75, vAo).toVar(); L.indirectDiffuse.mulAssign(mix(vAo.mul(vAo), vAo, .5)); L.indirectSpecular.mulAssign(so); if (this.clearcoat) this.clearcoatSpecularIndirect.mulAssign(so);
    const coat = this.clearcoat, k0 = coat ? .012 : .03 + m.roughness * .25, gain = coat ? 1 : 1.05 - m.roughness, { strong, high, long, side, every, c } = BODY;
    const P = positionWorld, N = normalWorld, V = normalize(P.sub(cameraPosition)), R = reflect(V, N).toVar(), fr = pow(max(0, dot(V.negate(), N)).oneMinus(), 5).mul(.96).add(.04), wx = P.x.add(U.s), t = float(high).sub(P.y).div(max(.02, R.y)).toVar(), ed = t.mul(k0).add(.05).toVar(), px = abs(fract(wx.add(R.x.mul(t)).div(every)).sub(.5)).mul(every), hz = P.z.add(R.z.mul(t));
    const on = smoothstep(ed.add(long * .5), float(long * .5).sub(ed), px).mul(smoothstep(ed.add(.13), float(.13).sub(ed.mul(.6)), abs(abs(hz).sub(side)))).mul(step(.02, R.y)), spec = c.mul(strong * gain).mul(on).mul(so).mul(m.metalness > .7 ? specularColorBlended : vec3(fr)).div(t.mul(k0 * 6).add(1)); (coat ? this.clearcoatSpecularDirect : L.directSpecular).addAssign(spec);
    const d = float(0).toVar(), k = floor(wx.div(every)); for (const i of [-1, 0, 1]) { const D = vec3(k.add(i + .5).mul(every).sub(wx), float(high).sub(P.y), select(P.z.greaterThan(0), float(side), float(-side)).sub(P.z)).toVar(); d.addAssign(max(0, dot(normalize(D), N)).div(dot(D, D).mul(.035).add(1))); } L.directDiffuse.addAssign(c.mul(strong * .05).mul(d).mul(mix(.3, 1, so)).mul(diffuseContribution));
  }
}
class Skin extends T.MeshPhysicalNodeMaterial { setupLightingModel() { return new Light(this); } }
/* tint: what is done to the colour, as in veh.js.  shine: whether reflections are looked for in the picture; only worth it where the surface is smooth */
function M({ color, map, ...o }, tint) {
  const m = new Skin(); Object.assign(m, o); if (o.emissive) m.emissive = o.emissive; m.color = typeof color === 'number' ? raw(color) : color; if (map) m.map = map;
  if (tint) { const c = uniform(m.color); m.colorNode = Fn(() => tint(c.toVar()))(); } m.userData.shine = !m.transparent && (m.clearcoat > .5 || m.metalness > .7 && m.roughness < .36) ? 1 : 0; return m;
}
const hex = () => { const q = vec2(vOb.z, vOb.y).mul(52), r = vec2(1, 1.732), h = r.mul(.5), a = mod(q, r).sub(h).toVar(), b = mod(q.sub(h), r).sub(h).toVar(), g = abs(select(dot(a, a).lessThan(dot(b, b)), a, b)).toVar(); return mix(vec3(.045), vec3(.002), smoothstep(.07, .12, float(.5).sub(max(dot(g, normalize(r)), g.x)))); };
const tread = R => c => { const r = length(vOb.xy).toVar(), g = fract(atan(vOb.y, vOb.x).mul(9.55).add(abs(vOb.z).mul(9))), rim = smoothstep(.985, 1, r.div(R)).toVar(); return c.mul(rim.mul(.55).mul(smoothstep(.12, 0, abs(g.sub(.5)))).mul(smoothstep(.03, .05, abs(vOb.z))).oneMinus()).mul(smoothstep(.0008, 0, abs(fract(r.mul(45)).sub(.5)).mul(.02)).mul(.35).mul(rim.oneMinus()).add(1)); };
const carbon = c => { const q = select(abs(normalView.y).greaterThan(.6), vOb.xz, vOb.xy.add(vOb.zz)).mul(190).toVar(), f = floor(q); return c.mul(select(mod(f.x.add(f.y), 4).lessThan(2), sin(q.x.mul(3.14)), cos(q.y.mul(3.14))).mul(.5).add(.5).mul(1.1).add(.55)); };
const disc = c => { const r = length(vOb.xy).toVar(), q = vec2(atan(vOb.y, vOb.x).mul(5.73).add(r.mul(40)), r.mul(62)), h = length(fract(q).sub(.5).mul(vec2(r.mul(.175 * 62 / 5.73 * 3.2), 1))); return c.mul(mix(.2, 1, smoothstep(.16, .22, h))).mul(sin(r.mul(2600)).mul(.08).add(.92)); };
const flake = c => c.mul(fract(sin(dot(floor(vOb.mul(900)), vec3(12.99, 78.23, 37.7))).mul(43758.5)).mul(.22).add(.9)), burn = c => mix(c, vec3(.16, .13, .30), smoothstep(0, 1, sin(vOb.x.mul(14)).mul(.5).add(.5)).mul(.5));
const paint = c => { const metal = c.finish === 'metal', matt = c.finish === 'matt', pearl = c.finish === 'pearl'; return M({ color: C(c.hex), metalness: metal ? .55 : pearl ? .28 : 0, roughness: matt ? .55 : metal ? .34 : .42, clearcoat: matt ? .15 : 1, clearcoatRoughness: matt ? .6 : .025 }, metal ? flake : null); };
function materials(col = {}) {
  const D = T.DoubleSide, lamp = o => M({ color: C('#8a0808'), roughness: .25, clearcoat: 1, emissive: C('#ff0a04'), emissiveIntensity: 0, ...o }), Q = { roughness: 1, metalness: 0 }, S = (color, roughness, metalness = 0, t) => M({ color, roughness, metalness }, t);
  return {
    paint: paint(col), paint2: paint({ hex: col.hex2 || '#111214', finish: col.finish2 || 'solid' }), paint3: paint({ hex: col.hex3 || '#c9cbcc', finish: col.finish3 || 'solid' }), paint4: paint({ hex: col.hex4 || '#b01018', finish: 'solid' }),
    glass: M({ ...Q, color: 0x0a0d0f, roughness: .04, clearcoat: 1, clearcoatRoughness: .01, transparent: true, opacity: .62, side: D }), tint: M({ color: 0x040506, roughness: .05, clearcoat: 1, clearcoatRoughness: .01 }), screen: M({ color: 0x20262a, roughness: .04, clearcoat: 1, clearcoatRoughness: .01, transparent: true, opacity: .34, side: D, depthWrite: false }),
    gloss: M({ color: 0x060607, roughness: .25, clearcoat: 1, clearcoatRoughness: .04 }), black: S(0x0d0d0e, .62), rubber: S(0x0a0a0a, .85), gap: S(0x010101, 1), well: M({ color: 0x050505, roughness: 1, side: D }), grey: S(0x3b3d40, .5, .3), grille: S(0x0a0a0a, .6, 0, hex), carbon: M({ color: 0x1a1b1d, roughness: .35, metalness: .3, clearcoat: 1, clearcoatRoughness: .04 }, carbon),
    seat: S(0x111113, .78), leather: S(C(col.seat || '#1a1614'), .62), inside: S(0x141416, .9), tyre: S(0x0b0b0c, .82, 0, tread(col.R || .33)), tyre2: S(0x0b0b0c, .82, 0, tread(col.R2 || .33)), rim: S(C(col.rim || '#b9bcc0'), col.rimR || .28, col.rimM ?? .85), rim2: S(C(col.rim2 || '#17181a'), .35, .5),
    chrome: S(0xd8dadd, .06, 1), metal: S(0x9a9da1, .32, 1), alu: S(0x8d9094, .42, .9), dark: S(0x26282b, .4, .8), titan: S(0x8c8078, .28, 1, burn), burnt: S(0x3a2c26, .45, .9), gold: S(C(col.gold || '#b8862e'), .3, .95), frame: S(C(col.frame || '#121315'), .4, col.frameM ?? .3), case: S(C(col.case || '#2a2c2f'), .5, .55), spring: S(C(col.spring || '#c8a21e'), .4, .3), disc: S(0xb4b7ba, .38, .8, disc),
    caliper: M({ color: C(col.caliper || '#8f1016'), roughness: .4, clearcoat: .6 }), exh: M({ color: 0x0c0a09, roughness: .95, side: D }), mirror: S(0xffffff, .02, 1), red: M({ color: C('#7a0508'), roughness: .2, clearcoat: 1, clearcoatRoughness: .02 }), ledr: lamp(), tail: lamp(), stop: lamp(), needle: M({ color: C('#8a0808'), roughness: .4, emissive: C('#ff1a08'), emissiveIntensity: .9 }),
    amber: M({ color: C('#c25a06'), roughness: .25, clearcoat: 1 }), clear: M({ color: C('#9aa0a5'), roughness: .12, metalness: .3, clearcoat: 1, clearcoatRoughness: .01 }), lens: M({ color: C('#1d2023'), roughness: .1, metalness: .5, clearcoat: 1, clearcoatRoughness: .01 }), reflector: S(0xcfd3d6, .12, 1), led: M({ color: 0xffffff, roughness: .3, emissive: C('#eaf2ff'), emissiveIntensity: 0 }), bulb: M({ color: 0xffffff, roughness: .2, clearcoat: 1, emissive: C('#fff0d8'), emissiveIntensity: 0 }),
    plate: S(0xd9dadb, .5), white: S(0xc9cacb, .5), dash: M({ color: 0x000000, roughness: .3, emissive: C('#9fc4ff'), emissiveIntensity: .5 })
  };
}
/* +x ahead, +y up, +z to the right */
export function make(head) {
  const root = new T.Group(), body = new T.Group(), m0 = head.meta, R = m0.R, col = head.look || {}, mats = materials({ ...col, R: R[0], R2: R[1] || R[0] }), hub = [0, 1].map(i => { const p = new T.Group(); p.position.set(m0.ax[i], R[i], 0); root.add(p); return p; }), spin = [[], []]; root.add(body);
  const own = {}; for (const k of ['pop', 'wing']) if (m0[k]) { own[k] = new T.Group(); body.add(own[k]); }
  for (const p of head.parts) {
    const w = p.n === 'wf' ? 0 : p.n === 'wr' ? 1 : -1, mt = mats[w === 1 && p.m === 'tyre' ? 'tyre2' : p.m] || mats.black, put = (g, flip) => { const q = new T.Mesh(p.g, mt); q.name = p.m; if (flip) q.scale.z = -1; if (mt.transparent) q.renderOrder = 3; g.add(q); };
    if (w < 0) { const g = own[p.n] || body; put(g); if (p.n !== 'full') put(g, true); }
    else if (m0.z && m0.z[w]) for (const s of [1, -1]) { let h = spin[w].find(q => q.userData.s === s); if (!h) { h = new T.Group(); h.userData.s = s; h.position.z = s * m0.z[w]; hub[w].add(h); spin[w].push(h); } put(h, s < 0); }
  }
  if (col.plate) for (const p of head.parts) if (p.m === 'plate' && p.n === 'full') plate(p.g, mats.plate, col.plate);
  return { root, body, hub, spin, mats, turn(s) { for (const k of [0, 1]) for (const h of spin[k]) h.rotation.z = -s / R[k]; }, lights(brake) { mats.led.emissiveIntensity = mats.bulb.emissiveIntensity = 9; mats.tail.emissiveIntensity = 2.5; mats.stop.emissiveIntensity = brake ? 7.5 : 0; mats.ledr.emissiveIntensity = brake ? 7.5 : 2.5; } };
}
/* number plate: text painted over the blank plates, front and rear */
function plate(g, mt, [text, paper, ink]) {
  const P = g.attributes.position, uv = new Float32Array(P.count * 2), B = [1, -1].map(s => { const b = new T.Box3(), q = new T.Vector3(); for (let i = 0; i < P.count; i++) if (P.getX(i) * s > 0) b.expandByPoint(q.fromBufferAttribute(P, i)); return b; }), z = b => [b.max.z - b.min.z, b.max.y - b.min.y], a = B.find(b => !b.isEmpty()); if (!a) return;
  for (let i = 0; i < P.count; i++) { const f = P.getX(i) > 0, b = B[f ? 0 : 1], u = (P.getZ(i) - b.min.z) / (z(b)[0] || 1); uv[2 * i] = f ? 1 - u : u; uv[2 * i + 1] = (P.getY(i) - b.min.y) / (z(b)[1] || 1); } g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const c = document.createElement('canvas'), h = 128, w = c.width = Math.round(h * Math.min(3.2, z(a)[0] / z(a)[1])); c.height = h; const x = c.getContext('2d'); x.fillStyle = paper; x.fillRect(0, 0, w, h); x.strokeStyle = x.fillStyle = ink; x.lineWidth = 3; x.strokeRect(5, 5, w - 10, h - 10); x.font = `700 ${h * .74}px "Barlow Semi Condensed","Arial Narrow",Arial,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const k = Math.min(1, (w - 26) / x.measureText(text).width); x.translate(w / 2, h * .54); x.scale(k, 1); x.fillText(text, 0, 0);
  const t = mt.map = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; mt.color.set(0xffffff);
}
