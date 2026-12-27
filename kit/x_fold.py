# Folded bodywork: named points read off the photo grid, panels stretched between shared edge curves (Coons patches).
from x_sc import *
import x_sc as _sc, bikelib as _b2
_fin = _b2.finish
def _finish(M, *a, **k):
    """a half shell meets its mirror image without a line when it crosses the middle squarely"""
    r = list(_fin(M, *a, **k)); P, N = r[0], r[1]
    if len(P) and P[:, 2].min() > -.03: m = (np.abs(P[:, 2]) < 2e-4) & (np.abs(N[:, 2]) < .42); N = N.copy(); N[m, 2] = 0; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; r[1] = N
    return tuple(r)
_b2.finish = _finish

class Fold:
    """x runs forward from the middle of the wheelbase, y up, z right: exactly the numbers of grid.py. dy = lift of the photo's ground line"""
    def __init__(s, b, step=.022, dy=0., dx=0.): s.b, s.xm, s.step, s.dy, s.dx = b, b.fa + b.wb / 2, step, dy, dx; s.p = {}; s.L = []; s.par = {}; s.need = {}; s.ed = {}; s.M = []
    def X(s, x): return s.xm - x - s.dx
    def a(s, *q): return A([s.X(q[0]), q[1] + s.dy, q[2] if len(q) > 2 else 0.])
    def pts(s, t):
        """'name x y z' separated by ; or line ends; a missing z is 0"""
        for q in t.replace('\n', ';').split(';'):
            q = q.split('#')[0].split()
            if q: s.p[q[0]] = s.a(*map(float, q[1:]))
        return s
    def __getitem__(s, n): return s.p[n]
    def off(s, n, x=0, y=0, z=0): return s.p[n] + A([-x, y, z])
    # --- edges
    def _find(s, k):
        while s.par[k] != k: s.par[k] = s.par[s.par[k]]; k = s.par[k]
        return k
    def _edge(s, T):
        k = tuple(T) if T[0] <= T[-1] else tuple(T[::-1])
        if k not in s.par:
            P = A([s.p[n.rstrip('!')] for n in k]); c = [i for i, n in enumerate(k) if n.endswith('!')]; s.ed[k] = (P, c); s.par[k] = k; L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); s.need[k] = L
        return k
    def _pts(s, k, n, rev):
        P, c = s.ed[k]
        if len(P) == 2: Q = P[0] + np.linspace(0, 1, n + 1)[:, None] * (P[1] - P[0])
        else:
            d = np.linalg.norm(np.diff(P, axis=0), axis=1); t = np.r_[0, np.cumsum(np.maximum(d, 1e-6) ** .85)]; u = np.linspace(0, t[-1], n + 1)
            for i in c: j = np.abs(u - t[i]).argmin(); u[j] = t[i]
            Q = spline(t, P, c)(u)
        return Q[::-1] if rev else Q
    def curve(s, t, n=24): T = t.split(); return s._pts(s._edge(T), n, T[0] > T[-1])
    # --- panels
    def patch(s, mat, loop, out='s', crown=0., back='black', step=None, sink=0., to='half', edge=None):
        """loop = point names round the panel, corners marked * (3 or 4 of them), kinks marked !. out = letters it faces: s side, i inwards, f front, b back, u up, d down.
        crown = how far its middle swells, sink = let in by so much (walls in `edge`)"""
        T = loop.split(); st = [i for i, n in enumerate(T) if n[0] == '*']; nm = [n.strip('*!') for n in T]
        while len(st) > 4:                                                                                       # too many corners: the flattest ones become kinks
            def turn(i): a, o, c = s.p[nm[i - 1]], s.p[nm[i]], s.p[nm[(i + 1) % len(T)]]; u, v = o - a, c - o; return -(u @ v) / max(1e-12, np.linalg.norm(u) * np.linalg.norm(v))
            i = min(st, key=turn); st.remove(i); T[i] = nm[i] + '!'
        i0 = next(i for i, n in enumerate(T) if n[0] == '*'); T = T[i0:] + T[:i0]; c = [i for i, n in enumerate(T) if n[0] == '*']; T = [n.lstrip('*') for n in T]; E = [T[a:b + 1] if b < len(T) else T[a:] + [T[0]] for a, b in zip(c, c[1:] + [len(T)])]
        assert len(E) in (3, 4), loop
        if len(E) == 3: E = E + [None]
        K = [None if e is None else (s._edge(e), e[0] > e[-1]) for e in E]
        for a, b in ((0, 2), (1, 3)):
            if K[a] and K[b]:
                p, q = s._find(K[a][0]), s._find(K[b][0])
                if p != q: s.par[p] = q; s.need[q] = max(s.need[p], s.need[q])
        s.L.append((mat, K, out, crown, back, step, sink, to, edge, T[0])); return len(s.L) - 1
    def _grid(s, i):
        mat, K, out, crown, back, step, sink, to, edge, t0 = s.L[i]; cnt = lambda k: max(1, int(np.ceil(s.need[s._find(k[0])] / s.step)))
        n = max(cnt(K[0]), cnt(K[2])) if K[2] else cnt(K[0]); m = cnt(K[1]) if K[1] else 1; m = max(m, cnt(K[3])) if K[3] else m
        t = s._pts(K[0][0], n, K[0][1]); r = s._pts(K[1][0], m, K[1][1]); bo = s._pts(K[2][0], n, not K[2][1]); l = s._pts(K[3][0], m, not K[3][1]) if K[3] else np.repeat(t[:1], m + 1, 0)
        u = np.linspace(0, 1, n + 1)[None, :, None]; v = np.linspace(0, 1, m + 1)[:, None, None]
        if K[3] is None: bo = s._pts(K[2][0], n, not K[2][1])                                                    # triangle: edges t (A-B), r (B-C), bo (A-C); A is the point
        S = (1 - v) * t[None] + v * bo[None] + (1 - u) * l[:, None] + u * r[:, None] - ((1 - u) * (1 - v) * t[0] + u * (1 - v) * t[-1] + u * v * bo[-1] + (1 - u) * v * bo[0])
        d = s.dir(out); N = np.cross(np.gradient(S, axis=1), np.gradient(S, axis=0)) if min(S.shape[:2]) > 1 else np.zeros_like(S); mN = N.reshape(-1, 3).sum(0); mN /= max(1e-12, np.linalg.norm(mN)); sg = 1 if mN @ d > 0 else -1; mN = mN * sg
        if crown: S = S + mN * (crown * 16 * (u * (1 - u) * v * (1 - v)))[..., 0][..., None]
        return S, mN, d
    def dir(s, o): D = dict(s=(0, 0, 1), i=(0, 0, -1), f=(-1, 0, 0), b=(1, 0, 0), u=(0, 1, 0), d=(0, -1, 0)); v = A([D[c] for c in o], float).sum(0); return v / np.linalg.norm(v)
    def build(s):
        for i, (mat, K, out, crown, back, step, sink, to, edge, t0) in enumerate(s.L):
            S, mN, d = s._grid(i); B = s.b.half if to == 'half' else s.b.full
            if sink:
                W = S - mN * sink; ring = lambda G: np.vstack([G[0], G[1:, -1], G[-1, :-1][::-1], G[1:-1, 0][::-1]]); r0, r1 = ring(S), ring(W); g = grid(np.stack([np.vstack([r0, r0[:1]]), np.vstack([r1, r1[:1]])], 1), edge or back); g.F = np.vstack([g.F, g.F[:, ::-1]]); g.M = np.concatenate([g.M, g.M]); B.add(g); S = W
            g = grid(S, mat); n = fnorm(g.V, g.F); g._fix((n @ mN).sum() < 0); B.add(g)
            if back: q = grid(S, back); q.F = g.F[:, ::-1].copy(); q.M = np.array([back] * len(q.F), dtype=object); B.add(q)
        s.L = []
    # --- things that sit on panels
    def at(s, i, u, v, d=0.): S, n, _ = s._grid(i); a, b = v * (S.shape[0] - 1), u * (S.shape[1] - 1); p = S[int(round(a)), int(round(b))]; return p + n * d, n
    def gap(s, t, r=.0018, mat='gap', step=.03, to='half'):
        P = s.curve(t, 40) if isinstance(t, str) else A([s.a(*q) for q in t], float); (s.b.half if to == 'half' else s.b.full).add(tube(P[::2] if len(P) > 6 else P, r, mat, 5, step))
    def bar(s, t, w=.006, mat='led', lift=.002, out='s', h=None, n=24, taper=1.):
        """light bar or trim lying along an edge curve (names) or a list of points"""
        P = s.curve(t, n) if isinstance(t, str) else curve(A([s.a(*q) for q in t], float), .015); d = s.dir(out); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; X = np.cross(d, T); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; N = np.cross(T, X); N *= np.sign((N @ d))[:, None]; k = np.linspace(1, taper, len(P))[:, None] * w / 2; h = h or w * .6
        s.b.half.add(loft(np.stack([P - X * k + N * (lift - h), P - X * k + N * lift, P + X * k + N * lift, P + X * k + N * (lift - h)], 1), mat, (1, 1), .015))
    def bulb(s, p, n, r=.018, ring='reflector', mat='bulb', face=.6):
        """projector looking mostly ahead: centre p, panel normal n"""
        q = lathe1([(r * 1.32, .022), (r * 1.32, -.003), (r * 1.24, -.0055), (r * 1.10, -.0045), (r * 1.06, -.002), (.0004, -.002)], 24, 'gloss'); q.add(lathe1([(r * 1.06, -.0024), (r * .98, -.0050), (r * .90, -.0030), (.0004, -.0030)], 24, ring)); q.add(lathe1([(r * .90, -.0032), (r * .74, -.0072), (r * .48, -.0105), (r * .22, -.0122), (.0004, -.0126)], 24, mat))
        e = A(n) * (1 - face) + A([-1., 0, 0]) * face; e /= np.linalg.norm(e); u = np.cross([0, 1., 0], -e); u /= np.linalg.norm(u); w = np.cross(-e, u); B = np.stack([-e, w, u], 1); B = B if np.linalg.det(B) > 0 else np.stack([-e, w, -u], 1); q.V = q.V @ B.T + A(p); s.b.half.add(q)
    def ribs(s, P, n, r=.003, mat='black', to='half'):
        """n slats between two polylines given as lists of label points"""
        a, b = (curve(A([s.a(*q) for q in p], float), .01) for p in P); (B := s.b.half if to == 'half' else s.b.full)
        for t in np.linspace(0, 1, n): B.add(tube([a[int(t * (len(a) - 1))], b[int(t * (len(b) - 1))]], r, mat, 6, .1))
    def loft(s, S, mat='black', caps=(1, 1), step=.03, crease=(), to='full', flat=False):
        """sections given as lists of label points"""
        M = loft([[s.a(*q) for q in c] for c in S], mat, caps, step, crease=tuple(range(1, len(S) - 1)) if flat else crease); (s.b.half if to == 'half' else s.b.full).add(M); return M
    def tube(s, P, r, mat='black', n=10, step=.03, to='full', **k): (s.b.half if to == 'half' else s.b.full).add(tube([s.a(*q) for q in P], r, mat, n, step, **k))
    def slab(s, P, z0, z1, mat='black', bevel=.004, holes=(), r=.006, to='full'):
        """flat part cut from sheet, outline in label x, y"""
        q = lambda p: rounded([tuple(s.a(*c)[:2]) for c in p], r); (s.b.half if to == 'half' else s.b.full).add(plate(q(P), z0, z1, mat, bevel, [q(h) for h in holes]))
    def seat(s, S, mat='seat', n=30, step=.03, crease=(), **k):
        """(x, underside, top, half width[, squareness, width at the top as a share, height of the widest point])"""
        M = body([(s.X(q[0]), q[1] + s.dy, q[2] + s.dy, *q[3:]) for q in S], mat, n, step, crease=crease); s.b.full.add(M); return M
    def seam(s, M, view, P, r=.0025, mat='black'):
        q = [s.a(*p)[:2] if view == 'side' else (s.X(p[0]), p[1]) for p in P]; (s.b.full if view == 'top' else s.b.full).add(_sc._line(M, view, q, r * 2, mat, .001))
    def disc_spot(s, x, y, z, r, mat='red', ring='chrome', out='s'):
        """round reflector on the side"""
        M = lathe([(.0004, .008), (r * .8, .006), (r * .92, .002)], 22, mat); M.add(lathe([(r * .92, .001), (r * .96, .006), (r * 1.06, .004), (r * 1.08, -.01)], 24, ring)); s.b.half.add(M.move(s.a(x, y, z)))
    def plate(s, x, y, ang=18, w=.25, h=.135, z=0):
        """blank number plate (the app writes on it), leaning back by ang"""
        c = s.a(x, y, z); s.b.full.add(box(c, (.003, h, w), 'plate', .001).rot('z', ang, c)); q = c - A([.0045, 0, 0]); s.b.full.add(box(q, (.005, h + .008, w + .008), 'black', .002).rot('z', ang, c))
        for sg in (1, -1): s.b.full.add(lathe([(.0004, .0045), (.0045, .004), (.005, 0)], 8, 'metal', 'x').move((.002, h * .40, sg * w * .3)).rot('z', ang).move(c))

def wavedisc(b, wheel, R, z, mat='disc', n=9, inner=.66, amp=.03):
    """replace a plain disc by a wave-edged one: call before building the rest"""
    W = b.wf if wheel == 'f' else b.wr; a = np.linspace(0, 2 * np.pi, n * 10 + 1)[:-1]; r = R * (1 - amp / 2 + amp / 2 * np.clip(np.cos(a * n) * 1.8, -1, 1)); ri = R * inner * (1 + amp * .8 * np.clip(np.cos(a * n) * 1.5, -1, 1)); W.add(plate(np.c_[r * np.cos(a), r * np.sin(a)], z - .0035, z + .0035, mat, 0, [np.c_[ri * np.cos(a), ri * np.sin(a)]]))
    for k in range(5): t = k * 2 * np.pi / 5 + .3; W.add(tube([(.04 * np.cos(t), .04 * np.sin(t), z), (R * inner * 1.02 * np.cos(t + .25), R * inner * 1.02 * np.sin(t + .25), z)], .007, 'dark', 6, .2))

def rolling(b, WF, dF, dR, side=1, wave=True, WR=None, dz=.052, rear=1, cal='black', twin=False):
    """wheels with (wave) discs; side = side of the front disc, 1 right, -1 left"""
    b.wheels(WF, WR, 0, 0, True, dz, rearside=rear, cal=None, chain=False); f = wavedisc if wave else (lambda b, w, R, z: wavedisc(b, w, R, z, n=8, amp=.0004))
    for z in ((dz, -dz) if twin else (dz * side,)): f(b, 'f', dF, z); b.full.add(caliper(b.fa, b.RF, z + .014 * np.sign(z), dF, 155, cal, .085, .055, .045))
    if dR: f(b, 'r', dR, .06 * rear); b.full.add(caliper(b.ra, b.RR, .06 * rear + .014, dR, 20, cal, .07, .05, .04))
    b.dz, b.twin, b.discF = dz, twin, dF

def sit(f, hip, foot, lean=.10, **k):
    """rider in label coordinates"""
    person(f.b, tuple(f.a(*hip)[:2]), tuple(f.a(*foot)), lean, **k)

def can(f, S, mat='black', caps=(1, 1), step=.03, crease=(), end='gloss', hole=.022, pipe='metal', down=0, skin=True, holes=((0,),)):
    """faceted silencer: S = [(x, y, z, [(dy, dz), ...])] from the front end to the outlet, corners listed round the section. Ends in a recessed cap with a pipe; sets the exhaust point"""
    g3 = lambda x, y, z, q: [(x + (d[2] if len(d) > 2 else 0), y + d[0], z + d[1]) for d in q]; M = f.loft([g3(*q) for q in S], mat, caps, step, crease) if skin else None; P = [f.a(x, y, z) for x, y, z, q in S]; e = P[-1] - P[-2]; e /= np.linalg.norm(e); o = A([f.a(*q) for q in g3(*S[-1])]); m = o.mean(0); n = len(o)
    V = np.vstack([o + e * .001, (o - m) * .80 + m + e * .001, (o - m) * .74 + m - e * .022, [m - e * .022]]); F = []
    for i in range(n):
        j = (i + 1) % n
        for k in (0, n): F += [[k + i, k + j, k + n + j], [k + i, k + n + j, k + n + i]]
        F.append([2 * n + i, 2 * n + j, 3 * n])
    q = Mesh(V, F, end); q._fix((fnorm(q.V, q.F)[-1] @ e) < 0); f.b.full.add(q); b = f.b; up = A([0, 1., 0]) - e * e[1]; up /= np.linalg.norm(up); sd = np.cross(e, up); ex = []
    for h in holes:
        c = m + up * h[0] + sd * (h[1] if len(h) > 1 else 0); b.full.add(tube([c - e * .06, c + e * .010], hole, pipe, 20, .05, (0, 0))); b.full.add(tube([c - e * .06, c + e * .0095], hole * .86, 'exh', 20, .05, (1, 0)).mat('exh')); b.full.add(tube([c - e * .010, c - e * .009], hole * .85, 'exh', 16, .05)); ex.append([round(float(v), 4) for v in (*(c + e * .015), hole * 2)])
    f.b.meta['exh'] = ex; f.b.meta['exdir'] = [round(float(v), 3) for v in e]; return M

def octo(ux, uy, dx, dy, zi, zo, c=.28, k=None):
    """eight-cornered section between an upper and a lower point of the side outline, from z = zi to zo"""
    U, D, w = A([ux, uy]), A([dx, dy]), zo - zi; k = c if k is None else k; P = lambda t, z: (*(U + (D - U) * t), zi + w * z)
    return [P(0, k), P(0, 1 - k), P(c, 1), P(1 - c, 1), P(1, 1 - k), P(1, k), P(1 - c, 0), P(c, 0)]
def oval6(ux, uy, dx, dy, zi, zo, q=2.8, n=20):
    """rounded section between the upper and the lower outline point"""
    t = np.arange(n) * 2 * np.pi / n + np.pi / n; c, s = np.cos(t), np.sin(t); u = np.sign(s) * np.abs(s) ** (2 / q); v = np.sign(c) * np.abs(c) ** (2 / q)
    return [((ux + dx) / 2 + (ux - dx) / 2 * a, (uy + dy) / 2 + (uy - dy) / 2 * a, (zi + zo) / 2 + (zo - zi) / 2 * e) for a, e in zip(u, v)]
def can2(f, S, mat='black', crease=(), hole=.020, end='gloss', pipe='metal', step=.03, c=.28, cap=None, q=None, holes=((0,),)):
    """silencer from outline pairs (upper x, y, lower x, y, z inside, z outside[, corner cut]) front to rear; cap = (material, number of last sections)"""
    Q = [oval6(*w[:6], q) if q else octo(*w[:6], w[6] if len(w) > 6 else c) for w in S]; m = [A(q).mean(0) for q in Q]
    if cap: n = cap[1]; f.loft(Q[-n:], cap[0], (0, 0), step, range(1, n - 1)); body_ = Q[:len(Q) - n + 1]; f.loft(body_, mat, (1, 0), step, [k for k in crease if k < len(body_) - 1])
    T = [(*m[i], [(p[1] - m[i][1], p[2] - m[i][2], p[0] - m[i][0]) for p in Q[i]]) for i in range(len(Q))]
    return can(f, T, mat, (0, 0) if cap else (1, 0), step, crease, end, hole, pipe, skin=not cap, holes=holes)
def louvres(f, P, hole, z, n=6, dirn=((0, 0), (0, 0)), mat='black', core='grey', depth=.045, r=.0045, rmat='black'):
    """shroud with a slatted mouth: P, hole = outlines, z = outer face; dirn = the two ends (label x, y) of the first slat relative to the hole's middle and its step"""
    f.slab(P, z - depth, z, mat, .006, [hole]); g = Polygon(hole); c = A(g.centroid.coords[0]); a, st = A(dirn[0], float), A(dirn[1], float); a = a / np.linalg.norm(a)
    from shapely.geometry import LineString
    f.slab([tuple(c + (A(p) - c) * 1.05) for p in hole], z - depth, z - depth * .62, core, 0)
    for i in range(n):
        o = c + st * (i - (n - 1) / 2); l = LineString([o - a, o + a]).intersection(g)
        if l.is_empty or l.geom_type != 'LineString': continue
        p, q = l.coords[0], l.coords[-1]; f.tube([(*p, z - r * 1.6), (*q, z - r * 1.6)], r, rmat, 6, .2)

def lamp(f, loop, out='f', sink=.022, floor='reflector', cover='screen', eyes=(), bars=(), edge='gloss', mat='bulb', face=.6, dark=None):
    """lamp let into the skin between edges: chrome bucket, projectors (u, v, r) and light bars [(u, v), ...] on its floor, clear cover. dark = (v0, v1): blackened band of the bucket"""
    i = f.patch(floor, loop, out, sink=sink, edge=edge, back=None); cover and f.patch(cover, loop, out, back=None); f.todo = getattr(f, 'todo', []) + [(i, eyes, bars, mat, face, sink, dark)]; return i
def _lamps(f):
    for i, eyes, bars, mat, face, sink, dark in getattr(f, 'todo', []):
        S, n, _ = f._grid(i); at = lambda u, v, d=0: _bil(S, u, v) - n * (sink - d)
        if dark: q = grid(A([[at(u, v, .0015) for u in np.linspace(.03, .97, 14)] for v in dark]), 'gloss'); q._fix((fnorm(q.V, q.F) @ n).sum() < 0); f.b.half.add(q)
        for u, v, r in eyes: f.bulb(at(u, v, .004), n, r, 'reflector', mat, face)
        for w, m, *P in bars:
            Q = curve(A([at(u, v, .003) for u, v in P]), .012); T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; X = np.cross(n, T); f.b.half.add(loft(np.stack([Q - X * w / 2 - n * .004, Q - X * w / 2 + n * .003, Q + X * w / 2 + n * .003, Q + X * w / 2 - n * .004], 1), m, (1, 1), .012))
    f.todo = []
def _bil(S, u, v):
    a, b = v * (S.shape[0] - 1), u * (S.shape[1] - 1); i, j = min(int(a), S.shape[0] - 2), min(int(b), S.shape[1] - 2); a -= i; b -= j; return S[i, j] * (1 - a) * (1 - b) + S[i + 1, j] * a * (1 - b) + S[i, j + 1] * (1 - a) * b + S[i + 1, j + 1] * a * b
_build = Fold.build
def cells(f, i, sink, P):
    """reflector cells and light panels inside a sunk patch i: P = [(material or (right, left), [(u, v) x 4], height above the floor[, ribs[, swell]]), ...]"""
    f.cel = getattr(f, 'cel', []) + [(i, sink, P)]
def _cells(f):
    for i, sink, P in getattr(f, 'cel', []):
        S, n, _ = f._grid(i); at = lambda u, v, d: _bil(S, min(max(u, 0), 1), min(max(v, 0), 1)) - n * (sink - d)
        for m, q, d, *o in P:
            nr, sw = (list(o) + [0, 0])[:2]; q = A(q, float); L = max(np.linalg.norm(at(*q[1], 0) - at(*q[0], 0)), np.linalg.norm(at(*q[2], 0) - at(*q[3], 0))); H = max(np.linalg.norm(at(*q[3], 0) - at(*q[0], 0)), np.linalg.norm(at(*q[2], 0) - at(*q[1], 0))); nu, nv = max(2, int(L / .010) + 1, nr * 2 + 1), max(2, int(H / .010) + 1)
            G = [[at(*((q[0] * (1 - a) + q[1] * a) * (1 - c) + (q[3] * (1 - a) + q[2] * a) * c), d + sw * 4 * c * (1 - c) + (.0016 * (k % 2) if nr else 0)) for k, a in enumerate(np.linspace(0, 1, nu))] for c in np.linspace(0, 1, nv)]
            G = A([[at(*((q[0] * (1 - a) + q[1] * a)), .001) for a in np.linspace(0, 1, nu)]] + G + [[at(*((q[3] * (1 - a) + q[2] * a)), .001) for a in np.linspace(0, 1, nu)]])
            for j, mt in enumerate(m if isinstance(m, tuple) else (m,)):
                M = grid(G, mt); M._fix((fnorm(M.V, M.F) @ n).sum() < 0)
                if not isinstance(m, tuple): f.b.half.add(M); continue
                if j: M.V = M.V * [1, 1, -1]; M.F = M.F[:, ::-1]
                f.b.full.add(M)
    f.cel = []
def build(s): _lamps(s); _cells(s); _build(s)
Fold.build = build

def mirror(f, base, pos, P, l=.05, mat='black', arm='black', r=.0065, via=None, corner=.016, yaw=6, lean=0):
    """mirror with its own outline: P = [(outwards, up), ...] round its middle; base, pos in label coordinates"""
    b = f.b; q = rounded([(a, c) for a, c in P], corner); m = q.mean(0); S = []
    for t, k in ((0, .30), (.10, .62), (.32, .86), (.66, .985), (.92, 1.0), (1, .985)): S.append([(t * l - l, m[1] + (y - m[1]) * k, m[0] + (z - m[0]) * k) for z, y in q])
    M = loft(S, mat, (1, 0), .02); g = A(S[-1]); c = A([[0, m[1], m[0]]]); n = len(g); h = lambda k, x: (g - c) * k + c + A([x, 0, 0]); V = np.vstack([g, h(.93, -.0005), h(.93, -.004)]); F = [t for i in range(n) for j in ((i + 1) % n,) for a in (0, n) for t in ([a + i, a + j, a + n + j], [a + i, a + n + j, a + n + i])]; R = Mesh(V, F, 'black'); R._fix((fnorm(R.V, R.F)[:, 0]).sum() < 0); M.add(R)
    V = np.vstack([h(.93, -.003), c + A([[-.003, 0, 0]])]); G = Mesh(V, [[i, (i + 1) % n, n] for i in range(n)], 'mirror'); G._fix(fnorm(G.V, G.F)[:, 0].sum() < 0); M.add(G); M.rot('y', yaw)
    if lean: M.rot('x', lean)
    p, o = f.a(*base), f.a(*pos); b.half.add(M.move(o)); e = o + A([-l * .5, q[:, 1].min() * .5, q[:, 0].min() * .55]); v = f.a(*via) if via else (p + e) / 2 + A([-.008, .018, 0]); b.half.add(tube([p, v, e], r, arm, 10, .025)); b.half.add(lathe([(.0005, .012), (r * 1.7, .012), (r * 2.0, 0), (r * 2.0, -.016)], 12, arm, 'y').move(p))

def gaiter(f, p, q, r=.030, n=11, mat='rubber', to='half'):
    """ribbed rubber boot between two label points"""
    p, q = f.a(*p), f.a(*q); L = np.linalg.norm(q - p); k = [(0, r * .7)] + [(t, r * (1.0 if i % 2 else .80)) for i, t in enumerate(np.linspace(.03, .97, 2 * n + 1))] + [(1, r * .75)]; M = lathe([(a, t * L) for t, a in k[::-1]], 18, mat, 'y'); d = (q - p) / L; u = np.cross(d, [0, 0, 1.]); u /= np.linalg.norm(u); w = np.cross(u, d); M.V = M.V @ np.stack([u, d, w]) + p; (f.b.half if to == 'half' else f.b.full).add(M)
def slits(f, a, b, c, n=7, w=.0045, mat='paint4', k0=.12, k1=.94, out='s'):
    """mesh graphic: bars parallel to b-c, filling the triangle a, b, c (names)"""
    A_, B, C = f.p[a], f.p[b], f.p[c]
    for t in np.linspace(k0, k1, n):
        p, q = A_ + (B - A_) * t, A_ + (C - A_) * t; d = q - p; s = f.dir(out)
        P = np.stack([p + d * .08, p + d * .5, p + d * .92]); T = d / np.linalg.norm(d); X = np.cross(s, T); X /= np.linalg.norm(X); N = np.cross(T, X); N *= np.sign(N @ s); f.b.half.add(loft([[o - X * w / 2 - N * .004, o - X * w / 2 + N * .003, o + X * w / 2 + N * .003, o + X * w / 2 - N * .004] for o in P], mat, (1, 1), .05))

def arch(f, P, t=.010, mat='black', drop=.02, step=.03):
    """mudguard: centre line points (x, y, half width[, how far its sides hang down]) in label coordinates, bent to a shallow U in section"""
    C = curve(A([(p[0], p[1], p[2], p[3] if len(p) > 3 else drop) for p in P], float), step); T = np.gradient(C[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.stack([-T[:, 1], T[:, 0]], 1); c = np.array([f.p['_c'][0], f.p['_c'][1]]) if '_c' in f.p else None
    if N[len(N) // 2][1] < 0: N = -N
    S = []
    for (x, y, w, d), n in zip(C, N):
        o = lambda q, z: (x + n[0] * q, y + n[1] * q, z); S.append([o(0, 0), o(-.002, w * .62), o(-d * .35, w * .94), o(-d, w), o(-d, w - t * .6), o(-d * .35 - t * .6, w * .94 - t * .6), o(-t, w * .6), o(-t, 0), o(-t, -w * .6), o(-d * .35 - t * .6, -w * .94 + t * .6), o(-d, -w + t * .6), o(-d, -w), o(-d * .35, -w * .94), o(-.002, -w * .62)])
    f.loft(S, mat, (1, 1), .5)

_nr_save = Bike.save
def pod(f, x, y, ang, P, frame=None, rim='gloss', lens='gloss', screen=None, extra=(), rings=(), body=.022):
    """instrument with its real outline, seen by the rider: P lens outline (right, up) in metres round (x, y); frame = wider outline in rim;
    screen (right, up, w, h) = the one lit display (the programme paints its live picture on it: h between .5 and .7 w); extra = dark unlit displays; rings = [(right, up, r)] round dials with needle"""
    from kit import plate, rounded
    t = lambda Q: [(-u, -r) for r, u in Q]; M = plate(rounded(t(frame or P), .006), -body, .002, rim, .003); M.add(plate(rounded(t(P if frame else [(r * .93, u * .90) for r, u in P]), .005), .0005, .0032, lens, .0008))
    R = lambda r, u, w, h, mat, z: M.add(plate(t([(r - w / 2, u - h / 2), (r + w / 2, u - h / 2), (r + w / 2, u + h / 2), (r - w / 2, u + h / 2)]), .0028, z, mat, 0))
    for k, (r, u, w, h) in enumerate(([screen] if screen else []) + list(extra)): R(r, u, w + .005, h + .005, 'black', .0036); R(r, u, w, h, 'lens' if k or not screen else 'dash', .0042)
    for r, u, q in rings:
        M.add(_ring(q).move((-u, -r, 0)))
        for i in range(17):
            g = np.radians(-135 + 270 * i / 16); c, d = -np.cos(g), -np.sin(g); L = .16 if i % 2 else .24; w = .0009 if i % 2 else .0014; a0, a1 = A2(c, d) * q * .90, A2(c, d) * q * (.90 - L); e = A2(-d, c) * w / 1.4
            M.add(plate([tuple(p + (-u, -r)) for p in (a0 + e, a0 - e, a1 - e, a1 + e)], .0028, .0042, 'clear', 0))
        g = np.radians(-135); c, d = -np.cos(g), -np.sin(g); a1 = A2(c, d) * q * .74; e = A2(-d, c) * .0011; M.add(plate([tuple(p + (-u, -r)) for p in (e * 1.4, -e * 1.4, a1 - e * .5, a1 + e * .5)], .0050, .0062, 'needle', 0)); M.add(plate([(-u + .0055 * np.cos(k), -r + .0055 * np.sin(k)) for k in np.linspace(0, 2 * np.pi, 14)[:-1]], .003, .0078, 'black', 0))
    f.b.full.add(M.rot('x', -90).rot('z', -ang).move((f.X(x), y, 0)))
def A2(x, y): return np.array([x, y], float)
def _ring(q):
    from kit import plate
    k = np.linspace(0, 2 * np.pi, 33)[:-1]; o = [(np.cos(a) * (q + .002), np.sin(a) * (q + .002)) for a in k]; i = [(np.cos(a) * (q - .0012), np.sin(a) * (q - .0012)) for a in k][::-1]
    return plate(o, .0028, .0062, 'metal', .0004, [i])
def dome(b, P, z0, z1, mat='black', n=4., r=.02, shift=(0, 0), step=.022):
    """moulded cover on the engine: outline P (offsets from the rear axle, back and up), foot at z0, crown at z1, rounded over all round; shift = where the crown lies relative to the middle"""
    q = rounded(P, r); q = A(q.exterior.coords)[:-1] if hasattr(q, 'exterior') else A(q, float); d = np.linalg.norm(np.diff(np.vstack([q, q[:1]]), axis=0), axis=1); L = np.r_[0, np.cumsum(d)]; m = max(24, int(L[-1] / step)); u = np.linspace(0, L[-1], m, endpoint=False); Z = np.vstack([q, q[:1]]); O = np.stack([np.interp(u, L, Z[:, k]) for k in (0, 1)], 1); c = A(Polygon(O).centroid.coords[0]); R = []
    for s in (1, 1, .985, .955, .90, .80, .62, .36, .001):
        h = (1 - s ** n) ** (1 / n) if R else 0; h = max(h, .35) if R else 0; R.append(np.c_[c + A(shift) * (1 - s) + (O - c) * s, np.full(m, z0 + (z1 - z0) * h)])
    M = grid(A([np.vstack([r_, r_[:1]]) for r_ in R]), mat); M._fix((fnorm(M.V, M.F)[:, 2] * np.sign(z1 - z0)).sum() < 0); b.full.add(M.move((b.ra, b.RR, 0)))
def rail_ribs(b, L, z, r=.004, mat='black'):
    for p, q in L: b.full.add(tube([(b.ra + p[0], b.RR + p[1], z), (b.ra + q[0], b.RR + q[1], z)], r, mat, 6, .1))
def _ray(P, th):
    """distance from the middle to the outline P (right, up) in direction th"""
    d = A2(np.cos(th), np.sin(th)); P = A(P, float); best = 1e9
    for a, c in zip(P, np.roll(P, -1, 0)):
        e = c - a; D = d[0] * e[1] - d[1] * e[0]
        if abs(D) < 1e-12: continue
        t = (a[0] * e[1] - a[1] * e[0]) / D; u = (a[0] * d[1] - a[1] * d[0]) / D
        if t > 0 and -1e-9 <= u <= 1 + 1e-9: best = min(best, t)
    return d * best
def hood(f, x, y, ang, inner, outer, h=.03, low=.3, base=.03, t=.005, mat='black'):
    """hood round an instrument: outlines (right, up) of the pod frame and of the hood; h = how far it stands towards the rider at the top, low = share of h at the bottom"""
    kk = sorted(set([np.arctan2(u, r) for r, u in list(inner) + list(outer)] + list(np.linspace(-np.pi, np.pi, 41)[:-1]))); I, O = A([_ray(inner, k) for k in kk]), A([_ray(outer, k) for k in kk]); u = O[:, 1]; H = h * (low + (1 - low) * (u - u.min()) / np.ptp(u)); L = np.linalg.norm(O, axis=1)[:, None]; Q = O * (1 - t / L)
    V = lambda P, n: np.stack([-P[:, 1], -P[:, 0], n + 0 * P[:, 0]], 1); R = [V(O * 1.0, 0 * H - base), V(O, H - .003), V(O * (1 - t * .3 / L), H), V(Q, H - .002), V(I, 0 * H + .001)]; M = grid(A([np.vstack([r, r[:1]]) for r in R]), mat); n = fnorm(M.V, M.F); c = M.V[M.F].mean(1); k = c[:, 2] < -.002
    M._fix((n[k][:, :2] * c[k][:, :2]).sum() < 0); f.b.full.add(M.rot('x', -90).rot('z', -ang).move((f.X(x), y, 0)))
def knob(f, x, y, z, r=.026, d=.012, ring='clear', to='full'):
    """round switch on the inner shield facing the rider: thin ring, black knob with a bar"""
    if ring: f.tube([(x, y, z), (x - d * .7, y, z)], r, ring, 24, .1, to)
    f.tube([(x, y, z), (x - d, y, z)], r * .88, 'black', 24, .1, to); f.b.__dict__[to].add(box(f.a(x - d - .003, y, z), (.008, r * 1.2, r * .34), 'gloss', .002))
def ring_at(f, x, y, ang, r): return _ring(r).move((0, 0, .0035)).rot('x', -90).rot('z', -ang).move((f.X(x), y, 0))
def badgeplate(f, x, y, ang, P, mat='alu', t=.006, bevel=.002, z=0, to='full'):
    """plain trim plate on a cover (no emblem): outline (right, up)"""
    from kit import plate, rounded
    M = plate(rounded([(-u, -r) for r, u in P], .004), -.012, t, mat, bevel).rot('x', -90).rot('z', -ang).move((f.X(x), y, z)); getattr(f.b, to).add(M)
def _save(s, path, *a, **k):
    """previews without the rider (NR=1) go to <id>_.bin, so the finished file is never replaced by one"""
    return _nr_save(s, path.replace('.bin', '_.bin') if NR else path, *a, **k)
Bike.save = _save
