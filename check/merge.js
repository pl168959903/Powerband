/* Puts files together into one .glb, and tells what became different. Knows glTF and the marks of rules.js, no vehicle. */
import { close, open } from '../src/io/glb.js';
import { MARKS, box, check, info, inform, label, read } from './rules.js';

const LISTS = ['nodes', 'meshes', 'materials', 'textures', 'images', 'samplers', 'accessors', 'bufferViews'];
/* files: [{ name, buf }]. The first is the whole vehicle. What the others bring takes the place of the object, or the spot, with the same name; a spot there can only be one of, such as the eye, also when its name is another; anything else is added. Leaves out what nothing uses any more -> the bytes */
export function merge(files) {
  const D = { asset: { version: '2.0', generator: 'Powerband check/merge.js' }, scene: 0, scenes: [{ nodes: [] }] }, chunks = []; for (const k of LISTS) D[k] = []; let size = 0; const same = new Map(), gone = [new Set(), new Set()];
  const F = files.map(f => { const g = open(f.buf), need = (g.G.extensionsRequired || []).filter(e => /draco|meshopt|basisu/.test(e)); if (need.length) throw Error(`${f.name} 用了壓縮（${need.join('、')}），讀不了。輸出時不要勾選壓縮（Compression）`); return g; });
  const once = k => MARKS[k]?.on === 'spot' && !MARKS[k].n, what = n => { const l = label(n.name, n.extras); return { name: l.name, spots: n.mesh === undefined ? l.marks.filter(q => MARKS[q[0]].on === 'spot').map(q => q[0]) : [], mesh: n.mesh !== undefined }; };
  for (let i = F.length - 1; i >= 0; i--) {
    const { G, part } = F[i], maps = {}, ext = new Set(G.extensionsUsed || []), copy = (list, j, change) => { if (j === undefined) return undefined; const m = maps[list] ||= new Map(); if (!m.has(j)) { const q = change(structuredClone(G[list][j])), key = list === 'materials' && JSON.stringify(q); if (key && same.has(key)) m.set(j, same.get(key)); else { m.set(j, D[list].push(q) - 1); if (key) same.set(key, m.get(j)); } } return m.get(j); };
    const view = j => copy('bufferViews', j, v => { const b = part(j); if (size & 3) { chunks.push(new Uint8Array(4 - (size & 3))); size += 4 - (size & 3); } v.buffer = 0; v.byteOffset = size; chunks.push(b); size += b.length; return v; });
    const data = j => copy('accessors', j, a => { if (a.bufferView !== undefined) a.bufferView = view(a.bufferView); if (a.sparse) { a.sparse.indices.bufferView = view(a.sparse.indices.bufferView); a.sparse.values.bufferView = view(a.sparse.values.bufferView); } return a; });
    const image = j => copy('images', j, q => { if (q.bufferView !== undefined) q.bufferView = view(q.bufferView); return q; }), texture = j => copy('textures', j, t => { t.source = image(t.source); if (t.sampler !== undefined) t.sampler = copy('samplers', t.sampler, s => s); for (const e of Object.values(t.extensions || {})) if (e.source !== undefined) e.source = image(e.source); return JSON.parse(JSON.stringify(t)); });
    const skin = j => copy('materials', j, m => { const walk = o => { for (const k in o) if (o[k] && typeof o[k] === 'object') { if (/Texture$/.test(k) && o[k].index !== undefined) o[k].index = texture(o[k].index); else walk(o[k]); } }; walk(m); return m; });
    const mesh = j => copy('meshes', j, m => { for (const p of m.primitives) { for (const k in p.attributes) p.attributes[k] = data(p.attributes[k]); if (p.indices !== undefined) p.indices = data(p.indices); if (p.material !== undefined) p.material = skin(p.material); delete p.targets; delete p.extensions; } return m; });
    const mine = [[], []], node = j => {
      const n = structuredClone(G.nodes[j]), w = what(n), out = gone[0].has(w.name) || w.spots.some(k => gone[1].has(k)); for (const k of ['skin', 'camera', 'weights', 'extensions']) delete n[k];
      /* an object that is replaced goes with what hangs from it only when it was no more than a group */
      if (out && !w.mesh) return -1; if (out) delete n.mesh; if (w.mesh) mine[0].push(w.name); else if (w.spots.length) { mine[0].push(w.name); mine[1].push(...w.spots.filter(once)); }
      if (n.children) n.children = n.children.map(node).filter(c => c >= 0); if (!n.children?.length) delete n.children; if (out && !n.children) return -1; if (n.mesh !== undefined) n.mesh = mesh(n.mesh); return D.nodes.push(n) - 1;
    };
    const s = G.scenes[G.scene || 0]; D.scenes[0].nodes.unshift(...(s.nodes || []).map(node).filter(c => c >= 0)); for (const q of [0, 1]) for (const k of mine[q]) gone[q].add(k);
    if (s.name) D.scenes[0].name = s.name; for (const e of ext) if (!/lights|gpu_instancing/.test(e) && !(D.extensionsUsed ||= []).includes(e)) D.extensionsUsed.push(e); for (const e of G.extensionsRequired || []) if (!(D.extensionsRequired ||= []).includes(e)) D.extensionsRequired.push(e);
  }
  /* everybody who worked on it is named, and every licence; the version is the latest */
  const I = F.map(info), all = k => [...new Set(I.flatMap(q => (q[k] || '').split('、')).filter(Boolean))].join('、'); inform(D, { title: I.map(q => q.title).find(Boolean), author: all('author'), license: all('license'), version: I.map(q => q.version).filter(Boolean).pop() });
  for (const k of LISTS) if (!D[k].length) delete D[k]; const bin = new Uint8Array(size); let o = 0; for (const c of chunks) { bin.set(c, o); o += c.length; } D.buffers = [{ byteLength: size }]; return close(D, bin);
}

/* what was handed in: the whole vehicle, or only some parts of it, which then need the whole one beside them (kept: a file with it) -> { name, buf, all: the vehicle itself was among them, was: the vehicle before, if there is one, rest: the files with parts } */
export function together(files, kept) {
  const whole = f => { const M = read(f); return [0, 1].every(w => M.pieces.some(p => p.wheel === w)); }, n = files.findIndex(whole), rest = files.filter((_, i) => i !== n), set = n >= 0 ? [files[n], ...rest] : kept ? [kept(), ...files] : files;
  return { name: files.map(f => f.name).join('、'), buf: set.length > 1 ? merge(set) : set[0].buf, all: n >= 0, was: kept ? kept() : n >= 0 && rest.length ? files[n] : null, rest };
}
/* all of it: put together, read, checked and compared. base: as for check() */
export function examine(files, base, kept) {
  const J = together(files, kept), M = read(J), r = check(M, base, J.was && compare(read(J.was), M)); for (const f of J.rest) if (J.was && !info(open(f.buf)).author) r.list.push({ level: '提醒', what: `${f.name} 沒有寫作者`, fix: '做這個零件的人也要寫進去，見《模型標準》的「作者和授權」' }); return { J, M, r };
}
/* what stands for a part: its faces, box, surface, and where the middle of that is. Survives a trip through other programs, which put points in another order and drop faces that are there twice or have no surface */
function sums(M) {
  const out = {}; for (const p of M.pieces) { const e = out[p.part] ||= { n: 0, area: 0, mid: [0, 0, 0], list: [], skins: new Set(), marks: new Set() }; e.list.push(p); e.skins.add(face(p.skin)); for (const [k, v] of [['前輪', p.wheel === 0], ['後輪', p.wheel === 1], ['方向盤', p.steer], ['鏡射', p.mirror], ['騎士', p.rider], ['隨前輪', p.arm === 0], ['隨後輪', p.arm === 1], [p.moves?.mark, p.moves], [p.role, p.role !== 'body']]) if (v) e.marks.add(k);
    const seen = new Set(), spot = i => Math.round(p.V[i] * 1e4) + ',' + Math.round(p.V[i + 1] * 1e4) + ',' + Math.round(p.V[i + 2] * 1e4), at = new Map(), ids = Uint32Array.from({ length: p.V.length / 3 }, (_, i) => { const k = spot(i * 3); if (!at.has(k)) at.set(k, at.size); return at.get(k); });
    for (let i = 0; i < p.F.length; i += 3) { const q = [ids[p.F[i]], ids[p.F[i + 1]], ids[p.F[i + 2]]].sort((a, b) => a - b); if (q[0] === q[1] || q[1] === q[2]) continue; const key = (q[0] * 2097152 + q[1]) + ':' + q[2]; if (seen.has(key)) continue; seen.add(key); const [a, b, c] = [0, 1, 2].map(k => p.F[i + k] * 3), V = p.V, u = [0, 1, 2].map(k => V[b + k] - V[a + k]), w = [0, 1, 2].map(k => V[c + k] - V[a + k]), s = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; e.n++; e.area += s; for (let k = 0; k < 3; k++) e.mid[k] += s * (V[a + k] + V[b + k] + V[c + k]) / 3; } }
  for (const e of Object.values(out)) { e.mid = e.mid.map(v => v / (e.area || 1)); e.box = box(e.list); e.look = [...e.skins].sort().join('|') + '/' + [...e.marks].sort().join(); } return out;
}
const face = s => s.site ? 'site:' + s.site : [s.name, ...[s.m.pbrMetallicRoughness?.baseColorFactor, s.m.pbrMetallicRoughness?.metallicFactor, s.m.pbrMetallicRoughness?.roughnessFactor, s.m.emissiveFactor].flat().map(v => v === undefined ? '' : (+v).toFixed(2)), Object.keys(s.m).filter(k => /Texture$/.test(k)).length].join();
/* two models from read() -> { changed: [[name, what]], added, gone, lost: [[name, marks that it had]], spots } */
export function compare(A, B) {
  const a = sums(A), b = sums(B), changed = [], off = (p, q) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
  for (const k in b) if (a[k]) { const p = a[k], q = b[k], why = []; if (p.n !== q.n) why.push(`${p.n}→${q.n} 面`); const m = off([...p.box.lo, ...p.box.hi], [...q.box.lo, ...q.box.hi]); if (m > 2e-4) why.push(`外框動 ${(m * 1e3).toFixed(1)} 公釐`); else if (off(p.mid, q.mid) > 2e-4 || Math.abs(p.area - q.area) > 2e-3 * p.area) why.push('形狀'); if (p.look !== q.look) why.push('材質或標記'); if (why.length) changed.push([k, why.join('、')]); }
  const spot = M => M.spots.map(q => ({ k: `#${q.mark}${q.value.length ? '=' + q.value.join() : ''}`, q })), S = spot(A), Z = spot(B), hit = (x, L) => L.find(y => y.k === x.k && off(y.q.at, x.q.at) < 5e-4 && off(y.q.dir, x.q.dir) < 5e-3);
  return { changed, added: Object.keys(b).filter(k => !a[k]), lost: Object.keys(b).map(k => [k, a[k] ? [...a[k].marks].filter(m => MARKS[m] && !b[k].marks.has(m)) : []]).filter(q => q[1].length), gone: Object.keys(a).filter(k => !b[k]), spots: [...Z.filter(x => !hit(x, S)).map(x => x.k), ...S.filter(x => !hit(x, Z) && !Z.some(y => y.q.mark === x.q.mark)).map(x => `${x.k}（不見了）`)] };
}
