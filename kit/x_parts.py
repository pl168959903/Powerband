"""names for every part, and small changes by name.   python3 kit/x_parts.py bikes/jet.py   (usually through ./one)
Each triangle remembers which line of the vehicle's program and which shared function made it; the name travels inside the material's string, so cutting and joining keep it.
Without a tweak the finished file is the same, byte for byte, as without this module."""
import sys, os, re, json, runpy, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, HERE)
import kit
from kit import Mesh, A
PRIM = {'kit.py', 'x_parts.py'}; PLAIN = {'se', 'body', 'panel', 'guard', 'Mesh_', '<listcomp>', '<genexpr>', '<lambda>', '<module>', 'soft', 'sheet', 'add', 'sub', 'build', '_build'}
CAR = ['']; AT = [None]; IMPORTED = ('a80', 'ae86', 'hura', 'p2', 'pv4'); ROOTS = ('half', 'full', 'wf', 'wr', 'pop', 'wing')

class Mat(str):
    """material name that also carries t = (line, chain of functions, label)"""
    t = None
_C = {}
def tagged(m, t):
    g = getattr(m, 'tag', None); k = (str(m), t, g); v = _C.get(k)          # tag: x_super's own mark, kept
    if v is None:
        v = _C[k] = Mat(str(m)); v.t = t
        if g is not None: v.tag = g
    return v

def where(skip=2):
    f = sys._getframe(skip); line, ch = 0, []
    while f:
        c = f.f_code; p = c.co_filename
        if p == CAR[0]:
            line = f.f_lineno
            if c.co_name not in PLAIN: ch.append(c.co_name)
        elif p.startswith(HERE) and os.path.basename(p) not in PRIM and c.co_name not in PLAIN: ch.append(c.co_name)
        f = f.f_back
    return (AT[0][0], AT[0][1] + tuple(ch[::-1]), AT[0][2]) if AT[0] else (line, tuple(ch[::-1]), kit.LABEL[0])

class Src(list):
    """the panels of a Fold, built long after they were written down: remember the line that asked for each"""
    src = ()
    def __iter__(s):
        for i in range(len(s)): AT[0] = s.src[i] if i < len(s.src) else None; yield s[i]
        AT[0] = None

# ---------- names ----------
RULES = [(re.compile(f'(^|/)({a})(/|$)'), n) for n, a in (
 ('後照鏡', r'[^/]*mir[^/]*'), ('騎士', 'rider|sit|person|pose|ride'), ('煞車', 'caliper|brakes|disc'), ('前叉', 'fork|fork3|usd|tele'), ('後避震', r'[^/]*shock[^/]*'), ('後搖臂', 'swingarm|sarm|arm2|monoarm'),
 ('鏈條', '_?chain|chain2|belt'), ('腳踏', 'pegs|pegset|rearset|leghook'), ('腳架', 'sidestand|stand'), ('水箱', 'radiator|cooler|shroud'), ('消音器', r'can|can2|can3|muff|boxcan|polycan|endcap'), ('排氣管', 'exhaust|pipes?|pipes4|headers?|tubes'),
 ('方向燈', 'signals|blink|blinker'), ('尾燈', 'tail?lamp|stoplamp|round_tail'), ('燈具', r'_?lamps?|_cells|frontlamp|roundlamp|projector|disc_lamp|hexlamp|lens_round|ledcell|disc_spot|lampribs|bowl|(?<!/)head'), ('儀表', '_?gauge|clock|dials|tft|cockpit|binnacle|pod|dashbox|tacho'),
 ('把手', 'bars|hbar|clips|grip|barwide|knobs?'), ('水箱護罩', 'honey|hexmesh|kidney'), ('油壺', 'cup'), ('雨刷', 'wiper'), ('油管線', 'hoses?|lines'), ('座椅', 'seat|seatpad|seatrow|bench|bucket'), ('車室', r'_?cabin|interior|innertrim|lining|topdress'), ('風鏡', 'windshield|screen'), ('土除', 'fender|fend|guards|hugger'),
 ('引擎', 'unit|motor|engine4|inline|vtwin|ptwin|hvt|cyl|cases|domec|dome|carbs|chamber|mill|vcyl|cover'), ('油箱', 'tankx?'), ('車架', 'trellis|frame2'), ('整流罩', 'cowls?|fair'), ('車尾', 'tailx'), ('輪拱', '_?arch(es)?|liner'), ('底盤', '_?floor|under|diffuser'), ('車牌架', 'platehold(er)?|platearm|ph'), ('輪軸', 'wheels2?|rolling|running'), ('螺絲', 'bolts?|screws'))]
MATS = {'plate': '車牌', 'mirror': '後照鏡鏡面', 'glass': '車窗', 'exh': '消音器', 'ledr': '尾燈', 'tail': '尾燈', 'stop': '煞車燈', 'amber': '方向燈', 'needle': '儀表', 'dash': '儀表', 'led': '頭燈', 'bulb': '頭燈', 'reflector': '燈具', 'tyre': '輪胎', 'burnt': '排氣管'}
def name(root, t, m):
    """what a person calls it: the label given in the vehicle's program, else the shared function that made it, else its material, else the line it was made on"""
    if root in ('wf', 'wr'): return '前輪' if root == 'wf' else '後輪'
    if root == 'wing': return '尾翼'
    if t is None: return MATS.get(m, '其他')
    if t[2]: return t[2]
    if m == 'plate': return '車牌'
    c = '/'.join(t[1])
    for r, n in RULES:
        if r.search(c): return ({'ledr': '尾燈', 'tail': '尾燈', 'stop': '煞車燈', 'amber': '方向燈', 'led': '頭燈', 'bulb': '頭燈'}.get(m, n)) if n == '燈具' else n
    return MATS.get(m) or f'L{t[0]}'
def names(root, M):
    d = {}; return np.array([d[k] if (k := (getattr(m, 't', None), str(m))) in d else d.setdefault(k, name(root, *k)) for m in M.M] + [None], dtype=object)[:-1]

_init, _add = Mesh.__init__, Mesh.add
def init(s, V=None, F=None, m='paint'):
    if F is not None and len(F) and not isinstance(m, Mat): m = tagged(m, where())
    _init(s, V, F, m)
def fill(o):
    k = [i for i, m in enumerate(o.M) if not isinstance(m, Mat)]
    if k:
        t = where(); M = o.M.copy() if o.M.dtype == object else o.M.astype(object)
        for i in k: M[i] = tagged(M[i], t)
        o.M = M
def add(s, o): fill(o); return _add(s, o)
def mat(s, m):
    M = np.empty(len(s.M), dtype=object)
    for i, x in enumerate(s.M): M[i] = tagged(m, x.t) if isinstance(x, Mat) else m
    s.M = M; return s

def roots(b):
    for r in ROOTS:
        M = getattr(b, r, None)
        if isinstance(M, Mesh) and len(M.F): fill(M); yield r, M

def table(b):
    """{name: {n faces, box, materials, lines, where}}, page coordinates: ahead, up, right"""
    xm = b.fa + b.wb / 2; O = {}
    for r, M in roots(b):
        N = names(r, M)
        for n in sorted(set(N)):
            k = N == n; P = M.V[np.unique(M.F[k])] * [-1, 1, 1] + ([0, 0, 0] if r in ('wf', 'wr') else [xm, 0, 0]); L = sorted({m.t[0] for m in M.M[k] if m.t}); e = O.setdefault(n, dict(n=0, lo=[9.] * 3, hi=[-9.] * 3, mats=[], lines=[], at=[]))
            e['n'] += int(k.sum()); e['lo'] = [round(float(min(a, q)), 4) for a, q in zip(e['lo'], P.min(0))]; e['hi'] = [round(float(max(a, q)), 4) for a, q in zip(e['hi'], P.max(0))]; e['mats'] = sorted(set(e['mats']) | {str(m) for m in M.M[k]}); e['lines'] = sorted(set(e['lines']) | set(L)); e['at'].append(r)
    return O

# ---------- small changes by name: tweak/<id>.json = [{"part": "後照鏡", "scale": 1.1, "out": .02, "at": "底"}, ...] ----------
KEYS = {'part', 'mat', 'side', 'scale', 'ahead', 'up', 'out', 'rot', 'at', 'paint', 'hide', 'note'}
def take(M, k):
    """give the chosen faces their own points"""
    ids, inv = np.unique(M.F[k], return_inverse=True); n = len(M.V); M.V = np.vstack([M.V, M.V[ids]]); M.F = M.F.copy(); M.F[k] = inv.reshape(-1, 3) + n; return slice(n, n + len(ids))
def spots(V, F, n, seed=1):
    """points spread over a surface"""
    t = V[F]; a = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) + 1e-15; r = np.random.default_rng(seed); i = r.choice(len(F), n, p=a / a.sum()); u, v = r.random((2, n, 1)); k = (u + v) > 1; u, v = np.where(k, 1 - u, u), np.where(k, 1 - v, v); t = t[i]; return np.vstack([t[:, 0] + u * (t[:, 1] - t[:, 0]) + v * (t[:, 2] - t[:, 0]), V[np.unique(F)]])
def joint(b, S):
    """distance between the chosen faces and the rest of the vehicle (0 = they touch), and the middle of the place where they are closest"""
    from scipy.spatial import cKDTree
    P = np.vstack([spots(M.V, M.F[k], 20000) for _, M, k in S]); lo, hi = P.min(0) - .03, P.max(0) + .03; sel = {r: k for r, _, k in S}; Q = []
    for r, M in roots(b):
        if r in ('wf', 'wr'): continue
        f = M.F[~sel[r][:len(M.F)]] if r in sel else M.F; c = M.V[f]; f = f[(c.max(1) > lo).all(1) & (c.min(1) < hi).all(1)]
        if len(f): Q.append(spots(M.V, f, 80000))
    if not Q: return 9., P.mean(0)
    d, _ = cKDTree(np.vstack(Q)).query(P, workers=-1); k = d < d.min() + .003; return float(max(0, d.min() - .0012)), P[k].mean(0)
def pieces(V, F):
    """number of the connected piece each point belongs to"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    w = np.unique(np.round(V / 2e-4), axis=0, return_inverse=True)[1].ravel(); G = w[F]; n = w.max() + 1; return connected_components(coo_matrix((np.ones(2 * len(G)), (np.r_[G[:, 0], G[:, 1]], np.r_[G[:, 1], G[:, 2]])), (n, n)), False)[1][w]
def tweak(b, ops):
    for o in ops:
        bad = set(o) - KEYS; assert not bad, f'tweak: unknown {bad}, known {sorted(KEYS)}'
        every = {n for r, M in roots(b) for n in names(r, M)}
        if not any(re.fullmatch(o['part'], n) for n in every) and any(o['part'] in n for n in every): o = dict(o, part=f'.*{o["part"]}.*')      # 騎士 = every part with that word in its name
        side = o.get('side'); S = []; seen = set()
        for r, M in list(roots(b)):
            N = names(r, M); seen |= set(N); k = np.array([re.fullmatch(o['part'], n) is not None for n in N])
            if not k.any() and re.fullmatch(r'L\d+', o['part']): k = np.array([bool(m.t) and f'L{m.t[0]}' == o['part'] for m in M.M])
            if o.get('mat'): k &= np.array([re.fullmatch(o['mat'], str(m)) is not None for m in M.M])
            if k.any(): S.append((r, M, k))
        assert S, f'tweak: no part {o["part"]!r}. Parts: {" ".join(sorted(seen))}'
        if side:                                                       # one side only: that part is no longer mirrored
            assert side in ('左', '右'); T = []
            for r, M, k in S:
                if r != 'half': T.append((r, M, k & ((M.V[M.F].mean(1)[:, 2] > 0) == (side == '右')))); continue
                q = Mesh(M.V, M.F[k]); q.M = M.M[k]; M.F, M.M = M.F[~k], M.M[~k]; l = q.mirror(); a, z = (q, l) if side == '右' else (l, q); n0 = len(b.full.F); b.full.add(a.copy()); n1 = len(b.full.F); b.full.add(z.copy()); w = np.zeros(len(b.full.F), bool); w[n0:n1] = True; T.append(('full', b.full, w))
            n = len(b.full.F); S = [(r, M, np.r_[k, np.zeros(len(M.F) - len(k), bool)]) for r, M, k in T if k.any()]
        if o.get('hide'):
            for r, M, k in S: M.F, M.M = M.F[~k], M.M[~k]
            print('改', o['part'], '隱藏', sum(int(k.sum()) for *_, k in S), '面'); continue
        if o.get('paint'):
            for r, M, k in S:
                for i in np.where(k)[0]: M.M[i] = tagged(Mat(o['paint']), M.M[i].t)
        P = np.vstack([M.V[np.unique(M.F[k])] for _, M, k in S]); lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; at = o.get('at', '中'); d0, J = joint(b, S)
        if isinstance(at, str): c = {'接點': J, '中': c, '底': A([c[0], lo[1], c[2]]), '頂': A([c[0], hi[1], c[2]]), '前': A([lo[0], c[1], c[2]]), '後': A([hi[0], c[1], c[2]]), '內': A([c[0], c[1], c[2] - np.sign(c[2]) * (hi[2] - lo[2]) / 2])}[at]
        else: c = A([b.fa + b.wb / 2 - at[0], at[1], at[2]], float)
        K = A(o.get('scale', 1), float) * np.ones(3); out = -1. if side == '左' else 1.; d = A([-o.get('ahead', 0), o.get('up', 0), o.get('out', 0) * out], float); R = o.get('rot')
        def f(Q):
            q = Mesh((A(Q, float) - c) * K); q = q.rot(R[0], R[1] * (out if R[0] != 'z' else 1)) if R else q; 
            return q.V + c + d
        L = [(M, take(M, k), k) for r, M, k in S]
        if at == '接點':                                                  # the foot stays, the stem stretches, the far pieces are scaled round their own middle and moved by exactly d
            H = [np.linalg.norm(M.V[s] - J, axis=1) for M, s, k in L]; far = max(h.max() for h in H); C = [pieces(M.V[s], M.F[k] - s.start) for M, s, k in L]; G = [np.array([h[g == j].min() > .25 * far for j in range(g.max() + 1)])[g] for h, g in zip(H, C)]
            if not any(g.any() for g in G): G = [h > .45 * far for h in H]
            Q = np.vstack([M.V[s][g] for (M, s, k), g in zip(L, G)]); c = (Q.min(0) + Q.max(0)) / 2; e = min(h[g].min() for h, g in zip(H, G) if g.any())
            for (M, s, k), h, g in zip(L, H, G): w = np.clip(h / e, 0, 1); w = np.where(g, 1, w * w * (3 - 2 * w))[:, None]; M.V[s] += w * (f(M.V[s]) - M.V[s])
            q = f(Q); q = (q.min(0) + q.max(0)) / 2 - c; print(f"遠端那塊的中心移動：往前 {-q[0] * 100:.1f}、往上 {q[1] * 100:.1f}、往外 {q[2] * out * 100:.1f} 公分")
        else:
            for M, s, k in L: M.V[s] = f(M.V[s])
        E = b.meta.get('exh', [])                                       # flames follow the pipe they come out of
        for e in E:
            p = A(e[:3], float); p = p * [1, 1, -1] if p[2] < 0 and not side else p
            if '消音' in o['part'] or '排氣' in o['part']:
                if (p > lo - .03).all() and (p < hi + .03).all(): g = f(p[None])[0] * ([1, 1, -1] if e[2] < 0 and not side else 1); e[:3] = [round(float(v), 4) for v in g]
        d1 = joint(b, S)[0]; say = lambda d: '貼合' if d < .0005 else '離最近的零件 30 mm 以上' if d > .03 else f'分離 {d * 1000:.0f} mm'
        print('改', o['part'], side or '兩邊', ' '.join(f'{k}={v}' for k, v in o.items() if k not in ('part', 'side', 'note')), f'｜接點：{say(d1)}（改前{say(d0)}）' + ('　注意：接點分離了，改用 at=接點' if d1 > d0 + .001 else ''))

# ---------- .glb with one object per part, for Blender ----------
def export(b, path):
    sys.path.insert(0, os.path.join(ROOT, 'glb')); import convert; p = f'{ROOT}/looks/{b.id}.json'; look = json.load(open(p)) if os.path.exists(p) else {}; xm = b.fa + b.wb / 2; fin = getattr(kit.finish, 'plain', kit.finish); G = convert.Glb(dict(id=b.id))
    for r, M in roots(b):
        N = names(r, M)
        for n in sorted(set(N)):
            k = N == n; q = Mesh(M.V, M.F[k]); q.M = np.array([str(m) for m in M.M[k]] + [None], dtype=object)[:-1]; P, W, mt, F, mats = fin(q); w = r in ('wf', 'wr'); P = P * [-1, 1, 1] + ([0, 0, 0] if w else [xm, 0, 0]); F = F[:, ::-1]
            mesh = G.mesh(n if r != 'full' else n + '.中', [(P[u], W[u] * [-1, 1, 1], i.reshape(-1, 3), convert.mat(m, look)) for j, m in enumerate(mats) if (mt[F[:, 0]] == j).any() for u, i in [np.unique(F[mt[F[:, 0]] == j], return_inverse=True)]])
            if w:
                x, y, z = (b.fa, b.RF, getattr(b, 'zf', None)) if r == 'wf' else (b.ra, b.RR, getattr(b, 'zr', None))
                if z: G.node(n + '.右', mesh, [xm - x, y, z]); G.node(n + '.左', mesh, [xm - x, y, -z], [1, 1, -1])
                else: G.node(n, mesh, [xm - x, y, 0])
            elif r in ('half', 'pop', 'wing'): G.node(n + '.右', mesh); G.node(n + '.左', mesh, None, [1, 1, -1])
            else: G.node(n + ('.中' if any(x.startswith(n + '.') for x in G.names()) else ''), mesh)
    G.write(path)

def install():
    Mesh.__init__, Mesh.add, Mesh.mat = init, add, mat; import carlib, bikelib
    def every(c): return [c] + [q for d in c.__subclasses__() for q in every(d)]
    busy = [0]
    def wrap(f):
        def save(s, *a, **k):
            if busy[0]: return f(s, *a, **k)
            busy[0] = 1
            try: before(s); r = f(s, *a, **k); after(s); return r
            finally: busy[0] = 0
        return save
    F = getattr(sys.modules.get('x_fold'), 'Fold', None)
    if F:
        old = F.patch
        def patch(s, *a, **k):
            t = where(); L = s.L if isinstance(s.L, Src) else Src(s.L); L.src = [*L.src, t]; s.L = L; return old(s, *a, **k)
        F.patch = patch
    for c in every(carlib.Car):
        if 'save' in c.__dict__: c.save = wrap(c.__dict__['save'])

def before(b):
    if 'SPLIT' in os.environ: import x_files; x_files.split(b, os.environ['SPLIT'].split()); sys.stdout.flush(); os._exit(0)      # parts are taken before the unseen faces go
    p = os.environ.get('TWEAK') or f'{ROOT}/tweak/{b.id}.json'
    if os.path.exists(p) and not os.environ.get('NOTWEAK'): tweak(b, json.load(open(p)))
def after(b):
    if os.environ.get('PARTS'): json.dump(table(b), open(os.environ['PARTS'], 'w'), ensure_ascii=False)
    if os.environ.get('GLB'): export(b, os.environ['GLB'])

if __name__ == '__main__':
    import x_parts as X; f = os.path.abspath(sys.argv[1]); D = os.environ.get('VEH') or f'{ROOT}/vehicles/{os.path.basename(f)[:-3]}'; D = D if os.path.exists(D + '/car.json') and 'SPLIT' not in os.environ else None      # a vehicle with its own folder is put together from its part files; its program is no longer run
    assert D or os.path.basename(f)[:-3] not in IMPORTED, '授權模型修改的車，要用 imp/ 的轉換程式重做'; X.CAR[0] = f; sys.path.insert(0, os.path.dirname(f)); bike = os.sep + 'bikes' + os.sep in f
    if bike: import x_rider; x_rider.install()
    else:
        import glob, importlib
        src = open(f).read()
        for n in sorted(os.path.basename(p)[:-3] for p in glob.glob(HERE + '/x_*.py')):
            if re.search(rf'\b{n}\b', src): importlib.import_module(n)
    X.install(); sys.argv = [f]
    if D: import x_files; print(x_files.build(D))
    else: runpy.run_path(f, run_name='__main__')
