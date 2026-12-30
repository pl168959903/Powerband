/* Lays the figures of a model file out as the graphics chip wants them: plain arrays, no drawing. Both kinds of file (models.js) become the same: { meta, look, parts, glb }.
   A part has its marks (n, m …), pos, nor, ao, ix, uv or none, box [min, max] and ball [x, y, z, radius].  glb: what a .glb says about its materials, and its pictures */
import { isGlb, open } from './glb.js';
import { decodeIndices, decodeVertices } from './meshopt.js';

const bounds = p => {
  const a = p.pos, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { const v = a[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const [x, y, z] = lo.map((v, k) => (v + hi[k]) / 2); let r = 0; for (let i = 0; i < a.length; i += 3) { const d = (a[i] - x) ** 2 + (a[i + 1] - y) ** 2 + (a[i + 2] - z) ** 2; if (d > r) r = d; } p.box = [lo, hi]; p.ball = [x, y, z, Math.sqrt(r)]; return p;
};
/* The vehicle repository's own kind: a head in JSON, then for each part its corners (three places of 16 bits, three bytes of direction, one of shadow) and its triangles. With mo in the head they are packed as dev/small.mjs does it: part.e, the bytes of both */
function plain(buf) {
  const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n;
  for (const p of head.parts) {
    const pos = new Float32Array(p.v * 3), nor = new Int16Array(p.v * 4), ao = new Float32Array(p.v), v = p.v; let q, b, ix;
    if (head.mo) { const [m, k] = p.e, C = new Uint8Array(v * 12), D = new DataView(C.buffer); decodeVertices(C, v, 12, new Uint8Array(buf, o, m)); q = new Uint16Array(v * 3); b = new Uint8Array(v * 4); for (let i = 0; i < v; i++) { for (let c = 0; c < 3; c++) q[c * v + i] = D.getUint16(i * 12 + c * 2, true); for (let c = 0; c < 4; c++) b[c * v + i] = C[i * 12 + 8 + c]; } ix = v < 65536 ? new Uint16Array(p.f * 3) : new Uint32Array(p.f * 3); decodeIndices(ix, ix.length, ix.BYTES_PER_ELEMENT, new Uint8Array(buf, o + m, k)); o += m + k; }
    else { q = new Uint16Array(buf.slice(o, o += v * 6)); b = new Uint8Array(buf, o, v * 4); o += v * 4; const D = p.big ? Int32Array : Int16Array, d = new D(buf.slice(o, o += p.f * 3 * D.BYTES_PER_ELEMENT)); ix = p.big ? new Uint32Array(p.f * 3) : new Uint16Array(p.f * 3); let s = 0; for (let i = 0; i < d.length; i++) { s += d[i]; ix[i] = s; } }
    for (let k = 0; k < 3; k++) for (let i = 0; i < p.v; i++) { pos[i * 3 + k] = p.lo[k] + q[k * p.v + i] * p.sc[k]; if (!head.nf) nor[i * 4 + k] = (b[k * v + i] << 24 >> 24) * 258; }
    if (head.nf) for (let i = 0; i < v; i++) { const l = b[2 * v + i]; let x = (b[i] << 4 | l >> 4) / 2047.5 - 1, y = (b[v + i] << 4 | l & 15) / 2047.5 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(t)) * (y < 0 ? -1 : 1); } const k = 32767 / Math.hypot(x, y, z); nor[i * 4] = x * k; nor[i * 4 + 1] = y * k; nor[i * 4 + 2] = z * k; }
    for (let i = 0; i < p.v; i++) ao[i] = b[3 * v + i] > 127 ? 0 : b[3 * v + i] * 2 / 255;
    bounds(Object.assign(p, { pos, nor, ao, ix }));
  }
  return head;
}
/* a .glb, made by check/pack.js */
async function handed(buf) {
  const g = open(buf), { G } = g, { meta, look } = G.scenes[0].extras.powerband, parts = [], pictures = await Promise.all((G.images || []).map((_, i) => { const { bytes, type } = g.picture(i); return createImageBitmap(new Blob([bytes], { type }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }));
  for (const at of G.nodes) if (at.extras?.place) {
    const { place: n, n: needle, ...what } = at.extras, q = G.nodes[at.children[0]], lo = q.translation, sc = q.scale.map(v => v / 65535);
    for (const p of G.meshes[q.mesh].primitives) {
      const { POSITION, NORMAL, TEXCOORD_0, _AO } = p.attributes, c = G.accessors[POSITION].count, m = G.materials[p.material].extras, a = g.get(POSITION), pos = new Float32Array(c * 3), ao = new Float32Array(c), v = G.accessors[_AO].bufferView, b = g.part(v), step = G.bufferViews[v].byteStride, nor = g.get(NORMAL), n4 = new Int16Array(c * 4); for (let i = 0; i < c; i++) { for (let k = 0; k < 3; k++) { pos[i * 3 + k] = lo[k] + a[i * 3 + k] * sc[k]; n4[i * 4 + k] = nor[i * 3 + k]; } ao[i] = b[i * step] / 255; }
      parts.push(bounds({ n, m: m.site || m.role, ...!m.site && { own: p.material }, ...what, needle, rider: p.extras?.rider, pos, nor: n4, ao, uv: TEXCOORD_0 === undefined ? null : g.get(TEXCOORD_0), ix: g.get(p.indices) }));
    }
  }
  return { meta, look, parts, glb: { materials: G.materials || [], textures: G.textures || [], samplers: G.samplers || [], pictures } };
}
export const layout = async buf => isGlb(buf) ? handed(buf) : plain(buf);
/* what can be handed over from one thread to another without a copy */
export const goods = q => [...new Set(q.parts.flatMap(p => [p.pos, p.nor, p.ao, p.ix, p.uv]).filter(Boolean).map(a => a.buffer)), ...q.glb?.pictures || []];
