# Modelling kit. Metres. Authoring axes: x back from the nose, y up from the road, z out to the vehicle's side. One half is modelled and mirrored.
import numpy as np, json, gzip, struct
from scipy.interpolate import Akima1DInterpolator
from scipy.ndimage import gaussian_filter1d
from shapely.geometry import Polygon
import mapbox_earcut as earcut
A = np.asarray

LABEL = ['']
def part(name=''):
    """in a vehicle's program: everything made from here on is this part, e.g. part('車頭蓋'); part() ends it. See x_parts.py"""
    LABEL[0] = name

class Mesh:
    """triangles with one material each"""
    def __init__(s, V=None, F=None, m='paint'):
        s.V = np.zeros((0, 3)) if V is None else A(V, float); s.F = np.zeros((0, 3), int) if F is None else A(F, int); s.M = np.array([m] * len(s.F), dtype=object)
    def add(s, o):
        s.F = np.vstack([s.F, o.F + len(s.V)]); s.V = np.vstack([s.V, o.V]); s.M = np.concatenate([s.M, o.M]); return s
    def move(s, d): s.V = s.V + A(d, float); return s
    def scale(s, k): s.V = s.V * A(k, float); s._fix(np.prod(A(k, float) * np.ones(3)) < 0); return s
    def _fix(s, bad):
        if bad: s.F = s.F[:, ::-1]
    def rot(s, ax, deg, at=(0, 0, 0)):
        a = np.radians(deg); c, n = np.cos(a), np.sin(a); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]; P = s.V - A(at, float); Q = P.copy(); Q[:, i] = c * P[:, i] - n * P[:, j]; Q[:, j] = n * P[:, i] + c * P[:, j]; s.V = Q + A(at, float); return s
    def copy(s): o = Mesh(); o.V = s.V.copy(); o.F = s.F.copy(); o.M = s.M.copy(); return o
    def mirror(s): o = s.copy(); o.V[:, 2] *= -1; o.F = o.F[:, ::-1]; return o
    def mat(s, m): s.M[:] = m; return s

def fnorm(V, F):
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); return n

def vnorm(V, F):
    n = fnorm(V, F); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]

# ---------- curves and surfaces ----------
def spline(t, P, crease=()):
    """curve through the points; corners stay sharp at the listed indices"""
    P = A(P, float); t = A(t, float)
    if len(t) == 2: return lambda u: P[0] + (A(u)[:, None] - t[0]) / (t[1] - t[0]) * (P[1] - P[0])
    ks = [0, *sorted(k for k in crease if 0 < k < len(t) - 1), len(t) - 1]
    segs = []
    for a, b in zip(ks, ks[1:]):
        segs.append((t[a], t[b], (lambda a, b: (lambda u: P[a] + (u[:, None] - t[a]) / (t[b] - t[a]) * (P[b] - P[a])))(a, b) if b - a == 1 else Akima1DInterpolator(t[a:b + 1], P[a:b + 1], method='makima')))
    def f(u):
        u = A(u, float); o = np.zeros((len(u), P.shape[1]))
        for i, (a, b, g) in enumerate(segs):
            q = (u >= a - 1e-12) & ((u < b) | (i == len(segs) - 1))
            if q.any(): o[q] = g(np.clip(u[q], a, b))
        return o
    return f

def curve(P, step=.03, crease=(), closed=False):
    """evenly spaced points on a smooth curve through P"""
    P = A(P, float)
    if closed: P = np.vstack([P, P[:1]])
    d = np.linalg.norm(np.diff(P, axis=0), axis=1); t = np.concatenate([[0], np.cumsum(np.maximum(d, 1e-6) ** .8)])
    if closed:
        k = min(3, len(P) - 1); T = t[-1]; P2 = np.vstack([P[-1 - k:-1], P, P[1:1 + k]]); t2 = np.concatenate([t[-1 - k:-1] - T, t, t[1:1 + k] + T]); f = spline(t2, P2)
    else: f = spline(t, P, crease)
    u = np.linspace(0, t[-1], 400); Q = f(u); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); n = max(2, int(round(s[-1] / step)) + 1)
    k = np.interp(np.linspace(0, s[-1], n), s, u)
    if len(crease): k = np.unique(np.concatenate([k, t[list(crease)]]))
    O = f(k); return O[:-1] if closed else O

def net(R, crease=(), step=.03, cols=(), sym=True, fair=1.0, mat='paint', flip=False):
    """surface through a net of control points R[ring][column] = (x, y, z). crease = rings that stay sharp ({ring: strength}); cols = columns that stay sharp.
       sym: the first and last columns lie on the centre plane and the surface crosses it smoothly"""
    R = A(R, float); nr, nc = R.shape[:2]; crease = dict(crease) if isinstance(crease, dict) else {k: 1. for k in crease}
    d = np.linalg.norm(np.diff(R, axis=1), axis=2).mean(0); t = np.concatenate([[0], np.cumsum(np.maximum(d, .004) ** .9)]); T = t[-1]
    fine = max(24, int(np.linalg.norm(np.diff(R, axis=1), axis=2).sum(1).max() / step))
    rows = []
    for r in range(nr):
        P, tt, cc = R[r], t, list(cols)
        if sym:
            k = 2; m = np.array([1, 1, -1.]); P = np.vstack([P[k:0:-1] * m, P, P[-2:-2 - k:-1] * m]); tt = np.concatenate([-t[k:0:-1], t, 2 * T - t[-2:-2 - k:-1]]); cc = [c + k for c in cols]
        rows.append((spline(tt, P, cc)))
    # samples spaced evenly on the longest ring
    u = np.linspace(0, T, 1200); ln = np.array([np.linalg.norm(np.diff(f(u), axis=0), axis=1) for f in rows]).max(0); s = np.concatenate([[0], np.cumsum(ln)]); us = np.interp(np.linspace(0, s[-1], fine), s, u)
    if len(cols): us = np.unique(np.concatenate([us, t[list(cols)]]))
    G = np.stack([f(us) for f in rows])                              # ring x sample x 3
    h = np.linalg.norm(np.diff(G, axis=0), axis=2); hm = np.maximum(h.mean(1), .003); v = np.concatenate([[0], np.cumsum(hm ** .9)])
    vs, mark = [], []
    for k in range(nr - 1): n = max(1, int(np.ceil(np.percentile(h[k], 90) / step))); vs += list(np.linspace(v[k], v[k + 1], n, endpoint=False)); mark += [k] + [None] * (n - 1)
    vs.append(v[-1]); mark.append(nr - 1); vs = A(vs)
    S = spline(v, G.reshape(nr, -1))(vs)
    full = [k for k, w in crease.items() if w > 0]
    if full:
        S2 = spline(v, G.reshape(nr, -1), full)(vs); w = np.interp(vs, v, [crease.get(k, 0 if k not in (0, nr - 1) else 1) for k in range(nr)])
        near = np.zeros(len(vs))
        for k in full: near = np.maximum(near, crease[k] * np.clip(1.6 - np.abs(vs - v[k]) / (.9 * max(v[k] - v[max(0, k - 1)], v[min(nr - 1, k + 1)] - v[k])), 0, 1))
        S = S * (1 - near[:, None]) + S2 * near[:, None]
    S = S.reshape(len(vs), len(us), 3)
    if fair: S = smooth(S, fair, [i for i, k in enumerate(mark) if k is not None and (k in (0, nr - 1) or crease.get(k, 0) > .5)], sym, [int(np.argmin(abs(us - t[c]))) for c in cols])
    M = grid(S, mat, flip)
    if sym and not flip:                                  # faces look away from the middle of the vehicle
        c = M.V[M.F].mean(1); o = c - [0, np.percentile(S[..., 1], 45), 0]; o[:, 0] = c[:, 0] - np.clip(c[:, 0], S[..., 0].min() + .5, S[..., 0].max() - .5); M._fix((fnorm(M.V, M.F) * o).sum() < 0)
    return M, S

def smooth(S, k, keep, sym, kc):
    """take out small ripples, leave the sharp rings and the outline alone"""
    o = S.copy(); ks = sorted(set([0, len(S) - 1, *keep]))
    for a, b in zip(ks, ks[1:]):
        if b - a > 3: q = gaussian_filter1d(S[a:b + 1], 1.2 * k, axis=0, mode='nearest'); w = np.minimum(np.arange(b - a + 1), np.arange(b - a, -1, -1)); w = np.clip(w / 3, 0, 1)[:, None, None]; o[a:b + 1] = S[a:b + 1] * (1 - w) + q * w
    cs = sorted(set([0, S.shape[1] - 1, *kc])); p = o.copy()
    for a, b in zip(cs, cs[1:]):
        if b - a > 3: q = gaussian_filter1d(o[:, a:b + 1], 1.6 * k, axis=1, mode='nearest'); w = np.minimum(np.arange(b - a + 1), np.arange(b - a, -1, -1)); w = np.clip(w / 4, 0, 1)[None, :, None]; p[:, a:b + 1] = o[:, a:b + 1] * (1 - w) + q * w
    return p

def grid(S, mat='paint', flip=False):
    n, m = S.shape[:2]; i = np.arange(n * m).reshape(n, m); a, b, c, d = i[:-1, :-1].ravel(), i[:-1, 1:].ravel(), i[1:, 1:].ravel(), i[1:, :-1].ravel()
    F = np.vstack([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); V = S.reshape(-1, 3); g = np.linalg.norm(fnorm(V, F), axis=1) > 1e-10; F = F[g]
    return Mesh(V, F[:, ::-1] if not flip else F, mat)

def loft(secs, mat='paint', caps=(1, 1), step=.03, closed=True, crease=()):
    """closed sections (each a list of 3D points, same count) joined in order by a smooth skin"""
    P = A(secs, float); n, m = P.shape[:2]; c = P.mean(1); d = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1); t = np.concatenate([[0], np.cumsum(np.maximum(d, .002))]); k = max(n, int(t[-1] / step) + 1)
    u = np.unique(np.concatenate([np.linspace(0, t[-1], k), t[list(crease)]])) if len(crease) else np.linspace(0, t[-1], k); S = spline(t, P.reshape(n, -1), crease)(u).reshape(len(u), m, 3)
    Q = np.concatenate([S, S[:, :1]], 1) if closed else S; M = grid(Q, mat)
    for e, w in ((0, caps[0]), (-1, caps[1])):
        if w and closed: o = S[e]; q = Mesh(np.vstack([o, o.mean(0)]), [[i, (i + 1) % m, m] for i in range(m)], mat); M.add(q if e == 0 else Mesh(q.V, q.F[:, ::-1], mat))
    return orient(M)

def orient(M):
    """turn a closed body's faces outwards"""
    V, F = M.V, M.F; vol = np.einsum('ij,ij->i', V[F[:, 0]] - V.mean(0), np.cross(V[F[:, 1]] - V.mean(0), V[F[:, 2]] - V.mean(0))).sum()
    if vol < 0: M.F = F[:, ::-1]
    return M

def tube(P, r, mat='metal', n=10, step=.04, caps=(1, 1), crease=(), closed=False):
    """round bar or hose along a smooth path; r is a number or one per point"""
    P = A(P, float); rr = np.full(len(P), float(r)) if np.isscalar(r) else A(r, float); Q = curve(np.hstack([P, rr[:, None]]), step, crease, closed); C, R = Q[:, :3], Q[:, 3]
    T = np.gradient(C, axis=0) if len(C) > 2 else np.repeat((C[-1:] - C[:1]), len(C), 0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; up = np.array([0, 0, 1.]) if abs(T[0][2]) < .9 else np.array([1., 0, 0]); X = np.cross(up, T[0]); X /= np.linalg.norm(X); S = []
    a = np.arange(n) / n * 2 * np.pi
    for i in range(len(C)): X = X - T[i] * (X @ T[i]); X /= max(1e-9, np.linalg.norm(X)); Y = np.cross(T[i], X); S.append(C[i] + R[i] * (np.cos(a)[:, None] * X + np.sin(a)[:, None] * Y))
    S = np.array(S); W = np.concatenate([S, S[:, :1]], 1)
    if closed: W = np.concatenate([W, W[:1]], 0)
    M = grid(W, mat)
    if not closed:
        for e, w in ((0, caps[0]), (-1, caps[1])):
            if w: o = S[e]; q = Mesh(np.vstack([o, C[e]]), [[i, (i + 1) % n, n] for i in range(n)], mat); M.add(q if e == 0 else Mesh(q.V, q.F[:, ::-1], mat))
    return orient(M)

def lathe(prof, n=48, mat='metal', axis='z', arc=None):
    """turn a profile [(radius, along)] round an axis"""
    P = A(prof, float); a = np.linspace(0, 2 * np.pi, n + 1) if arc is None else np.radians(np.linspace(*arc, n + 1)); S = np.zeros((len(P), n + 1, 3)); S[..., 0] = P[:, :1] * np.cos(a); S[..., 1] = P[:, :1] * np.sin(a); S[..., 2] = P[:, 1:]
    M = grid(S, mat)
    if axis == 'x': M.V = M.V[:, [2, 0, 1]]
    if axis == 'y': M.V = M.V[:, [1, 2, 0]]
    return M

def rounded(P, r=0):
    q = Polygon(P)
    if not q.is_valid: q = q.buffer(0)
    if r: q = q.buffer(-r, 6).buffer(2 * r, 6).buffer(-r, 6)
    if q.geom_type != 'Polygon': q = max(q.geoms, key=lambda g: g.area)
    return A(q.exterior.coords)[:-1]

def tri(P, holes=()):
    P = [A(P, float), *[A(h, float) for h in holes]]; V = np.vstack(P); e = np.cumsum([len(p) for p in P]).astype(np.uint32); return V, earcut.triangulate_float64(V, e).reshape(-1, 3).astype(int)

def plate(P, z0, z1, mat='metal', bevel=0, holes=()):
    """flat shape cut from sheet: outline in x, y; from z0 to z1, edges broken by bevel"""
    q = Polygon(P, holes); q = q if q.is_valid else q.buffer(0)
    if q.geom_type != 'Polygon': q = max(q.geoms, key=lambda g: g.area)
    if q.exterior.is_ccw is False: q = Polygon(list(q.exterior.coords)[::-1], [list(h.coords) for h in q.interiors])
    M = Mesh(); Z = [(z1, 1)] if z1 > z0 else [(z0, 1)]; lo, hi = min(z0, z1), max(z0, z1)
    def lids(poly, z, up):
        ps = poly.geoms if poly.geom_type == 'MultiPolygon' else [poly]
        for g in ps:
            if g.is_empty: continue
            v, f = tri(A(g.exterior.coords)[:-1], [A(h.coords)[:-1] for h in g.interiors]); o = Mesh(np.c_[v, np.full(len(v), z)], f, mat); a = fnorm(o.V, o.F)[:, 2].sum(); o._fix((a < 0) == up); M.add(o)
    def wall(c, za, cb, zb):
        n = len(c); V = np.vstack([np.c_[c, np.full(n, za)], np.c_[cb, np.full(n, zb)]]); F = []
        for i in range(n): j = (i + 1) % n; F += [[i, j, n + j], [i, n + j, n + i]]
        return Mesh(V, F, mat)
    inner = q.buffer(-bevel, join_style=2) if bevel else q
    for ri, r in enumerate([q.exterior, *q.interiors]):
        c = A(r.coords)[:-1]; ln = Polygon(c).exterior.is_ccw; hole = ri > 0; c = c if ln != hole else c[::-1]
        if bevel:
            t = np.roll(c, -1, 0) - c; t /= np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]; nn = np.c_[-t[:, 1], t[:, 0]]; b = nn + np.roll(nn, 1, 0); b /= np.maximum(.35, (b * nn).sum(1))[:, None]; ci = c + b * bevel
            M.add(wall(c, lo + bevel, c, hi - bevel)); M.add(wall(c, hi - bevel, ci, hi)); M.add(wall(ci, lo, c, lo + bevel))
        else: M.add(wall(c, lo, c, hi))
        if bevel and not hole: inner = Polygon(ci).buffer(0)
    lids(inner if not len(holes) else q, hi, True); lids(inner if not len(holes) else q, lo, False); return M

def box(c, s, mat='black', bevel=.004):
    c, s = A(c, float), A(s, float) / 2; return plate([(-s[0], -s[1]), (s[0], -s[1]), (s[0], s[1]), (-s[0], s[1])], -s[2], s[2], mat, min(bevel, s.min() * .8)).move(c)

def ball(c, r, mat='metal', n=20):
    a = np.linspace(-np.pi / 2, np.pi / 2, n // 2 + 1); M = lathe(np.c_[np.maximum(1e-4, np.cos(a)), np.sin(a)], n, mat); return orient(M).scale(r if not np.isscalar(r) else (r, r, r)).move(c)

# ---------- cutting shapes into a surface, traced from a photo ----------
def psd(p, P):
    """signed distance to an outline, positive inside"""
    P = A(P, float); a, b = P, np.roll(P, -1, 0); d2 = np.full(len(p), 1e9); ins = np.zeros(len(p), bool)
    for i in range(len(P)):
        e = b[i] - a[i]; w = p - a[i]; t = np.clip((w @ e) / max(1e-12, e @ e), 0, 1); q = w - t[:, None] * e; d2 = np.minimum(d2, (q * q).sum(1)); c = ((a[i][1] <= p[:, 1]) & (b[i][1] > p[:, 1])) | ((b[i][1] <= p[:, 1]) & (a[i][1] > p[:, 1]))
        if e[1]: x = a[i][0] + (p[:, 1] - a[i][1]) / e[1] * e[0]; ins ^= c & (p[:, 0] < x)
    return np.sqrt(d2) * np.where(ins, 1, -1)

VIEW = {'side': ((0, 1), (0, 0, 1.)), 'front': ((2, 1), (-1., 0, 0)), 'rear': ((2, 1), (1., 0, 0)), 'top': ((0, 2), (0, 1., 0)), 'under': ((0, 2), (0, -1., 0))}

def split(M, f, on):
    """cut the triangles in `on` along f = 0. Returns the mask of the triangles on the positive side"""
    V, F, Mt = M.V, M.F, M.M; f = np.where(np.abs(f) < 1e-5, 1e-5, f); s = f[F] > 0; k = s.sum(1); mix = on & (k > 0) & (k < 3); inside = on & (k == 3)
    if not mix.any(): return inside
    keep = ~mix; idx = np.where(mix)[0]; nv = [V]; ed = {}; cnt = len(V); newV = []; nf, nm, ni = [], [], []
    def cutp(i, j):
        nonlocal cnt
        key = (i, j) if i < j else (j, i)
        if key not in ed: t = f[key[0]] / (f[key[0]] - f[key[1]]); newV.append(V[key[0]] * (1 - t) + V[key[1]] * t); ed[key] = cnt; cnt += 1
        return ed[key]
    for q in idx:
        a, b, c = F[q]; sa, sb, sc = s[q]; one = k[q] == 1
        if sb == one and sa != one and sc != one: a, b, c = b, c, a
        elif sc == one and sa != one and sb != one: a, b, c = c, a, b
        p, r = cutp(a, b), cutp(a, c); nf += [[a, p, r], [p, b, c], [p, c, r]]; nm += [Mt[q]] * 3; ni += [one, not one, not one]
    M.V = np.vstack([V, A(newV)]); M.F = np.vstack([F[keep], A(nf)]); M.M = np.concatenate([Mt[keep], np.array(nm, dtype=object)]); return np.concatenate([inside[keep], A(ni, bool)])

def stamp(M, view, P, mat=None, depth=0, r=0, wall=None, where=None, bevel=0, drop=False, smoothed=False, lim=.12, along=None, dome=0):
    """trace an outline on the surface as seen in one view and give what is inside another material; depth pushes it in (or out, if negative) with a wall round it"""
    ax, d = VIEW[view]; d = A(d); P = curve(A(P, float), .02, closed=True) if smoothed else rounded(P, r); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1); on = n @ d > lim
    if where is not None: on &= where(c)
    f = psd(M.V[:, list(ax)], P); ins = split(M, f, on)
    if drop: M.F = M.F[~ins]; M.M = M.M[~ins]; return M
    if mat is not None: M.M[ins] = mat
    if depth:
        V, F = M.V, M.F; I = F[ins]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]
        ids = np.unique(I); mp = -np.ones(len(V), int); mp[ids] = np.arange(len(ids)) + len(V); g = psd(V[ids][:, list(ax)], P); w = np.ones(len(ids)) if not bevel else np.clip(g / bevel, 0, 1); push = -(A(along, float) if along is not None else d) * depth
        NV = V[ids] + push * w[:, None]
        if dome: NV = NV + d * dome * np.clip(g / max(1e-6, g.max()), 0, 1)[:, None] ** .5
        M.V = np.vstack([V, NV]); F = F.copy(); F[ins] = mp[I]; M.F = F
        if not bevel: a, b = rim[:, 0], rim[:, 1]; W = np.vstack([np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)]); M.F = np.vstack([M.F, W]); M.M = np.concatenate([M.M, np.array([wall or (mat if mat else 'paint')] * len(W), dtype=object)])
    return M

def bump(M, view, P, h, w=.03, where=None, lim=.05, edge=0):
    """raise (or sink) an area softly: full height once w inside the outline; along the surface's own normal"""
    ax, d = VIEW[view]; f = psd(M.V[:, list(ax)], rounded(P, edge)); N = vnorm(M.V, M.F); on = N @ A(d) > lim
    if where is not None: on &= where(M.V)
    t = np.clip(f / w, 0, 1); M.V = M.V + N * (h * t * t * (3 - 2 * t) * on)[:, None]; return M

def crest(M, view, P, h, up=.02, down=.10, lim=.05, where=None):
    """a body line: the surface rises towards a traced line and breaks sharply on one side. up/down = how far it reaches above and below the line"""
    ax, d = VIEW[view]; L = curve(P, .02); p = M.V[:, list(ax)]; N = vnorm(M.V, M.F); on = N @ A(d) > lim
    if where is not None: on &= where(M.V)
    a, b = L[:-1], L[1:]; best = np.full(len(p), 1e9); sg = np.zeros(len(p)); en = np.zeros(len(p))
    for i in range(len(a)):
        e = b[i] - a[i]; w = p - a[i]; t = (w @ e) / (e @ e); tc = np.clip(t, 0, 1); q = w - tc[:, None] * e; dd = np.sqrt((q * q).sum(1)); u = dd < best; best[u] = dd[u]; sg[u] = (e[0] * w[u, 1] - e[1] * w[u, 0]); en[u] = (i + tc[u]) / len(a)
    s = np.where(sg * np.sign(L[-1][0] - L[0][0]) > 0, up, down); k = np.clip(1 - best / s, 0, 1); M.V = M.V + N * (h * k ** 1.5 * np.clip(np.minimum(en, 1 - en) * 7, 0, 1) * on)[:, None]; return M

class Rays:
    def __init__(s, M): import trimesh; s.t = trimesh.Trimesh(M.V, M.F, process=False)
    def hit(s, O, D):
        l, r, f = s.t.ray.intersects_location(O, D, multiple_hits=False); P = np.full((len(O), 3), np.nan); N = np.full((len(O), 3), np.nan); P[r] = l; N[r] = s.t.face_normals[f]; return P, N

def cast(M, view, P2, far=6):
    ax, d = VIEW[view]; O = np.zeros((len(P2), 3)); O[:, ax[0]] = P2[:, 0]; O[:, ax[1]] = P2[:, 1]; k = [i for i in range(3) if i not in ax][0]; O[:, k] = d[k] * far + (0 if k else 2); return Rays(M).hit(O, np.repeat(-A(d)[None], len(P2), 0))

def line(M, view, P, w=.005, mat='gap', lift=.0012, crease=(), step=.035, smoothed=True, closed=False):
    """a thin strip laid on the surface along a traced line: panel gaps, trims, seals"""
    Q = curve(P, step, crease, closed) if smoothed else np.vstack([np.vstack([np.linspace(a, b, max(2, int(np.hypot(*(A(b) - A(a))) / step) + 1))[:-1] for a, b in zip(P, P[1:])]), A(P[-1:])]); H, N = cast(M, view, Q); g = ~np.isnan(H[:, 0]); out = Mesh(); i = 0
    if closed: Q = np.vstack([Q, Q[:1]]); H = np.vstack([H, H[:1]]); N = np.vstack([N, N[:1]]); g = np.append(g, g[0])
    while i < len(g):
        if not g[i]: i += 1; continue
        j = i
        while j + 1 < len(g) and g[j + 1] and np.linalg.norm(H[j + 1] - H[j]) < step * 5: j += 1
        if j > i:
            h, n = H[i:j + 1], N[i:j + 1]; T = np.gradient(h, axis=0); X = np.cross(T, n); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; S = np.stack([h - X * w / 2 + n * lift, h + X * w / 2 + n * lift], 0); m = grid(S, mat); a = (fnorm(m.V, m.F) * np.repeat(n[:-1], 1, 0)[np.r_[np.arange(j - i), np.arange(j - i)]]).sum() if len(m.F) == 2 * (j - i) else 1
            m._fix(a < 0); out.add(m)
        i = j + 1
    return out

# ---------- finishing: shading normals, soft shadow, saving ----------
def finish(M, angle=34, weld=2e-4):
    """split the shading at sharp edges only"""
    g = np.linalg.norm(fnorm(M.V, M.F), axis=1) > 1e-11; F, Mt = M.F[g], M.M[g]; q = np.round(M.V / weld).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); inv = inv.ravel(); W = inv[F]; n = fnorm(M.V, F); u = n / np.linalg.norm(n, axis=1)[:, None]
    nf = len(F); cv = W.ravel(); cf = np.repeat(np.arange(nf), 3); o = np.argsort(cv, kind='stable'); sv = cv[o]; st = np.flatnonzero(np.r_[True, sv[1:] != sv[:-1]]); ln = np.diff(np.r_[st, len(sv)]); grp = np.repeat(np.arange(len(st)), ln); N = np.zeros((nf * 3, 3)); c = np.cos(np.radians(angle))
    for k in range(int(min(ln.max(), 40))):
        t = st[grp] + (np.arange(len(sv)) - st[grp] + k) % ln[grp]; ok = k < ln[grp]; a, b = cf[o], cf[o[t]]; m = ok & ((u[a] * u[b]).sum(1) > c); N[o[m]] += n[b[m]]
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; P = M.V[F.ravel()]; mats = sorted(set(Mt)); mi = {m: i for i, m in enumerate(mats)}; mm = np.repeat([mi[m] for m in Mt], 3)
    key = np.c_[np.round(P / 1e-4), np.round(N * 60), mm].astype(np.int64); _, first, inv2 = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], N[first], mm[first], inv2.ravel().reshape(-1, 3), mats

CLEAR = ['glass', 'screen']          # light and eyes pass through these
def _opaque(M):
    k = ~np.isin(M.M.astype(str), CLEAR); return Mesh(M.V, M.F[k]) if not k.all() else M

def shade(P, N, occ, rays=48, reach=1.6, floor=True):
    """how much open sky each point sees, with the whole vehicle and the road in the way"""
    from embreex import rtcore_scene; import trimesh
    occ = _opaque(occ); V, F = occ.V, occ.F
    if floor: g = Mesh([[-9, 0, -9], [15, 0, -9], [15, 0, 9], [-9, 0, 9]], [[0, 2, 1], [0, 3, 2]]); 
    T = trimesh.Trimesh(V, F, process=False); r = np.random.default_rng(3); i = np.arange(rays) + .5; ph = i * 2.399963; z = np.sqrt(1 - i / rays); s = np.sqrt(i / rays); D0 = np.c_[s * np.cos(ph), s * np.sin(ph), z]
    a = np.where(np.abs(N[:, :1]) > .8, [[0, 1., 0]], [[1., 0, 0]]); X = np.cross(a, N); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; Y = np.cross(N, X); out = np.zeros(len(P)); O = P + N * .003
    for d in D0:
        D = d[0] * X + d[1] * Y + d[2] * N; h = T.ray.intersects_any(O, D)
        t = np.where(D[:, 1] < -1e-3, O[:, 1] / np.maximum(1e-3, -D[:, 1]), 9); lit = np.where(h, 0, np.where(D[:, 1] < 0, .35 * np.clip(t / .9, .12, 1), 1)); out += lit
    return np.clip(out / rays, 0, 1)

def prune(M, rays=90):
    """as in the kit, but a face stays when any part of it can be seen, not only its middle"""
    import trimesh
    O = _opaque(M); T = trimesh.Trimesh(O.V, O.F, process=False); t = M.V[M.F]; c = t.mean(1); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = np.isin(M.M.astype(str), CLEAR); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; s = np.sqrt(1 - y * y); far = np.linalg.norm(t - c[:, None], axis=2).max(1) > .004
    for k in range(4):
        p = c if k == 0 else c * .14 + t[:, k - 1] * .86
        for d in np.c_[s * np.cos(ph), y, s * np.sin(ph)]:
            q = ~see & (n @ d > .02) & (far | (k == 0))
            if q.any(): h = T.ray.intersects_any(p[q] + n[q] * .0008, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    M.F = M.F[see]; M.M = M.M[see]; return M

def _octa(n, a):
    """direction in 2 x 12 bits (8-bit normals showed as rings on calm panels) and the shadow in 8"""
    n = n / np.maximum(1e-12, np.abs(n).sum(1))[:, None]; x, y, z = n.T; w = z < 0; u = np.where(w, (1 - abs(y)) * np.where(x < 0, -1, 1), x); v = np.where(w, (1 - abs(x)) * np.where(y < 0, -1, 1), y)
    u, v = (np.clip(np.round((q * .5 + .5) * 4095), 0, 4095).astype(np.int64) for q in (u, v)); return np.array([u >> 4, v >> 4, (u & 15) << 4 | v & 15, np.round(a * 127)]).astype(np.uint8).tobytes()

def pack(parts, meta, path):
    """parts = {name: (P, N, mat, F, mats, ao)}; positions in 16 bits, normals and shadow in 8"""
    head, blob = {'meta': meta, 'nf': 2, 'parts': []}, b''
    for name, (P, N, mt, F, mats, ao) in parts.items():
        for k, m in enumerate(mats):
            f = F[mt[F[:, 0]] == k]
            if not len(f): continue
            ids, inv = np.unique(f, return_inverse=True); p, n, a = P[ids], N[ids], ao[ids]; f = inv.reshape(-1, 3); lo, hi = p.min(0), p.max(0); sc = np.maximum(hi - lo, 1e-6) / 65535
            o = _order(f, len(ids)); inv = np.empty_like(o); inv[o] = np.arange(len(o)); p, n, a = p[o], n[o], a[o]; f = inv[f]; f = f[np.argsort(f.min(1), kind='stable')]
            q = np.round((p - lo) / sc).astype(np.uint16); b = q.T.tobytes(); nb = _octa(n, a); big = len(ids) > 65535; ib = np.diff(f.ravel().astype(np.int64), prepend=0).astype(np.int32 if big else np.int16).tobytes()
            head['parts'].append({'n': name, 'm': m, 'v': len(ids), 'f': len(f), 'lo': [round(float(x), 5) for x in lo], 'sc': [float('%.6g' % x) for x in sc], 'big': int(big)}); blob += b + nb + ib
    h = json.dumps(head, separators=(',', ':'), ensure_ascii=False).encode(); raw = struct.pack('<I', len(h)) + h + blob; z = gzip.compress(raw, 9); open(path, 'wb').write(z); return len(z), sum(p['v'] for p in head['parts']), sum(p['f'] for p in head['parts'])

def _order(f, n):
    u, i = np.unique(f.ravel(), return_index=True); o = np.argsort(i); r = u[o]; m = np.setdiff1d(np.arange(n), r); return np.concatenate([r, m])
