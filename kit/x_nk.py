# Shared parts for the naked bikes (batch nk). Class NB = Bike with finer versions of the common parts, a rider modelled as one smooth body, and engines, radiators, trellis frames, lamps.
from bikelib import *
import shapely, shapely.prepared, shapely.geometry
from shapely.geometry import MultiPolygon
import os, sys
from skimage.measure import marching_cubes
from scipy.interpolate import RBFInterpolator

# ---------- general ----------
def zfun(Z):
    if callable(Z): return Z
    if np.isscalar(Z): return lambda q: np.full(len(q), float(Z))
    Z = A(Z, float)
    if len(Z) == 2: o = Z[np.argsort(Z[:, 0])]; return lambda q: np.interp(q[:, 0], o[:, 0], o[:, 2])      # between two stations along x
    return RBFInterpolator(Z[:, :2], Z[:, 2], kernel='thin_plate_spline', degree=1 if len(Z) > 3 else 0, smoothing=1e-6)

def _polys(g): return [q for q in (g.geoms if hasattr(g, 'geoms') else [g]) if q.geom_type == 'Polygon' and q.area > 1e-9]
def _merge(V, F, tol=1e-6):
    """join equal points"""
    from scipy.spatial import cKDTree
    pr = cKDTree(V).query_pairs(tol, output_type='ndarray'); lab = np.arange(len(V))
    if len(pr):
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        _, lab = connected_components(coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), (len(V), len(V))), directed=False)
    u, i, inv = np.unique(lab, return_index=True, return_inverse=True); F = inv.ravel()[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return V[i], F, ok
def _tri(q):
    """triangles of a polygon with holes, using only its own corners"""
    q = shapely.geometry.polygon.orient(q); return tri(A(q.exterior.coords)[:-1], [A(h.coords)[:-1] for h in q.interiors])
def _knots(c, h, gx=None, gy=None):
    """ring with points at least every h, and wherever it crosses the grid lines"""
    c = A(c, float); c = c if np.linalg.norm(c[0] - c[-1]) < 1e-12 else np.vstack([c, c[:1]]); o = []
    for a, b in zip(c[:-1], c[1:]):
        L = np.linalg.norm(b - a)
        if L < 1e-9: continue
        t = [np.linspace(0, 1, max(1, int(np.ceil(L / h))) + 1)[:-1]]
        for g, k in ((gx, 0), (gy, 1)):
            if g is not None and abs(b[k] - a[k]) > 1e-12: u = (g - a[k]) / (b[k] - a[k]); t.append(u[(u > 1e-6) & (u < 1 - 1e-6)])
        t = np.unique(np.round(np.concatenate(t), 9)); keep = np.r_[True, np.diff(t) * L > 2e-5]; o.append(a + (b - a) * t[keep][:, None])
    return np.vstack(o)
def cast(P, Z=0., mat='case', t=.02, bevel=.004, holes=(), step=.03, r=.003, smoothed=False, inner=None, dome=0, side=1, back=True, dw=None):
    """a casting or panel traced in the side view with softly rounded edges. Z = how far out its face stands: number, two stations or points (x, y, z). t = thickness inwards, dome = pillow height. side=-1 puts it on the left"""
    q = Polygon(P).buffer(0); w = q.area / q.length; r = min(r, w * .6); bevel = min(bevel, w * .7); f = zfun(Z); flat = (np.isscalar(Z) or (not callable(Z) and len(Z) <= 3)) and not dome; hb = 1. if np.isscalar(Z) and not dome else step * .8
    rnd = lambda C: curve(C, .012, closed=True) if smoothed else rounded(C, r)
    o = Polygon(rnd(P), [rnd(h) for h in holes]).buffer(0); o = max(_polys(o), key=lambda g: g.area); x0, y0, x1, y1 = o.bounds; gx = gy = None
    if not flat: gx = np.arange(x0 - step * .37, x1 + step, step); gy = np.arange(y0 - step * .41, y1 + step, step)
    kn = lambda g: Polygon(_knots(g.exterior.coords, hb, gx, gy), [_knots(h.coords, hb, gx, gy) for h in g.interiors]); o = kn(o); shp = [(0., -bevel)] if bevel < .0055 else [(0., -bevel), (.30 * bevel, -.30 * bevel)]; V, F = [], []; n = 0
    def put(v, f_):
        nonlocal n
        V.append(v); F.append(f_ + n); n += len(v)
    cur = [o]
    if bevel:
        for d in [a for a, _ in shp[1:]] + [bevel]:
            nxt = []; d0 = d - (shp[1][0] if len(shp) > 1 and d == bevel else 0)
            for g in cur:
                h = [kn(k) for k in _polys(g.buffer(-d0, join_style=2, mitre_limit=3))]; ring = g.difference(MultiPolygon(h)) if h else g
                for k in ([Polygon(g.exterior, [*g.interiors, *[x.exterior for x in h]])] if len(h) >= 1 and not any(x.interiors for x in h) else _polys(ring)): put(*_tri(k))
                nxt += h
            cur = nxt
    for g in cur:
        if flat: put(*_tri(g)); continue
        prep = shapely.prepared.prep(g)
        for a, a1 in zip(gx[:-1], gx[1:]):
            for b, b1 in zip(gy[:-1], gy[1:]):
                c = shapely.geometry.box(a, b, a1, b1)
                if prep.contains(c): put(A([(a, b), (a1, b), (a1, b1), (a, b1)]), A([[0, 1, 2], [0, 2, 3]]))
                elif prep.intersects(c):
                    for k in _polys(g.intersection(c)): put(*_tri(k))
    V = np.vstack(V); F = np.vstack(F).astype(int); V, F, ok = _merge(V, F); F = F[ok]; a = V[F]; ar = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]); F[ar < 0] = F[ar < 0][:, ::-1]; F = F[np.abs(ar) > 1e-12]
    d = shapely.distance(shapely.boundary(o), shapely.points(V)); fz = f(V); z = fz.copy()
    if bevel: z = z + np.interp(d, [a for a, _ in shp] + [bevel], [b for _, b in shp] + [0])
    if dome: D = dw or max(1e-4, d.max()); u = np.clip(d / D, 0, 1); z = z + dome * (1 - (1 - u) ** 2)
    top = np.c_[V, z]; L = [(F, np.array([mat] * len(F), dtype=object))]; M = Mesh(); W = []; B = []; nb = len(top)
    for i, c in enumerate([o.exterior, *o.interiors]):
        c = A(c.coords)[:-1]; c = c if Polygon(c).exterior.is_ccw == (i == 0) else c[::-1]; fc = f(c); za = fc - bevel; zb = np.minimum(fc - t, za - .0005); m = len(c); k = np.arange(m); j = (k + 1) % m; B += [np.c_[c, za], np.c_[c, zb]]; W += [np.stack([k + nb, k + nb + m, j + nb], 1), np.stack([j + nb, k + nb + m, j + nb + m], 1)]; nb += 2 * m
    W = np.vstack(W); L.append((W, np.array([mat] * len(W), dtype=object)))
    if back: v, g = _tri(o); fv = f(v); B.append(np.c_[v, np.minimum(fv - t, fv - bevel - .0005)]); q = v[g]; ar = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0]); g = g.copy(); g[ar > 0] = g[ar > 0][:, ::-1]; L.append((g + nb, np.array([inner or mat] * len(g), dtype=object)))
    o = Mesh_(np.vstack([top, *B]), L); return o if side > 0 else o.mirror()
def stamp(M, view, P, mat=None, depth=0, r=0, wall=None, where=None, bevel=0, drop=False, smoothed=False, lim=.12, along=None, dome=0):
    """as kit.stamp, but the outline is cut exactly, whatever the size of the triangles"""
    ax, d = VIEW[view]; d = A(d); P = curve(A(P, float), .02, closed=True) if smoothed else rounded(P, r); g = Polygon(P).buffer(0); ax = list(ax); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; on = np.abs(n @ d) > .02; on &= n @ d > lim
    if where is not None: on &= where(M.V[M.F].mean(1))
    x0, y0, x1, y1 = g.bounds; T = M.V[M.F]; q = T[:, :, ax]; on &= (q[:, :, 0].max(1) > x0) & (q[:, :, 0].min(1) < x1) & (q[:, :, 1].max(1) > y0) & (q[:, :, 1].min(1) < y1); idx = np.nonzero(on)[0]; ins = np.zeros(len(M.F), bool)
    if not len(idx): return M
    tp = shapely.polygons(q[idx]); shapely.prepare(g); full = shapely.contains(g, tp); cut = ~full & shapely.intersects(g, tp); ins[idx[full]] = True; nv, nf, nm, ni = [], [], [], []; k = len(M.V); kill = np.zeros(len(M.F), bool)
    for i, t in zip(idx[cut], tp[cut]):
        a = _polys(t.intersection(g))
        if not a: continue
        a0, a1, a2 = q[i]; D = (a1[0] - a0[0]) * (a2[1] - a0[1]) - (a1[1] - a0[1]) * (a2[0] - a0[0]); kill[i] = True
        for ps, inn in ((a, True), (_polys(t.difference(g)), False)):
            for p in ps:
                v, f = _tri(p); v = np.vstack(v); u = ((v[:, 0] - a0[0]) * (a2[1] - a0[1]) - (v[:, 1] - a0[1]) * (a2[0] - a0[0])) / D; w = ((a1[0] - a0[0]) * (v[:, 1] - a0[1]) - (a1[1] - a0[1]) * (v[:, 0] - a0[0])) / D; X = T[i][0] + u[:, None] * (T[i][1] - T[i][0]) + w[:, None] * (T[i][2] - T[i][0]); f = f.copy(); c = np.cross(X[f[:, 1]] - X[f[:, 0]], X[f[:, 2]] - X[f[:, 0]]); f = np.where(((c @ n[i]) < 0)[:, None], f[:, ::-1], f); f = f[np.linalg.norm(c, axis=1) > 1e-11]
                nv.append(X); nf.append(f + k); nm += [M.M[i]] * len(f); ni += [inn] * len(f); k += len(X)
    F, Mt, V = M.F[~kill], M.M[~kill], M.V; ins = ins[~kill]
    if nf: F = np.vstack([F, *nf]); Mt = np.concatenate([Mt, np.array(nm, dtype=object)]); ins = np.concatenate([ins, A(ni, bool)]); V = np.vstack([V, *nv])
    if depth or nf: V, F, ok = _merge(V, F, 2e-6); F, Mt, ins = F[ok], Mt[ok], ins[ok]
    M.V, M.F, M.M = V, F, Mt
    if drop: M.F = M.F[~ins]; M.M = M.M[~ins]; return M
    if mat is not None: M.M[ins] = mat
    if depth and ins.any():
        I = F[ins]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]
        ids = np.unique(I); mp = -np.ones(len(V), int); mp[ids] = np.arange(len(ids)) + len(V); g = psd(V[ids][:, ax], P); w = np.ones(len(ids)) if not bevel else np.clip(g / bevel, 0, 1); push = -(A(along, float) if along is not None else d) * depth; NV = V[ids] + push * w[:, None]
        if dome: NV = NV + d * dome * np.clip(g / max(1e-6, g.max()), 0, 1)[:, None] ** .5
        M.V = np.vstack([V, NV]); F = F.copy(); F[ins] = mp[I]; M.F = F
        if not bevel: a, b = rim[:, 0], rim[:, 1]; W = np.vstack([np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)]); M.F = np.vstack([M.F, W]); M.M = np.concatenate([M.M, np.array([wall or (mat if mat else 'paint')] * len(W), dtype=object)])
    return M

def _sym(P, Z, mat, t, bevel, k):
    """cast that carries on over the middle line: if the outline has an edge on 0 it is closed with its mirror image, so there is no groove in the middle"""
    P = [tuple(p) for p in P]; n = sum(abs(p[0]) < 1e-6 for p in P)
    if n < 2: return cast(P, Z, mat, t, bevel, **k)
    f = zfun(Z); q = shapely.union(Polygon(P).buffer(0), Polygon([(-a, b) for a, b in P]).buffer(0)).buffer(1e-6, join_style=2).buffer(-1e-6, join_style=2); M = cast(list(q.exterior.coords)[:-1], Z if np.isscalar(Z) else (lambda p: f(np.c_[np.abs(p[:, 0]), p[:, 1]])), mat, t, bevel, **k)
    a = split(M, M.V[:, 0] + 1e-9, np.ones(len(M.F), bool)); a = M.V[M.F].mean(1)[:, 0] > 0; M.F, M.M = M.F[a], M.M[a]; M.V[np.abs(M.V[:, 0]) < 2e-5, 0] = 0; return M
def fcast(P, X, mat='gloss', t=.02, bevel=.004, **k):
    """like cast, but facing forwards: outline (z, y) seen from the front, X = place of the face: number or points (z, y, x)"""
    M = _sym(P, -X if np.isscalar(X) else [(a, b, -c) for a, b, c in X], mat, t, bevel, k); M.V = np.c_[-M.V[:, 2], M.V[:, 1], M.V[:, 0]]; return M
def rcast(P, X, mat='red', t=.02, bevel=.004, **k):
    """the same facing backwards"""
    M = _sym([(-a, b) for a, b in P] if max(p[0] for p in P) <= 1e-9 else P, X if np.isscalar(X) else [(a, b, c) for a, b, c in X], mat, t, bevel, k); M.V = np.c_[M.V[:, 2], M.V[:, 1], M.V[:, 0]]; M.F = M.F[:, ::-1]; return M
def tcast(P, Y, mat='paint2', t=.01, bevel=.003, **k):
    """the same facing up: outline (x, z) seen from above, Y = height: number or points (x, z, y)"""
    Q = [(b, a) for a, b in P]; M = _sym(Q, Y if np.isscalar(Y) else [(b, a, c) for a, b, c in Y], mat, t, bevel, k); M.V = np.c_[M.V[:, 1], M.V[:, 2], M.V[:, 0]]; return M
def stroke(P, w):
    """outline of a strip of width w along P (corners sharp); w may be (start, end)"""
    P = A(P, float); w = [w, w] if np.isscalar(w) else list(w); W = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(w)), w) / 2; T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; n = np.c_[-T[:, 1], T[:, 0]]; return np.vstack([P + n * W[:, None], (P - n * W[:, None])[::-1]])
def refine(M, view, P, h, where=None):
    """cut the faces under a small outline finer, so that it can be stamped"""
    ax, d = VIEW[view]
    for _ in range(6):
        T = M.V[M.F]; q = T[:, :, list(ax)]; e = np.max([np.linalg.norm(q[:, i] - q[:, (i + 1) % 3], axis=1) for i in range(3)], axis=0); f = np.max([psd(q[:, i], P) for i in range(3)] + [psd(q.mean(1), P)], axis=0); on = (e > h) & (f > -e * .75) & (fnorm(M.V, M.F) @ A(d) > 0)
        if where is not None: on &= where(T.mean(1))
        if not on.any(): break
        F = M.F[on]; n = len(M.V); E = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.ravel() + n; M.V = np.vstack([M.V, M.V[u].mean(1)]); a, b, c = inv.reshape(3, -1); m = M.M[on]
        M.F = np.vstack([M.F[~on], np.stack([F[:, 0], a, c], 1), np.stack([F[:, 1], b, a], 1), np.stack([F[:, 2], c, b], 1), np.stack([a, b, c], 1)]); M.M = np.concatenate([M.M[~on], m, m, m, m])
    return M
def lit(M, view, P, mat='led', out=.002, w=None, where=None, lim=0., r=.0008, h=None):
    """light strip or patch cut exactly from a surface: outline P, or a path if w is given"""
    return stamp(M, view, stroke(P, w) if w else P, mat, -out, r=r, wall='gloss', lim=lim, where=where)
def projector(s, c, r=.030, bez='gloss', depth=.05, rim=1.25):
    """round LED projector lamp looking forwards"""
    x, y, z = c; o = cyl((x, y, z), 'x', r * rim, depth, bez, 28); o.add(orient(lathe([(r * 1.02, -.001), (r * 1.12, -.006), (r * rim, -.001), (r * rim, .004), (r * 1.02, .004)], 28, 'dark', 'x')).move((x, y, z))); o.add(ball((x + .004, y, z), (r * .45, r, r), 'reflector', 22)); o.add(ball((x - r * .10, y, z), (r * .40, r * .52, r * .52), 'bulb', 14)); (s.full if abs(z) < 1e-6 else s.half).add(o)
def shift(Z, d): return [(a, b, c + d) for a, b, c in Z]

def facing(M, d):
    """turn an open sheet so that it looks towards d"""
    M._fix((fnorm(M.V, M.F) @ A(d, float)).sum() < 0); return M

def hull(S, crease=(), mat='paint', step=.022, fair=.6, cols=(), caps=(0, 0)):
    """half body from stations along the bike: S = [(x, [(y, z), …])], points from the underside round the side to the top middle (z = 0), same count everywhere; a point may be (dx, y, z). crease = point numbers that make a sharp line"""
    R = A([[((x + p[0], p[1], p[2]) if len(p) == 3 else (x, p[0], p[1])) for p in q] for x, q in S], float).transpose(1, 0, 2)
    M, G = net(R, crease, step, cols, False, fair, mat); facing(M, (0, .6, 1))
    for e, w in ((0, caps[0]), (-1, caps[1])):
        if w: o = G[:, e]; c = A([o[:, 0].mean(), o[:, 1].mean(), 0]); q = Mesh(np.vstack([o, c]), [[i, i + 1, len(o)] for i in range(len(o) - 1)], mat); M.add(facing(q, (-1 if e == 0 else 1, 0, 0)))
    return M

def fat(S, kz=1.08, dy=.02, p=1.8):
    """the same tank stations, fuller and taller towards the front"""
    n = len(S); o = []
    for i, (x, q) in enumerate(S): t = 1 - (i / (n - 1)) ** p; ys = [a[0] for a in q]; lo, hi = min(ys), max(ys); o.append((x, [(a[0] + dy * t * (a[0] - lo) / (hi - lo), a[1] * (1 + (kz - 1) * t)) for a in q]))
    return o
def seg(a, b, r, mat='frame', n=10): return tube([a, b], r, mat, n, .5)
def cyl(c, ax, r, h, mat='metal', n=20, cap=.15):
    """cylinder with broken edges from c along axis 'x', 'y', 'z' (h may be negative)"""
    b = r * cap; s = np.sign(h); L = lathe([(.0004, 0), (r - b, 0), (r, s * b), (r, h - s * b), (r - b, h), (.0004, h)], n, mat, ax); return orient(L).move(c)
def bolt(c, ax='z', r=.006, h=.005, s=1): h = h * s; L = lathe([(r, 0), (r, h), (.0004, h)], 6, 'metal', ax); k = 'xyz'.index(ax); q = np.zeros(3); q[k] = h / 2; L._fix((fnorm(L.V, L.F) * (L.V[L.F].mean(1) - q)).sum() < 0); return L.move(c)
def bolts(P, z, r=.0052, h=.005, s=1):
    M = Mesh()
    for x, y in P: M.add(bolt((x, y, z * s if s < 0 else z), 'z', r, h, s))
    return M
def ringpts(x, y, R, n, a0=0): a = np.radians(a0 + np.arange(n) * 360 / n); return np.c_[x + np.cos(a) * R, y + np.sin(a) * R]
def cover(x, y, z, R, s=1, mat='case', h=.03, bn=8, inner=None, a0=20):
    """round engine cover standing out from z on side s: flange with bolts, domed middle"""
    M = orient(lathe([(.0004, h), (R * .45, h), (R * .52, h * .93), (R * .74, h * .90), (R * .83, h * .72), (R * .86, h * .3), (R * 1.0, h * .26), (R * 1.02, h * .12), (R * 1.02, -.02), (.0004, -.02)], 40, mat))
    if inner: M.add(orient(lathe([(.0004, h + .004), (R * .40, h + .004), (R * .44, h), (R * .44, h - .004), (.0004, h - .004)], 32, inner)))
    if bn: M.add(bolts(ringpts(0, 0, R * .93, bn, a0), h * .26, R * .055, .004))
    M.move((x, y, abs(z))); return M if s > 0 else M.mirror()
def hose(P, r=.014, mat='rubber', clamps=True):
    M = tube(P, r, mat, 12, .03)
    if clamps:
        for a, b in ((P[0], P[1]), (P[-1], P[-2])): a, b = A(a, float), A(b, float); u = (b - a) / np.linalg.norm(b - a); M.add(tube([a + u * .010, a + u * .018], r * 1.12, 'metal', 12, .3))
    return M
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def rc(p, a, b, R):
    """distance to a limb from a to b whose radius follows the list R"""
    a, b = A(a, float), A(b, float); e = b - a; h = np.clip(((p - a) @ e) / (e @ e), 0, 1); return np.linalg.norm(p - a - h[:, None] * e, axis=1) - np.interp(h, np.linspace(0, 1, len(R)), R), h
def ell(p, c, r): r = A(r, float); q = (p - A(c, float)) / r; return (np.linalg.norm(q, axis=1) - 1) * r.min()
def iso(f, lo, hi, h, mat):
    """surface of a distance field"""
    ax = [np.arange(l, u + h, h) for l, u in zip(lo, hi)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1); D = f(X.reshape(-1, 3)).reshape(X.shape[:3]); V, F, _, _ = marching_cubes(D, 0.); V = V * h + [a[0] for a in ax]; E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); edge = np.abs(V[:, 2] - ax[2][0]) < 1e-6
    for _ in range(3):      # even the triangles out, then pull back to the surface
        S = np.zeros_like(V); c = np.zeros(len(V)); np.add.at(S, E[:, 0], V[E[:, 1]]); np.add.at(c, E[:, 0], 1); W = V * .4 + .6 * S / np.maximum(1, c)[:, None]; d = f(W); e = 1e-3; G = np.stack([(f(W + np.eye(3)[k] * e) - f(W - np.eye(3)[k] * e)) / (2 * e) for k in range(3)], 1); W = W - G * np.clip(d / np.maximum(.2, (G * G).sum(1)), -h, h)[:, None]; V = np.where(edge[:, None], V, W)
    M = Mesh(V, F, mat); M._fix(f(V + vnorm(V, F) * .002).mean() < f(V).mean()); return M

def bikewheel(size, W, seg=64):
    """tyre, a closed rim with a drop centre, cast spokes in the middle plane (kind or arms as in carlib.wheel) or wire spokes"""
    M, w, r, R = tyre(size, True, seg); mat = W.get('mat', 'rim'); f = w / 2 * .80; lip = W.get('lip', .012); hub = W.get('hub', .045); hc = W.get('hubw', .02); t = W.get('t', .026); M.add(orient(lathe([(r + .010, -f - .002), (r + .008, -f - .006), (r - .004, -f - .006), (r - lip * .8, -f), (r - lip, -f + .008), (r - lip - .004, -f * .55), (r - lip - .009, -.014), (r - lip - .009, .014), (r - lip - .004, f * .55), (r - lip, f - .008), (r - lip * .8, f), (r - .004, f + .006), (r + .008, f + .006), (r + .010, f + .002), (r + .010, -f - .002)], seg, W.get('lipmat', mat))))
    n = W.get('n', 5); k = W.get('kind', 'single'); sw = W.get('w', .03); st = 360 / n; a0, e2 = hub * .8, r - lip - .006; md = (a0 + e2) / 2; z = t / 2; ar = W.get('arms')
    if ar is None:
        g = W.get('gap', st * .22); y = a0 + (e2 - a0) * W.get('fork', .5)
        if k == 'single': ar = [[(a0, 0, sw * 1.25, z, t), (md, 0, sw * .95, z, t), (e2 - .03, 0, sw, z, t), (e2, 0, sw * 1.35, z, t)]]
        elif k == 'twin': ar = [[(a0, q * g * .8, sw * 1.1, z, t), (md, q * g * .85, sw * .9, z, t), (e2, q * g, sw * 1.2, z, t)] for q in (-1, 1)]
        elif k == 'Y': ar = [[(a0, 0, sw * 1.35, z, t), (y, 0, sw * 1.15, z, t)]] + [[(y - .014, q * g * .10, sw * .78, z - .001, t), ((y + e2) / 2, q * g * .62, sw * .68, z - .001, t - .002), (e2, q * g, sw * .95, z - .001, t - .002)] for q in (-1, 1)]
        elif k == 'V': ar = [[(a0, q * g * .15, sw * .95, z, t), (md, q * g * .55, sw * .85, z, t), (e2, q * g, sw * 1.15, z, t)] for q in (-1, 1)]
        elif k == 'swept': g = W.get('sweep', 14); ar = [[(a0, 0, sw * 1.3, z, t), (md, g * .4, sw * .95, z, t), (e2, g, sw * 1.2, z, t)]]
        else: ar = []
    else: ar = [[(a0 + (e2 - a0) * q[0], q[1], q[2], z, t) for q in a] for a in ar]
    for i in range(n):
        for a in ar: M.add(arm2_([(q[0], q[1] + i * st + 90, *q[2:]) for q in a], mat))
    if k == 'wire':
        c = W.get('cross', 38); sr = W.get('sr', .0017); hz = W.get('hz', .035)
        for i in range(n): a = i * st; s1 = 1 if i % 2 else -1; b = a + c * (1 if i % 4 < 2 else -1); p = lambda q, d, z: (q * np.cos(np.radians(d)), q * np.sin(np.radians(d)), z); M.add(tube([p(hub, b, s1 * hz), p(r - lip - .008, a, s1 * W.get('rz', .012))], sr, W.get('smat', 'chrome'), 5, .5, (0, 0)))
        M.add(orient(lathe([(.0004, -hz - .006), (hub * 1.08, -hz - .006), (hub * 1.08, -hz + .004), (hub * .62, -hz + .012), (hub * .62, hz - .012), (hub * 1.08, hz - .004), (hub * 1.08, hz + .006), (.0004, hz + .006)], 32, W.get('hubmat', mat))))
    else: M.add(orient(lathe([(.0004, -hc), (hub * .86, -hc), (hub, -hc + .006), (hub, hc - .006), (hub * .86, hc), (.0004, hc)], 36, mat)))
    return M
def arm2_(path, mat):
    """a spoke with a rounded, waisted section, the same on both faces"""
    S = []
    for r, a, w, z, t in path: a = np.radians(a); er, et = np.array([np.cos(a), np.sin(a), 0]), np.array([-np.sin(a), np.cos(a), 0]); b = min(.32 * w, .006); S.append([er * r + et * x + np.array([0, 0, y]) for x, y in [(-w / 2, z - b), (-w / 2 + b, z), (w / 2 - b, z), (w / 2, z - b), (w / 2, b + z - t), (w / 2 - b, z - t), (-w / 2 + b, z - t), (-w / 2, b + z - t)]])
    return loft(S, mat, (0, 0), .04)

class NB(Bike):
    # ---------- wheels and brakes ----------
    def wheels2(s, WF, WR=None, discF=.149, discR=.11, twin=True, dz=.060, cal='gold', calR='black', carrier='black', chain=True, sprocket=.098, spz=-.078, calang=148, rearside=1, calL=.13, hubw=(.075, .10), rearcal=25):
        """twin: True = two front discs, 1 = right only, -1 = left only"""
        WR = WR or WF; s.wf, s.wr = bikewheel(s.tyF, {'hub': .042, **WF}), bikewheel(s.tyR, {'hub': .058, **WR})
        for W, hw in ((s.wf, hubw[0]), (s.wr, hubw[1])): W.add(orient(lathe([(.0004, -hw), (.030, -hw), (.036, -hw * .8), (.034, 0), (.036, hw * .8), (.030, hw), (.0004, hw)], 24, WF.get('mat', 'rim'))))
        def disc(R, z, W):
            t = .0025; n = 10; W.add(orient(lathe([(R * .74, z - t), (R, z - t), (R, z + t), (R * .74, z + t), (R * .74, z - t)], 56, 'disc'))); a = np.arange(n * 8) / (n * 8) * 2 * np.pi; rr = R * (.675 + .070 * np.maximum(0, np.cos(a * n)) ** 2); hol = []
            for k in range(n): b = (k + .5) * 2 * np.pi / n; hol.append([(np.cos(b + q) * w * R, np.sin(b + q) * w * R) for q, w in ((-.13, .36), (.13, .36), (.225, .50), (.235, .605), (0, .62), (-.235, .605), (-.225, .50))])
            W.add(plate(np.c_[np.cos(a) * rr, np.sin(a) * rr], z - .003, z + .003, carrier, 0, hol))
            for k in range(n): b = k * 2 * np.pi / n; W.add(cyl((np.cos(b) * R * .735, np.sin(b) * R * .735, z), 'z', R * .040, .0095, 'metal', 10))
        zs = (dz, -dz) if twin is True else (dz * twin,)
        for z in zs: disc(discF, z, s.wf)
        if discR: disc(discR, .062 * rearside, s.wr)
        if chain:
            n = 42; a = np.arange(n * 2) / (n * 2) * 2 * np.pi; rr = sprocket + .004 * np.where(np.arange(n * 2) % 2, 1, -1); h = [[(np.cos(b + q) * sprocket * w, np.sin(b + q) * sprocket * w) for q, w in ((-.32, .62), (.32, .62), (.34, .82), (-.34, .82))] for b in np.arange(5) * 2 * np.pi / 5]; s.wr.add(plate(np.c_[np.cos(a) * rr, np.sin(a) * rr], spz - .003, spz + .003, 'dark', 0, h)); s.wr.add(cyl((0, 0, spz - .012), 'z', .05, .05, 'dark', 20))
        s.zf = s.zr = 0; s.dz = dz; s.twin = twin; s.discF = discF; s.spz = spz; s.sprocket = sprocket; s.calp = []
        for z in zs:
            if not cal: break
            sg = np.sign(z); g = s.calp4(s.fa, s.RF, abs(z), discF, calang, cal, calL); s.full.add(g if sg > 0 else g.mirror()); a = np.radians(calang); s.calp.append((s.fa - np.cos(a) * (discF - .02), s.RF + np.sin(a) * (discF - .02), z + sg * .035))
        if discR and calR: g = s.calp4(s.ra, s.RR, .062, discR, rearcal, calR, .075, .045); s.full.add(g if rearside > 0 else g.mirror())
    def knobs(s, W, R, w, n=26, h=.005, rows=((-.62, .30, 0), (0, .34, .5), (.62, .30, 0))):
        """tread blocks of a dual-sport tyre: rows = (place across -1..1, width as a share of half the tyre, offset)"""
        hw = w / 2; out = lambda u: (R - (1 - np.sqrt(np.maximum(0, 1 - (abs(u) * .93) ** 2))) * (R * .30) * .95, u * hw); B = Mesh()
        for u0, wd, of in rows:
            for i in range(n):
                a0 = (i + of) * 360 / n; q = []
                for da, k in ((-.33, 0), (.33, 0), (-.29, h), (.29, h)):
                    for u in (u0 - wd / 2, u0 + wd / 2): r, z = out(u); a = np.radians(a0 + da * 360 / n); r += k * np.sqrt(max(.1, 1 - (u * .93) ** 2)) - .001; q.append((np.cos(a) * r, np.sin(a) * r, z + k * u))
                B.add(orient(Mesh(q, [[4, 5, 7], [4, 7, 6], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5], [0, 1, 5], [0, 5, 4], [2, 6, 7], [2, 7, 3]], 'tyre')))
        W.add(B); W.V[:, :2] *= R / max(R, np.linalg.norm(W.V[:, :2], axis=1).max())
    def calp4(s, x, y, z, R, ang, mat, L=.13, h=.052):
        """radial calliper: two halves over the disc, pistons, bolts"""
        M = caliper(x, y, z + .014, R, ang, mat, L, .078, h); a = np.radians(180 - ang); c = lambda da, r: (x + np.cos(a + da) * r, y + np.sin(a + da) * r)
        for dl in ((-.030, .030) if L > .1 else (0,)): p = c(dl / R, R - h * .42); M.add(cyl((*p, z + .034), 'z', h * .30, .009, mat, 18)); M.add(cyl((*p, z + .041), 'z', h * .16, .003, 'dark', 12))
        for da in (-L * .43 / R, L * .43 / R): M.add(bolt((*c(da, R + .004), z + .02), 'z', .007, .022))
        return M
    # ---------- front end ----------
    def fork2(s, top, usd=True, z=.103, mat='gold', d=.054, stan='chrome', low='black', clamp='black', over=.035, off=.030, split_=.50, capm='metal', lowclamp=.66, topclamp=True):
        """fork legs from the axle to `top` (x, y at the upper clamp); caps stand `over` above it"""
        a = A([s.fa, s.RF]); b = A(top, float); u = (b - a) / np.linalg.norm(b - a); L = np.linalg.norm(b - a); f = A([-u[1], u[0]]); f = f if f[0] < 0 else -f; p = lambda t, k=0, zz=None: (*(a + u * t + f * k), z if zz is None else zz); s.ax_u, s.ax_top, s.fz, s.ff, s.fL, s.fd = u, b, z, f, L, d; H = s.half
        if usd:
            nf = getattr(s, 'nofoot', 0); H.add(tube([p(.0 if nf else .05), p(L * split_ + .01)], d * .40, stan, 18, .06)); H.add(tube([p(L * split_), p(L * split_ + .006), p(L * split_ + .045), p(L * split_ + .06), p(L + over)], [d * .50, d * .56, d * .56, d * .50, d * .50], mat, 20, .5, crease=(1, 2, 3))); H.add(tube([p(L * split_ - .008), p(L * split_ + .004)], d * .48, 'rubber', 18, .5))
            P = [p(.115, -.030)[:2], p(.115, .024)[:2], p(.02, .036)[:2], p(-.028, .022)[:2], p(-.030, -.022)[:2], p(.02, -.040)[:2]]; nf or H.add(cast(P, z + .026, low, .052, .010, r=.008)); H.add(tube([p(.010), p(.034)] if nf else [p(.09), p(.135)], [d * .52, d * .47], low, 18, .5))
        else:
            H.add(tube([p(L * split_ - .02), p(L + over)], d * .38, stan, 18, .06)); H.add(tube([p(-.012), p(.04), p(L * split_ * .55), p(L * split_ - .03), p(L * split_ - .015), p(L * split_)], [d * .44, d * .52, d * .52, d * .53, d * .58, d * .57], mat, 20, .5, crease=(1, 2, 3, 4))); H.add(tube([p(L * split_ - .002), p(L * split_ + .012)], [d * .52, d * .42], 'rubber', 18, .5))
            P = [p(.045, -.026)[:2], p(.045, .026)[:2], p(-.026, .024)[:2], p(-.026, -.024)[:2]]; H.add(cast(P, z + .024, mat, .046, .008, r=.01))
        H.add(tube([p(L + over - .004), p(L + over + .004), p(L + over + .010)], [d * .47, d * .47, d * .30], capm, 18, .5, crease=(1,))); H.add(cyl((s.fa, s.RF, z + .018), 'z', .014, .014, 'metal', 6)); s.full.add(tube([(s.fa, s.RF, -z), (s.fa, s.RF, z)], .011, 'metal', 14, .5))
        for c in s.calp: g = cast([p(.10, .0)[:2], p(.13, .0)[:2], (c[0] + .012, c[1] + .035), (c[0] + .02, c[1] - .02), p(.06, -.02)[:2]], z - .004, low, .020, .004); s.full.add(g if c[2] > 0 else g.mirror())
        for t, m, w in (([L * lowclamp, clamp, 1], [L - .012, clamp, 0]) if topclamp else ([L * lowclamp, clamp, 1],)):
            c = a + u * t - f * off * .5; pl = plate(rounded([(-.034, -z - .032), (.018, -z - .036), (.040, -.045), (.050, .0), (.040, .045), (.018, z + .036), (-.034, z + .032), (-.042, z), (-.018, .05), (-.018, -.05), (-.042, -z)], .012), -.014, .014, m, .003, [[(-.004, .03), (.012, .035), (.004, z - .036), (-.012, z - .036)], [(-.004, -.03), (.012, -.035), (.004, -z + .036), (-.012, -z + .036)]] if not w else ()); pl.rot('x', 90).rot('z', np.degrees(np.arctan2(u[1], u[0])) - 90); s.full.add(pl.move((c[0], c[1], 0)))
        c0, c1 = a + u * L * lowclamp - f * off, a + u * (L - .01) - f * off; s.full.add(tube([(*c0, 0), (*c1, 0)], .028, 'frame', 18, .5)); s.stem = (c0, c1)
        s.full.add(cyl((c1[0] + u[0] * .012, c1[1] + u[1] * .012, 0), 'y', .015, .012, 'metal', 6))
    def onfork(s, t, k=0): return A([s.fa, s.RF]) + s.ax_u * t + s.ff * k
    def bar2(s, w=.37, up=.06, rise=.045, back=.10, fwd=0, drop=.02, mat='black', grip='rubber', d=.011, res='gloss', lever='dark', mirror=None, mstem=((-.03, .10), (.0, .16)), mz=.0, msize=(.10, .165), mmat='gloss', end='metal', cables=True, clip=False, levers=True, resv=True, resr=.018, glen=.125, mth=.03, mout=None, myaw=8, mmid=None, resin=.115, path=None, mabs=None, cup=None, riser=(.018, .015), rz=.042, brace=False):
        """handlebar on risers above the top clamp with grips, switches, levers, master cylinder. mirror = 'round', 'stem' (soft rectangle) or 'shape' (outline mout) on stalks mstem = [(dx, dy, dz) from the switch]. Sets s.hand"""
        c = s.ax_top - s.ff * .012; H = s.half; x, y = c[0] + fwd, c[1] + up; s.bar = (x, y)
        if path is not None: x, y = path[0][:2]; s.bar = (x, y)
        if clip: P = [(s.ax_top[0], y, s.fz), (s.ax_top[0] + .01, y + .002, s.fz + .05), (s.ax_top[0] + back, y - drop, w)]; H.add(tube([(*(s.ax_top + s.ax_u * (up - .016)), s.fz), (*(s.ax_top + s.ax_u * (up + .016)), s.fz)], s.fd * .66, mat, 18, .3))
        else:
            P = [(x, y, 0), (x, y, .055), (x + .004, y + rise * .55, .115), (x + .012, y + rise, .175), (x + back, y + rise - drop, w)] if path is None else [tuple(q) for q in path]; H.add(tube([(c[0], c[1], rz), (x, y - .006, rz)], list(riser), mat, 14, .3)); H.add(box((x, y, rz), (.040, .040, .028), mat, .008)); H.add(bolt((x - .012, y + .019, rz), 'y', .0042, .004)); H.add(bolt((x + .012, y + .019, rz), 'y', .0042, .004))
        H.add(tube(P, [d * 1.28] * (len(P) - 2) + [d * 1.1, d] if not clip else d, mat, 14, .025)); e = A(P[-1]); q = A(P[-2]); u = (e - q) / np.linalg.norm(e - q); g = e - u * glen; s.hand = [float(v) for v in (e - u * .062)]; s.gdir = u
        H.add(tube([g, g + u * .006, g + u * .010, e], [.021, .021, .0168, .0172], grip, 16, .02, crease=(1, 2))); H.add(tube([e, e + u * .008, e + u * .026], [.0172, .0165, .014], end, 16, .1)); fw = A([-1, .0, 0.]); fw = fw - u * (fw @ u); fw /= np.linalg.norm(fw); vv = np.cross(u, fw); vv = vv if vv[1] > 0 else -vv; s.vv, s.fw = vv, fw
        H.add(loft([[g - u * a + fw * i * q1 + vv * j * q1 for i, j in ((-.017, -.020), (.014, -.022), (.021, -.004), (.016, .020), (-.012, .021), (-.020, .004))] for a, q1 in ((.004, .92), (.010, 1), (.042, 1), (.048, .9))], 'black', (1, 1), .05)); H.add(box(g - u * .026 - fw * .020 + vv * .008, (.006, .008, .014), 'grey', .001))
        if levers:
            k = g - u * .062; H.add(loft([[k + u * a + fw * i + vv * j for i, j in ((-.016, -.015), (.012, -.015), (.030, -.010), (.030, .010), (.012, .015), (-.016, .015))] for a in (-.014, .014)], 'black', (1, 1), .05)); L0 = k + fw * .040 + u * .012; H.add(tube([k + fw * .022, L0, g + u * .035 + fw * .060 - vv * .004, g + u * .085 + fw * .052 - vv * .010, e + fw * .046 - vv * .012], [.008, .0075, .0062, .0065, .0075], lever, 8, .02))
            H.add(tube([k + fw * .030 - u * .035, k + fw * .034 + u * .015], .0105, 'black', 12, .1))
        if cup: x_, y_, z_, r_, h_, m_ = cup; s.full.add(cyl((x_, y_ - h_, z_), 'y', r_, h_ * .72, m_, 22)); s.full.add(cyl((x_, y_ - h_ * .30, z_), 'y', r_ * 1.16, h_ * .30, 'black', 12)); s.full.add(tube([(x_, y_ - h_ * .95, z_), tuple((A([x_, y_ - h_ * 1.15, z_]) + g - u * .05) / 2), tuple(g - u * .055 + fw * .02)], .006, 'black', 8, .05)); resv = False
        if resv:
            k = g - u * (resin - .037) + vv * .046 + fw * .020; s.full.add(cyl(k - [0, .020, 0], 'y', resr, .034, res, 20)); s.full.add(cyl(k + [0, .013, 0], 'y', resr * 1.06, .009, 'black', 20)); s.full.add(tube([k - [0, .02, 0], k + fw * .012 - vv * .045 - u * .01], .004, 'rubber', 7, .05))
        if cables:
            tgt = A([*s.onfork(s.fL * .74, .045), .045]); k = g - u * .07 + fw * .036; H.add(tube([k, k - u * .10 + fw * .055 - vv * .02, (tgt + k) / 2 + fw * .055 - [0, .02, 0], tgt], .0036, 'rubber', 6, .022)); s.full.add(tube([k * [1, 1, -1] + [0, -.004, 0], (k - u * .13 + fw * .075) * [1, 1, -1], tgt * [1, 1, .3] + [-.02, .0, 0], tgt * [1, 1, 0] + [.03, -.07, 0]], .0042, 'black', 6, .022))
            for cp in s.calp: sg = np.sign(cp[2]); m = s.onfork(s.fL * .42, -.040); s.full.add(tube([(tgt[0], tgt[1], tgt[2] * sg), (*s.onfork(s.fL * .56, -.01), sg * (s.fz - .035)), (*m, sg * (s.fz - .012)), (cp[0] + .01, cp[1] + .05, cp[2]), (cp[0], cp[1] + .015, cp[2])], .0036, 'rubber', 6, .04))
        if mirror:
            b0 = g - u * .035 + vv * .016; m = [b0 + A([*q, 0][:3]) for q in mstem] if mabs is None else [A(q, float) for q in mabs[:-1]]; H.add(cyl(b0 - vv * .004, 'y', .008, .014, 'black', 10)); H.add(tube([b0, b0 + (A(m[0]) - b0) * .30, b0 + (A(m[0]) - b0) * .32], [.0095, .0095, .006], 'black', 12, .5, crease=(1,))) if mabs is not None else None; H.add(tube([b0, *m, A(mabs[-1], float) + [-.012, -.012, -.004]] if mabs is not None else [b0, *m], .0052, 'black', 8, .03)); h, ww = msize; c = m[-1] + A([.012, .0, mz]) if mabs is None else A(mabs[-1], float); H.add(mirror_shell(c[0], c[1], c[2], mth * 1.4, h, ww, mmat) if mirror == 'stem' else s.anglemirror(mout, c, mth, mmat, myaw) if mirror == 'shape' else s.roundmirror(c, h / 2, mmat))
    def roundmirror(s, c, r, mat='chrome'): M = orient(lathe([(.0004, -.026), (r * .5, -.024), (r * .9, -.012), (r, .004), (r * .97, .006), (.0004, .006)], 32, mat, 'x')); M.add(orient(lathe([(.0004, .0075), (r * .92, .0075), (r * .92, .004), (.0004, .004)], 32, 'mirror', 'x'))); return M.move(c)
    def anglemirror(s, P, c, th=.03, mat='gloss', yaw=8):
        """mirror of any outline: P = [(z, y)] seen from behind, relative to c"""
        a = curve(P, .014, closed=True); m = a.mean(0); S = [[(x, m[1] + (p[1] - m[1]) * k, m[0] + (p[0] - m[0]) * k) for p in a] for x, k in ((-th, .12), (-th * .95, .38), (-th * .80, .64), (-th * .52, .85), (-th * .2, .97), (0, 1), (.004, .985))]; M = loft(S, mat, (1, 1), .03)
        gi = A([[.0055, m[1] + (p[1] - m[1]) * .90, m[0] + (p[0] - m[0]) * .93] for p in a]); M.add(facing(Mesh(np.vstack([gi, [[.0055, m[1], m[0]]]]), [[i, (i + 1) % len(gi), len(gi)] for i in range(len(gi))], 'mirror'), (1, 0, 0))); return M.rot('y', yaw).move(c)
    def dashbox(s, c, w=.15, h=.09, tilt=32, d=.028, mat='black', frame=.009):
        """instrument: housing with a lit screen, facing back and up; c = middle of the face"""
        M = box((-d / 2, 0, 0), (d, h, w), mat, .007); M.add(box((.0008, .002, 0), (.003, h - 2 * frame, w - 2 * frame), 'tint', .0008)); M.add(facing(Mesh([[.0030, -h * .28, -w * .36], [.0030, -h * .28, w * .36], [.0030, h * .30, w * .36], [.0030, h * .30, -w * .36]], [[0, 1, 2], [0, 2, 3]], 'dash'), (1, 0, 0))); s.full.add(M.rot('z', tilt).move(c))
    def clock(s, c, r=.045, tilt=35, z=0, ring='chrome', body='black', needle=True, face='tint', dep=.05):
        """round instrument"""
        M = orient(lathe([(.0004, -dep), (r * .6, -dep * .96), (r * .95, -dep * .6), (r, -.008), (r, .0), (.0004, 0)], 32, body, 'x')); M.add(orient(lathe([(r, -.004), (r * 1.05, -.002), (r * 1.05, .006), (r * .93, .007), (r * .92, .0), (r, -.004)], 36, ring, 'x'))); M.add(orient(lathe([(.0004, .002), (r * .94, .002), (r * .94, -.006), (.0004, -.006)], 36, face, 'x')))
        if needle:
            for a in np.radians(np.arange(-40, 221, 20)): M.add(facing(Mesh([[.0028, np.sin(a + d) * k * r, np.cos(a + d) * k * r] for d, k in ((-.02, .74), (.02, .74), (.02, .88), (-.02, .88))], [[0, 1, 2], [0, 2, 3]], 'white'), (1, 0, 0)))
            M.add(box((.0040, r * .28, 0), (.0010, r * .7, .003), 'needle', .0002).rot('x', 50)); M.add(cyl((.002, 0, 0), 'x', r * .10, .004, 'black', 12))
        else: M.add(facing(Mesh([[.0032, -r * .45, -r * .5], [.0032, -r * .45, r * .5], [.0032, r * .45, r * .5], [.0032, r * .45, -r * .5]], [[0, 1, 2], [0, 2, 3]], 'dash'), (1, 0, 0)))
        s.full.add(M.rot('z', tilt).move((*c, z)))
    def mudguardF(s, a0=25, a1=150, w=.062, gap=.018, mat='paint', side=1.0, taper=.3, stay='black', crown=.35):
        s.full.add(guard(s.fa, s.RF, s.RF + gap, a0, a1, w, mat, side=side, taper=taper, crown=crown)); p = s.onfork(.17, 0); q = s.onfork(.30, -.005); s.half.add(cast([(p[0] - .02, p[1] - .02), (p[0] + .022, p[1] - .02), (q[0] + .02, q[1]), (q[0] + .005, q[1] + .05), (q[0] - .035, q[1] + .045)], [(p[0], p[1], s.fz - .020), (q[0], q[1] + .04, w + .006), (q[0] - .05, q[1], w + .01)], stay, .006, .002))
    # ---------- chassis ----------
    def tubes(s, L, r=.014, mat='frame', half=True, n=10):
        for q in L: (s.half if half else s.full).add(tube(q, r, mat, n, .06, caps=(1, 1)))
    def arm2(s, P, Z, mat='frame', t=.03, bevel=.007, holes=(), side=0, adj=True, brace=True, piv=None, step=.04):
        """swingarm traced in the side view; Z = outer face. side: 0 both, 1 right, -1 left"""
        g = cast(P, Z, mat, t, bevel, holes, step); s.half.add(g) if side == 0 else s.full.add(g if side > 0 else g.mirror()); zz = float(zfun(Z)(A([[s.ra, s.RR]]))[0])
        if adj:
            for sg in ((1, -1) if side == 0 else (side,)): s.full.add(cast([(s.ra - .02, s.RR - .024), (s.ra + .045, s.RR - .024), (s.ra + .045, s.RR + .024), (s.ra - .02, s.RR + .024)], zz + .004, 'metal' if mat != 'alu' else 'dark', .01, .002, side=sg)); s.full.add(cyl((s.ra, s.RR, sg * (zz + .003)), 'z', .015, sg * .014, 'metal', 6)); s.full.add(seg((s.ra + .04, s.RR, sg * (zz - .012)), (s.ra + .075, s.RR, sg * (zz - .012)), .005, 'metal', 8))
        if side == 0: s.full.add(tube([(s.ra, s.RR, -zz), (s.ra, s.RR, zz)], .012, 'metal', 14, .5))
        if piv is not None:
            z0 = float(zfun(Z)(A([piv]))[0]); s.full.add(tube([(*piv, -z0 - .006), (*piv, z0 + .006)], .030, mat, 18, .5)); s.half.add(cyl((*piv, z0 + .004), 'z', .013, .008, 'metal', 6))
            if brace: s.full.add(box((piv[0] + .10, piv[1] + .005, 0), (.09, .055, 2 * z0 - .04), mat, .012))
    def chain2(s, front, r=(.034, None), guard=True, z=None, gmat='black'):
        z = s.spz if z is None else z; r = (r[0], r[1] or s.sprocket); a, b = A(front, float), A([s.ra, s.RR]); D = np.linalg.norm(b - a); t = (b - a) / D; al = np.arcsin((r[1] - r[0]) / D); n = A([-t[1], t[0]])
        for sg in (1, -1):
            w = n * sg * np.cos(al) - t * np.sin(al); p, q = a + w * r[0], b + w * r[1]; L = np.linalg.norm(q - p); k = int(L / .032); an = np.degrees(np.arctan2(*(q - p)[::-1])); s.full.add(box((0, 0, 0), (L, .008, .012), 'dark', 0).rot('z', an).move((*(p + q) / 2, z)))
            for i in range(k): c = p + (q - p) * (i + .5) / k; s.full.add(box((0, 0, 0), (.022, .0135, .017), 'metal' if i % 2 else 'dark', 0).rot('z', an).move((*c, z)))
        if guard: p, q = a + n * (r[0] + .03) + t * .10, b + n * (r[1] + .022) - t * .02; s.full.add(loft([[(c[0] + n[0] * dy, c[1] + n[1] * dy, z + dz) for dy, dz in ((-.022, -.016), (0, -.014), (.002, .016), (-.004, .018), (-.004, -.010), (-.022, -.012))] for c in (p, (p + q) / 2, q)], gmat, (1, 1), .1))
    def shock2(s, a, b, z=0, r=.030, mat='spring', turns=7, res=None, both=False, body='black', w=None):
        a, b = A(a, float), A(b, float); L = np.linalg.norm(b - a); u = (b - a) / L; w = w or r * .17; M = tube([(0, 0, 0), (L, 0, 0)], r * .36, 'chrome', 14, .5); M.add(tube([(L * .02, 0, 0), (L * .46, 0, 0)], r * .60, body, 16, .5)); t = np.linspace(0, 1, turns * 12); M.add(tube(np.c_[L * (.13 + .72 * t), np.cos(t * turns * 2 * np.pi) * r * .9, np.sin(t * turns * 2 * np.pi) * r * .9], w, mat, 7, .012))
        for k in (.10, .875): M.add(tube([(L * k - .005, 0, 0), (L * k + .005, 0, 0)], r * 1.08, 'dark', 22, .5))
        for k in (0, L): M.add(cyl((k, 0, -.016), 'z', .015, .032, 'dark', 16))
        M.rot('z', np.degrees(np.arctan2(u[1], u[0])))
        if res is not None: M.add(tube([(res[0], res[1], res[2]), (res[0] + u[0] * res[3], res[1] + u[1] * res[3], res[2])], r * .58, res[4] if len(res) > 4 else 'gold', 18, .5))
        M.move((a[0], a[1], z)); (s.half if both else s.full).add(M)
    def pegset(s, x, y, z=.125, mat='alu', plateP=None, rear=None, heel=True, pz=.075, lever=True, rm='black'):
        """rider's peg on its hanger, gear and brake levers. rear = (x, y, z, upper end 1, upper end 2) of the pillion peg"""
        P = plateP or [(x - .015, y + .17), (x + .02, y + .175), (x + .07, y + .10), (x + .035, y - .02), (x - .015, y - .03), (x - .03, y + .02)]; s.half.add(cast(P, z, mat, .012, .003, holes=[[(x + .008, y + .05), (x + .035, y + .055), (x + .038, y + .10), (x + .012, y + .11)]] if plateP is None else ())); s.half.add(tube([(x, y, z), (x, y + .002, z + .018)], .012, 'dark', 12, .3)); s.half.add(tube([(x, y + .002, z + .016), (x, y + .003, z + pz)], [.0125, .0135], 'dark', 12, .3))
        for i in range(5): s.half.add(cyl((x, y + .003, z + .024 + i * .010), 'z', .0155, .005, 'metal', 10))
        if heel: s.half.add(cast([(x + .02, y + .02), (x + .075, y + .05), (x + .080, y + .14), (x + .03, y + .15)], z + .008, 'black', .004, .001, r=.012))
        if lever: s.full.add(tube([(x - .005, y - .008, z + .012), (x - .07, y - .020, z + .020), (x - .150, y - .008, z + .026)], .0062, 'alu', 8, .03)); s.full.add(box((x - .160, y - .004, z + .036), (.028, .010, .034), 'dark', .003)); s.full.add(tube([(x + .01, y + .006, -z - .012), (x - .07, y - .012, -z - .018), (x - .145, y + .012, -z - .022)], .0062, 'alu', 8, .03)); s.full.add(tube([(x - .145, y + .012, -z - .022), (x - .145, y + .012, -z - .062)], .008, 'rubber', 10, .1))
        s.foot = (x + .005, y + .016, z + pz - .035)
        if rear:
            rx, ry, rz = rear[0], rear[1] + .055, rear[2]; q1 = rear[3] if len(rear) > 3 else (rx + .02, ry + .16, rz - .01); q2 = rear[4] if len(rear) > 4 else (rx + .12, ry + .20, rz - .01); s.half.add(tube([(rx, ry, rz), (rx + .008, ry + .004, rz + .07)], [.011, .012], 'dark', 10, .3)); T = Polygon([q1[:2], q2[:2], (rx, ry)]); o = T.buffer(.015); h = T.buffer(-.016); s.half.add(cast(list(o.exterior.coords)[:-1:3], [(q1[0], q1[1], q1[2]), (q2[0], q2[1], q2[2]), (rx, ry, rz + .004)], rm, .012, .003, holes=[list(h.exterior.coords)[:-1]] if not h.is_empty and h.geom_type == 'Polygon' and h.area > 4e-4 else ()))
    def stand(s, x, y, L=.25, z=-.10): s.full.add(tube([(x, y, z), (x + L * .55, y - .02, z - .03), (x + L, y + .005, z - .04)], [.011, .009, .008], 'black', 10, .05)); s.full.add(box((x + L + .015, y + .005, z - .048), (.05, .012, .035), 'black', .004))
    # ---------- engines ----------
    def mill(s, x, y, n=4, bore=.078, tilt=20, h=.34, w=None, mat='case', head='case', camc='black', cr=.105, gear=.17, sump=True, fins=0, outline=None, covers=True, cam=1, coverm='case', cap='metal', headw=0, pan='dark', clutchin='metal', plugs=True):
        """transverse engine with n cylinders leaning forwards by tilt degrees: cases, block, head, cam cover, side covers with bolts. h = crankshaft to the top of the cam cover, cam = side of the cam chain. Returns the exhaust ports"""
        w = w or (n * bore * 1.18 + .05) / 2; M = Mesh(); co = outline or [(-cr, -.02), (-cr * .85, cr * .75), (-cr * .2, cr * 1.02), (gear * .75, cr * 1.05), (gear * 1.35, cr * .85), (gear * 1.62, cr * .25), (gear * 1.62, -cr * .35), (gear * 1.25, -cr * .92), (gear * .3, -cr * 1.12), (-cr * .75, -cr * .85)]
        M.add(plate(curve(co, .02, closed=True), -w, w, mat, .010)); x0, x1 = min(p[0] for p in co), max(p[0] for p in co); M.add(plate(rounded([(x0 - .004, -.006), (x1 + .004, -.006), (x1 + .004, .008), (x0 - .004, .008)], .002), -w * .98, w * .98, mat, .002))
        if sump: M.add(plate(rounded([(-cr * .55, -cr * .8), (gear * 1.15, -cr * .75), (gear * .95, -cr * 1.75), (gear * .1, -cr * 1.95), (-cr * .15, -cr * 1.75)], .015), -w * .62, w * .62, pan, .01))
        t = np.radians(tilt); B = Mesh(); d = .070 + (bore - .07) * .5; s.ed = d; B.add(plate(rounded([(-d, cr * .55), (d, cr * .55), (d * .97, h * .60), (-d * .97, h * .60)], .004), -w * .93, w * .93, mat, .004))
        for i in range(fins): yy = cr * 1.02 + (h * .60 - cr * 1.02) * (i + .5) / fins; B.add(plate(rounded([(-d - .016, -w * .93 - .014), (d + .016, -w * .93 - .014), (d + .016, w * .93 + .014), (-d - .016, w * .93 + .014)], .010), -.0018, .0018, mat).rot('x', 90).move((0, yy, 0)))
        hw = w * .97 + headw; B.add(plate(rounded([(-d * 1.05, h * .60), (d * 1.05, h * .60), (d * 1.18, h * .80), (-d * 1.18, h * .80)], .004), -hw, hw, head, .004)); B.add(plate(rounded([(-d * 1.20, h * .80), (d * 1.20, h * .80), (d * 1.22, h * .85), (d * .95, h * .97), (d * .4, h), (-d * .4, h), (-d * .95, h * .97), (-d * 1.22, h * .85)], .010), -hw - .004, hw + .004, camc, .008))
        cg = cast([(-d * .85, cr * .4), (d * .85, cr * .4), (d * .95, h * .92), (d * .5, h * .97), (-d * .5, h * .97), (-d * .95, h * .92)], hw + .012, mat, .02, .006, r=.012); cg.add(bolts([(-d * .8, h * .5), (d * .8, h * .5), (-d * .82, h * .88), (d * .82, h * .88), (-d * .78, h * .3), (d * .78, h * .3)], hw + .012)); B.add(cg if cam > 0 else cg.mirror())
        for q in (-1, 1):
            for i in range(n + 1): z = (i - n / 2) * (2 * hw - .03) / n; B.add(cyl((q * d * .72, h * .965, z), 'y', .008, .010, cap, 6))
        ports = []; pit = (2 * w - .05) / max(1, n)
        for i in range(n):
            z = (i - (n - 1) / 2) * pit
            if plugs: B.add(cyl((0, h * .99, z), 'y', .016, .022, 'rubber', 14))
            B.add(cyl((-d * 1.0, h * .70, z), 'x', .032, -.020, head, 20))
        B.rot('z', tilt); M.add(B)
        for i in range(n): z = (i - (n - 1) / 2) * pit; ports.append((x - np.sin(t) * h * .70 - np.cos(t) * (d + .016), y + np.cos(t) * h * .70 - np.sin(t) * (d + .016), z))
        if covers: M.add(cover(gear * .80, .005, w, cr * .98, 1, coverm, .045, 9, clutchin)); M.add(cover(0, 0, w, cr * .88, -1, coverm, .045, 8, None)); M.add(cast([(gear * .85, cr * .55), (gear * 1.45, cr * .5), (gear * 1.5, -cr * .45), (gear * .9, -cr * .5)], w + .028, 'black', .03, .008, r=.02, side=-1)); M.add(cover(gear * .30, -cr * .75, w, cr * .36, 1, coverm, .03, 4))
        s.full.add(M.move((x, y, 0))); s.crank = (x, y); s.ew = w; s.tilt = t; s.eh = h; s.up = A([-np.sin(t), np.cos(t)]); return ports
    def ontop(s, l, f=0):
        """a point beside the cylinders: l along them from the crankshaft, f forwards"""
        return A(s.crank) + s.up * l + A([-np.cos(s.tilt), -np.sin(s.tilt)]) * f
    def cases(s, x, y, w, co, mat='case', covers=(), sump=None, pan='dark'):
        """crankcase from its outline round the crankshaft; covers = [(dx, dy, radius, side, material, height, middle)]"""
        M = Mesh(); M.add(plate(curve(co, .02, closed=True), -w, w, mat, .012)); x0, x1 = min(p[0] for p in co), max(p[0] for p in co); M.add(plate(rounded([(x0 - .003, -.006), (x1 + .003, -.006), (x1 + .003, .008), (x0 - .003, .008)], .002), -w * .97, w * .97, mat, .002))
        if sump: M.add(plate(rounded(sump, .015), -w * .62, w * .62, pan, .01))
        for dx, dy, R_, sd, m, h, mid in covers: M.add(cover(dx, dy, w, R_, sd, m, h, 8 if R_ > .06 else 4, mid))
        s.full.add(M.move((x, y, 0))); s.crank = (x, y); s.ew = w
    def vcyl(s, x, y, ang, l0=.07, l1=.30, mat='case', head='case', camc='black', fins=0, z=0, w=.075, d=.075, headl=.10, capm='metal', sideplate=True):
        """one cylinder of a V engine leaning by ang from upright (minus = forwards): barrel, head, cam cover. Returns a function (l along, f backwards, z) -> point"""
        B = Mesh(); B.add(plate(rounded([(-d * .82, l0), (d * .82, l0), (d * .80, l1 - headl), (-d * .80, l1 - headl)], .01), -w * .82, w * .82, mat, .008))
        for i in range(fins): yy = l0 + .015 + (l1 - headl - l0 - .015) * i / max(1, fins - 1); B.add(plate(rounded([(-d * 1.08, -w * 1.1), (d * 1.08, -w * 1.1), (d * 1.08, w * 1.1), (-d * 1.08, w * 1.1)], .022), -.002, .002, mat).rot('x', 90).move((0, yy, 0)))
        B.add(plate(rounded([(-d * .95, l1 - headl), (d * .95, l1 - headl), (d * 1.05, l1 - .03), (-d * 1.05, l1 - .03)], .008), -w, w, head, .008))
        if fins:
            for i in range(4): yy = l1 - headl + .012 + i * .013; B.add(plate(rounded([(-d * 1.15, -w * 1.1), (d * 1.15, -w * 1.1), (d * 1.15, w * 1.1), (-d * 1.15, w * 1.1)], .022), -.002, .002, head).rot('x', 90).move((0, yy, 0)))
        B.add(plate(rounded([(-d * 1.08, l1 - .032), (d * 1.08, l1 - .032), (d * 1.06, l1 - .010), (d * .7, l1 + .012), (-d * .7, l1 + .012), (-d * 1.06, l1 - .010)], .010), -w - .004, w + .004, camc, .010))
        for a in (-1, 1):
            for b in (-1, 1): B.add(cyl((a * d * .78, l1 + .004, b * w * .8), 'y', .007, .010, capm, 6))
        if sideplate:
            g = cast([(-d * .55, l0), (d * .55, l0), (d * .75, l1 - .02), (-d * .75, l1 - .02)], w + .010, mat, .02, .006, r=.012); g.add(bolts([(-d * .62, l1 - .035), (d * .62, l1 - .035), (-d * .5, l1 - .10), (d * .5, l1 - .10)], w + .010)); B.add(g); B.add(g.mirror())
        B.rot('z', -ang); s.full.add(B.move((x, y, z))); a = np.radians(ang); return lambda l, f, zz=0: (x + np.sin(a) * l + np.cos(a) * f, y + np.cos(a) * l - np.sin(a) * f, z + zz)
    def boxer(s, x, y, r=.052, out=.375, mat='alu', head='alu', cov='alu', off=.022, fin=True, case='case', drop=2, sq=1.0, tilt=0):
        """flat twin: crankcase along the bike, one finned cylinder each side with its head and cover. Returns the exhaust ports (left, right). off = the left cylinder stands this far ahead of the middle, the right one behind"""
        M = Mesh(); M.add(plate(curve([(-.135, -.02), (-.125, .10), (-.05, .150), (.08, .155), (.18, .13), (.215, .03), (.205, -.08), (.12, -.135), (-.02, -.150), (-.115, -.115)], .02, closed=True), -.115, .115, case, .016)); M.add(orient(lathe([(.0004, -.025), (.055, -.025), (.085, -.012), (.092, .03), (.0004, .03)], 32, 'black', 'x')).move((-.135, .02, 0)))
        M.add(plate(rounded([(-.10, -.10), (.15, -.10), (.12, -.185), (-.08, -.185)], .02), -.10, .10, case, .012))
        for i in range(6): M.add(box((.02 + (i - 2.5) * .035, -.187, 0), (.005, .014, .18), case, .001))
        ports = []
        for sg in (-1, 1):
            C = Mesh(); d0 = off * (-1 if sg < 0 else 1); a0, a1 = .11, out - .115; C.add(cyl((0, 0, a0 - .01), 'z', r * 1.18, a1 - a0 + .01, mat, 28, .02)); nf = 9 if fin else 0
            for i in range(nf): zz = a0 + .008 + (a1 - a0 - .010) * i / (nf - 1); C.add(plate(rounded([(-r * 1.52, -r * 1.28), (r * 1.52, -r * 1.28), (r * 1.52, r * 1.28), (-r * 1.52, r * 1.28)], .030), zz - .0018, zz + .0018, mat, 0))
            C.add(plate(rounded([(-r * 1.55 * sq, -r * 1.30), (r * 1.55 * sq, -r * 1.30), (r * 1.62 * sq, r * .9), (r * 1.2 * sq, r * 1.42), (-r * 1.2 * sq, r * 1.42), (-r * 1.62 * sq, r * .9)], .022), a1, out - .045, head, .006))
            for i in range(4 if fin else 2): zz = a1 + .010 + i * .012; C.add(plate(rounded([(-r * 1.72 * sq, -r * 1.42), (r * 1.72 * sq, -r * 1.42), (r * 1.76 * sq, r * 1.0), (r * 1.3 * sq, r * 1.54), (-r * 1.3 * sq, r * 1.54), (-r * 1.76 * sq, r * 1.0)], .022), zz - .0018, zz + .0018, head, 0))
            P = rounded([(-r * 1.62 * sq, -r * 1.22), (r * 1.62 * sq, -r * 1.22), (r * 1.72 * sq, r * .80), (r * 1.25 * sq, r * 1.45), (-r * 1.25 * sq, r * 1.45), (-r * 1.72 * sq, r * .80)], .024); m = P.mean(0); C.add(loft([[(*(m + (p - m) * k), z) for p in P] for z, k in ((out - .047, 1.0), (out - .040, 1.03), (out - .022, 1.0), (out - .006, .90), (out + .002, .74), (out + .004, .5))], cov, (0, 1), .02)); C.add(cast([(-r * .95 * sq, -r * .62), (r * .95 * sq, -r * .62), (r * .85 * sq, r * .85), (-r * .85 * sq, r * .85)], out + .008, cov, .010, .005, r=.015))
            for a in (-1, 1):
                for b in (-.95, .95): C.add(cyl((a * r * 1.42 * sq, b * r + r * .1, out - .030), 'z', .008, .014, 'metal', 6))
            C.add(tube([(-r * 1.0, r * .2 + r * 1.35, out - .07), (r * .2, r * 1.75, out - .10), (r * 2.4, r * 1.9, .13)], .0055, 'rubber', 7, .03)); C.rot('x', -drop); C = C if sg > 0 else C.mirror(); s.full.add(C.move((x + d0, y, 0))); ports.append((x + d0 - r * 1.55, y - r * .75, sg * (out - .085)))
        s.full.add(M.move((x, y, 0))); s.crank = (x, y); return ports
    def radiator(s, top, bot, w, t=.032, mat='black', rows=22, tank=.028, cap=True):
        """radiator between top and bot = (x, y) of its front face in the side view, w = half width"""
        a, b = A(top, float), A(bot, float); H = np.linalg.norm(a - b); u = (a - b) / H; an = np.degrees(np.arctan2(u[1], u[0])) - 90; M = box((t / 2 + .003, 0, 0), (t, H, 2 * w), 'gap', .002)
        for i in range(rows): yy = -H / 2 + H * (i + .5) / rows; M.add(box((.0035, yy, 0), (.005, H / rows * .42, 2 * w - .004), 'black', 0))
        for i in range(9): M.add(box((.0045, 0, (i - 4) * w * 2 / 9), (.005, H, .0022), 'black', 0))
        T = plate(rounded([(-.006, -H / 2 - .006), (t + .008, -H / 2 - .006), (t + .008, H / 2 + .006), (-.006, H / 2 + .006)], .008), w, w + tank, mat, .006); M.add(T); M.add(T.mirror()); M.add(box((t / 2, H / 2 + .004, 0), (t + .008, .010, 2 * w), mat, .002)); M.add(box((t / 2, -H / 2 - .004, 0), (t + .008, .010, 2 * w), mat, .002)); M.add(cyl((t + .003, 0, 0), 'x', min(H, 2 * w) * .40, .03, 'black', 28))
        if cap: M.add(cyl((t / 2, H / 2 + .004, w * .72), 'y', .016, .020, 'metal', 16))
        m = (a + b) / 2; s.full.add(M.rot('z', an).move((m[0], m[1], 0))); s.rad = (a, b, w)
    def headers(s, ports, col, down, r=.0185, mat='titan', low=None, spread=.6, colr=None, fl=True, bend=.045, tx=.0, collar=True):
        """pipes from the ports forwards, down to `down` = (x, y) in front of the crankcase, under it to the collector col = (x, y, z)"""
        col = A(col, float); n = len(ports)
        for i, p in enumerate(ports):
            p = A(p, float); k = i - (n - 1) / 2; z1 = p[2] * spread + col[2] * (1 - spread) * .5; q = [p + [.012, .004, 0], p + [-bend * .7, -bend * .35, 0], [p[0] * .35 + down[0] * .65 - tx, p[1] * .70 + down[1] * .30, p[2] * .92 + z1 * .08], [down[0], down[1] + .02, z1], [down[0] + .055, down[1] - .055, z1 * .85 + col[2] * .15]]
            if low is not None: q.append([low[0], low[1], z1 * .5 + col[2] * .5])
            q.append(col + [0, 0, k * r * 1.15]); s.full.add(tube(q, r, mat, 14, .024))
            if fl:
                e = A([-1, -.45, 0.]) / 1.097; f = p + e * .004; s.full.add(tube([f, f + e * .010], r * 1.75, 'dark', 16, .5))
                for dy in (r * 1.6, -r * 1.6): s.full.add(tube([f + A([0, dy, 0]) + e * .008, f + A([0, dy, 0]) + e * .020], .0065, 'metal', 6, .5))
        if collar: s.full.add(tube([col + [-.035, 0, 0], col, col + [.05, 0, 0]], [colr or r * 1.9] * 2 + [r * 1.4], mat, 18, .05))
    def pipe(s, P, r=.022, mat='titan', n=16, step=.025): s.full.add(tube(P, r, mat, n, step))
    def can2(s, P, sec, mat='dark', cap='black', d=.045, step=.03, outs=((0, 0),), end=.030, lipm='dark', front=.45, out=.012, capk=.80, r=.008, shield=None, hard=False, prof=None):
        """silencer: P = path front to back; sec = section [(u sideways, v up)] or a radius; outs = where the outlets sit in the end face (u, v). Every outlet is a real hole and is listed for the flames"""
        P = A(P, float); c = curve(P, step); T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; K = A([(np.cos(a) * sec, np.sin(a) * sec) for a in np.arange(28) / 28 * 2 * np.pi]) if np.isscalar(sec) else _knots(np.vstack([rounded(sec, r), rounded(sec, r)[:1]]), .03) if hard else curve(rounded(sec, r), .012, closed=True)
        def ax2(t): v = A([0, 1., 0]) - t * t[1]; v /= np.linalg.norm(v); uu = np.cross(v, t); return (uu if uu[2] > 0 else -uu), v
        def ring(p, t, k): uu, v = ax2(t); return p + K[:, :1] * k * uu + K[:, 1:] * k * v
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); S = [ring(p, t, np.interp(l, [0, .012, .04], [front, .86, 1]) if prof is None else np.interp(l / L[-1], [a for a, _ in prof], [b_ for _, b_ in prof])) for p, t, l in zip(c, T, L)]; s.full.add(loft(S, mat, (1, 0), .05)); e = T[-1]; pe = c[-1]; uu, v = ax2(e); s.full.add(loft([ring(pe - e * .002, e, 1.02), ring(pe + e * end * .6, e, 1.0), ring(pe + e * end, e, capk)], cap, (0, 0), .05, crease=(1,)))
        if shield:                                              # heat shield: (from, to, half angle, material[, middle angle]) wrapped round the outside
            q0, q1, ha, sm = shield[:4]; mid = shield[4] if len(shield) > 4 else 0; sg = 1 if P[:, 2].mean() >= 0 else -1; ang = np.degrees(np.arctan2(K[:, 1], K[:, 0] * sg)); dd = (ang - mid + 180) % 360 - 180; o = np.argsort(dd); o = o[np.abs(dd[o]) <= ha]; i0, i1 = [int(np.argmin(abs(L / L[-1] - v))) for v in (q0, q1)]; rk = np.linalg.norm(K[o], axis=1).mean(); g = [np.array([(ring(c[i], T[i], 1 + e / rk))[o] for i in range(i0, i1 + 1)]) for e in (.006, .0005)]; top = grid(g[0], sm); facing(top, g[0].mean((0, 1)) - c[(i0 + i1) // 2]); s.full.add(top)
            for a, b_ in ((g[0][0], g[1][0]), (g[0][-1], g[1][-1]), (g[0][:, 0], g[1][:, 0]), (g[0][:, -1], g[1][:, -1])): w = grid(np.array([a, b_]), sm); w.add(Mesh(w.V, w.F[:, ::-1], sm)); s.full.add(w)
        hol = [[(o[0] + np.cos(a) * d / 2, o[1] + np.sin(a) * d / 2) for a in np.arange(24) / 24 * 2 * np.pi] for o in outs]; kv, kf = tri(K * capk, [h[::-1] for h in hol]); fp = pe + e * end; s.full.add(facing(Mesh(fp + kv[:, :1] * uu + kv[:, 1:] * v, kf, cap), e)); s.meta.setdefault('exh', [])
        for o in outs:
            m = fp + uu * o[0] + v * o[1]; rr = d / 2; f = lambda R, l: [m + uu * np.cos(a) * R + v * np.sin(a) * R + e * l for a in np.arange(25) / 24 * 2 * np.pi]; G = grid(A([f(rr, -.004), f(rr, out), f(rr - .0025, out + .0015), f(rr - .004, out)]), lipm); I = grid(A([f(rr - .004, out), f(rr - .004, -.06), f(.001, -.06)]), 'exh'); q = G.V[G.F].mean(1) - m; G._fix((fnorm(G.V, G.F) * (q - np.outer(q @ e, e))).sum() < 0); s.full.add(G); s.full.add(I); z = m + e * (out + .004); s.meta['exh'].append([round(float(z[0]), 4), round(float(z[1]), 4), round(float(z[2]), 4), round(d - .006, 4)])
        s.meta['exdir'] = [round(float(a), 3) for a in e]
    # ---------- lamps, tail ----------
    def roundlamp(s, c, r=.09, depth=.12, shell='black', ring='chrome', kind='led', tilt=0):
        """round headlamp facing forwards; kind: 'led' (projector and reflector with light ring), 'x' (Scrambler), 'glass' (clear reflector lamp), 'bar' (layered LED)"""
        M = orient(lathe([(.0004, depth), (r * .5, depth * .95), (r * .86, depth * .62), (r * .99, .02), (r * 1.02, .0), *([(r * .95, .012), (r * .6, .058), (.0004, .072)] if kind == 'mr' else [(.0004, .034)])], 44, shell, 'x')); M.add(orient(lathe([(r * 1.02, .006), (r * 1.06, .0), (r * 1.06, -.010), (r * .98, -.016), (r * .93, -.010), (r * .92, .010), (r * 1.02, .006)], 48, ring, 'x'))); M.add(facing(lathe([(.0004, .030 + .04 * (kind == 'mr')), (r * .5, .026 + .036 * (kind == 'mr')), (r * .93, .0 + .008 * (kind == 'mr'))], 40, 'clear' if kind == 'glass' else 'gloss', 'x'), (-1, 0, 0))); L = M.add
        halo = lambda: L(facing(lathe([(r * .80, .001), (r * .86, -.005), (r * .91, .001)], 44, 'led', 'x'), (-1, 0, 0)))
        if kind == 'led': L(cyl((.006, r * .30, 0), 'x', r * .30, .02, 'reflector', 20)); L(ball((.004, r * .30, 0), (.012, r * .24, r * .24), 'bulb', 16)); L(ball((.004, -r * .34, 0), (.012, r * .20, r * .20), 'reflector', 16)); L(box((.008, -r * .02, 0), (.01, r * .05, r * 1.7), 'chrome', .002)); halo()
        if kind == 'glass': L(ball((.012, 0, 0), (.02, r * .30, r * .30), 'bulb', 16)); L(cyl((.002, 0, 0), 'x', r * .14, .01, 'chrome', 20)); [L(box((.010, 0, z * r), (.008, 1.7 * r * np.sqrt(1 - z * z), .0025), 'reflector', 0)) for z in (-.6, -.3, .3, .6)]
        if kind == 'mr':
            n = 60; a = np.arange(n + 1) / n * 2 * np.pi; G = [[(.040 * (1 - (k / .93) ** 2) - .002 + (.0035 * k * (1 if (i // 3) % 2 else -1) if .2 < k < .93 else 0), np.sin(t) * r * k, np.cos(t) * r * k) for i, t in enumerate(a)] for k in (.22, .42, .62, .80, .93)]; g = grid(A(G), 'reflector'); gc_ = g.V[g.F].mean(1); g.M[(np.degrees(np.arctan2(gc_[:, 1], gc_[:, 2])) % 36) < 18] = 'alu'; L(facing(g, (-1, 0, 0))); L(cyl((.018, 0, 0), 'x', r * .20, .03, 'chrome', 20)); L(ball((.018, 0, 0), (.010, r * .12, r * .12), 'bulb', 14)); L(box((.004, r * .40, 0), (.006, .0025, r * 1.5), 'chrome', 0)); L(box((.004, -r * .40, 0), (.006, .0025, r * 1.5), 'chrome', 0))
        if kind == 'bar':
            for yy, m in ((.52, 'reflector'), (.18, 'bulb'), (-.18, 'bulb'), (-.52, 'reflector')): ww = np.sqrt(max(0, .80 - yy * yy)) * r * 1.8; L(box((.004, yy * r, 0), (.014, r * .22, ww), m, .003))
        if kind == 'x':
            for a in (45, -45): L(box((.000, 0, 0), (.016, r * .17, r * 1.80), 'gloss', .003).rot('x', a))
            for a in (0, 90, 180, 270):
                q = np.radians(a + np.linspace(-27, 27, 13)); k = r * A([.80, .85, .91]); L(facing(grid(A([[(x, np.sin(t) * e, np.cos(t) * e) for t in q] for e, x in zip(k, (.001, -.006, .001))]), 'led'), (-1, 0, 0)))
            L(ball((.006, 0, 0), (.014, r * .22, r * .22), 'gloss', 16)); [L(ball((.010, y * r, 0), (.010, r * .20, r * .34), 'reflector', 14)) for y in (-.52, .52)]; L(ball((.004, -r * .50, 0), (.010, r * .09, r * .12), 'bulb', 12)); L(ball((.004, r * .50, 0), (.010, r * .09, r * .12), 'bulb', 12)); [L(ball((.008, np.sin(k) * r * .52, np.cos(k) * r * .52), (.012, r * .16, r * .16), 'reflector', 12)) for k in np.arange(4) * np.pi / 2]
        M.add(facing(lathe([(r * k + .0004, -.012 - .016 * (1 - k * k)) for k in np.linspace(0, .94, 7)], 40, 'screen', 'x'), (-1, 0, 0))); s.full.add(M.rot('z', tilt).move(c))
    def barend(s, r=(.050, .034), rise=.055, mat='gloss', out=.020):
        """mirrors at the ends of the bar"""
        e = A(s.hand) + s.gdir * .080; c = e + A([.012, rise, out]); s.half.add(tube([e, e + s.gdir * .014, c - [.012, .01, 0]], [.0125, .010, .007], 'black', 10, .03)); s.half.add(s.anglemirror([(np.cos(a) * r[0], np.sin(a) * r[1]) for a in np.arange(20) / 20 * 2 * np.pi], c, .022, mat, 6))
    # ---------- bodywork behind the tank ----------
    def seat2(s, S, mat='seat', step=.022):
        """padded seat: S = [(x, top, thickness, half width)]"""
        s.half.add(hull([(x, [(y - t, w * .72), (y - t * .86, w * .93), (y - t * .45, w), (y - t * .12, w * .82), (y, w * .42), (y - .002, 0)]) for x, y, t, w in S], {}, mat, step, caps=(1, 1)))
    def shell(s, K, mat='black', top=.55, step=.03, crease={3: .6}, caps=(1, 1), add=True):
        """closed bodywork along the middle of the bike: K = [(x, top, bottom, half width up, half width down)]"""
        M = hull([(x, [(b, 0), (b, wb * .75), (b + (t - b) * .14, wb), (b + (t - b) * .62, wt), (t - (t - b) * .08, wt * .88), (t, wt * top), (t, 0)]) for x, t, b, wt, wb in K], crease, mat, step, caps=caps)
        if add: s.half.add(M)
        return M
    def rear(s, x0, y0, sh, xr, xp, yp, xe, ye, w=.140, core=.108, low=.585, side='paint2', cover='paint2', pad=True, tall=.130, seat='seat', wc=.128, coverz=.128, strip=None, end=.045, first=.10):
        """everything from the tank back: thick seat with its step, pillion pad, battery and airbox mass, side covers and tail cowl.
        x0, y0 = nose of the seat, sh = seat height at xr, step at xp up to yp, tail tip at xe, ye"""
        s.seat2([(x0, y0, .070, .082), (x0 + .075, sh + .026, .080, .110), (xr, sh + .006, .088, w), (xp - .085, sh + .020, .088, w * .95), (xp - .020, (sh + yp) / 2 + .012, .090, w * .84), (xp + .012, yp - .008, .070, w * .74)], seat)
        if pad: s.seat2([(xp - .004, yp - .010, .055, w * .66), (xp + .035, yp + .004, .062, w * .76), (xp + .13, yp + .012, .062, w * .77), (xe - .15, ye + .004, .055, w * .60), (xe - .085, ye - .004, .040, w * .36)], seat)
        s.shell([(x0 - .070, y0 - .040, low + .030, core * .86, core * .80), (x0 + .050, sh - .040, low, core, core * .94), (xr - .010, sh - .070, low + .006, core, core * .92), (xr + .110, sh - .055, low + .040, core, core * .86), (xp + .040, yp - .060, low + .115, core * .92, core * .74), (xp + .180, yp - .045, yp - .125, core * .72, core * .54), (xe - .070, ye - .040, ye - .080, core * .45, core * .35)], 'black', step=.045)
        yb = lambda x: np.interp(x, [xr, xp, xe - .1, xe], [sh - .035 - tall, yp - .045 - tall * 1.02, ye - .018 - tall * .72, ye - end])
        K = [(xr - first, sh - .062, sh - .100, wc * .93, wc * .90), (xr - first * .3, sh - .056, yb(xr) + .016, wc * .98, wc * .90), (xp - .100, sh - .050, yb(xp - .1), wc, wc * .86), (xp + .010, yp - .044, yb(xp + .01), wc * .97, wc * .78), (xp + .140, yp - .032, yb(xp + .14), wc * .86, wc * .66), (xe - .100, ye - .014, yb(xe - .1), wc * .64, wc * .48), (xe - .030, ye - .002, yb(xe - .03), wc * .46, wc * .34), (xe, ye - .006, ye - end, wc * .36, wc * .27)]
        C = s.shell(K, side, step=.024, crease={3: .8}, add=False); s.tk = K
        if strip: stamp(C, 'side', strip[1], strip[0], -.0025, r=.004, lim=-1)
        s.half.add(C)
        if cover: P = [(x0 - .050, sh - .030), (x0 + .060, sh - .055), (xr + .020, sh - .085), (xr + .035, sh - .135), (xr - .030, low + .030), (x0 + .070, low - .010), (x0 - .010, low + .030), (x0 - .055, low + .100)]; Z = [(x0 - .05, sh - .05, coverz), (x0 + .05, low + .05, coverz + .004), (xr + .03, sh - .10, coverz * .98), (x0 + .07, sh - .08, coverz + .008)]; s.half.add(cast(P, Z, cover, .030, .008, step=.05)); c = A(P).mean(0); s.half.add(cast([tuple(c + (A(q) - c) * .62) for q in P], shift(Z, .0035), 'black' if cover != 'black' else 'dark', .006, .003, step=.06)); s.half.add(bolts([tuple(c + (A(P[k]) - c) * .82) for k in (0, 2, 5)], coverz + .002, .0055, .006))
    def scoop(s, R, mat='paint', lip=.007, deep=.08, skew=0., r=.007, n=34, step=.03, add=True):
        """air duct beside the tank with a real mouth at its front: R = [(x, y low, y high, z inside, z outside)]"""
        def sec(y0, y1, z0, z1):
            h, w = y1 - y0, z1 - z0; P = rounded([(y0, z0), (y0, z0 + .55 * w), (y0 + .14 * h, z0 + .88 * w), (y0 + .44 * h, z1), (y0 + .74 * h, z0 + .93 * w), (y0 + .95 * h, z0 + .60 * w), (y1, z0 + .16 * w), (y1, z0)], min(r, .3 * w, .3 * h)); Q = np.vstack([P, P[:1]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; t = np.linspace(0, L[-1], n + 1)[:-1]; return np.c_[np.interp(t, L, Q[:, 0]), np.interp(t, L, Q[:, 1])]
        S = A([[(x + skew * (y - (a + b) / 2), y, z) for y, z in sec(a, b, c, d)] for x, a, b, c, d in R]); M = loft(S, mat, (0, 1), step); c = S.mean(1); f = M.V[M.F].mean(1); ax = np.c_[f[:, 0], np.interp(f[:, 0], c[:, 0], c[:, 1]), np.interp(f[:, 0], c[:, 0], c[:, 2])]; M._fix((fnorm(M.V, M.F) * (f - ax)).sum() < 0)
        o = S[0]; m = o.mean(0); k = np.maximum(.3, 1 - lip * 1.4 / np.maximum(1e-6, np.linalg.norm(o - m, axis=1)))[:, None]; i0 = m + (o - m) * k; g = lambda a, b, mt: grid(np.stack([np.vstack([a, a[:1]]), np.vstack([b, b[:1]])]), mt); L = g(o, i0 - [.002, 0, 0], mat); M.add(facing(L, (-1, 0, 0))); d = A([deep, 0, 0]); i1 = m + (i0 - m) * .72 + d; I = g(i0 - [.002, 0, 0], i1, 'black'); f = I.V[I.F].mean(1); I._fix((fnorm(I.V, I.F) * (f - m) * [0, 1, 1]).sum() > 0); M.add(I); M.add(facing(Mesh(np.vstack([i1, [i1.mean(0)]]), [[a, (a + 1) % n, n] for a in range(n)], 'grille'), (-1, 0, 0)))
        if add: s.half.add(M)
        return M
    def signals(s, front=None, rear=None, mat='amber', l=.07, r=(.022, .010), stem='black'):
        """indicators; front, rear = (x, y, z) where the stalk leaves the bike"""
        for q, sg in ((front, -1), (rear, 1)):
            if q is None: continue
            x, y, z = q; s.half.add(tube([(x, y, z), (x + .003, y, z + l * .45)], [.007, .006], stem, 8, .1)); s.half.add(loft([[(x + .003 + np.cos(a) * r[0] * k, y + np.sin(a) * r[1] * k, z + l * t) for a in np.arange(14) / 14 * 2 * np.pi] for t, k in ((.40, .5), (.5, .9), (.75, 1.0), (.95, .8), (1.0, .4))], stem, (1, 1), .05)); s.half.add(orient(loft([[(x + .003 + sg * (r[0] * (.55 + .5 * k)), y + np.sin(a) * r[1] * (1.15 - .25 * k), z + l * .73 + np.cos(a) * l * .24 * (1.15 - .25 * k)) for a in np.arange(14) / 14 * 2 * np.pi] for k in (.2, .8, 1.1)], mat, (1, 1), .05)))
    def platehold(s, P, w=.026, plate_=(.23, .15), tilt=22, mat='black', lamp=True, reflector=True):
        """number plate at the end of its holder: P = path (x, y) from the tail down to the plate's top edge"""
        P = A(P, float); n = len(P); W = np.interp(np.linspace(0, 1, n), [0, .55, 1], [w, w * .72, w * .85]); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; D = np.linspace(.013, .008, n); s.full.add(loft([[(p[0] + t[1] * e * d, p[1] - t[0] * e * d, z * k) for z, e in ((-1, 1), (-1, -.2), (-.8, -1), (.8, -1), (1, -.2), (1, 1), (.86, .1), (-.86, .1))] for p, t, k, d in zip(P, T, W, D)], mat, (1, 1), .06, crease=tuple(range(1, n - 1)))); x, y = P[-1]; h = plate_[1]; M = box((.004, -h / 2, 0), (.004, h, plate_[0]), 'plate', .001); M.add(box((-.001, -h / 2, 0), (.006, h + .012, plate_[0] + .012), mat, .002))
        if lamp: M.add(box((.012, .010, 0), (.026, .012, .05), mat, .004))
        s.full.add(M.rot('z', tilt).move((x + .006, y, 0)))
        if reflector:
            a = np.radians(tilt); q = lambda d, e: (x + .006 + np.sin(a) * d + np.cos(a) * e, y - np.cos(a) * d + np.sin(a) * e)
            s.full.add(loft([[(*q(d, .010), -k), (*q(d, .012), -k), (*q(d, .012), k), (*q(d, .010), k)] for d, k in ((h * .75, .05), (h * 1.10, .048), (h * 1.36, .036))], mat, (1, 1), .05))
            s.full.add(cyl((*q(h * 1.19, .014), 0), 'x', .016, .006, 'red', 18))
    def ktmface(s, x=.385, y=.83, k=1.0, mask='paint2', side='paint', gap=.009, fin=True):
        """KTM's split LED face: two upright halves with an air gap, light tubes down the outer edges, small mask and wind deflector"""
        q = lambda P: [(z * k, y + v * k) for z, v in P]; FX = [(z * k, y + v * k, x + d * k) for z, v, d in ((0, 0, 0), (.05, .02, .012), (.095, .02, .050), (.02, .09, .022), (.075, .09, .052), (.02, -.085, .030), (.06, -.07, .045), (.02, .14, .055))]
        C = fcast(q([(gap, -.088), (gap, .082), (.052, .100), (.092, .062), (.090, -.012), (.046, -.084)]), FX, 'lens', .05, .005, r=.004); lit(C, 'front', q([(.030, .086), (.076, .062), (.079, -.010), (.040, -.074)]), w=(.0085 * k, .0085 * k)); s.half.add(C)
        for v, m in ((.030, 'bulb'), (-.026, 'reflector')): s.half.add(cyl((x + .006 * k, y + v * k, .042 * k), 'x', .021 * k, .02, 'dark', 20)); s.half.add(ball((x + .008 * k, y + v * k, .042 * k), (.010 * k, .017 * k, .017 * k), m, 16))
        s.half.add(fcast(q([(0, .070), (.012, .074), (.054, .106), (.098, .066), (.106, .080), (.078, .135), (.040, .168), (0, .172)]), shift(FX, -.006), mask, .04, .006)); s.half.add(fcast(q([(gap * .4, -.09), (gap * .4, .08), (0, .08), (0, -.09)]), x + .035, 'black', .03, .002))
        s.half.add(cast([(x + a * k, y + v * k) for a, v in ((.050, -.075), (.052, .07), (.075, .150), (.150, .140), (.165, .05), (.150, -.05), (.10, -.09))], [(x + .05 * k, y, .092 * k), (x + .16 * k, y, .078 * k), (x + .1 * k, y + .13 * k, .070 * k)], mask, .03, .008))
        if fin: s.half.add(cast([(x + a * k, y + v * k) for a, v in ((.028, .062), (.095, .150), (.165, .165), (.120, .095), (.060, .005))], [(x + .03 * k, y + .05 * k, .104 * k), (x + .16 * k, y + .16 * k, .118 * k), (x + .06 * k, y, .106 * k)], side, .006, .003))
    # ---------- the rider ----------
    def rider(s, hip, shoulder, head, foot, knee=None, hand=None, elbow=.10, suit='skin', trim='skin2', helmet='paint4', wide=1.0, face=0, jet=False, lean=0, legs='seat', boots='black', gloves='black', stripe=True, kout=0):
        """one smooth body in jacket and trousers, gloves on the grips, boots on the pegs, full-face helmet. Same call as Bike.rider"""
        h = A([head[0], head[1], 0.]); s.meta['eye'] = [float(h[0] - .10), float(h[1] + .005), 0.]
        if os.environ.get('NORIDER'): return
        hip, sh = A(hip, float), A(shoulder, float); hand = A(hand if hand is not None else s.hand, float); foot = A(foot, float); d = sh - hip; L = np.linalg.norm(d); u = d / L; nr = A([u[1], -u[0]]); hz, sz = .098 * wide, .178 * wide
        def joint(a, b, l1, l2, bend):
            v = b - a; D = min(np.linalg.norm(v), (l1 + l2) * .992); e = v / np.linalg.norm(v); k = (l1 * l1 - l2 * l2 + D * D) / (2 * D); q = np.sqrt(max(0, l1 * l1 - k * k)); w = A(bend, float); w = w - e * (w @ e); return a + e * k + w / np.linalg.norm(w) * q
        H3 = A([hip[0], hip[1] - .01, hz]); ank = foot + [.035, .085, 0]; kn = A(knee, float) if knee is not None else joint(H3, ank, .445, .445, (-1, .35, .30 + kout)); S3 = A([sh[0], sh[1], sz]); ax = A(getattr(s, 'gdir', (0.1, -.05, .99)), float); ax /= np.linalg.norm(ax); wr = hand + A([.075, .022, -.004]); el = joint(S3, wr, .315, .275, (.35, -.75, .55 + elbow * 3)); s.reach = [np.linalg.norm(wr - S3) / .59, np.linalg.norm(ank - H3) / .89]
        T = A([-.17, -.13, -.06, .06, .28, .52, .74, .90, 1.0, 1.08, 1.14]); W = A([.05, .115, .150, .160, .146, .156, .172, .168, .140, .090, .060]) * wide; Df = A([.03, .065, .095, .108, .104, .112, .118, .104, .085, .070, .055]); Db = A([.03, .085, .120, .122, .102, .112, .122, .112, .092, .074, .058]); C = A([.0, .0, .0, .0, .006, .020, .022, .010, -.004, -.016, -.024])
        def tors(p, g=0): t = ((p[:, :2] - hip) @ u) / L; tc = np.clip(t, T[0], T[-1]); n = (p[:, :2] - hip) @ nr - np.interp(tc, T, C); w = np.interp(tc, T, W) + g; dd = np.where(n > 0, np.interp(tc, T, Db), np.interp(tc, T, Df)) + g; q = (np.abs(p[:, 2] / w) ** 2.5 + np.abs(n / dd) ** 2.5) ** .4; return np.maximum((q - 1) * np.minimum(w, dd) * .9, (np.abs(t - (T[0] + T[-1]) / 2) - (T[-1] - T[0]) / 2) * L), t
        fold = lambda x, c, wd, a, f: a * np.sin(x * f) * np.exp(-((x - c) / wd) ** 2)
        def jacket(p):
            b, t = tors(p, .008); b = b + fold(t * L, .06 * L, .10, .0035, 105) * (p[:, 2] > .02); d1, k1 = rc(p, S3, el, [.074, .066, .058, .056]); d2, k2 = rc(p, el, wr, [.057, .056, .049, .043]); d1 = d1 + fold(k1, .95, .28, .0035, 24); d2 = d2 + fold(k2, .05, .30, .0035, 24); return np.maximum(smin(b, smin(d1, d2, .02), .055), (-.035 - t) * L)
        def trous(p):
            b, t = tors(p); b = np.maximum(b, (t - .22) * L); d1, k1 = rc(p, H3 + [.01, .0, 0], kn, [.096, .094, .082, .071, .068]); d2, k2 = rc(p, kn, ank + (kn - ank) * .06, [.067, .068, .067, .060, .055]); d1 = d1 + fold(k1, 1.0, .22, .004, 26); d2 = d2 + fold(k2, .0, .22, .004, 26) + fold(k2, 1.0, .20, .003, 34); o = kn - (H3 + ank) / 2; kp = ell(p, kn + o / np.linalg.norm(o) * .022, (.056, .066, .052)); return smin(smin(b, smin(d1, d2, .03), .05), kp, .03)
        f = lambda p: np.minimum(jacket(p), trous(p)); q = np.vstack([H3, kn, ank, S3, el, wr, [*hip, 0], [*sh, 0]]); lo, hi = q.min(0) - .15, q.max(0) + .15; lo[2] = 0; hi[1] = sh[1] + .10; lo[1] = ank[1] - .02; M = iso(f, lo, hi, .0225, suit); al = lambda: np.ones(len(M.F), bool); ins = split(M, jacket(M.V) - trous(M.V), al()); M.M[ins] = legs
        if stripe:                                                   # a panel across the shoulders and a band round the forearm
            fa = np.minimum(.070 - np.abs(((M.V[:, :2] - hip) @ u) - .80 * L), .138 - M.V[:, 2]); ins = split(M, fa, M.M == suit); c = M.V[M.F].mean(1); M.M[ins & (M.M == suit) & ((c[:, :2] - hip) @ nr > 0)] = trim
            k_ = rc(M.V, el, wr, [0, 0])[1]; ins = split(M, np.minimum(k_ - .35, .62 - k_), (M.M == suit) & (M.V[M.F].mean(1)[:, 2] > .16)); c = M.V[M.F].mean(1); M.M[ins & (M.M == suit) & (rc(c, el, wr, [.0, .0])[0] < .10)] = trim
        s.half.add(M); s.half.add(iso(lambda p: rc(p, (sh[0] - .01, sh[1] + .06, 0), (h[0] + .02, h[1] - .08, 0), [.062, .056])[0], (min(sh[0], h[0]) - .10, sh[1] - .02, 0), (max(sh[0], h[0]) + .12, h[1] - .0, .10), .016, 'black')); cl = A([sh[0] - .022, sh[1] + .055, 0]); s.full.add(tube([cl + [.006, -.03, 0], cl + [-.006, .03, 0]], [.088, .074], suit, 24, .5, (0, 1)))
        fw = A([-1, .1, 0.]); fw -= ax * (fw @ ax); fw /= np.linalg.norm(fw); up = np.cross(ax, fw); up = up if up[1] > 0 else -up; c0 = hand          # glove closed round the grip
        def glove(p):
            q = p - c0; a = q @ ax; e = q @ fw; v = q @ up; o = None
            for k, r in ((-.034, .0112), (-.012, .0118), (.011, .0118), (.033, .0108)): rr = np.sqrt((a - k) ** 2 + (np.sqrt(e * e + v * v) - .0275) ** 2) - r; rr = np.maximum(rr, -.012 - e); o = rr if o is None else smin(o, rr, .006)
            b, _ = rc(p, wr - A([.004, 0, 0]), c0 + up * .032 + fw * .006, [.034, .034, .026]); b2 = np.maximum(ell(p, c0 + up * .024 - fw * .030, (.052, .028, .050)), np.abs(a) - .046); o = smin(o, smin(b, b2, .02), .012); th, _ = rc(p, wr + ax * -.028, c0 - ax * .040 - up * .024 + fw * .012, [.018, .013, .012]); o = smin(o, th, .010); cf, _ = rc(p, wr + (el - wr) * .24, wr + (el - wr) * -.02, [.051, .042]); return smin(o, cf, .008)
        s.half.add(iso(glove, np.minimum(c0, wr) - .085, np.maximum(c0, wr) + .085, .0105, gloves)); b = foot
        def boot(p): a, _ = rc(p, ank + (kn - ank) * .10, ank + [.004, -.03, 0], [.052, .049, .050]); q, _ = rc(p, b + [.045, .038, 0], b + [-.135, .030, .004], [.040, .041, .043, .038, .030]); return np.maximum(smin(a, q, .035), (b[1] + .006) - p[:, 1])
        s.half.add(iso(boot, b + [-.20, -.01, -.075], b + [.14, .20, .075], .017, boots)); so = curve([(-.176, 0), (-.150, .030), (-.09, .041), (-.02, .036), (.05, .036), (.088, .022), (.092, 0), (.088, -.022), (.05, -.034), (-.02, -.034), (-.09, -.037), (-.150, -.026)], .02, closed=True); s.half.add(plate(so, -.004, .012, 'rubber', .002).rot('x', 90).move(b))
        hs = lambda p: np.maximum(smin(smin(smin(ell(p, (.006, .010, 0), (.141, .131, .121)), ell(p, (-.048, -.064, 0), (.102, .058, .086)), .05), ell(p, (.035, -.050, 0), (.098, .080, .098)), .04), ell(p, (.108, .060, 0), (.050, .016, .062)), .014), -(p[:, 1] + .112 + .10 * p[:, 0]))
        G = iso(hs, (-.17, -.13, 0), (.18, .16, .14), .014, helmet); vis = rounded([(-.20, -.018), (-.070, -.040), (-.012, -.024), (.006, .014), (-.010, .050), (-.055, .076), (-.20, .080)], .012); fr = lambda: G.V[G.F].mean(1)[:, 0] < .02
        ins = split(G, psd(G.V[:, :2], vis) + .006, fr()); G.M[ins & fr()] = 'rubber'; ins = split(G, psd(G.V[:, :2], vis), fr()); G.M[ins & fr()] = 'tint' if not jet else 'screen'; ins = split(G, -(G.V[:, 1] + .100 + .10 * G.V[:, 0]), np.ones(len(G.F), bool)); G.M[ins] = 'black'
        if stripe: ins = split(G, np.minimum(.022 - np.abs(G.V[:, 2] - .050), G.V[:, 1] - .02), G.M == helmet); G.M[ins & (G.M == helmet)] = trim
        G.add(cyl((-.004, .016, .116), 'z', .020, .010, 'black', 20)); G.add(box((-.118, -.075, .0), (.03, .012, .05), 'black', .003)); G.add(ball((-.075, .118, .035), (.030, .010, .012), 'black', 12)); G.rot('z', face).move(h); s.half.add(G)
    def pose(s, x, seat, lean=18, foot=None, face=4, h=.505, **k):
        """rider from the seat: x and height of the seat under him, forward lean of the back in degrees; feet on the pegs, hands on the grips"""
        a = np.radians(lean); hip = (x, seat + .088); sh = (x - np.sin(a) * h, seat + .088 + np.cos(a) * h); s.rider(hip, sh, (sh[0] - .050 - .035 * np.sin(a), sh[1] + .217), foot or s.foot, face=face, **k)
    # ---------- saving ----------
    def save(s, path, rays=40):
        """as Bike.save, but a face is dropped only if none of four places on it can be seen, and the shading joins at the middle"""
        xm = s.fa + s.wb / 2; m = len(s.half.F); keep = _vis(s.half.copy().add(s.half.mirror()).add(s.full)); s.half.F = s.half.F[keep[:m]]; s.half.M = s.half.M[keep[:m]]; s.full.F = s.full.F[keep[2 * m:]]; s.full.M = s.full.M[keep[2 * m:]]; allm = s.half.copy().add(s.half.mirror()).add(s.full)
        for x, y, W in ((s.fa, s.RF, s.wf), (s.ra, s.RR, s.wr)): k = _vis(W); W.F, W.M = W.F[k], W.M[k]; allm.add(W.copy().move((x, y, 0)))
        see = lambda M: Mesh_(M.V, [(M.F[~np.isin(M.M, ['glass', 'screen'])], M.M[~np.isin(M.M, ['glass', 'screen'])])]); occ = see(allm); parts = {}
        for name, M in (('half', s.half), ('full', s.full)):
            if not len(M.F): continue
            P, N, mt, F, mats = finish(M)
            if name == 'half': c = np.abs(P[:, 2]) < 2e-4; N[c, 2] = 0; N[c] /= np.maximum(1e-6, np.linalg.norm(N[c], axis=1))[:, None]
            parts[name] = (P * [-1, 1, 1] + [xm, 0, 0], N * [-1, 1, 1], mt, F[:, ::-1], mats, shade(P, N, occ, rays))
        for name, W in (('wf', s.wf), ('wr', s.wr)): P, N, mt, F, mats = finish(W); parts[name] = (P * [-1, 1, 1], N * [-1, 1, 1], mt, F[:, ::-1], mats, shade(P, N, W, 24, floor=False))
        q = s.meta; q.update(id=s.id, L=s.L, ax=[round(s.wb / 2, 4), round(-s.wb / 2, 4)], z=None, R=[round(s.RF, 4), round(s.RR, 4)], exh=[[round(xm - p[0], 4), *p[1:]] for p in q.get('exh', [])], nose=round(xm, 3), tail=round(xm - s.L, 3), bars=[round(float(xm - s.ax_top[0]), 4), round(float(s.ax_top[1]), 4), s.hand[2]])
        if 'eye' in q: q['eye'] = [round(xm - q['eye'][0], 4), *q['eye'][1:]]
        P = allm.V[np.unique(allm.F)]; print('x %.3f..%.3f  y %.3f..%.3f  z %.3f' % (P[:, 0].min(), P[:, 0].max(), P[:, 1].min(), P[:, 1].max(), np.abs(P[:, 2]).max()), 'half', len(s.half.F), 'full', len(s.full.F), 'exh', len(q['exh']), 'reach', [round(float(a), 2) for a in getattr(s, 'reach', [])]); return pack2(parts, q, path)

def pack2(parts, meta, path):
    """same file as kit.pack, but positions counted in steps of 0.2 mm (painted) or 0.4 mm, which squeezes far better"""
    head, blob = {'meta': meta, 'parts': []}, []
    for name, (P, N, mt, F, mats, ao) in parts.items():
        for k, m in enumerate(mats):
            f = F[mt[F[:, 0]] == k]
            if not len(f): continue
            sc = 2e-4 if m in SOFT else 4e-4; ids, inv = np.unique(f, return_inverse=True); p, n, a = P[ids], N[ids], ao[ids]; f = inv.reshape(-1, 3); lo = np.floor(p.min(0) / 4e-4) * 4e-4; q = np.round((p - lo) / sc).astype(np.int64); kn = 100. if m in SOFT else 14.; nn = np.clip(np.round(np.round(n * kn) / kn * 127), -127, 127).astype(np.int8); aa = np.round(np.round(a * 16) / 16 * 127).astype(np.int8)
            key = np.c_[q, nn, aa]; u, first, iv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = iv.ravel()[f]; q, nn, aa = q[first], nn[first], aa[first]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
            if not len(f): continue
            o = _order2(f, len(q)); iv = np.empty_like(o); iv[o] = np.arange(len(o)); q, nn, aa = q[o], nn[o], aa[o]; f = iv[f]; f = f[np.argsort(f.min(1), kind='stable')]; big = len(q) > 65535
            head['parts'].append({'n': name, 'm': m, 'v': len(q), 'f': len(f), 'lo': [round(float(x), 5) for x in lo], 'sc': [sc] * 3, 'big': int(big)}); blob += [q.astype(np.uint16).T.tobytes(), nn.T.tobytes(), aa.tobytes(), np.diff(f.ravel().astype(np.int64), prepend=0).astype(np.int32 if big else np.int16).tobytes()]
    h = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); z = gzip.compress(struct.pack('<I', len(h)) + h + b''.join(blob), 9); open(path, 'wb').write(z); return len(z), sum(p['v'] for p in head['parts']), sum(p['f'] for p in head['parts'])
SOFT = {'paint', 'paint2', 'paint3', 'paint4', 'gloss', 'chrome', 'tint', 'glass', 'screen', 'clear', 'lens', 'mirror', 'titan', 'red', 'burnt'}
def _order2(f, n): u, i = np.unique(f.ravel(), return_index=True); o = u[np.argsort(i)]; return np.concatenate([o, np.setdiff1d(np.arange(n), o)])

def _vis(M, rays=40):
    import trimesh
    see_through = np.isin(M.M, ['glass', 'screen']); T = trimesh.Trimesh(M.V, M.F[~see_through], process=False); T3 = M.V[M.F]; c0 = T3.mean(1); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = see_through.copy(); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; s = np.sqrt(1 - y * y); D = np.c_[s * np.cos(ph), y, s * np.sin(ph)]
    for w in (-1, 0, 1, 2):
        c = c0 if w < 0 else T3[:, w] * .85 + c0 * .15
        for d in D:
            q = ~see & (n @ d > .02)
            if q.any(): h = T.ray.intersects_any(c[q] + n[q] * .0015, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    return see

def cbsf(b, k=1., ky=1., kz=1., bore=.062, big=False):
    """Honda's classic four, shared by the CB400 and CB1300 Super Four: everything but tank, seat and colours. k, ky, kz stretch the coordinates, which are written for the smaller bike"""
    F, R = b.fa, b.ra; X = lambda x: F + (x - .2879) * k; Y = lambda y: y * ky; p = lambda L: [(X(q[0]), Y(q[1]), q[2] * kz) if len(q) > 2 else (X(q[0]), Y(q[1])) for q in L]; b.p = p; b.X, b.Y = X, Y
    b.fork2(p([(.575, .905)])[0], False, .100 * (1.05 if big else 1), 'metal', .056 if big else .053, stan='chrome', over=.026, split_=.46, clamp='alu')
    b.bar2(w=.385 if big else .365, up=.070, rise=.062, back=.150, drop=.028, mirror='round', mstem=((-.005, .08, .02), (.022, .130, .055)), msize=(.115, .11), mmat='gloss', mat='chrome', end='chrome')
    # double cradle
    b.tubes([p([(.580, .850, .034), (.700, .812, .078), (.940, .768, .104), (1.060, .690, .118), (1.110, .540, .120), (1.092, .380, .116), (1.050, .285, .110)]), p([(.606, .750, .034), (.650, .640, .088), (.668, .450, .118), (.690, .310, .120), (.760, .240, .116), (.950, .232, .112), (1.055, .292, .110)]), p([(.612, .735, .034), (.720, .735, .076), (.860, .784, .096)])], .0175 if big else .0160, n=12); b.full.add(tube(p([(.572, .885, 0), (.612, .725, 0)]), .038, 'frame', 22, .1))
    b.half.add(cast(p([(1.060, .600), (1.130, .590), (1.160, .50), (1.150, .36), (1.090, .335), (1.070, .45)]), .124 * kz, 'frame', .020, .006)); b.tubes([p([(1.020, .730, .112), (1.250, .745, .108), (1.480, .800, .100), (1.720, .870, .072)]), p([(1.110, .560, .118), (1.270, .660, .112), (1.420, .775, .104)])], .0130)
    b.arm2(p([(1.050, .485), (1.200, .482), (1.420, .420), (1.600, .362)]) + [(R - .06, b.RR + .044), (R + .072, b.RR + .036), (R + .076, b.RR - .034), (R - .06, b.RR - .040)] + p([(1.560, .272), (1.380, .330), (1.180, .398), (1.050, .405)]), [(X(1.06), .44, .106 * kz), (R, b.RR, .128 if big else .122)], 'alu', .036, .010, holes=[p([(1.205, .455), (1.370, .408), (1.370, .372), (1.215, .418)])], piv=p([(1.085, .445)])[0])
    b.chain2(p([(1.000, .440)])[0]); H = p([(1.395, .772, .136)])[0]; H2 = p([(1.560, .372, .142)])[0]; b.shock2(H[:2], H2[:2], H[2] + .012, .031 if big else .028, 'spring', 9, res=(.030 if big else .0, -.052, .0, .11, 'gold') if big else None, both=True, body='gold' if big else 'dark')
    P = b.mill(X(.845), Y(.430), 4, bore, 17, .335 * ky, None, cr=.098 * ky, gear=.138 * k, camc='case' if big else 'black', clutchin='metal', fins=6, coverm='alu'); b.full.add(box((X(.86), Y(.735), 0), (.22 * k, .075, .21 * kz), 'black', .02)); pit = (2 * b.ew - .05) / 4
    for i in range(4): z = (i - 1.5) * pit; b.full.add(tube([(X(.835), Y(.632), z), (X(.905), Y(.690), z)], .023 * k, 'black', 14, .1)); b.full.add(tube([(X(.880), Y(.672), z), (X(.935), Y(.712), z)], .030 * k, 'dark', 16, .1))
    b.radiator(p([(.598, .700)])[0], p([(.628, .475)])[0], .140 * kz); b.full.add(hose(p([(.638, .69, .145), (.71, .67, .150), (.77, .62, .12)]), .015)); b.full.add(hose(p([(.655, .49, -.145), (.70, .43, -.165), (.77, .41, -.165)]), .015)); b.half.add(cast(p([(.588, .715), (.640, .720), (.662, .60), (.668, .47), (.620, .462)]), .172 * kz, 'black' if not big else 'metal', .010, .004))
    b.headers(P, (X(1.010), Y(.198), .050), p([(.640, .30)])[0], .0195 if big else .0170, 'chrome', low=p([(.86, .178)])[0], spread=.80, bend=.05)
    b.pipe(p([(1.030, .200, .055), (1.120, .212, .088), (1.230, .255, .128), (1.310, .290, .146)]), .026 if big else .023, 'chrome'); rr = 1.12 if big else 1.0
    b.can2(p([(1.275, .275, .142), (1.40, .325, .158), (1.60, .400, .168), (1.775, .468, .172)]), [(np.cos(a) * .049 * rr, np.sin(a) * .062 * rr) for a in np.arange(28) / 28 * 2 * np.pi], 'metal', 'dark', .046 if big else .040, front=.5, r=.001, shield=(.10, .46, 40, 'chrome', 5)); b.full.add(cast(p([(1.455, .425), (1.485, .425), (1.475, .500), (1.445, .560), (1.430, .550)]), .150 * kz, 'dark', .008, .002))
    b.pegset(X(1.115), Y(.372), .134 * kz, rear=(X(1.38), Y(.470), .130 * kz, *p([(1.27, .680, .108), (1.455, .785, .098)]))); b.stand(X(.98), .30, .22)
    b.shell([(X(x), Y(t), Y(l), w * kz, v * kz) for x, t, l, w, v in ((1.020, .770, .580, .088, .080), (1.130, .742, .560, .104, .094), (1.260, .738, .595, .100, .080), (1.420, .775, .690, .084, .062), (1.580, .830, .765, .066, .048))], 'black', step=.05)
    # lamp, clocks, small parts
    b.roundlamp((*p([(.402, .848)])[0], 0), .094 if big else .090, .130, 'gloss', 'chrome', 'led', tilt=-3); b.half.add(cast(p([(.430, .805), (.450, .890), (.545, .905), (.580, .83), (.545, .800), (.46, .785)]), [(X(.43), .84, .100), (X(.58), .84, .106)], 'black', .008, .003))
    q = p([(.535, .985)])[0]
    for z in (.054, -.054): b.clock(q, .046, 40, z, 'chrome', 'black')
    b.full.add(box((q[0] - .012, q[1] - .010, 0), (.030, .055, .05), 'black', .008).rot('z', 0)); b.mudguardF(26, 140, .062, .018, 'paint', .9, .25); b.full.add(guard(R, b.RR, b.RR + .038, 62, 128, .086 if big else .080, 'black', side=.35))
    b.full.add(cyl(p([(.560, .640, .0)])[0][:2] + (.075,), 'x', .040, .030, 'chrome', 24)); b.full.add(cyl(p([(.560, .640, .0)])[0][:2] + (-.075,), 'x', .040, .030, 'chrome', 24)); b.full.add(tube([(X(.575), Y(.64), -.085), (X(.575), Y(.64), .085)], .008, 'black', 8, .1))
