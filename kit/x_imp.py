"""Turns a supplied model (glTF, licence allowing it) into the site's format: its body, with this kit's wheels, instruments and cabin.
   Authoring axes as in kit.py: x back from the nose, y up from the road, z to the vehicle's right."""
import glob, runpy, sys, numpy as np, trimesh, fast_simplification
from kit import *
from kit import A
import kit, carlib
D = './material/dl_models/g/'

def load(pat, nose, scale, front='+z', y0=0.):
    """all triangles of the model, M = the name of the supplied material; nose = coordinate of the foremost point along the front axis"""
    hit = glob.glob(D + pat + '*/**/*.gltf', recursive=True); assert len(hit) == 1, (pat, hit)      # never a guess between two files: their licences may differ
    s = trimesh.load(hit[0], process=False); o = Mesh()
    for k in s.graph.nodes_geometry:
        T, g = s.graph[k]; m = s.geometry[g]; V = trimesh.transform_points(m.vertices, T); F = m.faces if np.linalg.det(T[:3, :3]) > 0 else m.faces[:, ::-1]; o.add(Mesh(V, F, getattr(m.visual.material, 'name', None) or '?'))
    X, Y, Z = o.V.T; f, side = {'+z': (Z, -X), '-z': (-Z, X), '+x': (X, Z), '-x': (-X, -Z)}[front]
    o.V = np.c_[(nose - f) * scale, (Y - y0) * scale, side * scale]; o.F = o.F[:, ::-1]; return o      # the authoring frame is left-handed seen from here: turn the faces with it
def cen(M): return M.V[M.F].mean(1)
def keep(M, k): return compact(Mesh.__new__(Mesh).__class__(M.V, M.F[k]), M.M[k])
def compact(o, mats):
    u, i = np.unique(o.F.ravel(), return_inverse=True); q = Mesh(o.V[u], i.reshape(-1, 3)); q.M = np.array(mats, dtype=object); return q
def nowheels(M, axles, grow=1.0, zmin=.42):
    c = cen(M); k = np.ones(len(c), bool)
    for x, y, R in axles: k &= ~((np.hypot(c[:, 0] - x, c[:, 1] - y) < R * grow) & (np.abs(c[:, 2]) > zmin))
    return keep(M, k)
def rename(M, table, rest='black'):
    o = np.array([rest] * len(M.M), dtype=object); c = cen(M)
    for name, to in table.items():
        k = M.M == name
        if callable(to): o[k] = to(c[k])
        else: o[k] = to
    M.M = o; return keep(M, o != None)
def seen(M, rays=110, solid=('glass',), flip=True):
    """only what can be seen from outside; `solid` materials block the view although they are clear, so a supplied cabin and engine go. Sheets that show their back outwards are turned round"""
    q = M.M.copy(); F = M.F.copy(); see = np.isin(q.astype(str), ('glass', 'screen', 'clear')) & ~np.isin(q.astype(str), solid); T = trimesh.Trimesh(M.V, F[~see], process=False); t = M.V[F]; n = fnorm(M.V, F); L = np.linalg.norm(n, axis=1); n /= np.maximum(1e-12, L)[:, None]; good = L > 1e-12; f = np.zeros(len(F), np.int32); b = f.copy()
    i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 1.55 * i / rays; s = np.sqrt(np.maximum(0, 1 - y * y)); R = np.c_[s * np.cos(ph), y, s * np.sin(ph)]     # from above down to a little below the horizon
    for a, w in enumerate(((1/3, 1/3, 1/3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8))):
        p = (t * A(w)[None, :, None]).sum(1); todo = good & ((f + b) == 0) if a else good
        for d in R:
            c = n @ d
            for g, k in ((1, todo & (c > .02)), (-1, todo & (c < -.02))):
                if a: k = k & (f + b == 0)
                if k.any(): h = T.ray.intersects_any(p[k] + g * n[k] * .0006, np.repeat(d[None], k.sum(), 0)); (f if g > 0 else b)[np.where(k)[0][~h]] += 1
    if flip: r = b > 2 * f + 2; M.F = np.where(r[:, None], F[:, ::-1], F); print('turned', r.sum(), 'of', len(r)); ok = (f > 0) | r
    else: ok = f > 0
    return keep(M, ok)
def thin(M, want, floor=300):
    """fewer triangles, material by material; want = {material: share kept} with '*' for the rest"""
    out = Mesh()
    for m in sorted(set(M.M)):
        q = keep(M, M.M == m); r = want.get(m, want.get('*', 1)); V, F = q.V, q.F
        _, a, b = np.unique(np.round(V / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); V = V[a]; F = b.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        if r < 1 and len(F) * r > floor: V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), 1 - r, agg=4)
        out.add(Mesh(V, F, m))
    return out
def own(id, box=None):
    """this kit's version of the car, for its wheels, cabin, instruments and exhaust"""
    import carlib; sv = carlib.Car.save; sys.argv = ['x']; ns = runpy.run_path(f'cars/{id}.py' if glob.glob(f'cars/{id}.py') else f'bikes/{id}.py', run_name='part'); return ns['c'] if 'c' in ns else ns['b']
def cabin_of(c, x0, x1, y0=.2, y1=1.2, zw=.66, mats=('inside', 'seat', 'leather', 'dash', 'black', 'gloss', 'chrome', 'alu', 'grey', 'red', 'amber')):
    out = Mesh()
    for M, two in ((c.half, True), (c.full, False)):
        p = cen(M); k = np.isin(M.M.astype(str), mats) & (p[:, 0] > x0) & (p[:, 0] < x1) & (p[:, 1] > y0) & (p[:, 1] < y1) & (np.abs(p[:, 2]) < zw); o = keep(M, np.isin(M.M.astype(str), mats)); k = k[np.isin(M.M.astype(str), mats)]; g = groups(weld_keep(o, 1e-4)); w = np.bincount(g, k, g.max() + 1) / np.bincount(g, minlength=g.max() + 1); q = keep(o, w[g] > .5); out.add(q)
        if two: out.add(q.mirror())
    return out
def stats(M): u, n = np.unique(M.M.astype(str), return_counts=True); return dict(zip(u.tolist(), n.tolist()))
def weld(M, q=2e-5):
    _, a, b = np.unique(np.round(M.V / q).astype(np.int64), axis=0, return_index=True, return_inverse=True); o = Mesh(M.V[a], b.ravel()[M.F]); o.M = M.M; F = o.F; return keep(o, (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]))
def groups(M):
    """number of the connected piece each face belongs to"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    F = M.F; n = len(M.V); g = connected_components(coo_matrix((np.ones(2 * len(F)), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (n, n)), False)[1]; return g[F[:, 0]]
def cut(M):
    """the side z >= 0, cut clean along the middle"""
    V, F, m = M.V.copy(), M.F, M.M; V[np.abs(V[:, 2]) < .0012, 2] = 0; z = V[F][:, :, 2]; a = z.min(1) >= 0; x = (z.min(1) < 0) & (z.max(1) > 0); out = compact(Mesh(V, F[a]), m[a]) if a.any() else Mesh()
    nv, nf, nm, n = [], [], [], 0
    for f, mm in zip(F[x], m[x]):
        P = V[f]; q = []
        for k in range(3):
            p, r = P[k], P[(k + 1) % 3]
            if p[2] >= 0: q.append(p)
            if (p[2] < 0) != (r[2] < 0) and p[2] != 0 and r[2] != 0: t = p[2] / (p[2] - r[2]); w = p + (r - p) * t; w[2] = 0; q.append(w)
        if len(q) < 3: continue
        nv += q; nf += [[n, n + k, n + k + 1] for k in range(1, len(q) - 1)]; nm += [mm] * (len(q) - 2); n += len(q)
    if nf: b = Mesh(nv, nf); b.M = np.array(nm, dtype=object); out.add(b)
    return weld(out) if len(out.F) else out
def sym(M, tol=.006, least=.9):
    """the two sides of a car are the same: keep one side, to be mirrored on the page, and apart from it the pieces that have no twin (halves the file)"""
    from scipy.spatial import cKDTree
    H, F = Mesh(), Mesh(); M = weld(M); r = np.random.default_rng(1)
    for m in sorted(set(M.M)):
        q = keep(M, M.M == m); g = groups(q); t = q.V[q.F]; ar = np.linalg.norm(fnorm(q.V, q.F), axis=1) / 2; n = int(min(4e5, max(2e4, ar.sum() / .003 ** 2))); i = r.choice(len(t), n, p=ar / ar.sum()); a, b = r.random((2, n, 1)); w = a + b > 1; a, b = np.where(w, 1 - a, a), np.where(w, 1 - b, b); T = t[i]; P = T[:, 0] + (T[:, 1] - T[:, 0]) * a + (T[:, 2] - T[:, 0]) * b
        d, _ = cKDTree(np.vstack([P, q.V])).query(P[: 1 << 17] * [1, 1, -1]); gi = g[i][: 1 << 17]; ok = d < tol; share = np.bincount(gi, ok, g.max() + 1) / np.maximum(1, np.bincount(gi, minlength=g.max() + 1)); s = share[g] >= least
        if s.any(): H.add(cut(keep(q, s)))
        if (~s).any(): F.add(keep(q, ~s))
    return H, F
def car(c, M, axles, thinH, thinF=None, exhaust=None, cabin=None, disc=('dark', 'dark'), plate=None, name=None, extra=None, floor=(.17, .76, .4), y=0., slimmer=None, moving=None):
    """the finished car: supplied body, own wheels and cabin"""
    H, F = sym(M); print('half', stats(H)); print('full', stats(F)); H, F = (slim(H, **slimmer), slim(F, **slimmer)) if slimmer else (thin(H, thinH), thin(F, thinF or thinH)); fa, ra = axles
    q = carlib.Car(c.id, c.L, ra - fa, fa, c.tf, c.tr, c.tyF, c.tyR); H.move((0, y, 0)); F.move((0, y, 0)); H.V[np.abs(H.V[:, 2]) < .0015, 2] = 0; q.half.add(H); q.full.add(F); q.wf, q.wr, q.zf, q.zr = c.wf, c.wr, c.zf, c.zr
    if cabin: q.full.add(cabin_of(c, *cabin))
    q.half.add(carlib.caliper(fa, q.RF, q.zf, .162, 170, disc[0])).add(carlib.caliper(ra, q.RR, q.zr, .162, 10, disc[1], .13, .08, .05))
    if floor: q.floor(*floor)
    if exhaust: q.exhaust(exhaust[0], **exhaust[1])
    if plate: x, yy = plate[:2]; b = box((0, 0, 0), (.012, .11, .33) if len(plate) < 4 else plate[3], 'plate', .002); b.rot('z', plate[2]); q.full.add(b.move((x, yy, 0)))
    if extra: extra(q)
    q.meta['eye'] = c.meta['eye']
    if c.meta.get('wheel'): q.meta['wheel'] = c.meta['wheel']
    print(save_moving(q, f'web/m/{name or c.id}.bin', moving) if moving else q.save(f'web/m/{name or c.id}.bin')); return q

# ---------- motorcycles ----------
def tyres(M, name):
    """hub and radius of both wheels, from the tyres' own triangles: [(x, y, z, R, width)] front first"""
    q = keep(M, np.isin(M.M.astype(str), name if isinstance(name, tuple) else (name,))); x = q.V[:, 0]; m = (x.min() + x.max()) / 2; out = []
    for k in (x < m, x >= m): p = q.V[k]; lo, hi = p.min(0), p.max(0); out.append((*((lo + hi) / 2), (hi - lo)[:2].max() / 2, hi[2] - lo[2]))
    return out
def spinning(M, hub, R, zw=.13, tol=.012, also=()):
    """faces of the pieces that turn with this wheel: whole pieces centred on the hub"""
    g = groups(weld_keep(M)); c = cen(M); n = g.max() + 1; V = M.V[M.F]; lo = np.full((n, 3), 9.); hi = -lo
    for a in range(3): np.minimum.at(lo, g, V[:, a]); np.maximum.at(hi, g, V[:, a])
    m = (lo + hi) / 2; s = hi - lo; ok = (np.hypot(m[:, 0] - hub[0], m[:, 1] - hub[1]) < tol) & (np.maximum(s[:, 0], s[:, 1]) < 2 * R + .02) & (np.abs(s[:, 0] - s[:, 1]) < .02 + .1 * s[:, 0]) & (np.abs(lo[:, 2]) < zw) & (np.abs(hi[:, 2]) < zw); return ok[g]
def weld_keep(M, q=2e-5):
    """same faces, points merged (for finding connected pieces)"""
    _, a, b = np.unique(np.round(M.V / q).astype(np.int64), axis=0, return_index=True, return_inverse=True); o = Mesh(M.V[a], b.ravel()[M.F]); o.M = M.M; return o
def listing(M, x0=-9, x1=9, big=0):
    """connected pieces by material: n faces, box"""
    g = groups(weld_keep(M)); 
    for k in np.unique(g):
        i = g == k
        if i.sum() < big: continue
        p = M.V[M.F[i]].reshape(-1, 3); lo, hi = p.min(0), p.max(0)
        if lo[0] > x1 or hi[0] < x0: continue
        print(k, M.M[i][0], i.sum(), np.round(lo, 2).tolist(), np.round(hi, 2).tolist())
def bike(b, M, front, rear, thinH, thinF=None, y=0., name=None, plate=None, exh=None, exdir=(.98, .15, 0), hand=None, top=None, gdir=(.25, -.08, .96), foot=None, rider=None, extra=None):
    """the finished motorcycle. front, rear = dict(rim=mesh, disc=mesh, k=...) already centred on the hub"""
    H, F = sym(M, .008); print('half', stats(H)); print('full', stats(F)); H = thin(H, thinH, 120); F = thin(F, thinF or thinH, 120); b.half.add(H); b.full.add(F)
    for w, t in (('wf', b.tyF), ('wr', b.tyR)):
        T = carlib.tyre(t, True, 60)[0]; q = front if w == 'wf' else rear
        for p in q: T.add(p)
        setattr(b, w, T)
    b.zf = b.zr = 0
    if exh: b.meta['exh'] = [[round(float(v), 4) for v in p] for p in exh]; b.meta['exdir'] = list(exdir)
    if hand is not None: b.hand = list(hand); b.gdir = np.array(gdir, float) / np.linalg.norm(gdir)
    if foot is not None: b.foot = tuple(foot)
    if top is not None: b.ax_top = np.array(top, float); u = b.ax_top - [b.fa, b.RF]; b.ax_u = u / np.linalg.norm(u)
    if extra: extra(b)
    if rider: b.rider(*rider[0], **rider[1])
    print(b.save(f'web/m/{name or b.id}.bin')); return b
def wheelpart(M, k, hub, scale=1., z=None, share=1., mat=None):
    """pieces of a wheel, moved so that the hub is the origin; z = where its middle goes"""
    q = keep(M, k); q.V = q.V - np.array([hub[0], hub[1], 0.]); q.V[:, :2] *= scale
    if z is not None: lo, hi = q.V[:, 2].min(), q.V[:, 2].max(); q.V[:, 2] += z - (lo + hi) / 2
    if mat: q.M[:] = mat
    return thin(q, {'*': share}, 60)
def curved(M, n=3, angle=28, q=2e-4, keep_flat=()):
    """rounds a coarse model: every triangle becomes a curved patch (PN triangle) through its own corners; edges sharper than `angle` stay edges. Neighbours use the same edge curve, so no cracks"""
    _, a, inv = np.unique(np.round(M.V / q).astype(np.int64), axis=0, return_index=True, return_inverse=True); P = M.V[a]; F = inv.ravel()[M.F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[ok]; mat = M.M[ok]; fn = fnorm(P, F); ar = np.linalg.norm(fn, axis=1); u = fn / np.maximum(1e-15, ar)[:, None]
    T = P[F]; an = np.stack([np.arccos(np.clip(((T[:, (k + 1) % 3] - T[:, k]) * (T[:, (k + 2) % 3] - T[:, k])).sum(1) / np.maximum(1e-15, np.linalg.norm(T[:, (k + 1) % 3] - T[:, k], axis=1) * np.linalg.norm(T[:, (k + 2) % 3] - T[:, k], axis=1)), -1, 1)) for k in range(3)], 1)
    at = [[] for _ in P]
    for f in range(len(F)):
        for k in range(3): at[F[f, k]].append((f, k))
    N = np.zeros((len(F), 3, 3)); c = np.cos(np.radians(angle))
    for L in at:
        fs = np.array([f for f, _ in L]); U = u[fs]; w = np.array([an[f, k] for f, k in L]) * (ar[fs] > 1e-12); near = (U @ U.T) > c
        for i, (f, k) in enumerate(L): v = (U * (near[i] * w)[:, None]).sum(0); N[f, k] = v / max(1e-12, np.linalg.norm(v))
    E = {}
    for f in range(len(F)):
        for k in range(3):
            i, j = F[f, k], F[f, (k + 1) % 3]
            for x, y, nx in ((i, j, N[f, k]), (j, i, N[f, (k + 1) % 3])): d = P[y] - P[x]; b = P[x] + d / 3 - (d @ nx) / 3 * nx; e = E.setdefault((x, y), [np.zeros(3), 0]); e[0] = e[0] + b; e[1] += 1
    G = {k: v[0] / v[1] for k, v in E.items()}
    B = np.array([[G[(F[f, 0], F[f, 1])], G[(F[f, 1], F[f, 0])], G[(F[f, 1], F[f, 2])], G[(F[f, 2], F[f, 1])], G[(F[f, 2], F[f, 0])], G[(F[f, 0], F[f, 2])]] for f in range(len(F))]); T = P[F]; mid = B.mean(1) + (B.mean(1) - T.mean(1)) / 2
    g = [(i, j) for i in range(n + 1) for j in range(n + 1 - i)]; ix = {p: t for t, p in enumerate(g)}; tri = []
    for i, j in g:
        if i + j < n: tri.append((ix[i, j], ix[i + 1, j], ix[i, j + 1]))
        if i + j < n - 1: tri.append((ix[i + 1, j], ix[i + 1, j + 1], ix[i, j + 1]))
    V = np.zeros((len(F), len(g), 3))
    for t, (i, j) in enumerate(g):
        v, w = i / n, j / n; s = 1 - v - w; V[:, t] = T[:, 0] * s ** 3 + T[:, 1] * v ** 3 + T[:, 2] * w ** 3 + 3 * (B[:, 0] * s * s * v + B[:, 1] * s * v * v + B[:, 2] * v * v * w + B[:, 3] * v * w * w + B[:, 4] * w * w * s + B[:, 5] * w * s * s) + 6 * mid * s * v * w
    o = Mesh(V.reshape(-1, 3), (np.array(tri)[None] + np.arange(len(F))[:, None, None] * len(g)).reshape(-1, 3)); o.M = np.repeat(mat, len(tri)); return o
def slim(M, share=.3, target=None, err=2e-3, seam=3., corner=25, q=2e-5):
    """fewer triangles over the whole mesh at once: edges between materials and open edges hold their line and stay closed. err = largest departure in metres (area-weighted)"""
    import ctypes, os
    lib = ctypes.CDLL(os.path.join(os.path.dirname(__file__), 'libdec.so')); d, i = ctypes.c_double, ctypes.c_int
    _, a, b = np.unique(np.round(M.V / q).astype(np.int64), axis=0, return_index=True, return_inverse=True); V = np.ascontiguousarray(M.V[a], np.float64).copy(); F = b.ravel()[M.F].astype(np.int32).copy(); names, m = np.unique(M.M.astype(str), return_inverse=True); m = m.astype(np.int32).copy(); n0 = len(F)
    p = lambda x, t: x.ctypes.data_as(ctypes.POINTER(t)); lib.decimate.argtypes = [ctypes.POINTER(d), i, ctypes.POINTER(i), ctypes.POINTER(i), i, i, d, d, d]
    n = lib.decimate(p(V, d), len(V), p(F, i), p(m, i), len(F), int(target or n0 * share), err ** 2 * .01, seam, float(np.cos(np.radians(corner)))); o = compact(Mesh(V, F[:n]), names[m[:n]].astype(object)); print('slim', n0, '->', n); return o
def planes(M, on, cuts):
    """cut the triangles chosen by on(M) along flat planes [(axis, value)] ; |z| for axis 'z'"""
    from kit import split
    for ax, v in cuts: k = {'x': 0, 'y': 1, 'z': 2}[ax]; split(M, (np.abs(M.V[:, 2]) if ax == 'z' else M.V[:, k]) - v, on(M))
def rim_dist(q, step=.004):
    """distance function to the outline of the pieces in q, smooth enough to cut along"""
    from scipy.spatial import cKDTree
    q = weld(q, 1e-4); E = np.sort(np.vstack([q.F[:, [0, 1]], q.F[:, [1, 2]], q.F[:, [2, 0]]]), 1); u, n = np.unique(E, axis=0, return_counts=True); u = u[n == 1]; P = [q.V[a] + (q.V[b] - q.V[a]) * t for a, b in u for t in np.linspace(0, 1, 2 + int(np.linalg.norm(q.V[b] - q.V[a]) / step))]; t = cKDTree(np.array(P)); return lambda V: t.query(V)[0]
def seam(M, pts, view, w=.0055, mat='gap', off=.0012, step=.02, only=None):
    """a shut line laid on the surface: pts seen from the side (x, y) -> right-hand side, from above (x, z), from the front or the back (z, y)"""
    q = keep(M, np.isin(M.M.astype(str), only)) if only else M; T = trimesh.Trimesh(q.V, q.F, process=False); P = np.array(pts, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; n = max(2, int(s[-1] / step)); t = np.linspace(0, s[-1], n + 1); C = np.c_[np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])]; d = np.gradient(C, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; N = np.c_[-d[:, 1], d[:, 0]] * w / 2
    def lay(U):
        if view == 'side': O = np.c_[U, np.full(len(U), 3.)]; D = [0, 0, -1.]
        elif view == 'top': O = np.c_[U[:, 0], np.full(len(U), 3.), U[:, 1]]; D = [0, -1., 0]
        else: O = np.c_[np.full(len(U), -3. if view == 'front' else 9.), U[:, 1], U[:, 0]]; D = [1. if view == 'front' else -1., 0, 0]
        D = np.tile(D, (len(U), 1)); loc, i, f = T.ray.intersects_location(O, D, multiple_hits=False); R = np.full((len(U), 3), np.nan); R[i] = loc - D[i] * off; return R
    A_, B_ = lay(C + N), lay(C - N); V = np.stack([A_, B_], 1).reshape(-1, 3); F = []
    for k in range(n):
        a = 2 * k
        if np.isnan(V[a:a + 4]).any() or np.linalg.norm(V[a] - V[a + 2]) > 4 * step: continue
        F += [[a, a + 1, a + 2], [a + 1, a + 3, a + 2]]
    V = np.nan_to_num(V); o = Mesh(V, np.array(F), mat); nn = fnorm(o.V, o.F).sum(0); want = {'side': [0, 0, 1], 'top': [0, 1, 0], 'front': [-1, 0, 0], 'back': [1, 0, 0]}[view]
    if nn @ np.array(want) < 0: o.F = o.F[:, ::-1]
    return o

# ---------- pop-up headlamps ----------
def _open(P, h, deg, back=False):
    """front of the lid up by deg about the hinge h = (x, y); back: the other way"""
    t = np.radians(deg) * (-1 if back else 1); u, v = P[:, 0] - h[0], P[:, 1] - h[1]; return np.c_[h[0] + u * np.cos(t) + v * np.sin(t), h[1] - u * np.sin(t) + v * np.cos(t), P[:, 2]]
def popup(M, x, z, deg=38, h=.125, sink=.022, gap=.003, only=('paint',), lens=(.012, .012), ny=.35):
    """cuts the lid x = (front, back), z = (inner, outer) out of the bonnet of M and hangs a lamp under it.  Returns M, the moving piece in its shut position, the well for the body, the hinge"""
    n = fnorm(M.V, M.F); n /= np.maximum(1e-15, np.linalg.norm(n, axis=1))[:, None]; sg = 1 if (n[:, 1] * (cen(M)[:, 1] > .5)).sum() > 0 else -1
    on = lambda M: np.isin(M.M.astype(str), only) & (cen(M)[:, 0] < x[1] + .3) & (cen(M)[:, 1] > .60) & (sg * (lambda q: q[:, 1] / np.maximum(1e-15, np.linalg.norm(q, axis=1)))(fnorm(M.V, M.F)) > ny)
    planes(M, on, [('x', x[0]), ('x', x[1]), ('z', z[0]), ('z', z[1])]); c = cen(M); a = np.abs(c[:, 2]); k = on(M) & (c[:, 0] > x[0]) & (c[:, 0] < x[1]) & (a > z[0]) & (a < z[1]); lid = keep(M, k & (c[:, 2] > 0)); M = keep(M, ~k); print('lid', len(lid.F), lid.V.min(0).round(3), lid.V.max(0).round(3))
    def Y(X, Z):
        i = np.argsort(np.hypot(lid.V[:, 0] - X, lid.V[:, 2] - Z))[:6]; w = 1 / (1e-4 + np.hypot(lid.V[i, 0] - X, lid.V[i, 2] - Z)); return float((lid.V[i, 1] * w).sum() / w.sum())
    zm = (z[0] + z[1]) / 2; hg = (x[1] - .004, Y(x[1], zm) - sink)
    # the well: walls and floor, seen from inside
    X = np.linspace(x[0], x[1], 7); Z = np.linspace(z[0], z[1], 7); ring = [(a_, z[0]) for a_ in X] + [(x[1], b_) for b_ in Z[1:]] + [(a_, z[1]) for a_ in X[::-1][1:]] + [(x[0], b_) for b_ in Z[::-1][1:]]; lo = min(Y(a_, b_) for a_, b_ in ring) - .13
    S = np.array([[(a_, Y(a_, b_) - .001, b_) for a_, b_ in ring], [(a_, lo, b_) for a_, b_ in ring]]); well = grid(S, 'well'); f = fnorm(well.V, well.F); cc = cen(well); inn = ((np.array([(x[0] + x[1]) / 2, 0, zm]) - cc) * f)[:, [0, 2]].sum(1).sum()
    if inn < 0: well.F = well.F[:, ::-1]
    fl = Mesh([[x[0], lo, z[0]], [x[1], lo, z[0]], [x[1], lo, z[1]], [x[0], lo, z[1]]], [[0, 1, 2], [0, 2, 3]], 'well')
    if fnorm(fl.V, fl.F)[0, 1] < 0: fl.F = fl.F[:, ::-1]
    well.add(fl)
    # the lid with a gap all round and a lining
    m = np.array([(x[0] + x[1]) / 2, 0, zm]); s = np.array([1 - 2 * gap / (x[1] - x[0]), 1, 1 - 2 * gap / (z[1] - z[0])]); lid.V = (lid.V - m) * s + m; und = Mesh(lid.V - [0, .010, 0], lid.F[:, ::-1], 'black'); pop = Mesh(lid.V, lid.F); pop.M = lid.M; pop.add(und)
    # rim of the lid
    q = weld(Mesh(lid.V, lid.F), 1e-5); D_ = np.vstack([q.F[:, [0, 1]], q.F[:, [1, 2]], q.F[:, [2, 0]]]); key = np.sort(D_, 1); u, i, cnt = np.unique(key, axis=0, return_index=True, return_counts=True); e = D_[i[cnt == 1]]; v = q.V; nv = len(v); pop.add(Mesh(np.vstack([v, v - [0, .010, 0]]), np.vstack([np.c_[e[:, 1], e[:, 0], e[:, 0] + nv], np.c_[e[:, 1], e[:, 0] + nv, e[:, 1] + nv]]), str(lid.M[0])))
    # lamp and cheeks, built standing up, then laid down
    F_ = _open(np.array([[x[0] + .010, Y(x[0] + .01, zm) - .012, zm]]), hg, deg)[0]; w = z[1] - z[0] - 2 * lens[0] - .012; ty = F_[1]; fx = F_[0]; L = Mesh()
    L.add(box((fx + .022, ty - h / 2, zm), (.040, h, w + .010), 'black', .004)); bw, bh = w - .020, h - .026
    for a_, b_, d_, mt in ((1, 1, .001, 'reflector'), (.92, .90, .0035, 'bulb')): L.add(box((fx - d_, ty - h / 2, zm), (.006, bh * b_, bw * a_), mt, .002))
    for t in (-1, 1): L.add(box((fx - .004, ty - h / 2 + t * (bh / 2 + .004), zm), (.012, .007, bw + .014), 'chrome', .002)); L.add(box((fx - .004, ty - h / 2, zm + t * (bw / 2 + .004)), (.012, bh + .010, .007), 'chrome', .002))
    for zz in (z[0] + .007, z[1] - .011): L.add(plate([(fx + .012, ty), (fx + .012, ty - h), (hg[0] - .02, hg[1] - .012), (hg[0] - .004, hg[1] + .006)], zz, zz + .004, 'black', .0008))
    L.V = _open(L.V, hg, deg, True); pop.add(L); return M, pop, well, (hg[0], hg[1], deg)
def save_moving(q, path, groups):
    """like Car.save, with moving pieces: groups = {'pop': (mesh, (x, y, degrees[, lift, from m/s]))}, meshes at rest, right-hand side, mirrored by the page.  They are shaded in the raised position"""
    old = carlib.pack
    def pack(parts, m, p):
        occ = q.half.copy().add(q.half.mirror()).add(q.full); xm = q.fa + q.wb / 2
        for k, (g, piv) in groups.items():
            P, N, mt, F, mats = kit.finish(g); a = _open(np.array(P), piv, piv[2]); t = np.radians(piv[2]); NN = np.c_[N[:, 0] * np.cos(t) + N[:, 1] * np.sin(t), -N[:, 0] * np.sin(t) + N[:, 1] * np.cos(t), N[:, 2]]; o2 = occ.copy(); r = g.copy(); r.V = _open(r.V, piv, piv[2]); o2.add(r); ao = kit.shade(a, NN, o2, 40)
            parts[k] = (P * [-1, 1, 1] + [xm, 0, 0], N * [-1, 1, 1], mt, F[:, ::-1], mats, ao); m[k] = [round(float(xm - piv[0]), 4), round(float(piv[1]), 4), *[float(v) for v in piv[2:]]]
        return old(parts, m, p)
    carlib.pack = pack
    try: return q.save(path)
    finally: carlib.pack = old
