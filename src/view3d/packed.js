/* The second kind of model file: a .glb made by check/pack.js from what a modeller handed in. It becomes the same list of parts as the first kind (veh.js, parse), with materials and pictures of its own.
   A part has n: the place, m: what it does (body, glass, stop …, or the name of one of the site's own materials), own: which of its own materials, once: not to be mirrored, side: 1 or -1, only that wheel, needle: which one, rider */
import * as T from '../../three.js';
import { open } from '../io/glb.js';

const WRAP = { 33071: T.ClampToEdgeWrapping, 33648: T.MirroredRepeatWrapping };
export async function unpack(buf) {
  const g = open(buf), { G } = g, { meta, look } = G.scenes[0].extras.powerband, parts = [], pics = await Promise.all((G.images || []).map(async (_, i) => { const { bytes, type } = g.picture(i); return createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); })), made = new Map();
  /* light: figures of colour, not of roughness or direction */
  const picture = (t, light) => { if (!t) return null; const k = `${t.index}${light ? 'c' : ''}`; if (!made.has(k)) { const d = G.textures[t.index], s = G.samplers?.[d.sampler] || {}, q = new T.Texture(pics[d.source]); Object.assign(q, { flipY: false, anisotropy: 4, wrapS: WRAP[s.wrapS] || T.RepeatWrapping, wrapT: WRAP[s.wrapT] || T.RepeatWrapping, colorSpace: light ? T.SRGBColorSpace : T.NoColorSpace, needsUpdate: true }); made.set(k, q); } return made.get(k); };
  const own = (G.materials || []).map(m => {
    if (m.extras.site) return null; const p = m.pbrMetallicRoughness || {}, x = m.extensions || {}, c = x.KHR_materials_clearcoat, base = p.baseColorFactor || [1, 1, 1, 1], see = Math.max(m.alphaMode === 'BLEND' ? 1 - base[3] : 0, x.KHR_materials_transmission?.transmissionFactor * .85 || 0), lamp = m.extras.role in LAMP, rgb = a => new T.Color().setRGB(a[0], a[1], a[2]), glow = m.emissiveFactor || [0, 0, 0], lit = glow.some(v => v > 0), rough = p.roughnessFactor ?? 1;
    const o = { color: rgb(base), metalness: p.metallicFactor ?? 1, roughness: rough, side: m.doubleSided ? T.DoubleSide : T.FrontSide, map: picture(p.baseColorTexture, 1), roughnessMap: picture(p.metallicRoughnessTexture), metalnessMap: picture(p.metallicRoughnessTexture), normalMap: picture(m.normalTexture), aoMap: picture(m.occlusionTexture) };
    if (o.normalMap && m.normalTexture.scale !== undefined) o.normalScale = new T.Vector2(m.normalTexture.scale, m.normalTexture.scale); if (c?.clearcoatFactor) Object.assign(o, { clearcoat: c.clearcoatFactor, clearcoatRoughness: c.clearcoatRoughnessFactor ?? 0, clearcoatMap: picture(c.clearcoatTexture), clearcoatRoughnessMap: picture(c.clearcoatRoughnessTexture) });
    /* a lamp shines in the colour it was given, or in that of its glass; how strongly is up to the site, which switches it */
    if (lamp) { const e = lit ? glow : base, k = Math.max(e[0], e[1], e[2], .01); o.emissive = rgb(e.map(v => v / k)); o.emissiveMap = lit ? picture(m.emissiveTexture, 1) : null; } else if (lit) Object.assign(o, { emissive: rgb(glow), emissiveIntensity: x.KHR_materials_emissive_strength?.emissiveStrength ?? 1, emissiveMap: picture(m.emissiveTexture, 1) });
    if (see > .02) Object.assign(o, { transparent: true, opacity: Math.max(.05, 1 - see) }); if (m.alphaMode === 'MASK') o.alphaTest = m.alphaCutoff ?? .5; for (const k in o) if (o[k] === null || o[k] === undefined) delete o[k];
    return { o, role: m.extras.role, name: m.name, soft: o.roughnessMap ? rough * .6 : rough };
  });
  const read = i => { const a = G.accessors[i], v = G.bufferViews[a.bufferView], step = v.byteStride; return [g.part(a.bufferView), step]; };
  for (const at of G.nodes) if (at.extras?.place) {
    const { place: n, n: needle, ...what } = at.extras, q = G.nodes[at.children[0]], lo = q.translation, sc = q.scale.map(v => v / 65535);
    for (const p of G.meshes[q.mesh].primitives) {
      const { POSITION, NORMAL, TEXCOORD_0, _AO } = p.attributes, c = G.accessors[POSITION].count, m = G.materials[p.material].extras, a = g.get(POSITION), pos = new Float32Array(c * 3), ao = new Float32Array(c), [b, step] = read(_AO), nor = g.get(NORMAL), n4 = new Int16Array(c * 4); for (let i = 0; i < c; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = lo[k] + a[i * 3 + k] * sc[k]; n4[i * 4 + k] = nor[i * 3 + k]; } ao[i] = b[i * step] / 255; }
      const s = new T.BufferGeometry(); s.setAttribute('position', new T.BufferAttribute(pos, 3)); s.setAttribute('normal', new T.BufferAttribute(n4, 4, true)); s.setAttribute('ao', new T.BufferAttribute(ao, 1)); if (TEXCOORD_0 !== undefined) s.setAttribute('uv', new T.BufferAttribute(g.get(TEXCOORD_0), 2)); s.setIndex(new T.BufferAttribute(g.get(p.indices), 1));
      parts.push({ n, m: m.site || m.role, ...!m.site && { own: p.material }, ...what, needle, rider: p.extras?.rider, g: s });
    }
  }
  return { meta, look, parts, own, pictures: [...made.values()] };
}
/* lamps, by what switches them: [headlamps on, only the ignition on, brakes on], as in lights() of veh.js */
export const LAMP = { bulb: 1, led: 1, tail: 1, stop: 1, ledr: 1 };
/* needles that belong to the model: each turns about its own axis, clockwise for whoever looks at it. at: from here it is turned; o: speed and revs as in scene.js */
export function needles(body, list) {
  const L = (list || []).map(q => { const g = new T.Group(); g.name = 'needle'; g.position.set(...q.at); body.add(g); return { ...q, g, u: 0, axis: new T.Vector3(...q.axis).normalize() }; });
  return { groups: L.map(q => q.g), move: L.length ? (o, dt) => { for (const q of L) { const to = Math.max(0, Math.min(1.02, (q.of === 'speed' ? Math.abs(o.v) * 3.6 : o.rpm) / q.top)); q.u += (to - q.u) * (1 - Math.exp(-Math.min(.1, dt) * 16)); q.g.quaternion.setFromAxisAngle(q.axis, -q.u * q.turn * Math.PI / 180); } } : null };
}
