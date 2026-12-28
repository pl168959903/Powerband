"""one folder per vehicle: vehicles/<id>/car.json + parts/*.glb   (rules: vehicles/README.md; used through ./one)
split(b)  vehicle made by its program -> folder        build(D)  folder -> the four meshes -> the ordinary save()
get(id, file) / put(id, file, M)   one part as a Mesh in the kit's coordinates, to change it by program without reading anything else"""
import sys, os, re, json, struct, importlib, numpy as np
import kit, x_parts as X
from kit import Mesh, A, fnorm
ROOT = X.ROOT; sys.path.insert(0, ROOT + '/glb')
MATS = set('''alu amber black bulb burnt caliper carbon case chrome clear cloth dark dash disc exh flesh frame gap glass gloss gold grey grille hot inside leather led ledr lens metal mirror needle
paint paint2 paint3 paint4 plate red reflector rim rim2 rubber screen seat skin skin2 spring stop tail tint titan tyre well white'''.split())
PLACE = {'half': '鏡射', 'full': '中間', 'wf': '前輪', 'wr': '後輪'}; ROOT_OF = {v: k for k, v in PLACE.items()}
RIDER = {72: '騎士衣服', 48: '騎士手套', 64: '騎士靴子', 52: '騎士安全帽', 38: '騎士配件'}     # the rider's five kinds of shading (x_rider), each its own file
r3 = lambda v: [round(float(q), 3) + 0. for q in v]

# ---------- car.json ----------
def load(D): return json.load(open(D + '/car.json', encoding='utf8'))
def dump(D, C):
    j = lambda v: json.dumps(v, ensure_ascii=False); t = '{\n' + ''.join(f' {j(k)}: {j(v)},\n' for k, v in C.items() if k != 'parts') + ' "parts": [\n' + ',\n'.join('  ' + j(p) for p in C['parts']) + '\n ]\n}\n'; p = D + '/car.json'
    if not os.path.exists(p) or open(p, encoding='utf8').read() != t: open(p, 'w', encoding='utf8').write(t)
base = lambda f: re.sub(r'(\.(中|左|右))?\.glb$', '', f)
def row(f, place, P, n, mats, smooth=0):
    lo, hi = P.min(0), P.max(0); d = dict(name=base(f), file=f, place=place, size=r3(hi - lo), at=r3((lo + hi) / 2), faces=int(n), mats=sorted(mats))
    if smooth: d['smooth'] = int(smooth)
    return d
def shift(C, place): return A([0, 0, 0]) if place in ('前輪', '後輪') else A([C['front'] + C['wheelbase'] / 2, 0, 0])

# ---------- .glb ----------
def read(path):
    """any .glb -> (points, faces, material of each face) in page coordinates; moves, turns and scales of the objects are carried out"""
    f = os.path.basename(path); r = open(path, 'rb').read(); r[:4] == b'glTF' or sys.exit(f'{f} 不是 .glb 檔'); o, G, B = 12, None, b''
    while o < len(r):
        n, t = struct.unpack('<I4s', r[o:o + 8]); c = r[o + 8:o + 8 + n]; o += 8 + n
        if t == b'JSON': G = json.loads(c)
        elif t == b'BIN\0': B = c
    bad = [e for e in G.get('extensionsRequired', []) if not e.startswith(('KHR_materials', 'KHR_texture'))]
    if bad: sys.exit(f'{f} 用了壓縮（{"、".join(bad)}），請在輸出時取消勾選 Compression 再存一次')
    T = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5122: np.int16, 5121: np.uint8, 5120: np.int8}
    def acc(i):
        a = G['accessors'][i]; 'sparse' in a and sys.exit(f'{f} 用了 sparse 資料，讀不了'); v = G['bufferViews'][a['bufferView']]; d = np.dtype(T[a['componentType']]); k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; s = v.get('byteStride') or d.itemsize * k
        return np.ndarray((a['count'], k), d, B, v.get('byteOffset', 0) + a.get('byteOffset', 0), (s, d.itemsize))
    def mtx(n):
        if 'matrix' in n: return A(n['matrix'], float).reshape(4, 4).T
        x, y, z, w = n.get('rotation', (0, 0, 0, 1)); m = np.eye(4); m[:3, :3] = A([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * A(n.get('scale', (1, 1, 1)), float); m[:3, 3] = n.get('translation', (0, 0, 0)); return m
    V, F, M, n0, miss = [], [], [], 0, []
    def walk(i, up):
        nonlocal n0, M
        n = G['nodes'][i]; W = up @ mtx(n)
        for p in G['meshes'][n['mesh']]['primitives'] if 'mesh' in n else ():
            if p.get('mode', 4) < 4: continue                                                      # loose points and edges
            if p.get('mode', 4) > 4: sys.exit(f'{f}：「{n.get("name")}」不是三角形，讀不了')
            v = acc(p['attributes']['POSITION']).astype(float); q = acc(p['indices']).astype(int).reshape(-1, 3) if 'indices' in p else np.arange(len(v)).reshape(-1, 3); m = re.sub(r'\.\d{3}$', '', G['materials'][p['material']].get('name', '')) if 'material' in p else '（沒有材質）'
            if m not in MATS:
                if n.get('name') == 'Cube' and np.allclose(np.abs(v), 1): print('零件 略過 Blender 開新檔時自帶的方塊 Cube'); continue
                miss.append(f'物件「{n.get("name")}」的「{m}」')
            v = v @ W[:3, :3].T + W[:3, 3]; q = q[:, ::-1] if np.linalg.det(W[:3, :3]) < 0 else q; V.append(v); F.append(q + n0); M += [m] * len(q); n0 += len(v)
        for c in n.get('children', ()): walk(c, W)
    for i in G['scenes'][G.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    if miss: sys.exit(f'{f} 有不認得的材質：{"；".join(sorted(set(miss)))}。材質名稱要用 docs/quick.md 的清單')
    if not V: sys.exit(f'{f} 裡面沒有模型')
    V, F = np.vstack(V), np.vstack(F); _, a, i = np.unique(np.round(V * 1e6).astype(np.int64), axis=0, return_index=True, return_inverse=True); return V[a], i.ravel()[F], np.array(M + [None], dtype=object)[:-1]       # points at one place become one; save() welds the rest at 0.2 mm
def write(path, C, name, V, F, M, org, smooth=0):
    """V, F in page coordinates; org = the object's own zero point in Blender, where turning and scaling hold on"""
    import convert; fin = getattr(kit.finish, 'plain', kit.finish); q = Mesh(V * 100, F); q.M = np.array([str(m) for m in M] + [None], dtype=object)[:-1]; P, N, mt, F, mats = fin(q, smooth or 34, .02); P = P / 100 - org; G = convert.Glb(dict(vehicle=C['id'], part=name))      # x 100: the kit's rounding then falls below a thousandth of a millimetre
    k = G.mesh(name, [(P[u], N[u], i.reshape(-1, 3), convert.mat(m, C['look'])) for j, m in enumerate(mats) if (mt[F[:, 0]] == j).any() for u, i in [np.unique(F[mt[F[:, 0]] == j], return_inverse=True)]]); G.node(name, k, list(org) if np.any(org) else None); G.write(path)

# ---------- one part, in the kit's coordinates (x back from the front tyre) ----------
home = lambda id: id if os.sep in id else f'{ROOT}/vehicles/{id}'
def get(id, f):
    D = home(id); C = load(D); f = f if f.endswith('.glb') else f + '.glb'; e = next(e for e in C['parts'] if e['file'] == f); return mesh(D, C, e)[0]
def mesh(D, C, e):
    V, F, M = read(f'{D}/parts/{e["file"]}'); o = Mesh((V - shift(C, e['place'])) * [-1, 1, 1], F[:, ::-1]); o.M = M; return o, V
def put(id, f, M, place=None, smooth=0, org=None):
    D = home(id); C = load(D); f = f if f.endswith('.glb') else f + '.glb'; e = next((e for e in C['parts'] if e['file'] == f), {}); place = place or e['place']; smooth = smooth or e.get('smooth', 0); s = shift(C, place); V = M.V * [-1, 1, 1] + s; k = np.unique(M.F)
    if org is None:
        org = A([0., 0, 0]); p = f'{D}/parts/{f}'
        if os.path.exists(p): r = open(p, 'rb').read(); org = A(json.loads(r[20:20 + struct.unpack('<I', r[12:16])[0]])['nodes'][0].get('translation', (0, 0, 0)), float)
    write(f'{D}/parts/{f}', C, f[:-4], V, M.F[:, ::-1], M.M, org, smooth); w = row(f, place, V[k], len(M.F), {str(m) for m in M.M}, smooth); i = next((i for i, q in enumerate(C['parts']) if q['file'] == f), None)
    if i is None: C['parts'].append(w)
    else: C['parts'][i] = w
    dump(D, C)

# ---------- program -> folder ----------
def split(b, only=()):
    """called just before save(), while the back of every part is still there. only: write these parts again and leave the others alone"""
    D = f'{ROOT}/vehicles/{b.id}'; os.makedirs(D + '/parts', exist_ok=True); xm = b.fa + b.wb / 2; m = dict(b.meta); L = []
    if not only and os.path.exists(D + '/car.json'): sys.exit(f'vehicles/{b.id} 已經存在，以零件檔為準。只重做一個零件：./one {b.id} split 零件名')
    for r, M in X.roots(b):
        if r not in PLACE: sys.exit(f'還不支援 {r} 這種放法')
        N = X.names(r, M); q = np.zeros(len(M.F), int)
        for lo, hi, a in getattr(M, 'soft', []): q[(M.F[:, 0] >= lo) & (M.F[:, 0] < hi)] = a
        N = np.array([RIDER.get(a, f'{n}{a}') if a else n for n, a in zip(N, q)], dtype=object); x = M.V[M.F].mean(1)[:, 0]
        for n in sorted(set(N)):                                            # lamps or brakes at both ends of the vehicle: one file for the front, one for the rear
            k = np.where(N == n)[0]; s = np.sort(x[k]); g = np.diff(s)
            if len(g) and g.max() > .4 and n[0] not in '前後': c = s[g.argmax()] + g.max() / 2; N[k] = np.where(x[k] < c, '前' + n, '後' + n)
        _, i = np.unique(N.astype(str), return_index=True)
        L += [(N[j], r, int(q[j]), M, N == N[j]) for j in sorted(i)]
    if not os.path.exists(D + '/car.json'):
        C = dict(id=b.id, kit=[type(b).__module__, type(b).__name__], length=b.L, wheelbase=b.wb, front=b.fa, track=[b.tf, b.tr], tyres=[b.tyF, b.tyR], wheel_z=[getattr(b, 'zf', None), getattr(b, 'zr', None)], look=json.load(open(f'{ROOT}/looks/{b.id}.json')))
        C['exhaust'] = [[round(xm - e[0], 4), *e[1:]] for e in m.pop('exh', [])]; e = m.pop('exdir', None); C['exhaust_dir'] = e and [-e[0], *e[1:]]; e = m.pop('eye', None); C['eye'] = e and [round(xm - e[0], 4), round(e[1], 4), e[2]]
        C['steering_top'] = [round(xm - float(b.ax_top[0]), 5), round(float(b.ax_top[1]), 5)] if hasattr(b, 'ax_top') else None; C['hand'] = [round(xm - b.hand[0], 5), *[round(v, 5) for v in b.hand[1:]]] if hasattr(b, 'hand') else None; C['meta'] = m; C['parts'] = []; dump(D, C)
    two = {n for n, r, *_ in L if r == 'half'}
    for n, r, a, M, k in L:
        if only and not any(o in n for o in only): continue
        o = Mesh(M.V, M.F[k]); o.M = M.M[k]; org = A([0., 0, 0])
        if r in ('half', 'full'): P = M.V[np.unique(o.F)]; J = np.clip(X.joint(b, [(r, M, k)])[1], P.min(0), P.max(0)); org = A(r3(J * [-1, 1, 1] + [xm, 0, 0]))
        put(b.id, n + ('.中' if r == 'full' and n in two else ''), o, PLACE[r], a, org)
    C = load(D); print(f'零件 vehicles/{b.id}：{len(C["parts"])} 個檔，{sum(os.path.getsize(f"{D}/parts/{e["file"]}") for e in C["parts"]) // 1024} KB')

# ---------- folder -> vehicle ----------
def build(D):
    C = load(D); xm = C['front'] + C['wheelbase'] / 2; import carlib; K = getattr(importlib.import_module(C['kit'][0]), C['kit'][1]); b = K.__new__(K); carlib.Car.__init__(b, C['id'], C['length'], C['wheelbase'], C['front'], *C['track'], *C['tyres']); b.wf, b.wr = Mesh(), Mesh(); b.meta = dict(C['meta'])
    for k, z in zip(('zf', 'zr'), C['wheel_z']):
        if z is not None: setattr(b, k, z)
    b.meta['exh'] = [[xm - e[0], *e[1:]] for e in C['exhaust']]
    if C['exhaust_dir']: e = C['exhaust_dir']; b.meta['exdir'] = [-e[0], *e[1:]]
    if C['eye']: e = C['eye']; b.meta['eye'] = [xm - e[0], *e[1:]]
    if C['steering_top']: e = C['steering_top']; b.ax_top = A([xm - e[0], e[1]])
    if C['hand']: e = C['hand']; b.hand = [xm - e[0], *e[1:]]
    have = {e['file'] for e in C['parts']}; there = {f for f in os.listdir(D + '/parts') if f.endswith('.glb')}
    if have - there: sys.exit(f'car.json 列了但找不到檔案：{"、".join(sorted(have - there))}。零件不要了，就把 car.json 的那一行也刪掉')
    for f in sorted(there - have):                                          # a new file: place by its name, else by whether it reaches across the middle
        V = read(f'{D}/parts/{f}')[0]; p = '中間' if re.search(r'\.(中|左|右)\.glb$', f) or (V[:, 2].min() < -.02 and V[:, 2].max() > .02) else '鏡射'; C['parts'].append(dict(name=base(f), file=f, place=p)); print(f'零件 新登記 {f}（{p}）')
    for i, e in enumerate(C['parts']):
        o, V = mesh(D, C, e); t = (0, (), e['name']); w = row(e['file'], e['place'], V, len(o.F), set(o.M), e.get('smooth', 0)); u = {m: X.tagged(m, t) for m in w['mats']}; o.M = np.array([u[m] for m in o.M] + [None], dtype=object)[:-1]; M = getattr(b, ROOT_OF[e['place']]); n = len(M.V); M.add(o)
        if e.get('smooth'): M.soft = getattr(M, 'soft', []) + [(n, len(M.V), e['smooth'])]
        if 'size' in e and max(abs(A(w['size'] + w['at']) - A(e['size'] + e['at']))) > .0011: print(f'零件 {e["file"]} 和清單不同：' + '｜'.join(f'{t} {p * 100:.1f}→{q * 100:.1f}' for t, p, q in zip(('長', '高', '寬', '前後', '離地', '左右'), e['size'] + e['at'], w['size'] + w['at']) if abs(p - q) > .0011) + ' 公分，清單已更新')
        if {k: v for k, v in e.items() if k not in ('size', 'at')} != {k: v for k, v in w.items() if k not in ('size', 'at')} or 'size' not in e or max(abs(A(w['size'] + w['at']) - A(e['size'] + e['at']))) > .0011: C['parts'][i] = w
    dump(D, C); p = f'{ROOT}/looks/{C["id"]}.json'                         # the other tools read the colours there; car.json is the original
    if not os.path.exists(p) or json.load(open(p)) != C['look']: json.dump(C['look'], open(p, 'w'), separators=(',', ':'))
    os.makedirs('web/m', exist_ok=True); return b.save(os.environ.get('BIN') or f'web/m/{C["id"]}.bin')
