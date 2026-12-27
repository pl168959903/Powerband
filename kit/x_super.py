# Helpers of the "super" batch: photo cameras, exact cuts, crisp body lines, smooth reflections.
from carlib import *
import carlib as _cl, os as _os
from scipy.spatial import cKDTree

class Mt(str):
    """a material name that remembers which smooth patch the face was cut from"""
    def __new__(c, v, tag=''): o = str.__new__(c, v); o.tag = tag; return o
def tagof(m): return getattr(m, 'tag', '')

# ---------- cameras worked out from photos ----------
class Cam:
    """p = position 3, yaw, pitch, roll, log f, offset 2, width, height (from ba.py)"""
    def __init__(s, p):
        s.p = A(p, float); s.W, s.H = s.p[9], s.p[10]; ya, pi, ro = s.p[3:6]; s.f = np.exp(s.p[6]); s.c = s.p[:3]; fw = np.array([np.cos(pi) * np.cos(ya), np.sin(pi), np.cos(pi) * np.sin(ya)]); r = np.cross(fw, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, fw); s.r = np.cos(ro) * r + np.sin(ro) * u; s.u = -np.sin(ro) * r + np.cos(ro) * u; s.fw = fw; s.cx, s.cy = s.W / 2 + s.p[7], s.H / 2 + s.p[8]
    def uv(s, P): d = (np.atleast_2d(P) - s.c) * [-1, 1, 1]; z = d @ s.fw; return np.c_[s.cx + s.f * (d @ s.r) / z, s.cy - s.f * (d @ s.u) / z]
    def dirs(s, uv): uv = np.atleast_2d(A(uv, float)); d = s.fw + np.outer((uv[:, 0] - s.cx) / s.f, s.r) - np.outer((uv[:, 1] - s.cy) / s.f, s.u); return d / np.linalg.norm(d, axis=1)[:, None] * [-1, 1, 1]
    def at(s, uv, **k):
        """points where the lines of sight meet x=, y= or z= (one plane)"""
        d = s.dirs(uv); i = 'xyz'.index(next(iter(k))); v = next(iter(k.values())); t = (v - s.c[i]) / d[:, i]; return s.c + d * t[:, None]
CAMS = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'x_super_cams.json')
def cams(id): d = json.load(open(CAMS)) if _os.path.exists(CAMS) else {}; return {k: Cam(v) for k, v in d.get(id, {}).items()}

def flat(V, view): return V[:, list(VIEW[view][0])] if isinstance(view, str) else view.uv(V)
def facing(n, c, view):
    if isinstance(view, str): return n @ A(VIEW[view][1])
    d = view.c - c; return (n * d).sum(1) / np.linalg.norm(d, axis=1)
def hits(M, view, Q): Q = A(Q, float); return cast(M, view, Q) if isinstance(view, str) else Rays(M).hit(np.repeat(view.c[None], len(Q), 0), view.dirs(Q))
def on(M, view, Q): return hits(M, view, Q)[0]
def nrm(M): n = fnorm(M.V, M.F); return n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
def setm(M, q, mat):
    for i in np.where(q)[0]: M.M[i] = Mt(mat, tagof(M.M[i]))

# ---------- surface with crisp lines ----------
FIELD = {}
def skin(R, crease={}, cols={}, step=.034, sup=.005, fair=.6, mat='paint', tag='b', sym=True, stepu=None, shape=None, mid=0):
    """like kit.net, but a crease may change along its length (list of strengths, one per column) and gets thin rows beside it, so that it stays crisp in the reflections; `shape(M)` = bumps, before the shading is stored"""
    R = A(R, float); nr, nc = R.shape[:2]; stepu = stepu or step; cr = {k: (np.full(nc, float(w)) if np.isscalar(w) else A(w, float)) for k, w in dict(crease).items()}; cc = {k: (np.full(nr, float(w)) if np.isscalar(w) else A(w, float)) for k, w in dict(cols).items()}
    d = np.linalg.norm(np.diff(R, axis=1), axis=2).mean(0); t = np.concatenate([[0], np.cumsum(np.maximum(d, .004) ** .9)]); T = t[-1]; m1 = np.array([1, 1, -1.])
    def ring(P, ks):
        tt = t; ks = list(ks)
        if sym: P = np.vstack([P[2:0:-1] * m1, P, P[-2:-4:-1] * m1]); tt = np.concatenate([-t[2:0:-1], t, 2 * T - t[-2:-4:-1]]); ks = [k + 2 for k in ks]
        return spline(tt, P, ks)
    u = np.linspace(0, T, 1500); sm = [ring(R[r], []) for r in range(nr)]; sh = [ring(R[r], cc) for r in range(nr)] if cc else sm
    ln = np.array([np.linalg.norm(np.diff(f(u), axis=0), axis=1) for f in sm]).max(0); s = np.concatenate([[0], np.cumsum(ln)]); n = int(s[-1] / stepu) + 1; us = np.interp(np.linspace(0, s[-1], n), s, u); extra = []
    for k in cc:
        q = np.interp(t[k], u, s); extra += [t[k], np.interp(q - sup, s, u), np.interp(q + sup, s, u)]; us = us[np.abs(np.interp(us, u, s) - q) > stepu * .4]
    us = np.unique(np.concatenate([us, extra])); G = np.stack([f(us) for f in sm])
    if cc:
        H = np.stack([f(us) for f in sh]); W = np.stack([np.interp(us, t, [cc[k][r] if k in cc else 0 for k in range(nc)]) for r in range(nr)]); G = G * (1 - W[..., None]) + H * W[..., None]
    h = np.linalg.norm(np.diff(G, axis=0), axis=2); hm = np.maximum(h.mean(1), .003); v = np.concatenate([[0], np.cumsum(hm ** .9)]); vs, mark = [], []
    for k in range(nr - 1):
        q = max(1, int(np.ceil(np.percentile(h[k], 88) / step))); a = np.linspace(0, 1, q + 1)[:-1]; e = min(.2, sup / hm[k]); b = list(a)
        if k in cr: b.append(e)
        if k + 1 in cr: b.append(1 - e)
        b = sorted(set(b)); vs += [v[k] + x * (v[k + 1] - v[k]) for x in b]; mark += [k if x == 0 else None for x in b]
    vs.append(v[-1]); mark.append(nr - 1); vs = A(vs); vx, Gx = v, G; mid = np.interp(us, t, np.broadcast_to(mid, nc)) if mid is not None else None
    if mid is not None: vx = np.concatenate([v, 2 * v[-1] - v[-2:-4:-1]]); Gx = np.concatenate([G, G[-2:-4:-1] * m1])     # the other half goes on beyond the centre line
    S = spline(vx, Gx.reshape(len(vx), -1))(vs).reshape(len(vs), len(us), 3)
    if mid is not None and mid.max() > 0: w = mid[None, :, None]; S = S * (1 - w) + spline(v, G.reshape(nr, -1))(vs).reshape(S.shape) * w
    if cr:
        S2 = spline(v, G.reshape(nr, -1), list(cr))(vs).reshape(S.shape); C = np.stack([np.interp(us, t, cr[k]) if k in cr else np.zeros(len(us)) for k in range(nr)]); w = np.stack([np.interp(vs, v, C[:, j]) for j in range(len(us))], 1)[..., None]; S = S * (1 - w) + S2 * w
    kr = [i for i, k in enumerate(mark) if k is not None and k in cr]; kc = [int(np.argmin(abs(us - t[c]))) for c in cc]
    if fair: S = _fair(S, vs, us, fair, kr, kc)
    M = grid(S, mat); c = M.V[M.F].mean(1); o = c - [0, np.percentile(S[..., 1], 45), 0]; o[:, 0] = c[:, 0] - np.clip(c[:, 0], S[..., 0].min() + .5, S[..., 0].max() - .5); M._fix((fnorm(M.V, M.F) * o).sum() < 0)
    if shape: shape(M)
    _store(M, M.V.reshape(S.shape), sorted(set([0, len(vs) - 1, *kr])), sorted(set([0, len(us) - 1, *kc])), tag, mid); return M

def _fair(S, vs, us, k, kr, kc):
    """smooth along the rows and across them, between the crisp lines, by real distance"""
    def go(S, x, keep, k):
        o = S.copy(); ks = sorted(set([0, len(x) - 1, *keep]))
        for a, b in zip(ks, ks[1:]):
            if b - a < 4: continue
            q = S[a:b + 1]; xx = x[a:b + 1]; D = xx[:, None] - xx[None]; sg = k * np.median(np.diff(xx)) * 1.3; W = np.exp(-.5 * (D / sg) ** 2) * np.gradient(xx)[None]; W /= W.sum(1)[:, None]; Q = np.tensordot(W, q, (1, 0)); m = np.minimum(xx - xx[0], xx[-1] - xx); w = np.clip(m / (3 * sg), 0, 1).reshape((-1,) + (1,) * (S.ndim - 1)); o[a:b + 1] = q * (1 - w) + Q * w
        return o
    S = go(S, vs, kr, k); return go(S.swapaxes(0, 1), us, kc, k * 1.3).swapaxes(0, 1)

def _store(M, S, kr, kc, tag, mid=None):
    """remember the smooth normals of every patch between crisp lines"""
    n, m = S.shape[:2]; bid = np.zeros((n - 1, m - 1), int); b = 0; flip = 1
    g = grid(S); w = fnorm(g.V, g.F); g2 = fnorm(M.V, M.F); flip = 1 if (g2.sum(0) @ w.sum(0)) > 0 and np.sign((w[:50] * g2[:50]).sum()) > 0 else -1
    for a, a2 in zip(kr, kr[1:]):
        for c, c2 in zip(kc, kc[1:]):
            B = S[a:a2 + 1, c:c2 + 1]; g = grid(B); N = flip * vnorm(g.V, g.F).reshape(B.shape); key = f'{tag}{b}'; bid[a:a2, c:c2] = b; b += 1; P2, N2 = [], []
            if mid is not None and a2 == n - 1: N[-1, :, 2] *= np.clip(mid[c:c2 + 1] * 3, 0, 1)
            if c == 0 and abs(S[:, 0, 2]).max() < 1e-6: N[:, 0, 2] = 0
            if c2 == m - 1 and abs(S[:, -1, 2]).max() < 1e-6: N[:, -1, 2] = 0
            for x in (0, .25, .5, .75):
                for y in (0, .25, .5, .75): f = lambda Z: (1 - x) * (1 - y) * Z[:-1, :-1] + x * (1 - y) * Z[1:, :-1] + (1 - x) * y * Z[:-1, 1:] + x * y * Z[1:, 1:]; P2.append(f(B).reshape(-1, 3)); N2.append(f(N).reshape(-1, 3))
            P2 += [B[-1], B[:, -1]]; N2 += [N[-1], N[:, -1]]; P2, N2 = np.vstack(P2), np.vstack(N2); N2 /= np.maximum(1e-9, np.linalg.norm(N2, axis=1))[:, None]; FIELD[key] = [P2, N2, None]
    lo = M.F.min(1); r, q = np.minimum(lo // m, n - 2), np.minimum(lo % m, m - 2); bb = bid[r, q]; M.M = np.array([Mt(str(x), f'{tag}{k}') for x, k in zip(M.M, bb)] + [None], dtype=object)[:-1]

# ---------- exact cuts ----------
def _split_line(M, p, a, b, on_, eps):
    """cut the triangles that touch the segment a-b along its line (and their neighbours at the shared points)"""
    e = b - a; L = np.hypot(*e)
    if L < 1e-9: return p, on_
    e = e / L; nn = np.array([-e[1], e[0]]); s = (p - a) @ nn; tt = (p - a) @ e; s = np.where(np.abs(s) < eps, 0, s); F = M.F; sf, tf = s[F], tt[F]; cr = on_ & (sf.min(1) < 0) & (sf.max(1) > 0)
    if not cr.any(): return p, on_
    I = np.where(cr)[0]; sI, tI = sf[I], tf[I]; lo = np.full(len(I), 1e9); hi = np.full(len(I), -1e9)
    for i, j in ((0, 1), (1, 2), (2, 0)):
        q = sI[:, i] * sI[:, j] < 0; t = np.where(q, tI[:, i] + (tI[:, j] - tI[:, i]) * sI[:, i] / np.where(q, sI[:, i] - sI[:, j], 1), np.nan); lo = np.fmin(lo, t); hi = np.fmax(hi, t)
    for i in range(3): q = sI[:, i] == 0; lo = np.where(q, np.minimum(lo, tI[:, i]), lo); hi = np.where(q, np.maximum(hi, tI[:, i]), hi)
    I = I[(hi > eps) & (lo < L - eps)]
    if not len(I): return p, on_
    E = np.vstack([F[I][:, [0, 1]], F[I][:, [1, 2]], F[I][:, [2, 0]]]); E = np.sort(E[s[E[:, 0]] * s[E[:, 1]] < 0], 1); E = np.unique(E, axis=0); nv = len(M.V); key = E[:, 0].astype(np.int64) * (nv + 1) + E[:, 1]; k = s[E[:, 0]] / (s[E[:, 0]] - s[E[:, 1]]); V2 = M.V[E[:, 0]] * (1 - k)[:, None] + M.V[E[:, 1]] * k[:, None]; p2 = p[E[:, 0]] * (1 - k)[:, None] + p[E[:, 1]] * k[:, None]; p2 = p2 - np.outer((p2 - a) @ nn, nn)
    ide = np.zeros((len(F), 3), int) - 1
    for j, (x, y) in enumerate(((0, 1), (1, 2), (2, 0))): kk = np.minimum(F[:, x], F[:, y]).astype(np.int64) * (nv + 1) + np.maximum(F[:, x], F[:, y]); q = np.minimum(np.searchsorted(key, kk), len(key) - 1); h = key[q] == kk; ide[h, j] = q[h] + nv
    c = (ide >= 0).sum(1); keep = c == 0; NF, NM, NO = [F[keep]], [M.M[keep]], [on_[keep]]
    for j in range(3):
        a_, b_, c_ = j, (j + 1) % 3, (j + 2) % 3; q = (c == 1) & (ide[:, j] >= 0); f = F[q]; m = ide[q, j]; NF += [np.c_[f[:, a_], m, f[:, c_]], np.c_[m, f[:, b_], f[:, c_]]]; NM += [M.M[q]] * 2; NO += [on_[q]] * 2
        q = (c == 2) & (ide[:, j] < 0); f = F[q]; m1, m2 = ide[q, b_], ide[q, c_]; NF += [np.c_[f[:, c_], m2, m1], np.c_[f[:, a_], f[:, b_], m1], np.c_[f[:, a_], m1, m2]]; NM += [M.M[q]] * 3; NO += [on_[q]] * 3
    M.V = np.vstack([M.V, V2]); M.F = np.vstack(NF).astype(int); M.M = np.concatenate(NM); return np.vstack([p, p2]), np.concatenate(NO)

def shape2(P, r=0, res=5, grow=0):
    q = Polygon(P); q = q if q.is_valid else q.buffer(0)
    if grow: q = q.buffer(grow, join_style=2, mitre_limit=2.5)
    if r: q = q.buffer(-r, join_style=2).buffer(2 * r, res).buffer(-r, res)
    if q.geom_type != 'Polygon': q = max(q.geoms, key=lambda g: g.area)
    P = A(q.exterior.coords)[:-1]; k = np.linalg.norm(P - np.roll(P, -1, 0), axis=1) > 1e-6; return P[k]

def cut(M, view, P, mat=None, depth=0, r=0, wall=None, where=None, lim=.05, along=None, drop=False, sm=0, grow=0, dome=0, taper=0, only=None, cover=None):
    """trace an outline with exact edges and corners. view = 'side'.. or a Cam (outline in photo pixels); depth pushes in; only = materials it may touch; taper = shrink of the floor; cover = material of a lid left at the surface (collected in M.cov, add it last); sm = smooth curve through the points, with this step"""
    if isinstance(view, str) and view != 'side': P = [((q[0], -.08 if q[1] == -.01 else q[1]) if view in ('top', 'under') else (-.08 if q[0] == -.01 else q[0], q[1])) for q in P]  # keeps rounded corners off the centre line
    if mat == 'glass': M.panes = getattr(M, 'panes', []) + [(view, P, r, where)]
    P = curve(A(P, float), sm, closed=True) if sm else A(P, float); P = shape2(P, r, grow=grow); n = nrm(M); c = M.V[M.F].mean(1); on_ = facing(n, c, view) > lim
    if where is not None: on_ &= where(c)
    if only is not None: only = (only,) if isinstance(only, str) else only; on_ &= np.array([m in only for m in M.M])
    p = flat(M.V, view); f = p[M.F]; on_ &= (f.min(1) < P.max(0)).all(1) & (f.max(1) > P.min(0)).all(1); eps = 2e-5 if isinstance(view, str) else 2e-5 * view.f / 7
    for i in range(len(P)): p, on_ = _split_line(M, p, P[i], P[(i + 1) % len(P)], on_, eps)
    ins = on_.copy(); I = np.where(on_)[0]
    if len(I): ins[I] = psd(p[M.F[I]].mean(1), P) > 0
    if not ins.any(): print('cut: nothing hit', mat, np.round(P.mean(0), 2)); return M
    if drop: M.F = M.F[~ins]; M.M = M.M[~ins]; return M
    if cover: K = M.F[ins].copy(); KM = M.M[ins].copy(); KM[:] = [Mt(cover, tagof(m)) for m in KM]
    if depth:
        V, F = M.V, M.F; I = F[ins]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; ids = np.unique(I); mp = -np.ones(len(V), int); mp[ids] = np.arange(len(ids)) + len(V)
        nn = fnorm(V, I).sum(0); nn /= np.linalg.norm(nn); d = A(along, float) if along is not None else (-A(VIEW[view][1]) if isinstance(view, str) else -nn); d = d / np.linalg.norm(d); NV = V[ids] + d * depth
        rim = rim[~(np.abs(V[rim][:, :, 2]) < 1e-4).all(1)]  # no wall on the centre line, the other half joins there
        if taper: cc = NV[np.isin(ids, np.unique(rim))].mean(0); NV = cc + (NV - cc) * (1 - taper)
        if dome: g = psd(p[ids], P); NV = NV - d * (dome * np.clip(g / max(1e-6, g.max()), 0, 1) ** .5)[:, None]
        M.V = np.vstack([V, NV]); F = F.copy(); F[ins] = mp[I]; a, b = rim[:, 0], rim[:, 1]; W = np.vstack([np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)]); wm = wall or mat or 'paint'
        if mat: M.M = M.M.copy(); setm(M, ins, mat)
        M.F = np.vstack([F, W]); M.M = np.concatenate([M.M, np.array([wm] * len(W), dtype=object)])
    elif mat: setm(M, ins, mat)
    if cover: k = Mesh(M.V, K); k.M = KM; M.cov = getattr(M, 'cov', []) + [k]
    return M

def lay(M, view, P, w=.005, mat='gap', lift=.0012, crease=(), step=.03, sm=True, closed=False, w1=None, thick=0):
    """thin strip on the surface along a line traced in a view or a photo. w1 = width at the end; thick = raised trim"""
    P = A(P, float); k = 1 if isinstance(view, str) else view.f / np.linalg.norm(view.c - [2.2, .6, 0])
    if sm and len(P) > 2: Q = curve(P, step * k, crease, closed)
    else: Q = np.vstack([np.vstack([np.linspace(a, b, max(2, int(np.hypot(*(b - a)) / step / k) + 1))[:-1] for a, b in zip(P, P[1:])]), P[-1:]])
    if closed: Q = np.vstack([Q, Q[:1]])
    H, N = hits(M, view, Q); g = ~np.isnan(H[:, 0]); out = Mesh(); i = 0; w_ = np.where(g)[0]
    for a_, b_ in zip(w_, w_[1:]):      # a ray through an edge can miss: bridge the pinhole
        if 1 < b_ - a_ <= 4 and np.linalg.norm(H[b_] - H[a_]) < .10: t_ = (np.arange(a_ + 1, b_) - a_)[:, None] / (b_ - a_); H[a_ + 1:b_] = H[a_] * (1 - t_) + H[b_] * t_; N[a_ + 1:b_] = N[a_]; g[a_ + 1:b_] = True
    while i < len(g):
        if not g[i]: i += 1; continue
        j = i
        while j + 1 < len(g) and g[j + 1] and np.linalg.norm(H[j + 1] - H[j]) < max(step * 4, .12): j += 1
        if j > i: out.add(ribbon(H[i:j + 1], N[i:j + 1], w if w1 is None else np.linspace(w, w1, j - i + 1), mat, lift, thick))
        i = j + 1
    return out

def ribbon(h, n, w, mat, lift=.001, thick=0):
    T = np.gradient(h, axis=0); X = np.cross(T, n); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; w = np.broadcast_to(w, len(h))[:, None]; a, b = h - X * w / 2 + n * lift, h + X * w / 2 + n * lift
    if thick: m = w * .22; S = np.stack([a - n * lift * 1.5, a + n * thick * .6, a + X * m + n * thick, b - X * m + n * thick, b + n * thick * .6, b - n * lift * 1.5])
    else: S = np.stack([a, b])
    M = grid(S, mat); M._fix((fnorm(M.V, M.F) @ n.mean(0)).sum() < 0); return M

# ---------- faceted solid parts ----------
def poly(faces, mat='paint', out=None, gap=.0002):
    """flat faces given by their corner points (each keeps its own flat shading). out = a point inside the part: faces look away from it"""
    M = Mesh()
    for f in faces:
        m = mat
        if isinstance(f, tuple) and isinstance(f[1], str): f, m = f
        P = A(f, float); c = P.mean(0); nn = lambda P: sum(np.cross(P[i] - c, P[(i + 1) % len(P)] - c) for i in range(len(P))); P = c + (P - c) * (1 - gap / max(.01, np.linalg.norm(P - c, axis=1).mean()))
        if out is not None and (c - A(out, float)) @ nn(P) < 0: P = P[::-1]
        if len(P) == 3: F = np.array([[0, 1, 2]])
        elif len(P) == 4: F = np.array([[0, 1, 2], [0, 2, 3]] if np.linalg.norm(P[0] - P[2]) < np.linalg.norm(P[1] - P[3]) else [[0, 1, 3], [1, 2, 3]])
        else:
            n = nn(P); k = int(np.argmax(np.abs(n))); v, F = tri(P[:, [i for i in range(3) if i != k]]); F = F if fnorm(P, F).sum(0) @ n > 0 else F[:, ::-1]
        M.add(Mesh(P, F, m))
    return M
def prism(P, d, mat='paint', side=None, back=True):
    """a flat 3D outline given thickness along the vector d; faceted"""
    P = A(P, float); d = A(d, float); Q = P + d; c = (P.mean(0) + Q.mean(0)) / 2; n = len(P); f = [(list(P), mat)] + ([(list(Q), side or mat)] if back else []) + [([P[i], P[(i + 1) % n], Q[(i + 1) % n], Q[i]], side or mat) for i in range(n)]; return poly(f, mat, c)
def bar(P, w, h, mat='paint', up=(0, 1, 0), closed=False, bevel=.25):
    """bar with a rectangular, bevelled section along a 3D line of straight pieces; w across, h along `up`"""
    P = A(P, float); up = A(up, float); S = []; n = len(P); wv = np.broadcast_to(w, n); hv = np.broadcast_to(h, n); q = bevel
    for i in range(n):
        a = P[i] - P[i - 1] if i or closed else P[1] - P[0]; b = P[(i + 1) % n] - P[i] if i < n - 1 or closed else P[-1] - P[-2]; a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); t = a + b; t /= max(1e-9, np.linalg.norm(t)); x = np.cross(t, up); x /= max(1e-9, np.linalg.norm(x)); u = np.cross(x, t); k = 1 / max(.45, t @ b); S.append([P[i] + x * wv[i] / 2 * sx * k + u * hv[i] / 2 * sy for sx, sy in ((-1, -1 + q), (-1, 1 - q), (-1 + q, 1), (1 - q, 1), (1, 1 - q), (1, -1 + q), (1 - q, -1), (-1 + q, -1))])
    S = np.array(S); W = np.concatenate([S, S[:, :1]], 1); W = np.concatenate([W, W[:1]], 0) if closed else W; M = Mesh()
    for i in range(len(W) - 1): c = (W[i, :-1].mean(0) + W[i + 1, :-1].mean(0)) / 2; g = grid(W[i:i + 2], mat); g._fix((fnorm(g.V, g.F) * (g.V[g.F].mean(1) - c)).sum() < 0); M.add(g)
    if not closed:
        for e, o in ((0, -1), (-1, -2)): s = S[e]; g = Mesh(np.vstack([s, s.mean(0)]), [[i, (i + 1) % 8, 8] for i in range(8)], mat); g._fix(fnorm(g.V, g.F).sum(0) @ (P[0] - P[1] if e == 0 else P[-1] - P[-2]) < 0); M.add(g)
    return M
def slab(S, mat='gloss', t=.012, back=None):
    """sheet with thickness through a grid of points S[row][col]; the face looks along the normal of the grid"""
    S = A(S, float); g = grid(S, mat); n = vnorm(g.V, g.F).reshape(S.shape); B = S - n * t; M = grid(S, mat); M.add(grid(B, back or mat, True)); c = None
    for a, b, f in ((S[0], B[0], 0), (S[-1], B[-1], 1), (S[:, 0], B[:, 0], 1), (S[:, -1], B[:, -1], 0)): M.add(grid(np.stack([a, b]), back or mat, bool(f)))
    return M

# ---------- car with smooth normals ----------
def _finish(M, angle=34, weld=2e-4):
    g = np.linalg.norm(fnorm(M.V, M.F), axis=1) > 1e-11; F, Mt_ = M.F[g], M.M[g]; tag = np.array([tagof(m) for m in Mt_]); mat = np.array([str(m) for m in Mt_])
    q = np.round(M.V / weld).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); W = inv.ravel()[F]; n = fnorm(M.V, F); u = n / np.linalg.norm(n, axis=1)[:, None]; nf = len(F); cv = W.ravel(); cf = np.repeat(np.arange(nf), 3); od = np.argsort(cv, kind='stable'); sv = cv[od]; st = np.flatnonzero(np.r_[True, sv[1:] != sv[:-1]]); ln = np.diff(np.r_[st, len(sv)]); grp = np.repeat(np.arange(len(st)), ln); N = np.zeros((nf * 3, 3)); c = np.cos(np.radians(angle))
    for k in range(int(min(ln.max(), 60))): t = st[grp] + (np.arange(len(sv)) - st[grp] + k) % ln[grp]; ok = k < ln[grp]; a, b = cf[od], cf[od[t]]; m = ok & ((u[a] * u[b]).sum(1) > c); N[od[m]] += n[b[m]]
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; P = M.V[F.ravel()]; ct = np.repeat(tag, 3); nfc = np.repeat(u, 3, 0)
    for t in set(tag) - {''}:
        if t not in FIELD: continue
        i = np.where(ct == t)[0]; f = FIELD[t]; f[2] = f[2] or cKDTree(f[0]); d, j = f[2].query(P[i], k=4); w = 1 / (d + 1e-4) ** 2; Q = (f[1][j] * w[..., None]).sum(1); Q /= np.maximum(1e-9, np.linalg.norm(Q, axis=1))[:, None]; ok = (d[:, 0] < .02) & ((Q * nfc[i]).sum(1) > .72); N[i[ok]] = Q[ok]
    mats = sorted(set(mat)); mi = {m: i for i, m in enumerate(mats)}; mm = np.repeat([mi[m] for m in mat], 3); key = np.c_[np.round(P / 1e-4), np.round(N * 60), mm].astype(np.int64); _, first, inv2 = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], N[first], mm[first], inv2.ravel().reshape(-1, 3), mats

def _prune(M, *a, **k):
    """drop hidden faces, but keep the neighbours of everything that is seen (no holes in deep corners)"""
    n = len(M.F); q = Mesh(M.V, M.F); q.M = np.array([Mt(str(m), i) for i, m in enumerate(M.M)] + [None], dtype=object)[:-1]; _PR(q, *a, **k); see = np.zeros(n, bool); see[[m.tag for m in q.M]] = True
    _, inv = np.unique(np.round(M.V / 2e-4).astype(np.int64), axis=0, return_inverse=True); W = inv.ravel()[M.F]
    for _ in range(3): v = np.zeros(W.max() + 1, bool); v[W[see].ravel()] = True; see = see | v[W].any(1)
    M.F = M.F[see]; M.M = M.M[see]; return M
_PR = _cl.prune
class SCar(Car):
    def save(s, path, rays=40):
        desliver(s.half); old = _cl.finish, _cl.prune, _cl.pack; _cl.finish = _finish; _cl.prune = _prune; W = getattr(s, 'wing', None); xm = s.fa + s.wb / 2
        def pk(parts, m, path):     # the moving wing: right half only, in body coordinates; meta wing = [pivot x, y, degrees, lift, from m/s]
            occ = s.half.copy().add(s.half.mirror()).add(W).add(W.mirror()); P, N, mt, F, mats = _finish(W); ao = _cl.shade(P, N, occ, rays); parts['wing'] = (P * [-1, 1, 1] + [xm, 0, 0], N * [-1, 1, 1], mt, F[:, ::-1], mats, ao); m['wing'] = [round(xm - m['wing'][0], 4), *m['wing'][1:]]; return old[2](parts, m, path)
        if W is not None: _cl.pack = pk
        try: return Car.save(s, path, rays)
        finally: _cl.finish, _cl.prune, _cl.pack = old

def meet(ca, ua, cb, ub, mirror=False):
    """3D point from two sightings (same photo with mirror=True: the point and its twin on the other side); returns point and miss distance"""
    a, d = ca.c, ca.dirs(ua)[0]; b, e = cb.c.copy(), cb.dirs(ub)[0]
    if mirror: b = b * [1, 1, -1]; e = e * [1, 1, -1]
    n = d @ e; w = a - b; q = 1 - n * n; s = (n * (e @ w) - d @ w) / q; t = (e @ w - n * (d @ w)) / q; p, r = a + s * d, b + t * e; return (p + r) / 2, float(np.linalg.norm(p - r))

def _rim(M, ins):
    I = M.F[ins]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); return E[cn[inv.ravel()] == 1]
def arch(M, x, y, r, y0=.10, inner=.30, lip=.02, seg=72, matl='paint', P=None, slack=.02):
    """wheel arch with an exact edge, a painted return and a closed dark liner. P = outline (side view) if it is not a circle"""
    a = np.radians(np.linspace(-60, 240, seg)); C = np.c_[x + r * np.cos(a), y + r * np.sin(a)] if P is None else A(P, float); n = nrm(M); c = M.V[M.F].mean(1); on_ = (c[:, 2] > .45) & ((n[:, 2] > -.3) | (c[:, 1] < .35)) & (np.abs(c[:, 0] - x) < r + .3) & (M.M != 'inside'); p = M.V[:, :2]
    for i in range(len(C)): p, on_ = _split_line(M, p, C[i], C[(i + 1) % len(C)], on_, 2e-5)
    ins = on_.copy(); I = np.where(on_)[0]; ins[I] = psd(p[M.F[I]].mean(1), C) > 0; V = M.V; rim = _rim(M, ins); rim = rim[(V[rim][:, :, 1] > y0).all(1) & (np.abs(psd(V[rim].mean(1)[:, :2], C)) < .0015)]; M.F = M.F[~ins]; M.M = M.M[~ins]; out = Mesh(); i, j = rim[:, 0], rim[:, 1]; m = len(i); W = np.vstack([V[i], V[j]]); W1 = W - [0, 0, lip]; k = np.arange(m); ctr = np.array([x, y, 0])
    q = Mesh(np.vstack([W, W1]), np.vstack([np.stack([k, k + m, k + 2 * m], 1), np.stack([k + m, k + 3 * m, k + 2 * m], 1)]), matl); q._fix((fnorm(q.V, q.F) * (ctr - q.V[q.F].mean(1)) * [1, 1, 0]).sum() < 0); out.add(q)
    # liner: from the lip inwards, following the opening
    t = np.arctan2(W1[:, 1] - y, W1[:, 0] - x); t = np.where(t < -np.pi / 2, t + 2 * np.pi, t); o = np.argsort(t); t, zz, rr = t[o], W1[o, 2], np.hypot(W1[o, 0] - x, W1[o, 1] - y)[o]; tt = np.linspace(t[0], t[-1], 40); z1 = np.interp(tt, t, zz); r1 = np.interp(tt, t, np.hypot(W1[o, 0] - x, W1[o, 1] - y)); R0 = np.c_[x + r1 * np.cos(tt), y + r1 * np.sin(tt), z1]; R1 = np.c_[x + (r1 + slack) * np.cos(tt), y + (r1 + slack) * np.sin(tt), z1]; R2 = R1.copy(); R2[:, 2] = inner; g = grid(np.stack([R0, R1, R2]), 'well'); out.add(g); e = np.vstack([R2, [[x, max(.12, y - .18), inner]]]); out.add(Mesh(e, [[s, s + 1, len(R2)] for s in range(len(R2) - 1)], 'well')); M.add(out); return M

def ramp(M, view, P, a, b, h, d=(0, 0, 1.), mat='paint'):
    """tilt a facet: inside outline P the surface is lifted along d, from 0 at line a to h at line b (lines = two points each in the view)"""
    P = A(P, float); cut(M, view, P, mat); p = flat(M.V, view); c = p[M.F].mean(1); n = nrm(M); q = (psd(c, P) > 0) & (facing(n, M.V[M.F].mean(1), view) > .05); ids = np.unique(M.F[q]); seg = lambda L: psd2(p[ids], A(L, float)); da, db = seg(a), seg(b); M.V[ids] += np.outer(h * da / np.maximum(1e-9, da + db), A(d, float)); M.M[q] = np.array([Mt(mat)] * int(q.sum()) + [None], dtype=object)[:-1]; return M
def psd2(p, L):
    best = np.full(len(p), 1e9)
    for a, b in zip(L, L[1:]): e = b - a; t = np.clip((p - a) @ e / (e @ e), 0, 1); best = np.minimum(best, np.hypot(*(p - a - t[:, None] * e).T))
    return best

def disc_lamp(p, r, yaw=0, pitch=0, ring=(.62, .86), core='red', bezel='gloss', out=.010, lit='ledr', back=.05):
    """round tail lamp: bezel, dark red lens, a glowing ring. p = middle of the lens (faces +x), yaw = degrees turned towards +z"""
    m = lathe([(r, -back), (r, out * .4), (r * .97, out), (r * .91, out * .75), (r * .90, 0)], 40, bezel, 'x'); m.add(lathe([(r * .905, 0), (r * ring[1], out * .35)], 40, core, 'x')); m.add(lathe([(r * ring[1], out * .35), (r * (ring[0] * .5 + ring[1] * .5), out * .65), (r * ring[0], out * .35)], 40, lit, 'x')); m.add(lathe([(r * ring[0], out * .35), (r * .3, out * .55), (1e-4, out * .6)], 40, core, 'x'))
    q = nrm(m); w = m.V[m.F].mean(1); m._fix(((q[-40:, 0]).sum()) < 0); return m.rot('z', pitch).rot('y', yaw).move(p)
def wall_at(c, x, y0, y1, w, mat='black', lean=0):
    """bulkhead behind the seats, so that no body colour shows through the glass"""
    c.half.add(prism([(x, y0, 0), (x, y0, w), (x + lean, y1, w * .8), (x + lean, y1, 0)], (.02, 0, 0), mat))

def _dp(Q, tol):
    if len(Q) < 3: return Q
    a, b = Q[0], Q[-1]; e = b - a; L = np.linalg.norm(e); d = np.abs(e[0] * (Q[:, 1] - a[1]) - e[1] * (Q[:, 0] - a[0])) / L if L > 1e-9 else np.linalg.norm(Q - a, axis=1); k = int(d.argmax())
    return np.vstack([_dp(Q[:k + 1], tol)[:-1], _dp(Q[k:], tol)]) if d[k] > tol else A([a, b])
def sh(P, r=0, ang=42, tol=.0007, sharp=()):
    """smooth closed outline: bends below `ang` degrees become curves, sharper corners (or listed ones) stay corners, rounded by r"""
    from scipy.interpolate import CubicSpline
    P = A(P, float); n = len(P); a = P - np.roll(P, 1, 0); b = np.roll(P, -1, 0) - P; t = np.degrees(np.abs(np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)))); K = sorted(set(np.where(t > ang)[0]) | set(sharp))
    def seg(Q):
        if len(Q) < 3: return Q
        u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1) ** .7)]; return _dp(CubicSpline(u, Q, bc_type='natural')(np.linspace(0, u[-1], 40 * len(Q))), tol)
    if not K: K = [0]
    out = []
    for i, k in enumerate(K):
        m = (K[(i + 1) % len(K)] - k) % n or n; out.append(seg(P[[(k + j) % n for j in range(m + 1)]]))
    if not r: return np.vstack([s[:-1] for s in out])
    O = []
    for i, s in enumerate(out):
        p = out[i - 1][-2]; c = s[0]; q = s[1]; d1 = min(r, .45 * np.linalg.norm(p - c)); d2 = min(r, .45 * np.linalg.norm(q - c)); A1 = c + (p - c) / np.linalg.norm(p - c) * d1; B1 = c + (q - c) / np.linalg.norm(q - c) * d2
        O += [(1 - w) ** 2 * A1 + 2 * w * (1 - w) * c + w * w * B1 for w in (0, .3, .7, 1)] + list(s[1:-1])
    return A(O)
def fin(M, view, z, ys, depth, back=.012, t=.004, mat='gloss'):
    """upright blade inside an opening, its front edge `back` behind the skin. Build it before cutting the opening"""
    h = on(M, view, [(z, y) for y in np.linspace(*ys, 5)]); s = 1 if view == 'front' else -1; f = h[:, :2] + [s * back, 0]; return plate(np.vstack([f, f[::-1] + [s * depth, 0]]), z - t, z + t, mat, .001)
def round_lamps(c, M, L, view='rear', hole=.028, ring=(.62, .86), out=.006):
    """round tail lamps set into the skin; L = [(z, y, r), …]. Cuts the hole and adds the lamp to c.half, turned like the skin"""
    H, N = hits(M, view, [(z, y) for z, y, _ in L]); a = np.arange(28) / 28 * 2 * np.pi
    for (z, y, r), h, n in zip(L, H, N): cut(M, view, np.c_[z + 1.03 * r * np.cos(a) * n[0], y + 1.03 * r * np.sin(a)], 'black', hole, wall='black', along=-n); c.half.add(disc_lamp(h, r, -np.degrees(np.arctan2(n[2], n[0])), np.degrees(np.arcsin(n[1])), ring, out=out, back=.03))

def desliver(M, h=2.5e-4, passes=8):
    """needle-thin triangles left by the cuts turn over when positions are stored in 16 bits (dotted lines): hand their tip to the neighbour behind the long side"""
    q = np.round(M.V / 1e-4).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); F = first[inv.ravel()][M.F]; Mm = M.M.copy(); ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0]); F = F[ok]; Mm = Mm[ok]; V = M.V
    for _ in range(passes):
        L = np.stack([np.linalg.norm(V[F[:, (k + 1) % 3]] - V[F[:, k]], axis=1) for k in range(3)], 1); a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); k = L.argmax(1); bad = np.where(a / np.maximum(L.max(1), 1e-9) < h)[0]
        if not len(bad): break
        E = {}
        n = int(F.max()) + 1; e0 = np.concatenate([F[:, i] for i in range(3)]).astype(np.int64); e1 = np.concatenate([F[:, (i + 1) % 3] for i in range(3)]); key = np.minimum(e0, e1) * n + np.maximum(e0, e1); fid = np.tile(np.arange(len(F)), 3); o = np.argsort(key, kind='stable'); key = key[o]; fid = fid[o]
        used = np.zeros(len(F), bool); dead = np.zeros(len(F), bool); NF, NM = [], []
        for i in bad[np.argsort(a[bad])]:
            if used[i]: continue
            x, y, v = F[i, k[i]], F[i, (k[i] + 1) % 3], F[i, (k[i] + 2) % 3]; kk = int(min(x, y)) * n + int(max(x, y)); j0 = np.searchsorted(key, kk); js = [fid[j] for j in range(j0, min(j0 + 4, len(key))) if key[j] == kk and fid[j] != i]
            if len(js) > 1: used[i] = True; continue
            if js:
                j = js[0]
                if used[j] or v in F[j]: 
                    if v in F[j]: used[i] = dead[i] = True
                    continue
                f = list(F[j]); t = [z for z in f if z != x and z != y]
                if len(t) != 1: continue
                p = f.index(t[0]); b, c = f[(p + 1) % 3], f[(p + 2) % 3]; NF += [(t[0], b, v), (t[0], v, c)]; NM += [Mm[j]] * 2; used[j] = dead[j] = True
            used[i] = dead[i] = True
        if not dead.any(): break
        F = np.vstack([F[~dead], np.array(NF, int).reshape(-1, 3)]); m2 = np.empty(len(NM), object); m2[:] = NM; Mm = np.concatenate([Mm[~dead], m2])
    M.V = M.V.copy(); M.V[np.abs(M.V[:, 2]) < 1.5e-4, 2] = -3e-4  # the two halves overlap a hair, no light between them
    M.F, M.M = F, Mm; return M
def lining(c, G, R, step=.10, d=.014, mat='inside', floor=None):
    """cloth inside the roof and pillars (the skin itself is only seen from outside), with the panes of R left open"""
    L = skin(G, {}, {}, step, sup=0, mat=mat, tag=''); L.V = L.V - vnorm(L.V, L.F) * d; L.V[:, 2] = np.maximum(L.V[:, 2], 0); z0 = np.abs(L.V[:, 2]) < .02; L.V[z0, 2] = 0
    for view, P, r, where in getattr(R, 'panes', []): cut(L, view, shape2(np.array([((q[0], -.08 if q[1] == -.01 else q[1]) if view == 'top' else q) for q in P]) if isinstance(view, str) else P, r, grow=-.014 * (1 if isinstance(view, str) else view.f / 7)), mat, where=where, drop=True, lim=0)
    if floor is not None: k = L.V[L.F][:, :, 1].max(1) > floor; L.F = L.F[k]; L.M = L.M[k]
    L.F = L.F[:, ::-1]; c.half.add(L); return L
