/* The standard for vehicle models, as a program: which marks there are (MARKS), what a file says (read), and what is wrong with it (check).
   For people the same is written in 模型標準.md of the vehicle repository: change both together.
   Works in a browser and in Node; knows no vehicle. Directions: x ahead, y up, z to the right, metres, 0 on the ground halfway between the wheels. */
import { ONE, matrix, mul, open } from '../src/io/glb.js';

/* what a name can say after a #.  on: where it belongs: 'part' an object with everything below it, 'skin' a material that lights up or is looked through, 'spot' an empty object.  en: for programs that only take plain letters, after two underscores.  also: other words for the same */
export const MARKS = {
  前輪: { on: 'part', en: 'front_wheel' }, 後輪: { on: 'part', en: 'rear_wheel' }, 方向盤: { on: 'part', en: 'steering_wheel' }, 鏡射: { on: 'part', en: 'mirrored' }, 騎士: { on: 'part', en: 'rider', also: ['駕駛'] }, 隨前輪: { on: 'part', en: 'goes_with_front_wheel' }, 隨後輪: { on: 'part', en: 'goes_with_rear_wheel' },
  時速指針: { on: 'part', en: 'speed_needle', n: 2, unit: '轉幾度,時速幾公里' }, 轉速指針: { on: 'part', en: 'rpm_needle', n: 2, unit: '轉幾度,幾轉' }, 跳燈: { on: 'part', en: 'popup_lamp', n: 1, unit: '翻起幾度' }, 尾翼: { on: 'part', en: 'active_wing', n: 3, unit: '轉幾度,升高幾公分,時速幾公里時升起', also: ['活動尾翼'] },
  頭燈: { on: 'skin', en: 'headlight', role: 'bulb', also: ['大燈'] }, 日行燈: { on: 'skin', en: 'daylight', role: 'led', also: ['小燈', '位置燈'] }, 尾燈: { on: 'skin', en: 'tail_light', role: 'tail' }, 煞車燈: { on: 'skin', en: 'brake_light', role: 'stop', also: ['剎車燈', '刹車燈'] }, 尾煞車燈: { on: 'skin', en: 'tail_brake_light', role: 'ledr', also: ['尾剎車燈', '尾燈兼煞車燈'] }, 方向燈: { on: 'skin', en: 'turn_signal', role: 'signal' },
  車窗: { on: 'skin', en: 'window', role: 'glass', also: ['玻璃'] }, 螢幕: { on: 'skin', en: 'display', role: 'dash', also: ['儀表螢幕'] }, 車牌: { on: 'skin', en: 'plate', role: 'plate' },
  眼睛: { on: 'spot', en: 'eye' }, 握把: { on: 'spot', en: 'grip' }, 排氣口: { on: 'spot', en: 'exhaust', n: 1, unit: '管口直徑幾公釐', also: ['排氣管口'] }, 儀表: { on: 'spot', en: 'gauge', n: 1, unit: '第幾個' }, 轉向軸: { on: 'spot', en: 'steering_axis' }, 前懸吊: { on: 'spot', en: 'front_suspension' }, 後懸吊: { on: 'spot', en: 'rear_suspension' },
  坐點: { on: 'spot', en: 'seat_point', n: 3, unit: '上身平常前傾幾度,全速時前傾幾度,膝蓋往外開幾度' }, 腳踏: { on: 'spot', en: 'foot_peg' }
};
/* materials that the site draws itself: the name begins with site:. The colours of the first four are in the vehicle's own data */
export const SITE = `paint paint2 paint3 paint4 alu amber black bulb burnt caliper carbon case chrome clear cloth dark dash disc exh flesh frame gap glass gloss gold grey grille inside leather led ledr lens metal mirror needle plate red reflector rim rim2 rubber screen seat skin skin2 spring stop tail tint titan tyre well white`.split(' ');
const LAMPS = { front: ['bulb', 'led'], rear: ['tail', 'stop', 'ledr'] }, WORDS = {}; for (const k in MARKS) for (const w of [k, MARKS[k].en, ...MARKS[k].also || []]) WORDS[w] = k;
const far = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const q = d[j]; d[j] = Math.min(q + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } } return d[b.length]; };
const near = w => { const [k, d] = Object.keys(WORDS).map(k => [WORDS[k], far(w.toLowerCase(), k)]).sort((a, b) => a[1] - b[1])[0]; return d <= Math.max(1, w.length / 2.5) ? k : ''; };

/* "燈罩 #煞車燈.001" -> { name: '燈罩', marks: [['煞車燈', []]], odd: [] }.  odd: marks that do not exist */
export function label(text = '', extras) {
  const s = String(text).replace(/\.\d{3}$/, ''), marks = [], odd = []; let name = s;
  const put = (w, v) => { if (/^\d*$/.test(w)) return; const k = WORDS[w] || WORDS[w.toLowerCase()]; if (k) marks.push([k, (v || '').split(',').filter(Boolean).map(Number)]); else odd.push(w); };
  name = name.replace(/#\s*([^\s#=]+)(?:\s*=\s*([-\d.,]+))?/g, (_, w, v) => { put(w, v); return ''; }).replace(/__([A-Za-z_]+?)(?:_?(\d+(?:_\d+)*))?(?=__|$)/g, (all, w, v) => { if (!WORDS[w.toLowerCase()]) return all; put(w, v && v.replace(/_/g, ',')); return ''; });
  const e = extras && (extras.功能 ?? extras.mark); if (typeof e === 'string') for (const q of e.split(/[\s#]+/).filter(Boolean)) put(...q.split('=')); return { name: name.trim() || s.replace(/[#=].*$/, '').trim(), marks, odd };
}
const INFO = { title: ['車名', 'title', 'name'], author: ['作者', 'author', 'artist'], license: ['授權', 'license', 'licence'], version: ['版本', 'version'] };
export function info({ G }) {
  const all = { ...G.asset?.extras, ...G.scenes?.[G.scene || 0]?.extras }, o = {}; for (const k in INFO) { const f = Object.keys(all).find(q => INFO[k].includes(q) || INFO[k].includes(q.toLowerCase())); if (f && all[f] !== '') o[k] = String(all[f]).trim(); }
  if (!o.author && G.asset?.copyright) o.author = G.asset.copyright.trim(); return o;
}
/* writes these four into the description of a file */
export const inform = (G, v) => { const s = G.scenes[G.scene || 0], e = s.extras ||= {}; for (const k in INFO) if (v[k]) { for (const q of Object.keys(e)) if (INFO[k].includes(q)) delete e[q]; e[INFO[k][0]] = v[k]; } G.asset.copyright = [v.author, v.license].filter(Boolean).join('，') || G.asset.copyright; return G; };

const at = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]], unit = v => { const n = Math.hypot(...v) || 1; return v.map(q => q / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const det = m => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
export function box(list) { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const { V, mirror } of list) for (let i = 0; i < V.length; i += 3) for (let k = 0; k < 3; k++) { const v = V[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; if (mirror && k === 2) { if (-v < lo[2]) lo[2] = -v; if (-v > hi[2]) hi[2] = -v; } } return { lo, hi, size: hi.map((h, k) => h - lo[k]), mid: hi.map((h, k) => (h + lo[k]) / 2) }; }

/* one file, { name, buf }; several are first put together by merge.js -> { pieces: [{ part, V, N, U, F, skin, marks… }], spots: [{ mark, value, at, dir }], skins: the materials, info, bad: [what could not be understood], open: the opened files } */
export function read({ name, buf }) {
  const M = { pieces: [], spots: [], skins: [], info: {}, bad: [], open: [] }, no = (what, fix) => M.bad.push({ level: '錯', what, fix });
  {
    const file = 0, g = open(buf), { G } = g, need = (G.extensionsRequired || []).filter(e => !/^KHR_(materials|texture|mesh_quantization)|^EXT_texture_(webp|avif)$/.test(e)); M.open.push(g); for (const [k, v] of Object.entries(info(g))) M.info[k] ||= v;
    if (need.length) { no(`${name} 用了壓縮（${need.join('、')}），讀不了`, '輸出時不要勾選壓縮（Compression），工具會自己壓縮'); return M; }
    const skins = (G.materials || []).map((m, i) => { const l = label(m.name, m.extras), site = /^site:(\S+)/.exec(l.name)?.[1], s = { file, i, name: l.name, m, site, role: site || 'body' }; for (const w of l.odd) no(`材質「${m.name}」的標記 #${w} 不認得`, near(w) ? `是不是要寫 #${near(w)}？` : '標記的清單在模型標準');
      for (const [k] of l.marks) if (MARKS[k].on === 'skin') s.role = MARKS[k].role; else no(`材質「${m.name}」寫了 #${k}`, MARKS[k].on === 'part' ? '這個標記要寫在物件的名稱上' : '這個標記要寫在空物件的名稱上'); if (site && !SITE.includes(site)) no(`沒有 site:${site} 這種材質`, `可以用的有：${SITE.join(' ')}。自己做的材質，名稱不要用 site: 開頭`); if (site) s.role = l.marks.length ? s.role : site; return s; });
    const plain = { file, i: -1, name: '（沒有材質）', m: {}, role: 'body' }, own = new Set(), lost = new Set(); M.skins.push(...skins);
    const mesh = (n, W, up) => {
      const flip = det(W) < 0, T = cross.bind(null);
      for (const p of G.meshes[n.mesh].primitives) {
        const mode = p.mode ?? 4; if (mode < 4) continue; if (mode > 4) { no(`「${up.part}」不是三角形`, '輸出成三角形再存一次'); continue; } if (p.attributes.POSITION === undefined) continue;
        const v = g.floats(p.attributes.POSITION), c = v.length / 3, V = new Float32Array(c * 3); for (let i = 0; i < c; i++) V.set(at(W, v[i * 3], v[i * 3 + 1], v[i * 3 + 2]), i * 3);
        const F = p.indices === undefined ? Uint32Array.from({ length: c }, (_, i) => i) : Uint32Array.from(g.get(p.indices)); if (!F.length) continue; if (flip) for (let i = 0; i < F.length; i += 3) { const q = F[i + 1]; F[i + 1] = F[i + 2]; F[i + 2] = q; }
        /* normals turn with the inverse of the matrix: its columns are the cross products of the other two */
        let N = null; if (p.attributes.NORMAL !== undefined) { const n0 = g.floats(p.attributes.NORMAL), X = [W[0], W[1], W[2]], Y = [W[4], W[5], W[6]], Z = [W[8], W[9], W[10]], s = flip ? -1 : 1, [A, B, C] = [T(Y, Z), T(Z, X), T(X, Y)]; N = new Float32Array(c * 3); for (let i = 0; i < c; i++) { const [x, y, z] = [n0[i * 3], n0[i * 3 + 1], n0[i * 3 + 2]]; N.set(unit([0, 1, 2].map(k => s * (A[k] * x + B[k] * y + C[k] * z))), i * 3); } }
        const s = p.material === undefined ? plain : skins[p.material]; if (s === plain) lost.add(up.part); own.add(p.material);
        M.pieces.push({ file, node: up.node, path: up.path, part: up.part, V, N, U: p.attributes.TEXCOORD_0 === undefined ? null : g.floats(p.attributes.TEXCOORD_0), F, skin: s, tint: p.attributes.COLOR_0 !== undefined, ...up.has, own: up.own });
      }
    };
    const walk = (i, up) => {
      const n = G.nodes[i], W = mul(up.W, matrix(n)), l = label(n.name, n.extras), me = { W, node: i, path: [...up.path, l.name], part: l.name, has: { ...up.has }, own: [] }, empty = n.mesh === undefined;
      for (const w of l.odd) no(`物件「${n.name}」的標記 #${w} 不認得`, near(w) ? `是不是要寫 #${near(w)}？` : '標記的清單在模型標準');
      for (const [k, v] of l.marks) {
        const m = MARKS[k], here = [W[12], W[13], W[14]], dir = unit([W[4], W[5], W[6]]); if (v.some(q => !isFinite(q))) no(`「${n.name}」的數字看不懂`, `寫成 #${k}=${'數字,'.repeat(m.n || 1).slice(0, -1)}（${m.unit || ''}）`);
        if (m.on === 'spot') { if (!empty) no(`「${n.name}」有 #${k}，但它不是空物件`, '定位點要用空物件（Empty），位置和箭頭才讀得準'); M.spots.push({ mark: k, value: v, at: here, dir, turned: Math.abs(dir[1]) < .9999, twin: up.has.mirror || l.marks.some(q => q[0] === '鏡射'), file, path: me.path }); continue; }
        if (m.on === 'skin') { me.own.push(k); continue; }
        if (k === '前輪' || k === '後輪') me.has.wheel = k === '前輪' ? 0 : 1; else if (k === '方向盤') me.has.steer = me.part; else if (k === '鏡射') me.has.mirror = true; else if (k === '騎士') me.has.rider = true; else if (k === '隨前輪' || k === '隨後輪') me.has.arm = k === '隨前輪' ? 0 : 1;
        else { if (v.length < m.n) no(`「${n.name}」的 #${k} 少了數字`, `寫成 #${k}=${'數字,'.repeat(m.n).slice(0, -1)}（${m.unit}）`); else me.has.moves = { mark: k, value: v, at: here, dir }; }
      }
      if (!empty) mesh(n, W, me); for (const c of n.children || []) walk(c, me);
    };
    const s = G.scenes?.[G.scene || 0]; if (!s) { no(`${name} 裡沒有場景`, '重新輸出整個場景'); return M; } for (const i of s.nodes || []) walk(i, { W: ONE, path: [], has: {} });
    if (lost.size) no(`沒有指定材質：${[...lost].slice(0, 6).join('、')}`, '替這些物件加上材質');
  }
  /* a lamp or window marked on the object: fine when all of it is that */
  for (const p of M.pieces) for (const k of p.own) { const more = M.pieces.filter(q => q.node === p.node); if (more.length > 1) { if (more[0] === p) no(`「${p.part}」有 ${more.length} 種材質，#${k} 會讓整個零件都算進去`, `把 #${k} 改寫在會亮（或透明）的那個材質上`); } else p.role = MARKS[k].role; }
  for (const p of M.pieces) { p.role ||= p.skin.role; p.site = p.role === p.skin.site || p.skin.site && p.role === 'body' ? p.skin.site : null; } return M;
}

/* where the wheels are: [front, rear], each { at, R, side: [z of the right one, z of the left one] or null for one in the middle } */
export function wheels(M) {
  return [0, 1].map(w => {
    const L = M.pieces.filter(p => p.wheel === w); if (!L.length) return null; const all = box(L), two = all.size[2] > .62, b = two ? box(L.map(p => ({ V: p.V.filter((_, i, a) => a[i - i % 3 + 2] > 0) })).concat(L.filter(p => p.mirror).map(p => ({ V: p.V.map((v, i) => i % 3 === 2 ? -v : v).filter((_, i, a) => a[i - i % 3 + 2] > 0) })))) : all;
    const l = two ? box(L.map(p => ({ V: p.V.filter((_, i, a) => a[i - i % 3 + 2] < 0) })).concat(L.filter(p => p.mirror).map(p => ({ V: p.V.map((v, i) => i % 3 === 2 ? -v : v).filter((_, i, a) => a[i - i % 3 + 2] < 0) })))) : null; return { at: b.mid, size: b.size, R: Math.max(b.size[0], b.size[1]) / 2, two, z: two ? [b.mid[2], l.mid[2]] : null, low: b.lo[1] };
  });
}
const cm = v => `${(v * 100).toFixed(Math.abs(v) < .1 ? 1 : 0)} 公分`, some = l => [...new Set(l)].slice(0, 6).join('、') + (new Set(l).size > 6 ? ` 等 ${new Set(l).size} 個` : '');
/* turns pieces inside out that were built the wrong way round, and gives normals to those without; says which. A closed body whose volume comes out negative looks inwards */
export function mend(M) {
  const turned = [], bare = [];
  for (const p of M.pieces) {
    const { V, F } = p, n = V.length / 3;
    if (!p.N) { bare.push(p.part); const v = new Float32Array(F.length * 3), N = new Float32Array(F.length * 3), U = p.U && new Float32Array(F.length * 2); for (let i = 0; i < F.length; i += 3) { const t = [0, 1, 2].map(k => [...V.subarray(F[i + k] * 3, F[i + k] * 3 + 3)]), m = unit(cross(t[1].map((q, k) => q - t[0][k]), t[2].map((q, k) => q - t[0][k]))); for (let k = 0; k < 3; k++) { v.set(t[k], (i + k) * 3); N.set(m, (i + k) * 3); if (U) U.set(p.U.subarray(F[i + k] * 2, F[i + k] * 2 + 2), (i + k) * 2); } } Object.assign(p, { V: v, N, U, F: Uint32Array.from(F, (_, i) => i) }); continue; }
    if (p.skin.m.doubleSided && !p.site || /^(mirror|plate|glass|screen|inside|well)$/.test(p.site || p.role)) continue;
    /* points in one place count as one, connected faces as one body */
    const key = new Map(), w = new Uint32Array(n), up = []; for (let i = 0; i < n; i++) { const k = `${Math.round(V[i * 3] * 2500)},${Math.round(V[i * 3 + 1] * 2500)},${Math.round(V[i * 3 + 2] * 2500)}`; let j = key.get(k); if (j === undefined) { j = up.length; key.set(k, j); up.push(j); } w[i] = j; }
    const top = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }; for (let i = 0; i < F.length; i += 3) { const a = top(w[F[i]]); up[top(w[F[i + 1]])] = a; up[top(w[F[i + 2]])] = a; }
    const body = new Map(); for (let i = 0; i < F.length; i += 3) { const t = top(w[F[i]]); let b = body.get(t); if (!b) body.set(t, b = { f: [], e: new Map(), v: 0, a: 0, o: V.slice(F[i] * 3, F[i] * 3 + 3) }); b.f.push(i); const [x, y, z] = [w[F[i]], w[F[i + 1]], w[F[i + 2]]]; if (x === y || y === z || x === z) continue; for (const [a, c] of [[x, y], [y, z], [z, x]]) { const k = a < c ? a * 4294967 + c : c * 4294967 + a; b.e.set(k, (b.e.get(k) || 0) + 1); }
      const [A, B, C] = [0, 1, 2].map(k => [0, 1, 2].map(q => V[F[i + k] * 3 + q] - b.o[q])), x1 = cross(B, C); b.v += (A[0] * x1[0] + A[1] * x1[1] + A[2] * x1[2]) / 6; b.a += Math.hypot(...cross(B.map((q, k) => q - A[k]), C.map((q, k) => q - A[k]))) / 2; }
    let hit = 0; for (const b of body.values()) { let open = 0; for (const c of b.e.values()) if (c === 1) open++; if (b.f.length < 12 || open > .004 * b.e.size || b.a < .0015) continue; const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const i of b.f) for (let k = 0; k < 9; k++) { const v = V[F[i + (k / 3 | 0)] * 3 + k % 3]; lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); } const s = hi.map((v, k) => v - lo[k]); if (Math.max(...s) < .03 || b.v > -.01 * b.a * Math.min(...s)) continue; hit = 1; const seen = new Set(); for (const i of b.f) { const q = F[i + 1]; F[i + 1] = F[i + 2]; F[i + 2] = q; for (let k = 0; k < 3; k++) seen.add(F[i + k]); } for (const i of seen) for (let k = 0; k < 3; k++) p.N[i * 3 + k] *= -1; } if (hit) turned.push(p.part);
  }
  return { turned, bare };
}
/* base: { name, meta } the vehicle as it is on the site (or what its data say), to compare with; left out for a new one. diff: what compare() of merge.js found against the whole vehicle it was before. -> { list: [{ level: '錯' | '提醒', what, fix }], facts, wheels } */
export function check(M, base, diff) {
  const list = [...M.bad], no = (what, fix) => list.push({ level: '錯', what, fix }), mind = (what, fix) => list.push({ level: '提醒', what, fix }), B = base?.meta || {}, P = M.pieces; if (!P.length) { if (!M.bad.length) no('檔案裡沒有模型', '確認輸出時有選到物件'); return { list, facts: {}, wheels: [null, null] }; }
  /* only some parts, by themselves */
  if (base && !P.some(p => p.wheel !== undefined) && B.L && box(P).size[0] < .8 * B.L) { M.bad.length || no(`只有部分零件：${some(P.map(p => p.part))}`, '把原本整台車的 .glb 一起放進來，才能檢查和看到畫面'); return { list, facts: {}, wheels: [null, null], part: true }; }
  const fixed = mend(M), solid = P.filter(p => !p.rider), all = box(solid), W = wheels(M), [f, r] = W, faces = P.reduce((s, p) => s + p.F.length / 3 * (p.mirror ? 2 : 1), 0), bike = base ? !!B.bike : !(f || r)?.two, S = k => M.spots.filter(q => q.mark === k);
  /* 1 size, directions, origin */
  const L = all.size[0], big = Math.max(...all.size), kind = big > 1000 ? '公釐' : big > 12 ? '公分' : ''; if (kind) no(`整台長 ${big.toFixed(0)} 公尺，看起來是用${kind}做的`, '輸出時換成公尺，或整台一起縮小'); else if (big < 1) no(`整台只有 ${cm(big)}`, '單位要用公尺，尺寸照實車');
  if (!f || !r) no(`沒有標出${!f ? '前輪' : ''}${!f && !r ? '和' : ''}${!r ? '後輪' : ''}`, '在會跟著轉的物件（輪胎、輪圈、碟盤）名稱後面加 #前輪 或 #後輪');
  if (f && r && !kind) {
    const thin = f.size.indexOf(Math.min(...f.size)), dx = f.at[0] - r.at[0], dz = f.z ? 0 : f.at[2] - r.at[2]; if (thin === 1 || f.size[1] > 1.5 * f.size[0] && Math.abs(f.size[0] - f.size[2]) < .1 * f.size[0]) no('整台車躺著：車輪是平放的', '往上的方向要是 Y（Blender 是 Z，輸出時勾選 +Y Up）'); else if (thin === 0 || Math.abs(f.at[2] - r.at[2]) > Math.abs(dx)) no('整台車轉了 90 度', '車頭要朝 +X'); else if (dx < 0) no('車頭朝後面', '車頭要朝 +X，整台轉 180 度');
    else {
      const mid = (f.at[0] + r.at[0]) / 2, low = Math.min(f.low, r.low), side = f.z ? (f.z[0] + f.z[1]) / 2 : 0, o = (v, text, fix) => { if (Math.abs(v) > .05) no(text, fix); else if (Math.abs(v) > .01) mind(text, fix); };
      o(mid, `前後輪的中點偏${mid > 0 ? '前' : '後'} ${cm(Math.abs(mid))}`, '原點要在前後輪中間的地面上'); o(low, `輪胎底部${low > 0 ? '高' : '低'}於地面 ${cm(Math.abs(low))}`, '地面是高度 0'); o(side, `左右輪的中線偏${side > 0 ? '右' : '左'} ${cm(Math.abs(side))}`, '車子的中線是左右 0');
      for (const [i, w] of W.entries()) if (Math.abs(w.size[0] - w.size[1]) > .02 * w.size[0]) no(`${i ? '後' : '前'}輪不是圓的：長 ${cm(w.size[0])}、高 ${cm(w.size[1])}`, '#前輪、#後輪裡只能有會跟著轉的東西，卡鉗、土除要分開');
      if (f.two && !P.some(p => p.wheel === 0 && p.mirror) && f.z && Math.abs(f.z[0] + f.z[1]) > .05) mind('左右前輪的位置不對稱', '確認四個輪子都在對的位置');
      if (!bike && !f.two) no('汽車只看到一個前輪', '四個輪子都要有。只做右邊的話，加上 #鏡射');
      if (B.ax) { const d = dx - (B.ax[0] - B.ax[1]); if (Math.abs(d) > .1) no(`軸距 ${cm(dx)}，應該是 ${cm(dx - d)}`, '尺寸照實車'); else if (Math.abs(d) > .012) mind(`軸距 ${cm(dx)}，資料是 ${cm(dx - d)}`, '確認是不是照實車改的'); } if (B.L) { const d = L - B.L; if (Math.abs(d) > .08 * B.L) no(`全長 ${cm(L)}，應該是 ${cm(B.L)}`, '尺寸照實車'); else if (Math.abs(d) > .02 * B.L) mind(`全長 ${cm(L)}，資料是 ${cm(B.L)}`, '確認是不是照實車改的'); }
      if (all.lo[1] < -.02) mind(`有東西低於地面 ${cm(-all.lo[1])}`, '會陷進路面');
    }
  }
  /* what was handed in against what was there */
  if (diff) {
    for (const [k, l] of diff.lost) { const q = box(P.filter(p => p.part === k)); if (l.join() !== '鏡射' || q.lo[2] > -.01 || q.hi[2] < .01) no(`「${k}」原本有 ${l.map(m => '#' + m).join(' ')}，現在沒有${l.includes('鏡射') ? '，另一邊會不見' : ''}`, `名稱寫成「${k} ${l.map(m => '#' + m).join(' ')}」`); }
    if (diff.added.length) mind(`多了新的零件：${some(diff.added)}`, '如果是要換掉舊的零件，名稱要和舊的完全相同，不然兩個都會在'); if (diff.gone.length) mind(`少了零件：${some(diff.gone)}`, '確認是要拿掉的');
  }
  /* 2 lamps and what moves */
  const roles = new Set(P.map(p => p.role)), has = l => l.some(k => roles.has(k)); if (!has(LAMPS.front)) no('沒有標出頭燈', '在會亮的材質名稱後面加 #頭燈（或 #日行燈）'); if (!has(['tail', 'ledr'])) no('沒有標出尾燈', '在會亮的材質名稱後面加 #尾燈，和煞車燈共用的寫 #尾煞車燈'); if (!has(['stop', 'ledr'])) no('沒有標出煞車燈', '在會亮的材質名稱後面加 #煞車燈，和尾燈共用的寫 #尾煞車燈');
  if (!kind && f && r && f.at[0] > r.at[0]) for (const p of P) { const x = box([p]).mid[0]; if (p.role === 'stop' && x > .3 || /^(tail|ledr)$/.test(p.role) && x > .3) no(`「${p.part}」是${p.role === 'stop' ? '煞車燈' : '尾燈'}，卻在車頭`, '確認標記有沒有寫錯材質'); else if (p.role === 'bulb' && x < -.3) no(`「${p.part}」是頭燈，卻在車尾`, '確認標記有沒有寫錯材質'); }
  if (!bike && !P.some(p => p.steer)) (B.wheel ? mind : no)('沒有標出方向盤', '在方向盤的物件名稱後面加 #方向盤');
  /* 3 spots */
  const eye = S('眼睛'); if (!eye.length) no('缺少定位點 #眼睛', '在駕駛或騎士的兩眼中間放一個空物件'); else if (eye.length > 1) no('#眼睛 有兩個以上', '只留一個'); else if (!kind) { const e = eye[0].at; if (e[0] < all.lo[0] || e[0] > all.hi[0] || e[1] < .5 || e[1] > all.hi[1] + .9) no(`#眼睛 在車子外面（前後 ${cm(e[0])}、離地 ${cm(e[1])}）`, '放在駕駛或騎士的兩眼中間'); else if (B.eye && Math.hypot(...e.map((v, k) => v - B.eye[k])) > .15) mind(`#眼睛 和現在的位置差 ${cm(Math.hypot(...e.map((v, k) => v - B.eye[k])))}`, '確認不是不小心移動的'); if (!bike && Math.abs(e[2]) < .1) no('#眼睛 在車子的中線上', '要放在駕駛座，方向盤那一側'); }
  if (bike && !S('握把').length) no('缺少定位點 #握把', '在右手握住把手的地方放一個空物件'); else if (bike && !kind && Math.min(...P.map(p => p.rider ? 9 : reach(p, S('握把')[0].at, .5))) > .08) no('#握把 旁邊沒有把手', '放在右手握住的地方，握把的中間');
  const pipe = S('排氣口'), want = B.exh?.length; if (!pipe.length && want !== 0) no('缺少定位點 #排氣口', '每支排氣管的管口中央放一個空物件，箭頭朝排氣噴出去的方向'); const pipes = pipe.reduce((s, q) => s + (q.twin ? 2 : 1), 0); if (pipe.length && pipes < want) mind(`現在有 ${want} 個噴火點，這個檔案只有 ${pipes} 個`, '每支排氣管都要有自己的 #排氣口');
  for (const q of pipe) { if (!q.turned) no('#排氣口 的箭頭還朝正上方，沒有轉過', '把空物件轉到排氣噴出去的方向（Blender 是它的 Z 軸，其他軟體是 Y 軸）'); else if (q.dir[0] > .3) no('#排氣口 的箭頭朝向車頭', '箭頭要朝排氣噴出去的方向'); if (!q.value.length) mind('#排氣口 沒有寫管口直徑，當作 50 公釐', '寫成 #排氣口=50'); let d = 9; for (const p of P) if (p.wheel === undefined) d = Math.min(d, reach(p, q.at, d), p.mirror ? reach(p, [q.at[0], q.at[1], -q.at[2]], d) : 9); if (d > .12 && !kind) no(`#排氣口 離最近的零件 ${cm(d)}`, '移動排氣管時，定位點要一起移'); }
  if (B.panels || B.clk) { const n = (B.panels || B.clk).length, l = S('儀表'); if (l.length < n) mind(`網站會畫 ${n} 個儀表，只有 ${l.length} 個 #儀表 定位點`, '缺的照原來的位置畫。移動過儀表的話，要補上 #儀表=1、#儀表=2…'); }
  for (const [i, k, m, t] of [[0, '隨前輪', '前懸吊', '在前叉上放一個空物件，箭頭沿著前叉往上'], [1, '隨後輪', '後懸吊', '在搖臂的轉軸放一個空物件，箭頭沿著轉軸']]) { const l = P.filter(p => p.arm === i); if (l.length && !S(m).length) no(`有 #${k}，但缺少定位點 #${m}`, t); if (l.length && !bike) no(`#${k} 只給兩輪車用`, '汽車不用標'); }
  { const [a, b] = [S('坐點'), S('腳踏')]; if (a.length !== b.length || a.length > 1) no('#坐點 和 #腳踏 要各放一個', '騎士坐的地方，和右腳踩的地方'); else if (a.length && P.some(p => p.rider)) mind('有 #坐點，做在車上的騎士不會用到', '網站會放上共用的騎手，#騎士 的物件可以拿掉'); }
  { const l = ['轉向軸', '前懸吊', '後懸吊'].filter(k => !S(k).length); if (l.length) mind(`沒有定位點 ${l.map(k => '#' + k).join('、')}`, '之後的賽車畫面會用到，現在可以不放'); }
  /* 5 who made it */
  for (const [k, t] of [['author', '作者'], ['license', '授權']]) if (!M.info[k]) no(`沒有寫${t}`, '在預覽網頁填好再下載，或寫在場景的自訂屬性'); for (const [k, t] of [['title', '車名'], ['version', '版本']]) if (!M.info[k]) mind(`沒有寫${t}`, '在預覽網頁填好再下載，或寫在場景的自訂屬性');
  /* the rest: only told */
  if (faces > 8e5) mind(`有 ${Math.round(faces / 1e4)} 萬面`, '現在最多的車約 24 萬面。沒有上限，但手機會比較吃力'); if (fixed.turned.length) mind(`朝向裡面的零件：${some(fixed.turned)}`, '工具已經翻回來。最好在原始檔也改正'); if (fixed.bare.length) mind(`沒有法線，看起來會一片一片：${some(fixed.bare)}`, '輸出時勾選法線（Normals），需要平滑的地方先設定平滑');
  const seen = new Set(P.map(p => p.skin)); for (const s of seen) { const g = M.open[s.file]?.G, texs = tex(s.m); for (const [k, t] of texs) { const im = g.textures[t.index]; if (P.some(p => p.skin === s && !p.U)) { no(`材質「${s.name}」有貼圖，但用它的零件沒有貼圖座標（UV）`, '先展開 UV 再輸出'); break; } if (t.texCoord) mind(`材質「${s.name}」的貼圖用了第二組 UV`, '網站只讀第一組'); if (!im) no(`材質「${s.name}」的貼圖不見了`, '重新輸出'); } const x = Object.keys(s.m.extensions || {}).filter(k => !/clearcoat|emissive_strength|transmission|ior|specular|volume|sheen|unlit/.test(k)); if (x.length) mind(`材質「${s.name}」的 ${x.join('、')} 網站不支援`, '會忽略這個效果'); }
  if (P.some(p => p.tint)) mind('頂點顏色不會顯示', '需要的話烘成貼圖'); { const b = loose(P); if (b.length) mind(`沒有和車身相連，可能浮在空中：${some(b)}`, '確認它有接到別的零件'); }
  const names = {}; for (const p of P) (names[p.part] ||= new Set()).add(p.node); const twice = Object.keys(names).filter(k => names[k].size > 1); if (twice.length) mind(`同樣的名稱用了兩次以上：${some(twice)}`, '零件名稱不要重複，之後才能只換其中一個');
  return { list, wheels: W, bike, diff, facts: { 全長: cm(L), 寬: cm(all.size[2]), 高: cm(all.size[1]), 軸距: f && r ? cm(f.at[0] - r.at[0]) : '—', 面數: faces.toLocaleString('en-US'), 零件: Object.keys(names).length, 材質: seen.size, 貼圖: M.open.reduce((s, g) => s + (g.G.images || []).length, 0) } };
}
/* how far a point is from the surface of a piece; no need to know when it is more than max */
function reach({ V, F }, at, max) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], line = (p, u) => { const t = Math.min(1, Math.max(0, dot(p, u) / (dot(u, u) || 1))); return Math.hypot(p[0] - t * u[0], p[1] - t * u[1], p[2] - t * u[2]); };
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => F[i + k] * 3); let far = 0; for (let k = 0; k < 3; k++) far = Math.max(far, Math.min(V[a + k], V[b + k], V[c + k]) - at[k], at[k] - Math.max(V[a + k], V[b + k], V[c + k])); if (far >= max) continue;
    const p = [0, 1, 2].map(k => at[k] - V[a + k]), u = [0, 1, 2].map(k => V[b + k] - V[a + k]), v = [0, 1, 2].map(k => V[c + k] - V[a + k]), n = cross(u, v), nn = dot(n, n); if (nn > 1e-18) { const s = dot(cross(p, v), n) / nn, t = dot(cross(u, p), n) / nn; if (s >= 0 && t >= 0 && s + t <= 1) { max = Math.min(max, Math.abs(dot(p, n)) / Math.sqrt(nn)); continue; } }
    max = Math.min(max, line(p, u), line(p, v), line(p.map((q, k) => q - u[k]), v.map((q, k) => q - u[k])));
  } return max;
}
/* the textures of a material: [[what for, { index, texCoord, extensions }], …] */
export const tex = m => [['map', m.pbrMetallicRoughness?.baseColorTexture], ['rough', m.pbrMetallicRoughness?.metallicRoughnessTexture], ['normal', m.normalTexture], ['shade', m.occlusionTexture], ['glow', m.emissiveTexture], ['coat', m.extensions?.KHR_materials_clearcoat?.clearcoatTexture], ['coatRough', m.extensions?.KHR_materials_clearcoat?.clearcoatRoughnessTexture], ['coatNormal', m.extensions?.KHR_materials_clearcoat?.clearcoatNormalTexture]].filter(q => q[1]);
/* parts whose box touches no other part, not even over others, that leads to the biggest one */
function loose(P) {
  const by = {}; for (const p of P) (by[p.part] ||= []).push(p); const L = Object.entries(by).map(([k, l]) => ({ k, ...box(l) })), touch = (a, b) => a.lo.every((v, i) => v - .015 < b.hi[i] && b.lo[i] - .015 < a.hi[i]), first = L.reduce((a, b) => a.size[0] * a.size[1] * a.size[2] > b.size[0] * b.size[1] * b.size[2] ? a : b), done = new Set([first]), todo = [first];
  while (todo.length) { const a = todo.pop(); for (const b of L) if (!done.has(b) && touch(a, b)) { done.add(b); todo.push(b); } } return L.filter(b => !done.has(b)).map(b => b.k);
}
/* what compare() of merge.js found, line by line */
export function changes({ changed, added, gone, spots }) {
  const l = [['改了', changed.map(([k, w]) => `${k}（${w}）`)], ['新增', added], ['不見了', gone], ['定位點有動', spots]].filter(q => q[1].length); return l.length ? l.map(([k, v]) => `${k}：${v.slice(0, 12).join('、')}${v.length > 12 ? ` 等 ${v.length} 個` : ''}`) : ['完全相同'];
}
/* the result as text, for people and for other programs */
export function report(name, { list, facts, diff }) {
  const n = l => list.filter(q => q.level === l).length, line = q => `${q.level === '錯' ? '✗' : '・'} ${q.what}。${q.fix ? `→ ${q.fix}` : ''}`;
  if (!Object.keys(facts).length) return [`${name}：還不能檢查`, ...list.map(line)].join('\n');
  const told = diff && changes(diff); return [`${name}：${n('錯') ? `${n('錯')} 個地方要改` : '合格，可以交件'}${n('提醒') ? `，${n('提醒')} 個提醒` : ''}`, ...told ? ['和原本的整台比：', ...told.map(l => '　' + l)] : [], ...['錯', '提醒'].flatMap(l => list.filter(q => q.level === l).map(line)), Object.entries(facts).map(([k, v]) => `${k} ${v}`).join('｜'), '程式看不出來、要自己確認的：沒有廠徽和文字，外形和實車照片一致。'].filter(Boolean).join('\n');
}
