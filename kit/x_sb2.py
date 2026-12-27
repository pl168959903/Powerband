# Helpers of batch sb2 (sport bikes and nakeds). Metres; x back from the nose, y up, z right.
import bikelib
from bikelib import *
_fin = bikelib.finish
def _finish(M, angle=34, weld=2e-4):
    """as the kit's, but halves meet smoothly on the centre plane"""
    P, N, mm, F, mats = _fin(M, angle, weld); q = (np.abs(P[:, 2]) < 3e-4) & (np.abs(N[:, 2]) < .42); N[q, 2] = 0; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; return P, N, mm, F, mats
bikelib.finish = _finish
def _prune(M, rays=64):
    """as the kit's, but looks at several points of a face, so faces that are only partly covered stay (no saw-tooth holes)"""
    import trimesh, kit
    O = kit._opaque(M); T = trimesh.Trimesh(O.V, O.F, process=False); tr = M.V[M.F]; n = fnorm(M.V, M.F); ar = np.linalg.norm(n, axis=1); n = n / np.maximum(1e-12, ar)[:, None]; big = np.max([np.linalg.norm(tr[:, i] - tr[:, i - 1], axis=1) for i in range(3)], 0) > .010
    see = np.isin(M.M.astype(str), kit.CLEAR); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; s = np.sqrt(1 - y * y); D = np.c_[s * np.cos(ph), y, s * np.sin(ph)]
    for k, w in enumerate(((1 / 3, 1 / 3, 1 / 3), (.86, .07, .07), (.07, .86, .07), (.07, .07, .86), (.48, .48, .04), (.04, .48, .48), (.48, .04, .48))):
        c = (tr * A(w)[None, :, None]).sum(1); sel = big if k else np.ones(len(big), bool)
        for d in D:
            q = ~see & sel & (n @ d > .02)
            if q.any(): h = T.ray.intersects_any(c[q] + n[q] * .0015, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    skin = np.isin(M.M.astype(str), ('paint', 'paint2', 'paint3', 'paint4', 'gloss', 'white', 'metal', 'black', 'frame')); _, w = np.unique(np.round(M.V / 1e-4).astype(int), axis=0, return_inverse=True); g = w.ravel()[M.F]; ed = lambda q: (lambda e: e[:, 0] * (g.max() + 1) + e[:, 1])(np.sort(np.vstack([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 0]]]), 1))
    k = np.isin(ed(g), ed(g[see & skin])).reshape(3, -1).any(0); see |= k & skin & (big | (ar > 1e-6))  # the faces next to visible skin stay, or seams get teeth
    M.F = M.F[see]; M.M = M.M[see]; return M
bikelib.prune = _prune
_pack = bikelib.pack
SHINE = ('paint', 'paint2', 'paint3', 'paint4', 'gloss', 'chrome', 'glass', 'tint', 'screen', 'mirror', 'metal', 'titan', 'clear', 'seat')
def _coarse(N):
    """normals on the 8-bit octahedral grid (their low bits are then zero and pack to nothing)"""
    n = N / np.maximum(1e-12, np.abs(N).sum(1))[:, None]; x, y, z = n.T; w = z < 0; u = np.where(w, (1 - abs(y)) * np.where(x < 0, -1, 1), x); v = np.where(w, (1 - abs(x)) * np.where(y < 0, -1, 1), y); u, v = (np.clip(np.round((q * .5 + .5) * 4095 / 16), 0, 255) * 16 / 4095 * 2 - 1 for q in (u, v))
    z = 1 - abs(u) - abs(v); w = z < 0; x = np.where(w, (1 - abs(v)) * np.where(u < 0, -1, 1), u); y = np.where(w, (1 - abs(u)) * np.where(v < 0, -1, 1), v); return np.c_[x, y, z]
def _pack4(parts, meta, path, k=8):
    """as the kit's, but stored positions go in steps of about 0.25 mm (the zero bits pack much better), dull materials in half that fineness"""
    for name, (P, N, mt, F, mats, ao) in parts.items():
        P, N, ao = P.copy(), N.copy(), np.array(ao, float); sh = [m for m in range(len(mats)) if str(mats[m]) in ('paint', 'paint2', 'paint3', 'paint4', 'gloss', 'white', 'caliper', 'seat')]; f = F[np.isin(mt[F[:, 0]], sh)]
        if len(f):  # single vertices lying in a neighbour's shade show as dark teeth along the seams: even them out
            ids, inv = np.unique(f, return_inverse=True); _, w = np.unique(np.round(P[ids] / 2e-4).astype(int), axis=0, return_inverse=True); w = w.ravel(); g = w[inv.reshape(-1, 3)]; n = w.max() + 1; e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0); e = np.vstack([e, e[:, ::-1]]); a = np.zeros(n); np.maximum.at(a, w, ao[ids]); dg = np.maximum(1, np.bincount(e[:, 0], minlength=n))
            for _ in range(4): nb = np.bincount(e[:, 0], a[e[:, 1]], n) / dg; a = np.where(a < nb - .08, nb, .6 * a + .4 * nb)
            ao[ids] = a[w]
        ao = np.round(ao * 42) / 42
        for m in range(len(mats)):
            i = np.unique(F[mt[F[:, 0]] == m]); q0 = k if str(mats[m]) in SHINE else 2 * k
            if len(i):
                p = P[i]; lo, hi = p.min(0), p.max(0); sc = np.maximum(hi - lo, 1e-6) / 65535; q = np.round((p - lo) / sc); r = np.where((q > 0) & (q < 65535), np.clip(np.round(q / q0) * q0, 0, 65520), q); P[i] = lo + r * sc
                if q0 > k: N[i] = _coarse(N[i])
        parts[name] = (P, N, mt, F, mats, ao)
    return _pack(parts, meta, path)
bikelib.pack = _pack4
def _shock(s, a, b, z=0, r=.032, mat='spring', turns=7, both=False):
    a, b = A(a, float), A(b, float); L = np.linalg.norm(b - a); u = (b - a) / L; M = tube([(0, 0, 0), (L, 0, 0)], r * .42, 'chrome', 10, .2); M.add(tube([(0, 0, 0), (L * .45, 0, 0)], r * .62, 'black', 12, .2)); t = np.linspace(0, 1, turns * 10); M.add(tube(np.c_[L * (.12 + .74 * t), np.cos(t * turns * 2 * np.pi) * r * .92, np.sin(t * turns * 2 * np.pi) * r * .92], r * .18, mat, 6, .019)); (s.half if both else s.full).add(M.rot('z', np.degrees(np.arctan2(u[1], u[0]))).move((a[0], a[1], z)))
bikelib.Bike.shock = _shock

def resamp(P, n):
    P = A(P, float); d = np.linalg.norm(np.diff(P, axis=0), axis=1); t = np.concatenate([[0], np.cumsum(np.maximum(d, 1e-6) ** .8)]); f = spline(t, P); u = np.linspace(0, t[-1], 400); Q = f(u); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); return f(np.interp(np.linspace(0, s[-1], n), s, u))

def rimof(F):
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(E, 1); _, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); return E[cn[inv.ravel()] == 1]

def thick(M, t=.004, inner='black', edge=None):
    """give a surface a back and an edge"""
    if not len(M.F): return M
    bk = getattr(M, 'back', None)
    if bk is not None:
        V, F = M.V, M.F; N = vnorm(V, F); z = np.abs(V[:, 2]) < 2e-4; N[z, 2] = 0; r = rimof(F); r = r[~(z[r[:, 0]] & z[r[:, 1]])]; ids, inv = np.unique(r, return_inverse=True); q = inv.reshape(-1, 2); n = len(ids); a, b = q[:, 0], q[:, 1]; ed = {}; [ed.setdefault(int(v), m) for f, m in zip(F, M.M) for v in f] if edge is None else None; wm = np.array([edge or ed[int(v)] for v in r[:, 0]], dtype=object); R_ = N[ids].copy(); [R_.__setitem__(slice(None), R_ + .5 * (lambda S, c: S / np.maximum(1, c)[:, None])(np.stack([np.bincount(q.ravel(), R_[q[:, ::-1].ravel(), k], n) for k in range(3)], 1), np.bincount(q.ravel(), minlength=n))) for _ in range(3)]; R_ /= np.maximum(1e-9, np.linalg.norm(R_, axis=1))[:, None]; V2 = np.vstack([V[ids], V[ids] - R_ * t])
        o = Mesh_(np.vstack([V, V2]), [(F, M.M), (np.vstack([np.stack([a, a + n, b], 1), np.stack([b, a + n, b + n], 1)]) + len(V), np.concatenate([wm, wm]))]); k = bk.copy(); kn = vnorm(k.V, k.F); kn[np.abs(k.V[:, 2]) < 2e-4, 2] = 0; k.V = k.V - kn * (t + .005)
        from scipy.spatial import cKDTree
        T = cKDTree(k.V); vv = V[np.unique(F)]; dd, ii = T.query(vv); deep = ((vv - k.V[ii]) * kn[ii]).sum(1) < -.0015; deep &= dd < .06
        if deep.any(): bad = cKDTree(vv[deep]).query(k.V)[0] < .030; k.F = k.F[~bad[k.F].any(1)]
        k.M = np.array([inner] * len(k.F), dtype=object)
        if not len(k.F): return o
        k.F = k.F[:, ::-1]; k.M[:] = inner; return o.add(k)
    V, F = M.V, M.F; N = vnorm(V, F); z = np.abs(V[:, 2]) < 2e-4; N[z, 2] = 0; r = rimof(F); r = r[~(z[r[:, 0]] & z[r[:, 1]])]; n = len(V); a, b = r[:, 0], r[:, 1]; W = np.vstack([np.stack([a, a + n, b], 1), np.stack([b, a + n, b + n], 1)])
    ed = {}; [ed.setdefault(int(v), m) for f, m in zip(F, M.M) for v in f] if edge is None else None; wm = np.array([edge or ed[int(v)] for v in a], dtype=object); return Mesh_(np.vstack([V, V - N * t]), [(F, M.M), (F[:, ::-1] + n, np.array([inner] * len(F), dtype=object)), (W, np.concatenate([wm, wm]))])

def shell(rows, mat='paint', crease=(), step=.018, to=None, fair=.6, cols=(), n=None, back=True):
    """half shell through feature lines (rows of 3D points, z >= 0). to = a point inside (x, y)"""
    if n or len({len(r) for r in rows}) > 1: n = n or max(len(r) for r in rows); rows = [resamp(r, n) for r in rows]
    M, S = net(rows, crease, step, cols=cols, sym=False, fair=fair, mat=mat); M.V[:, 2] = np.where(np.abs(M.V[:, 2]) < 1e-6, 0, np.maximum(M.V[:, 2], 0)); c = M.V[M.F].mean(1); to = to or (c[:, 0].mean(), c[:, 1].mean()); o = c - [to[0], to[1], 0]; M._fix((fnorm(M.V, M.F) * o).sum() < 0)
    if back: M.back = shell(rows, mat, crease, max(.05, step * 2.6), to, fair, cols, None, False)
    return M

def near(p, L):
    """distance to an open line, side of it (+ above when drawn front to back) and place along it 0..1"""
    a, b = L[:-1], L[1:]; best = np.full(len(p), 1e9); sg = np.zeros(len(p)); en = np.zeros(len(p))
    for i in range(len(a)):
        e = b[i] - a[i]; w = p - a[i]; t = (w @ e) / max(1e-12, e @ e); tc = np.clip(t, 0, 1); q = w - tc[:, None] * e; dd = np.sqrt((q * q).sum(1)); u = dd < best - 1e-9; best[u] = dd[u]; sg[u] = e[0] * w[u, 1] - e[1] * w[u, 0]; en[u] = (i + t[u]) / len(a)
    return best, sg, en

def ridge(M, view, P, h, up=.03, down=.06, power=1.2, lim=.05):
    """sharp body line along P with an edge of the mesh on it"""
    ax, d = VIEW[view]; L = curve(P, .02); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; D, sg, en = near(M.V[:, list(ax)], L); f = np.where(sg >= 0, D, -D); ok = (D < .06) & (en > -.02) & (en < 1.02); split(M, f, (n @ A(d) > lim) & ok[M.F].all(1))
    D, sg, en = near(M.V[:, list(ax)], L); N = vnorm(M.V, M.F); on = N @ A(d) > lim; s = np.where(sg >= 0, up, down); k = np.clip(1 - D / s, 0, 1) ** power; M.V = M.V + A(d)[None] * (h * k * np.clip(np.minimum(en, 1 - en) * 6 + .15, 0, 1) * on)[:, None]; return M

def ringpts(P, st):
    """points along a closed outline: every corner and evenly between"""
    P = A(P, float); o = []
    for p, q in zip(P, np.roll(P, -1, 0)): n = max(1, int(round(np.linalg.norm(q - p) / st))); o += [p + (q - p) * k / n for k in range(n)]
    o = A(o); k = [0]
    for i in range(1, len(o)):
        if np.linalg.norm(o[i] - o[k[-1]]) > st * .30: k.append(i)
    return o[k]

def levelflip(Q, T, lv):
    """turns the diagonals that jump over a ring of points, so that a rounded edge stays even"""
    T = T.copy(); cr = lambda a, b, c: (Q[b, 0] - Q[a, 0]) * (Q[c, 1] - Q[a, 1]) - (Q[b, 1] - Q[a, 1]) * (Q[c, 0] - Q[a, 0])
    for _ in range(6):
        E = {}; n = 0; used = set()
        for i, t in enumerate(T):
            for k in range(3): E.setdefault((min(t[k], t[k - 1]), max(t[k], t[k - 1])), []).append((i, t[k - 2]))
        for (a, b), l in E.items():
            if len(l) != 2 or lv[a] == lv[b]: continue
            (i, c), (j, d) = l; lo, hi = sorted((lv[a], lv[b]))
            if i in used or j in used or not (lo < lv[c] < hi and lo < lv[d] < hi or lv[c] == lv[d] and lo < lv[c] < hi): continue
            if cr(c, d, a) * cr(c, d, b) >= -1e-14 or cr(a, b, c) * cr(a, b, d) >= -1e-14: continue
            T[i] = (c, d, a); T[j] = (d, c, b); used |= {i, j}; n += 1
        if not n: break
    return T

def fair(P, Z, mat='paint', t=.004, step=.024, r=.004, roll=(.016, .009), crease=(), reg=(), cut=(), sink=(), inner='black', smoothed=False, solid=True, thr=2e-5, relax=0):
    """fairing panel traced in the side view. Z: depth points (x, y, z). roll: the edge turns in by [1] over the last [0]. crease: (line, height, up, down). reg: (outline, material). sink: (outline, depth, material)"""
    from scipy.spatial import Delaunay
    P = curve(P, .015, closed=True) if smoothed else rounded(P, r); cut = [rounded(h, r) for h in cut]; Z = A(Z, float); f = RBFInterpolator(Z[:, :2], Z[:, 2], kernel='thin_plate_spline', degree=1 if len(Z) > 3 else -1, smoothing=thr); g = Polygon(P, [list(h) for h in cut]); g = g if g.is_valid else g.buffer(0); g = max(g.geoms, key=lambda q: q.area) if g.geom_type != 'Polygon' else g
    es = step * .62; ring = [ringpts(A(c.coords)[:-1], es) for c in (g.exterior, *g.interiors)]; w = roll[0] if roll else step * .5; pts = [*ring]; lv = [0] * len(ring)
    for k in ((.35, 1.0, 1.75) if roll and step < .04 else (.35, 1.0) if roll else (1.0,)):
        if roll and k <= 1:  # rows of points straight inwards from those of the edge: the rounding stays even
            for i in range(len(ring)):
                p_ = ring[i]; e0 = p_ - np.roll(p_, 1, 0); e1 = np.roll(p_, -1, 0) - p_; e0, e1 = (e / np.maximum(1e-9, np.linalg.norm(e, axis=1))[:, None] for e in (e0, e1)); m_ = (lambda u: np.c_[-u[:, 1], u[:, 0]])(e0) + (lambda u: np.c_[-u[:, 1], u[:, 0]])(e1); m_ = m_ * (2 / np.maximum(.8, (m_ * m_).sum(1)))[:, None]; q_ = p_ + m_ * w * k; dq = np.min([psd(q_, P)] + [-psd(q_, h) for h in cut], 0); bad = dq < w * k * .72
                if (dq < 0).mean() > .5: q_ = p_ - m_ * w * k; dq = np.min([psd(q_, P)] + [-psd(q_, h) for h in cut], 0); bad = dq < w * k * .72
                q_ = q_[~bad]; kp = []
                for a_ in q_:
                    if not kp or min(np.hypot(*(a_ - z_)) for z_ in kp[-3:] + kp[:1]) > es * .22: kp.append(a_)
                pts += [np.array(kp).reshape(-1, 2)]; lv += [k]
            continue
        q = g.buffer(-w * k, join_style=2)
        for h in (q.geoms if hasattr(q, 'geoms') else [q]):
            if not h.is_empty: h_ = [ringpts(A(c.coords)[:-1], es * (1 if k < 1 else 1.3 if k < 1.5 else 1.5)) for c in (h.exterior, *h.interiors)]; pts += h_; lv += [k] * len(h_)
    L = [curve(c[0], step * .7) for c in crease]; inside = lambda p, m: np.min([psd(p, P)] + [-psd(p, h) for h in cut], 0) > m; L = [l[inside(l, w * .4)] for l in L]
    lo, hi = P.min(0), P.max(0); q = np.array([(x + (i % 2) * step / 2, y) for i, y in enumerate(np.arange(lo[1], hi[1], step * .87)) for x in np.arange(lo[0], hi[0], step)]); q = q[inside(q, w * (1.75 if roll and step < .04 else 1) + step * .45)]; dn = lambda q, pp, m: np.min(np.linalg.norm(q[:, None] - pp[None], axis=2), 1) > m if len(pp) and len(q) else np.ones(len(q), bool)
    for l in L: q = q[dn(q, l, step * .55)]; pts = [pts[i] if i < len(ring) else pts[i][dn(pts[i], l, es * .45)] for i in range(len(pts))]
    for _ in range(4):
        Q = np.vstack([*pts, *L, q]) + 0.; T = Delaunay(Q).simplices; S = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); S = set((S[:, 0] * len(Q) + S[:, 1]).tolist()); o = add = 0
        for i in range(len(ring)):
            n = len(pts[i]); a = np.arange(n) + o; b_ = np.roll(a, -1); miss = [k for k in range(n) if min(a[k], b_[k]) * len(Q) + max(a[k], b_[k]) not in S]; o += n; add += len(miss)
            if miss: pts[i] = np.insert(pts[i], [k + 1 for k in miss], [(pts[i][k] + pts[i][(k + 1) % n]) / 2 for k in miss], 0)
        if not add: break
    c = Q[T].mean(1); e = np.max([np.linalg.norm(Q[T[:, i]] - Q[T[:, i - 1]], axis=1) for i in range(3)], 0); ar = np.abs(np.cross(np.c_[Q[T[:, 1]] - Q[T[:, 0]], np.zeros(len(T))], np.c_[Q[T[:, 2]] - Q[T[:, 0]], np.zeros(len(T))])[:, 2]); T = T[inside(c, 1e-5) & ((ar > e * e * 1e-4) | (ar > 1e-10) & (T >= sum(map(len, pts[:len(ring)]))).any(1))]; T = levelflip(Q, T, np.concatenate([np.repeat(lv, [len(p) for p in pts]), np.full(len(Q) - sum(map(len, pts)), 9.)])); z = f(Q); d = np.min([psd(Q, P)] + [-psd(Q, h) for h in cut], 0)
    for l, cr in zip([curve(c[0], .02) for c in crease], crease):
        h, up, dw = cr[1], cr[2] if len(cr) > 2 else .03, cr[3] if len(cr) > 3 else .06; D, sg, en = near(Q, l); e_ = np.clip(np.minimum(en, 1 - en) * 4, 0, 1); z = z + h * np.clip(1 - D / (np.where(sg >= 0, up, dw) * 1.25), 0, 1) ** 1.9 * e_ * e_ * (3 - 2 * e_)
    if roll: z = z - roll[1] * np.clip(1 - d / w, 0, 1) ** 2
    if relax:
        ed = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); free = np.arange(len(Q)) >= sum(map(len, pts[:len(ring)])); cnt = np.maximum(1, np.bincount(ed.ravel(), minlength=len(Q)))
        for l in L:
            if len(l): free &= np.min(np.linalg.norm(Q[:, None] - l[None], axis=2), 1) > 1e-5
        for _ in range(relax): z = np.where(free, z * .4 + .6 * (np.bincount(ed[:, 0], z[ed[:, 1]], len(Q)) + np.bincount(ed[:, 1], z[ed[:, 0]], len(Q))) / cnt, z)
    M = Mesh(np.c_[Q, z], T, mat); n = fnorm(M.V, M.F)[:, 2]; M.F[n < 0] = M.F[n < 0][:, ::-1]
    for o, m in reg:
        if isinstance(o, dict):
            c = o['c']; g = lambda: (lambda D, sg, en: (D * np.where(sg >= 0, 1, -1), en))(*near(M.V[:, :2], c)); on = split(M, g()[0] - o['a'], np.ones(len(M.F), bool)); on = split(M, o['b'] - g()[0], on); on = split(M, np.minimum(g()[1] - .004, .996 - g()[1]), on); M.M[on] = m; continue
        tint(M, 'side', o, m, None)
    for o, dp, m in sink: stamp(M, 'side', o, m, dp, r=r, wall=m)
    if not solid: return M
    q = Polygon(P).buffer(-.004, join_style=2); P_ = P if q.is_empty or q.geom_type != 'Polygon' else A(q.exterior.coords)[:-1]; cut_ = [A(Polygon(h).buffer(.004, join_style=2).exterior.coords)[:-1] for h in cut]
    if step < .04: M.back = fair(P_, Z, mat, t, max(.055, step * 2.2), 0, roll and (roll[0] * 1.3, roll[1] * 1.3), (), (), cut_, (), inner, False, False, thr, 0)
    return thick(M, t, inner)

def hull(secs, mat='paint', crease=(), step=.018, to=None, fair=.6, cap=None):
    """half body along x: secs = [(x, [(y, z), …from the top centre to the bottom centre])]; every section has the same number of points; crease = {point: strength}"""
    R = [[(x, p[k][0], p[k][1]) for x, p in secs] for k in range(len(secs[0][1]))]; M = shell(R, mat, crease, step, to, fair)
    r = rimof(M.F); xe = M.V[:, 0].max(); r = r[(M.V[r[:, 0], 0] > xe - .004) & (M.V[r[:, 1], 0] > xe - .004) & ~((M.V[r[:, 0], 2] < 1e-4) & (M.V[r[:, 1], 2] < 1e-4))]
    if len(r) and secs[-1][1][-1][1] == 0: v = M.V[np.unique(r)]; n = len(M.V); bk = M.back; c = Mesh(np.vstack([M.V, [[xe + .002, (v[:, 1].min() + v[:, 1].max()) / 2, 0]]]), [[b_, a, n] for a, b_ in r], cap or mat); M.V = M.V; M.add(c); M.back = bk
    return M

# ---------- running gear ----------
def star(n=5, a=.066, b=.030, c=.034, mat='rim', t=.45, **k): return dict(n=n, arms=[[(0, 0, a, 0, .034), (t, 0, b, .55, .030), (.86, 0, c * .95, .97, .024), (1, 0, c * 1.25, .85, .022)]], mat=mat, lip=.012, tip=.018, **k)
def ysp(n=5, gap=13, a=.05, b=.022, f=.45, mat='rim', **k): return dict(n=n, arms=[[(0, 0, a, 0, .034), (f, 0, a * .8, .5, .032)], *[[(f - .06, q * gap * .12, b * 1.15, .45, .03), ((1 + f) / 2, q * gap * .6, b * .95, .78, .026), (1, q * gap, b * 1.2, .9, .022)] for q in (-1, 1)]], mat=mat, lip=.012, tip=.018, **k)
def vsp(n=5, g0=5, g1=15, a=.030, b=.022, mat='rim', **k): return dict(n=n, arms=[[(0, q * g0, a, 0, .034), (.5, q * (g0 + g1) / 2, b, .55, .028), (1, q * g1, b * 1.25, .9, .022)] for q in (-1, 1)], mat=mat, lip=.012, tip=.018, **k)

def rcal(b, z, R, ang=28, mat='gold', L=.128, two=True):
    """radial brake calliper behind the fork leg; z = the disc's plane; ang = degrees above the horizontal, behind the axle"""
    for s in ((1, -1) if two else (1 if z > 0 else -1,)):
        zz = abs(z) * s; a = np.linspace(-L / 2 / R, L / 2 / R, 9); S = []
        for t in a: k = 1 - .30 * (abs(t) / a[-1]) ** 3; ro, ri = R + .022, R - .050 * k; S.append([(np.cos(t) * r, np.sin(t) * r, w) for r, w in [(ri, .030), (ro - .012, .036), (ro, .026), (ro, -.026), (ro - .012, -.036), (ri, -.030)]])
        M = loft(S, mat, (1, 1), .02)
        for t in (-.034 / R, .034 / R): M.add(lathe([(.001, .041), (.012, .041), (.0155, .037), (.0165, .028)], 16, mat).move((np.cos(t) * (R - .016), np.sin(t) * (R - .016), 0)).add(lathe([(.001, -.041), (.012, -.041), (.0155, -.037), (.0165, -.028)], 16, mat).move((np.cos(t) * (R - .016), np.sin(t) * (R - .016), 0))))
        for t in (-L * .40 / R, L * .40 / R): M.add(tube([(np.cos(t) * (R + .012), np.sin(t) * (R + .012), -.010 * s), (np.cos(t) * (R + .040), np.sin(t) * (R + .040), -.004 * s)], .008, 'black', 8, .05))
        b.full.add(M.rot('z', ang).move((b.fa, b.RF, zz)))

def rotor(W, R, z, mat='disc', arms=6, hubr=.045, wave=0, inner=.66):
    """floating disc: ring, star-shaped carrier and its buttons"""
    t = .0026; n = 60; a = np.linspace(0, 2 * np.pi, n + 1); wv = 1 + wave * np.sin(a * arms * 2); S = np.zeros((5, n + 1, 3))
    for i, (r, zz, w) in enumerate(((R * inner, z - t, 0), (R, z - t, 1), (R, z + t, 1), (R * inner, z + t, 0), (R * inner, z - t, 0))): q = r * (wv if w else 1); S[i] = np.c_[np.cos(a) * q, np.sin(a) * q, np.full(n + 1, zz)]
    M = grid(S, mat); W.add(M if (fnorm(M.V, M.F)[:, 2] * (M.V[M.F].mean(1)[:, 2] - z)).sum() > 0 else Mesh(M.V, M.F[:, ::-1], mat)); P = []
    for k in range(arms * 2): b0 = k * np.pi / arms; w = .10; P += [(np.cos(b0 - w) * R * (inner + .03), np.sin(b0 - w) * R * (inner + .03)), (np.cos(b0 + w) * R * (inner + .03), np.sin(b0 + w) * R * (inner + .03)), (np.cos(b0 + np.pi / arms / 2) * R * .50, np.sin(b0 + np.pi / arms / 2) * R * .50)]
    W.add(plate(P, z - t * .7, z + t * .7, 'dark')); W.add(lathe([(.001, z + t * 1.6), (hubr, z + t * 1.6), (hubr, z - t * 1.6), (.001, z - t * 1.6)], 20, 'dark'))

def running(b, WF, WR, disc=.16, rdisc=.11, cal='gold', dz=.066, twin=True, side=-1, zf=.105, chain=True, calang=28, rside=1, **k):
    """wheels, discs and callipers. A single front disc sits on the left (side = -1)"""
    b.wheels(WF, WR, None, None, True, dz, cal=None, chain=chain, **k); [rotor(b.wf, disc, q) for q in ((dz, -dz) if twin else (dz * side,))]; rotor(b.wr, rdisc, .060 * rside, arms=5, hubr=.04, inner=.60); rcal(b, dz if twin else dz * side, disc, calang, cal, two=twin)
    b.full.add(caliper(b.ra, b.RR, .06 * rside + (0 if rside > 0 else .028), rdisc, 158, 'black', .075, .05, .036))

def fork(b, top, z=.105, outer='gold', d=.054, usd=True, low='black', yoke='black', stan='chrome', caps='metal', lowy=.70, sleeve=None):
    """fork legs, axle clamps and both yokes; sets the steering line"""
    a = A([b.fa, b.RF]); t = A(top, float); u = (t - a) / np.linalg.norm(t - a); L = np.linalg.norm(t - a); f = A([u[1], -u[0]]); b.ax_u, b.ax_top, b.fz = u, t, z; p = lambda k, o=0: (*(a + u * k + f * o), z); rk = np.degrees(np.arctan2(-u[0], u[1])); H = b.half
    if usd: H.add(tube([p(.05), p(L * .55)], d * .40, stan, 18, .3)); H.add(tube([p(L * .47), p(L * .50), p(L * .505), p(L * .70), p(L + .012)], [d * .50, d * .56, d * .53, d * .54, d * .54], outer, 20, .3)); H.add(tube([p(L * .463), p(L * .478)], d * .52, 'black', 18, .3))
    else: H.add(tube([p(L * .42), p(L + .012)], d * .37, stan, 18, .3)); H.add(tube([p(.02), p(L * .28), p(L * .44), p(L * .47)], [d * .47, d * .55, d * .52, d * .45], outer, 20, .3))
    if sleeve: H.add(tube([p(L * .47), p(L * .50)], d * .60, sleeve, 18, .3))
    # axle clamp with the calliper's arm
    c = loft([[(x * k, y, zz) for x, y in [(-.030, -.034), (.030, -.036), (.040, .0), (.030, .062), (-.022, .062), (-.034, 0)]] for zz, k in ((-.020, .9), (-.016, 1), (.016, 1), (.022, .85))], low, (1, 1), .05).rot('z', rk).move((a[0], a[1], z)); H.add(c)
    H.add(plate(rounded([(.0, .0), (.050, .000), (.098, .040), (.090, .130), (.060, .150), (.020, .075)], .008), z - .012, z + .004, low, .003).rot('z', rk * .4).move((a[0], a[1], 0)))
    b.full.add(tube([(a[0], a[1], -z - .030), (a[0], a[1], z + .030)], .012, 'metal', 14, .3)); b.half.add(tube([(a[0], a[1], z + .020), (a[0], a[1], z + .032)], .019, 'metal', 6, .3))
    def clamp(k, o, th, w): q = z; P = curve([(-.030, 0), (-.022, q * .5), (-.034, q * .82), (-.034, q + .020), (-.012, q + .036), (.020, q + .032), (.036, q + .008), (.040, q * .60), (.058, q * .25), (.060, 0), (.058, -q * .25), (.040, -q * .6), (.036, -q - .008), (.020, -q - .032), (-.012, -q - .036), (-.034, -q - .020), (-.034, -q * .82), (-.022, -q * .5)], .02, closed=True); c = a + u * k; b.full.add(plate(P * [1, 1], -th / 2, th / 2, yoke, .004).rot('x', -90).rot('z', rk).move((c[0], c[1], 0)))
    clamp(L - .012, 0, .022, 1); clamp(L * lowy, 0, .034, 1); n = tube([(*(a + u * (L - .02) + f * .028), 0), (*(a + u * (L + .012) + f * .028), 0)], .018, caps, 6, .2); b.full.add(n); H.add(tube([p(L + .008), p(L + .018)], d * .46, caps, 6, .2)); H.add(tube([p(L + .016), p(L + .026)], d * .18, 'black', 10, .2)); b.rk = rk

def clips(b, w=.335, x=None, y=None, back=.12, tilt=.04, up=0, mat='black', res=True, grip=.120, lever='dark', stub=True, end='metal'):
    """clip-on bars with switches, levers and the brake reservoir"""
    x = b.ax_top[0] + .01 if x is None else x; y = b.ax_top[1] + .012 if y is None else y; z0 = b.fz; H = b.half
    if up: H.add(tube([(x, y - .03, z0 * .75), (x + .006, y + up, z0 * .85)], .015, mat, 12, .05))
    y += up; e = A([x + back, y - tilt, w]); s = A([x, y, z0 * (.85 if up else 1)]); d = (e - s) / np.linalg.norm(e - s); H.add(tube([s, e], .0112, mat, 12, .2)); g = e - d * grip
    if not up and stub: H.add(tube([s + (0, -.016, 0), s + (0, .016, 0)], .036, mat, 18, .1))
    H.add(tube([g, e], .0168, 'rubber', 16, .1)); H.add(tube([g - d * .004, g], .021, 'rubber', 16, .1)); H.add(tube([e, e + d * .006, e + d * .028], [.0165, .0165, .013], end, 14, .02))
    H.add(loft([[g - d * k + A([a, c, 0]) for a, c in [(-.018, -.016), (.016, -.018), (.022, .002), (.012, .020), (-.014, .018)]] for k in (.008, .050)], 'black', (1, 1), .05)); H.add(loft([[g - d * k + A([a, c, 0]) for a, c in [(-.034, -.010), (-.006, -.012), (-.006, .012), (-.032, .010)]] for k in (.052, .085)], 'black', (1, 1), .05))
    pv = g - d * .045 + A([-.038, -.002, 0]); H.add(tube([pv, pv + d * .06 + A([-.022, -.004, 0]), e + A([-.060, -.012, 0]) - d * .01], [.0075, .0068, .0055], lever, 8, .03)); b.gd = d; b.mc = g - d * .070; b.hand = [float(v) for v in (e - d * grip * .52)]
    if res: q = g - d * .075; b.full.add(tube([q + (-.035, .0, 0), q + (-.045, .030, 0)], .008, 'black', 8, .05)); b.full.add(lathe([(.001, 0), (.019, 0), (.021, .004), (.020, .036), (.022, .038), (.022, .048), (.001, .048)], 20, 'grey', 'y').move(q + (-.046, .028, 0))); m = q * [1, 1, -1]; b.full.add(lathe([(.001, 0), (.014, 0), (.015, .028), (.016, .030), (.016, .036), (.001, .036)], 18, 'black', 'y').move(m + (-.044, .026, 0)))
    b.full.add(tube([g * [1, 1, 1] - d * .08 + (-.04, -.005, 0), (x - .05, y - .02, .06), (x - .02, y - .20, .0)], .0042, 'rubber', 6, .06)); fhose(b)
    b.full.add(tube([(g - d * .06) * [1, 1, -1] + (-.03, -.008, 0), (x - .06, y - .03, -.10), (x + .02, y - .16, -.09), (x + .14, y - .30, -.10)], .0045, 'rubber', 6, .06))

def fhose(b):
    u, f = b.ax_u, A([b.ax_u[1], -b.ax_u[0]]); a = A([b.fa, b.RF]); L = np.linalg.norm(b.ax_top - a); p = lambda k, o, z: (*(a + u * k + f * o), z); z = b.fz; b.half.add(tube([p(L * .84, .012, z * .62), p(L * .70, .030, z * .84), p(L * .55, .038, z * .97), p(L * .38, .046, z + .004), p(.155, .072, z - .008)], .0042, 'rubber', 6, .04))

def barwide(b, w=.40, x=None, y=None, rise=.05, back=.11, mat='black', end='metal', lever='dark', mirror=True, mz=None, my=.17, mx=-.03, mw=.155, mh=.080):
    """one-piece tapered handlebar on risers (naked bikes)"""
    H = b.half; x = b.ax_top[0] + .035 if x is None else x; y = b.ax_top[1] + .045 if y is None else y; H.add(tube([(x, y - .05, .040), (x, y + .004, .040)], .017, mat, 12, .1)); H.add(box((x, y + .008, .040), (.046, .022, .030), mat, .005)); P = [(x, y, 0), (x, y, .085), (x + .010, y + rise * .55, .155), (x + .022, y + rise, .215), (x + back, y + rise - .025, w)]; H.add(tube(P, [.0142, .0142, .0125, .0112, .0112], mat, 12, .03)); e, q = A(P[-1]), A(P[-2]); d = (e - q) / np.linalg.norm(e - q); g = e - d * .122
    H.add(tube([g, e], .0168, 'rubber', 16, .1)); H.add(tube([g - d * .004, g], .021, 'rubber', 16, .1)); H.add(tube([e, e + d * .006, e + d * .034], [.0165, .0165, .015], end, 14, .02))
    H.add(loft([[g - d * k + A([a, c, 0]) for a, c in [(-.018, -.016), (.016, -.018), (.022, .002), (.012, .020), (-.014, .018)]] for k in (.008, .050)], 'black', (1, 1), .05)); H.add(loft([[g - d * k + A([a, c, 0]) for a, c in [(-.034, -.010), (-.006, -.012), (-.006, .014), (-.032, .012)]] for k in (.052, .085)], 'black', (1, 1), .05))
    pv = g - d * .045 + A([-.038, -.002, 0]); H.add(tube([pv, pv + d * .06 + A([-.022, -.004, 0]), e + A([-.060, -.012, 0]) - d * .01], [.0075, .0068, .0055], lever, 8, .03)); b.gd = d; b.hand = [float(v) for v in (e - d * .062)]
    if mirror: m = A([x + back + mx, y + rise + my, mz or w * .90]); r = g - d * .066; H.add(tube([r + (-.012, .008, 0), r + (-.014, .05, .004), (r + m) / 2 + (-.012, .045, -.012), m + (-.012, -.012, -.02)], [.0065, .0062, .0058, .0065], 'black', 8, .03)); H.add(mshell(m, mw, mh, .040))
    b.full.add(box((*(g - d * .075 + (-.050, .030, 0))[:2], (g - d * .075)[2]), (.045, .034, .052), 'black', .006)); r = g - d * .08
    b.full.add(tube([r + (-.04, -.005, 0), (x - .06, y + .01, .13), (x - .03, y - .20, .02)], .0042, 'rubber', 6, .05)); fhose(b)
    m2 = r * [1, 1, -1]; b.full.add(tube([m2 + (-.03, -.006, 0), (x - .08, y + .02, -.12), (x - .02, y - .14, -.10), (x + .12, y - .30, -.11)], .0045, 'rubber', 6, .05))

def mshell(c, w=.17, h=.08, l=.045, mat='gloss', lean=0, taper=.72, up=0):
    """mirror: a swept shell, narrower towards the outside, with its glass facing back"""
    S = []; a = np.arange(24) / 24 * 2 * np.pi; ca, sa = np.cos(a), np.sin(a); cx = np.sign(ca) * abs(ca) ** .70; sy = np.sign(sa) * abs(sa) ** .74; hh = lambda q: h / 2 * (1 - (1 - taper) * (cx * .5 + .5) ** 1.4) * q
    for t, q in ((-1, .30), (-.80, .66), (-.40, .90), (.1, 1), (.8, 1.0), (1, .97)): S.append(np.c_[np.full(24, t * l / 2) + .010 * (cx + 1) * (1 if t < .5 else .6), sy * hh(q) + up * (cx * .5 + .5), cx * w / 2 * q])
    M = loft(S, mat, (1, 0), .02); g = A(S[-1]); ce = g.mean(0); i1 = ce + (g - ce) * [1, .90, .95] + [-.003, 0, 0]; n = len(g); q = Mesh(np.vstack([g, i1, [ce + [-.003, 0, 0]]]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)] + [[n + i, n + (i + 1) % n, 2 * n] for i in range(n)], 'black'); q.M[-n:] = 'mirror'; q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
    if lean: M.rot('x', lean)
    return M.move(c)

def fmirror(b, foot, c, w=.165, h=.082, mat='gloss', blade=.030, lean=0, up=0, taper=.72):
    """mirror on a stalk from the upper cowl"""
    f, m = A(foot, float), A(c, float); e = m + (-.006, -.004, -w * .36); d = e - f; k = f + d * .55 + (.0, .012, 0); b.half.add(loft([[(p[0] + x * q, p[1] + y * q, p[2]) for x, y in [(-blade * .5, -.005), (blade * .1, -.0075), (blade * .5, -.003), (blade * .5, .003), (blade * .1, .0075), (-blade * .5, .004)]] for p, q in ((f, 1.25), (f + d * .08, 1.0), (k, .85), (e, .8))], mat, (1, 1), .03)); b.half.add(mshell(m, w, h, .045, mat, lean, taper, up))

def fender(b, mat='paint', w=.064, gap=.022, a0=152, a1=52, skirt=((152, .012), (120, .03), (100, .10), (88, .13), (76, .10), (58, .02)), p=2.6, hc=.030, tip=.45, tail=.75, x=0, mat2=None, step=26, reg=()):
    """front mudguard: crown round the tyre and sides reaching down to the fork legs. skirt: (angle, how far down)"""
    n = step; ang = np.linspace(a0, a1, n); sk = np.interp(-ang, [-q[0] for q in skirt], [q[1] for q in skirt]); sk = gaussian_filter1d(sk, 1.0, mode='nearest'); s = np.linspace(0, 1, n); ww = w * np.minimum(1, np.minimum(tip + (1 - tip) * np.clip(s / .28, 0, 1) ** .6, tail + (1 - tail) * np.clip((1 - s) / .25, 0, 1) ** .6)); R0 = b.RF + gap; G = []
    for t in np.linspace(0, np.pi / 2, 9): G.append([(b.fa + x + np.cos(np.radians(a)) * (R0 - hc * (1 - np.cos(t) ** (2 / p) if t < 1.57 else 1)), b.RF + np.sin(np.radians(a)) * (R0 - hc * (1 - np.cos(t) ** (2 / p) if t < 1.57 else 1)), W * np.sin(t) ** (2 / p)) for a, W in zip(ang, ww)])
    for k in (.15, .5, 1.0): G.append([(b.fa + x + np.cos(np.radians(a)) * (R0 - hc - d * k), b.RF + np.sin(np.radians(a)) * (R0 - hc - d * k), W * 1.0 + .004 * k) for a, W, d in zip(ang, ww, sk)])
    M = grid(A(G), mat); c = M.V[M.F].mean(1) - [b.fa, b.RF, 0]; M._fix((fnorm(M.V, M.F) * c).sum() < 0)
    for o, m in reg: stamp(M, 'side', o, m, lim=-.2)
    b.half.add(thick(M, .003, 'black'))

def hugger(b, a0=48, a1=132, w=.088, mat='black', gap=.024, skirt=.05):
    """rear mudguard fixed to the swingarm"""
    b.full.add(bikelib.guard(b.ra, b.RR, b.RR + gap, a0, a1, w, mat, side=skirt / w, n=22, crown=.30, taper=.25))

def sarm(b, P, z0, z1, mat='alu', holes=(), bevel=.006, sides=(1, -1), brace=None, axle=True):
    """swingarm cut in the side view: outline and thickness from z0 to z1"""
    for s in sides: M = plate(rounded(P, .008), z0, z1, mat, bevel, [rounded(h, .008) for h in holes]); b.full.add(M if s > 0 else M.mirror())
    if axle: b.full.add(tube([(b.ra, b.RR, -z1 - .010), (b.ra, b.RR, z1 + .010)], .013, 'metal', 14, .3)); [b.full.add(tube([(b.ra, b.RR, s * (z1 - .002)), (b.ra, b.RR, s * (z1 + .016))], .021, 'metal', 6, .3)) for s in sides]
    if brace: b.full.add(box((brace[0], brace[1], 0), (brace[2], brace[3], 2 * z0 + .01), mat, .012))

def monoarm(b, P, z0, z1, side=1, mat='alu', hubr=.066, holes=(), bevel=.008, piv=None):
    """single-sided swingarm: outline in the side view on one side, hub ring round the axle"""
    M = plate(rounded(P, .012), z0, z1, mat, bevel, [rounded(h, .010) for h in holes]); b.full.add(M if side > 0 else M.mirror()); c = (b.ra, b.RR)
    b.full.add(lathe([(.030, z1 + .012), (hubr * .92, z1 + .012), (hubr, z1 + .004), (hubr, z0 - .03), (hubr * .8, z0 - .045), (.02, z0 - .045)], 40, mat).scale((1, 1, side)).move((*c, 0)))
    if piv: b.full.add(box((piv[0], piv[1], 0), (.10, .09, .22), mat, .014))

def can2(b, S, mat='titan', cap='black', d=.048, tip='dark', outs=((0, 0),), n=40, step=.03, capd=.012, fl=.90, exh=True, skew=0):
    """silencer: S = [(x, y, z, half width, half height, squareness, turn)] front to back; outs = outlets (across, up) on the end cap. skew slants the end"""
    P = A([q[:3] for q in S], float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; a = np.arange(n) / n * 2 * np.pi; c, s = np.cos(a), np.sin(a); R = []
    def ring(i, k=1., off=0.):
        x, y, z, w, h = S[i][:5]; p = S[i][5] if len(S[i]) > 5 else 2.4; t = np.radians(S[i][6]) if len(S[i]) > 6 else 0; e = T[i]; sd = np.array([0, 0, 1.]) - e * e[2]; sd /= np.linalg.norm(sd); up = np.cross(sd, e); up = up if up[1] > 0 else -up; sd, up = sd * np.cos(t) + up * np.sin(t), up * np.cos(t) - sd * np.sin(t); u = np.sign(c) * abs(c) ** (2 / p) * w * k; v = np.sign(s) * abs(s) ** (2 / p) * h * k; return P[i] + e * off + u[:, None] * sd + v[:, None] * up - (e * (skew if i in (-1, len(S) - 1) else 0))[None] * v[:, None], (sd, up, e)
    for i in range(len(S)): R.append(ring(i)[0])
    M = loft(R, mat, (1, 0), step); e0, (sd, up, e) = ring(-1); C = [ring(-1, 1.012, -.004)[0], ring(-1, 1.012, .012)[0], ring(-1, fl, .012 + capd)[0]]; M.add(loft(C, cap, (0, 1), .05, crease=(1,)))
    for q in outs:
        u, v = q[:2]; dd = q[2] if len(q) > 2 else d; o = P[-1] + e * (.012 + capd - skew * v) + sd * u + up * v; t = lathe([(dd / 2, -.02), (dd / 2, .008), (dd / 2 - .003, .010), (dd / 2 - .005, .007), (dd / 2 - .005, -.016), (.0005, -.016)], 26, tip, 'x'); t.M[-26 * 4:] = 'exh'; t.rot('z', np.degrees(np.arctan2(e[1], np.hypot(e[0], e[2])))).rot('y', -np.degrees(np.arctan2(e[2], e[0]))).move(o); M.add(t)
        if exh: o2 = o + e * .012; b.meta['exh'] = b.meta.get('exh', []) + [[round(float(o2[0]), 4), round(float(o2[1]), 4), round(float(o2[2]), 4), round(float(dd), 4)]]; b.meta['exdir'] = [round(float(v), 3) for v in e]
    b.full.add(M); return M

def outlet(b, o, e, d=.045, mat='metal', L=.09, cut=0, n=28, t=.003, w=None):
    """open pipe end built by hand; o = centre of the rim, e = direction, cut = slant"""
    e = A(e, float); e /= np.linalg.norm(e); r = d / 2; a = np.arange(n + 1) / n * 2 * np.pi; w = (w or d) / 2; f = lambda k, x: np.c_[np.full(n + 1, x) - cut * np.sin(a) * r * k, np.sin(a) * r * k, np.cos(a) * w * k]; i = 1 - t / r; M = grid(A([f(1, -L), f(1, -.004), f(1 - t / r * .4, 0), f(i, -.002)]), mat); I = grid(A([f(i, -.002), f(i, -L * .8), f(.01, -L * .8)]), 'exh'); q = np.r_[f(1, 0)[:-1], f(1, 0)[:-1]] * [0, 1, 1]; M._fix((fnorm(M.V, M.F)[: 2 * n] * q).sum() < 0); I._fix((fnorm(I.V, I.F)[: 2 * n] * q).sum() > 0); M.add(I); M.rot('z', np.degrees(np.arctan2(e[1], np.hypot(e[0], e[2])))).rot('y', -np.degrees(np.arctan2(e[2], e[0]))).move(o); b.full.add(M); b.meta['exh'] = b.meta.get('exh', []) + [[round(float(v), 4) for v in o] + [round(d, 4)]]; b.meta['exdir'] = [round(float(v), 3) for v in e]

def pipes4(b, port, col, r=.019, mat='titan', front=None, low=None):
    """header pipes: down in front of the engine, back under it into the collector `col` (x, y, z)"""
    col = A(col, float); n = len(port); fx = front if front is not None else port[0][0] - .075; ly = low if low is not None else col[1] + .02
    for i, p in enumerate(port): p = A(p, float); k = i - (n - 1) / 2; b.full.add(tube([p + (.03, .015, 0), p + (-.03, -.015, 0), (fx, p[1] - .09, p[2] * .96), (fx + .015, (p[1] + ly) / 2 - .02, p[2] * .82), (fx + .09, ly + .012, p[2] * .55 + col[2] * .4), col + (-.02, 0, k * r * .8)], r, mat, 12, .034)); b.full.add(tube([p + (.01, .005, 0), p + (-.012, -.006, 0)], r * 1.5, 'metal', 6, .1))
    b.full.add(tube([col + (-.05, 0, 0), col + (.05, 0, 0)], r * 2.0, mat, 18, .05))

def radiator(b, top, bot, w=.17, t=.028, oil=None, mat='grille'):
    """radiator between two points in the side view (x, y)"""
    p, q = A(top, float), A(bot, float); d = q - p; L = np.linalg.norm(d); a = np.degrees(np.arctan2(d[0], -d[1])); c = (p + q) / 2; M = box((0, 0, 0), (t, L, 2 * w - .05), mat, .002); [M.add(box((0, 0, s * (w - .012)), (t + .008, L * .98, .030), 'black', .006)) for s in (1, -1)]; [M.add(box((0, s * L / 2, 0), (t + .006, .012, 2 * w - .04), 'black', .003)) for s in (1, -1)]; b.full.add(M.rot('z', a).move((*c, 0)))
    if oil: p, q = A(oil[0], float), A(oil[1], float); d = q - p; L = np.linalg.norm(d); b.full.add(box((0, 0, 0), (.026, L, 2 * oil[2]), mat, .003).rot('z', np.degrees(np.arctan2(d[0], -d[1]))).move((*(p + q) / 2, 0)))

def rearset(b, x, y, z=.140, plate_=None, mat='black', heel=True, peg='dark'):
    """footpeg hanger, peg, heel guard, gear and brake levers"""
    H = b.half; P = plate_ or [(x - .06, y + .02), (x - .01, y + .10), (x + .015, y + .20), (x + .05, y + .20), (x + .045, y + .06), (x + .03, y - .03), (x - .02, y - .045)]; H.add(plate(rounded(P, .010), z - .010, z, mat, .003)); H.add(tube([(x, y, z), (x, y, z + .014)], .015, 'metal', 14, .1)); H.add(tube([(x, y, z + .012), (x, y + .004, z + .088)], [.012, .0135], peg, 10, .1))
    if heel: H.add(plate(rounded([(x + .025, y + .03), (x + .055, y + .12), (x + .095, y + .13), (x + .105, y + .05), (x + .06, y + .02)], .012), z - .002, z + .003, 'black', .001))
    H.add(tube([(x + .005, y - .025, z + .004), (x - .07, y - .03, z + .008), (x - .155, y - .015, z + .012)], [.008, .007, .006], 'dark', 8, .05)); H.add(tube([(x - .155, y - .015, z + .008), (x - .155, y - .015, z + .050)], .0075, 'rubber', 10, .1)); b.foot = (x + .02, y + .014, z + .05)

def sidestand(b, x, y, L=.27): b.full.add(tube([(x, y, -.10), (x + L * .85, y - .035, -.150), (x + L, y - .045, -.156)], [.012, .010, .009], 'black', 10, .05)); b.full.add(box((x + L + .01, y - .046, -.160), (.055, .010, .035), 'black', .003))

def platearm(b, P, w=.045, plate_=(.125, .20), ang=22, lamp=True, ind='amber', iy=.0, iz=.155, ik=.45, mat='black', refl=True, size=.0205, ix=None):
    """number-plate holder: arm through the side-view points P (x, y[, half width]) from the tail to the plate; indicators; plate lamp"""
    P = [(P[0][0] - .075, P[0][1] + .006, *P[0][2:]), *P]; S = []; P2 = resamp([(p[0], p[1], p[2] if len(p) > 2 else w) for p in P], 7); T = np.gradient(P2[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    for i_, (q, t) in enumerate(zip(P2, T)): n = A([-t[1], t[0]]); n = n if n[1] > 0 or n[0] > 0 else -n; g = .034 * np.sin(np.pi * min(1, (i_ / 6) ** .55 * 1.02)) ** 1.0; S.append([(q[0] + n[0] * h, q[1] + n[1] * h, z) for h, z in ((.010, q[2] * .5), (.004, q[2]), (-.008 - g, q[2] * .94), (-.012 - g, q[2] * .4), (-.012 - g, -q[2] * .4), (-.008 - g, -q[2] * .94), (.004, -q[2]), (.010, -q[2] * .5))])
    b.full.add(loft(S, mat, (1, 1), .04)); e = A(P[-1][:2]); h, wd = plate_; R = lambda M: M.rot('z', ang, (e[0], e[1], 0)); b.full.add(R(box((e[0] + .006, e[1] - h * .42, 0), (.006, h * 1.0, wd * 1.0), 'black', .002))); b.full.add(R(plate(rounded([(-wd / 2, -h / 2), (wd / 2, -h / 2), (wd / 2, h / 2), (-wd / 2, h / 2)], .008), 0, .0022, 'plate', .0006).rot('y', 90).move((e[0] + .011, e[1] - h * .42, 0))))
    if lamp: b.full.add(box((e[0] + .020, e[1] + .034, 0), (.034, .018, .062), 'black', .005))
    if refl: b.full.add(R(box((e[0] + .010, e[1] - h - .012, 0), (.008, .022, .060), 'red', .003)))
    if ind:
        i = np.interp(ik, np.linspace(0, 1, 7), np.arange(7)); k = int(i); q = P2[k] + (P2[min(6, k + 1)] - P2[k]) * (i - k); x, y = (ix if ix else q[0]), q[1] + iy
        for s in (1, -1): b.full.add(tube([(x, y, s * q[2] * .8), (x + .006, y + .004, s * (iz - .02))], [.010, .0065], 'black', 8, .04)); b.full.add(blinker(size, s, ind).move((x + .008, y + .005, s * (iz + .012))))

def blinker(size, s, mat='amber'):
    """indicator as on current sports bikes: wedge-shaped dark housing, clear cover that tapers outwards, amber insert behind it"""
    k = size / .0205; O = lambda z: ({-.034: (.007, .006), -.020: (.0135, .0105), .010: (.0155, .0125), .034: (.0125, .0100), .050: (.0055, .0045)})[z]; Z = (-.034, -.020, .010, .034, .050)
    F = lambda z: O(z)[0]; M = loft([[(-F(z) * .55, -O(z)[1] * .55, z), (-F(z), 0, z), (-F(z) * .55, O(z)[1] * .55, z), (F(z) * .30, O(z)[1], z), (F(z) * .30, -O(z)[1], z)] for z in Z], 'black', (1, 1), .05)
    L = loft([[(F(z) * .28, -O(z)[1] * .95, z), (F(z) * .28, O(z)[1] * .95, z), (F(z) * .78, O(z)[1] * .72, z), (F(z), 0, z), (F(z) * .78, -O(z)[1] * .72, z)] for z in Z[1:]], 'clear', (1, 1), .05); M.add(L); M.add(loft([[(F(z) * .5, -O(z)[1] * .42, zz), (F(z) * .5, O(z)[1] * .42, zz), (F(z) * 1.05, O(z)[1] * .34, zz), (F(z) * 1.05, -O(z)[1] * .34, zz)] for z, zz in ((-.020, -.012), (.010, .010), (.034, .028))], mat, (1, 1), .05))
    M.scale((k, k, k)); return M if s > 0 else M.mirror()

def findic(b, c, size=.022, stalk=None, mat='amber'):
    """front indicator: slim pod on a short stalk. c = centre, stalk = foot"""
    c = A(c, float); M = ball((0, 0, 0), (size * 1.0, size * .60, size * 1.5), 'black', 14); M.M[M.V[M.F].mean(1)[:, 0] < -size * .10] = mat; b.half.add(M.move(c))
    if stalk is not None: b.half.add(tube([stalk, c - (0, 0, size)], [.011, .007], 'black', 8, .04))

def tft(b, c, w=.075, h=.050, tilt=-38, d=.028, shell_='black'):
    """instrument pod facing the rider: c = centre; w, h half sizes; tilt = lean back from upright (minus = top forwards)"""
    M = plate(rounded([(-w, -h), (w, -h), (w * 1.05, h * .6), (w * .85, h), (-w * .85, h), (-w * 1.05, h * .6)], .012), -d, 0, shell_, .004); M.add(plate(rounded([(-w * .84, -h * .76), (w * .84, -h * .76), (w * .84, h * .76), (-w * .84, h * .76)], .004), 0, .0012, 'tint')); M.add(box((0, h * .15, .0018), (w * 1.1, h * .16, .0012), 'dash', .0002)); M.add(box((-w * .30, -h * .32, .0018), (w * .7, h * .34, .0012), 'dash', .0002)); M.add(box((w * .52, -h * .30, .0018), (w * .34, h * .22, .0012), 'dash', .0002)); b.full.add(M.rot('y', 90).rot('z', -tilt).move(c))

def hose(b, P, r=.012, mat='rubber', half=False): (b.half if half else b.full).add(tube(P, r, mat, 10, .025))
def bolt(b, P, r=.007, h=.004, mat='metal', half=True): [(b.half if half else b.full).add(lathe([(.0004, h), (r * .8, h), (r, h * .6), (r, -h)], 10, mat).move(p)) for p in P]
def spar(b, P, z, h, t=.034, mat='frame'): b.half.add(loft([[(x, y - k / 2, q - t), (x, y - k / 2 + .006, q), (x, y, q + .003), (x, y + k / 2 - .006, q - .002), (x, y + k / 2, q - t)] for (x, y), q, k in zip(P, z, h)], mat, (1, 1), .025))
def trellis(b, L, r=.0145, mat='frame'): [b.half.add(tube(p, r, mat, 10, .05)) for p in L]

def cutmat(M, mat, *fs):
    """give the faces where every f(points) > 0 another material, with clean edges"""
    on = np.ones(len(M.F), bool)
    for f in fs: on = split(M, f(M.V), on)
    M.M[on] = mat; return M

def rider(b, hip, shoulder, head, foot=None, knee=None, elbow=.10, suit='skin', trim='skin2', helmet='paint4', hel2='gloss', wide=.96, face=0, hump=1, arch=.035, visor='tint', plain=False):
    """rider in leathers. (x, y) of hip joint, shoulder joint and helmet centre; foot = (x, y, z) of the sole's middle"""
    hip, sh = A(hip, float), A(shoulder, float); hand = A(b.hand, float); foot = A(foot if foot is not None else b.foot, float); gd = A(getattr(b, 'gd', (.2, -.05, .97)), float); d = sh - hip; L = np.linalg.norm(d); u = d / L; nr = A([u[1], -u[0]]); S = []; hz, sz = .098 * wide, .182 * wide; H = b.half
    a = np.arange(24) / 24 * 2 * np.pi; ca, sa = np.cos(a), np.sin(a)
    for t, w, df, db, sq in ((-.20, .070, .040, .045, 2.1), (-.13, .135, .085, .095, 2.4), (-.02, .163, .115, .122, 2.6), (.10, .162, .118, .118, 2.6), (.26, .148, .110, .098, 2.5), (.44, .156, .115, .098, 2.5), (.62, .176, .124, .106, 2.6), (.79, .190, .120, .108, 2.6), (.92, .184, .100, .098, 2.5), (1.02, .140, .076, .086, 2.4), (1.09, .085, .062, .070, 2.2), (1.17, .058, .055, .058, 2)):
        c = np.sign(ca) * abs(ca) ** (2 / sq); q = np.sign(sa) * abs(sa) ** (2 / sq); m = hip + u * L * t + nr * arch * np.sin(np.pi * np.clip(t, 0, 1)); q = np.where(q > 0, q * db, q * df); S.append(np.c_[m[0] + nr[0] * q, m[1] + nr[1] * q, c * w * wide])
    T = loft(S, suit, (1, 1), .036); tt = lambda p: ((p[:, :2] - hip) @ u) / L; bk = lambda p: (p[:, :2] - hip) @ nr
    if not plain: cutmat(T, trim, lambda p: (tt(p) - .60) - 1.7 * np.maximum(0, .135 - np.abs(p[:, 2])), lambda p: .905 - tt(p)); cutmat(T, trim, lambda p: np.abs(p[:, 2]) - (.128 + .10 * np.abs(tt(p) - .25)) * wide, lambda p: .60 - tt(p), lambda p: tt(p) - .05)
    b.full.add(T)
    if hump: hb = [hip + u * L * t + nr * o for t, o in ((.78, .085), (.88, .108), (1.00, .120), (1.10, .108), (1.18, .075))]; b.full.add(loft([[(*(c + u * y * hh), z * w) for y, z in zip(np.cos(a[::2]), np.sin(a[::2]))] if 0 else [(*(c + nr * (y * hh)), z * w) for y, z in zip(np.sin(a[::2]), np.cos(a[::2]))] for c, w, hh in zip(hb, (.030, .056, .062, .054, .024), (.018, .036, .044, .040, .018))], suit, (1, 1), .02))
    def joint(p, q, l1, l2, bend):
        v = q - p; D = min(np.linalg.norm(v), (l1 + l2) * .995); e = v / np.linalg.norm(v); k = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(0, l1 * l1 - k * k)); w = A(bend, float); w = w - e * (w @ e); return p + e * k + w / np.linalg.norm(w) * h
    limb = lambda P, R, m, n=16, st=.032: tube(P, R, m, n, st); H3 = A([hip[0], hip[1] - .015, hz]); ank = foot + [.03, .088, 0]; kn = A(knee, float) if knee is not None else joint(H3, ank, .44, .45, (-1, .35, .38)); th = lambda k: H3 + (kn - H3) * k; sn = lambda k: kn + (ank - kn) * k; kd = kn - (H3 + ank) / 2; kd /= np.linalg.norm(kd)
    leg = limb([th(-.10), th(.12), th(.45), th(.80), th(.94), kn - kd * .004, sn(.08), sn(.20), sn(.36), sn(.62), sn(.86)], [.070, .098, .086, .071, .067, .066, .064, .061, .063, .054, .047], suit, 18, .034)
    if not plain: cutmat(leg, trim, lambda p: p[:, 2] - (H3[2] + (kn[2] - H3[2]) * np.clip(((p - H3) @ (kn - H3)) / ((kn - H3) @ (kn - H3)), 0, 1)) - .045, lambda p: ((p - H3) @ (kn - H3)) / ((kn - H3) @ (kn - H3)) - .22, lambda p: .78 - ((p - H3) @ (kn - H3)) / ((kn - H3) @ (kn - H3)), lambda p: p[:, 1] - kn[1] + .02)
    cutmat(leg, 'black', lambda p: .078 - np.linalg.norm((p - kn - kd * .050) * [1, 1, .85], axis=1)); H.add(leg); [H.add(ball(c - kd * o, r, suit, 14)) for c, o, r in ((kn, .010, .0595), (th(.92), .010, .061), (sn(.10), .010, .059))]
    # boots
    H.add(limb([sn(.52), sn(.60), sn(.82), sn(1.0) + (0, -.02, 0)], [.0665, .0675, .058, .050], 'black', 18)); H.add(limb([sn(.55) + kd * .028, sn(.92) + kd * .024], [.034, .030], 'grey', 12, .06)); f = foot; bt = lambda q: [(f[0] + x, f[1] + y, f[2] + z) for x, y, z in q]
    sec = lambda x, w, h, lo=.012: [(x, lo, -w), (x, lo - .004, 0), (x, lo, w), (x, lo + (h - lo) * .55, w * 1.0), (x, h * .93, w * .62), (x, h, 0), (x, h * .93, -w * .62), (x, lo + (h - lo) * .55, -w * 1.0)]
    H.add(loft([bt(sec(*q)) for q in ((.088, .026, .100), (.066, .036, .135), (.020, .040, .135), (-.030, .042, .108), (-.085, .046, .078), (-.135, .040, .062), (-.172, .022, .044))], 'black', (1, 1), .022)); H.add(loft([bt([(x, -.006, -w), (x, -.006, w), (x, .016, w * 1.04), (x, .016, -w * 1.04)]) for x, w in ((.092, .026), (.05, .038), (.0, .034), (-.05, .044), (-.12, .044), (-.172, .020))], 'rubber', (1, 1), .03)); H.add(ball((f[0] + .062, f[1] + .125, f[2] + .040), (.018, .026, .010), 'grey', 10))
    # arms
    S3 = A([sh[0], sh[1] + .005, sz]); wr = hand + [.045, .016, -.004]; el = joint(S3, wr, .30, .275, (.55, -.75, .55 + elbow * 3)); ed = el - (S3 + wr) / 2; ed /= np.linalg.norm(ed); ar = lambda k: S3 + (el - S3) * k; fr = lambda k: el + (wr - el) * k
    arm_ = limb([S3 + (0, .01, -.09), S3 + (.0, .004, -.02), ar(.22), ar(.6), el + ed * .006, fr(.18), fr(.45), fr(.95)], [.074, .080, .066, .054, .050, .051, .049, .035], suit, 16)
    if not plain: cutmat(arm_, trim, lambda p: ((p - S3) @ (el - S3)) / ((el - S3) @ (el - S3)) - .30, lambda p: .62 - ((p - S3) @ (el - S3)) / ((el - S3) @ (el - S3)))
    cutmat(arm_, trim if not plain else suit, lambda p: .078 - np.linalg.norm(p - S3 - [.004, .050, .045], axis=1)); cutmat(arm_, 'black', lambda p: .056 - np.linalg.norm(p - el - ed * .036, axis=1)); H.add(arm_)
    # gloves: cuff, back of the hand, fingers round the grip
    H.add(limb([fr(.62), fr(.70), fr(.96)], [.049, .051, .037], 'black', 14)); up = A([.35, .94, 0]); up = up - gd * (up @ gd); up /= np.linalg.norm(up); fw = np.cross(gd, up); fw = fw if fw[0] < 0 else -fw; hm = hand + up * .012 - fw * .022
    H.add(loft([[c + gd * x * w + up * y * h for x, y in ((-1, -.5), (-.8, -1), (.8, -1), (1, -.5), (1, .4), (.7, 1), (-.7, 1), (-1, .4))] for c, w, h in ((wr, .030, .030), (hm - fw * .004, .044, .026), (hand + up * .020, .046, .018), (hand + up * .018 + fw * .018, .043, .013))], 'black', (1, 1), .02)); H.add(loft([[c + gd * x * w + up * y * h for x, y in ((-1, 0), (-.6, 1), (.6, 1), (1, 0))] for c, w, h in ((hm + up * .020, .020, .012), (hand + up * .036, .026, .010), (hand + up * .032 + fw * .016, .022, .006))], 'grey', (1, 1), .03))
    for i in range(4): c = hand + gd * (-.033 + .022 * i); H.add(tube([c + up * .024 + fw * .012, c + up * .012 + fw * .034, c - up * .012 + fw * .034, c - up * .028 + fw * .012, c - up * .026 - fw * .008], [.0112, .0118, .0112, .0102, .0085], 'black', 6, .024))
    H.add(tube([hm - gd * .034 - up * .006, hand - gd * .046 - up * .022 - fw * .010, hand - gd * .030 - up * .028 + fw * .010], [.014, .0125, .009], 'black', 8, .014))
    # helmet
    h = A([head[0], head[1], 0.]); th_ = np.linspace(-1, 1, 18); n = 30; aa = np.arange(n) / n * 2 * np.pi; R = []
    for y in th_:
        r = .137; k = np.sqrt(max(0, 1 - abs(y) ** 2.35)); k = max(k, .02) if y > 0 else max(k, .60); chin = np.clip(-(y + .10) / .9, 0, 1); fx = 1.06 + .16 * chin ** .8 * (1 - .75 * np.clip(-(y + .80) / .2, 0, 1)); bx = 1.12 + .05 * np.exp(-((y - .05) / .35) ** 2) - .10 * chin; x = np.cos(aa); z = np.sin(aa); nar = np.where(x < 0, 1 - .14 * chin * np.abs(x) ** 2, 1); R.append(np.c_[np.where(x < 0, x * r * fx, x * r * bx) * k, np.full(n, y * r * (1.02 if y > 0 else 1.0)), z * r * .89 * k * nar])
    W = A(R); G = grid(np.concatenate([W, W[:, :1]], 1), helmet); orient(G); rr = .137; front = lambda p: p[:, 0] < .015
    stamp(G, 'side', [(-.30, -.034), (-.09, -.046), (.000, -.030), (.012, .020), (-.022, .062), (-.30, .074)], 'gloss', 0, lim=-2, where=front, r=.008); stamp(G, 'side', [(-.30, -.028), (-.092, -.040), (-.010, -.026), (.000, .016), (-.028, .054), (-.30, .066)], visor, 0, lim=-2, where=front, r=.008)
    if not plain: cutmat(G, hel2, lambda p: .5 * p[:, 0] + p[:, 1] - .058 - .35 * np.abs(p[:, 2]), lambda p: np.abs(p[:, 2]) - .022); cutmat(G, hel2, lambda p: -.40 * p[:, 0] - p[:, 1] - .060, lambda p: p[:, 0] - .0)
    stamp(G, 'front', [(-.026, -.092), (.026, -.092), (.020, -.074), (-.020, -.074)], 'black', .004, lim=.1); stamp(G, 'front', [(.034, -.085), (.062, -.072), (.060, -.062), (.034, -.070)], 'black', .003, lim=.05); stamp(G, 'front', [(-.034, -.070), (-.060, -.062), (-.062, -.072), (-.034, -.085)], 'black', .003, lim=.05)
    G.add(loft([[(x, y, -w), (x, y + hh, -w * .7), (x, y + hh, w * .7), (x, y, w)] for x, y, w, hh in ((.052, .112, .030, .012), (.100, .092, .046, .016), (.150, .060, .044, .010), (.166, .046, .034, .003))], hel2, (1, 1), .03)); [G.add(ball((.004, .018, s * .118), (.022, .022, .012), 'black', 12)) for s in (1, -1)]
    b.full.add(G.rot('z', face).move(h)); n0 = hip + u * L * 1.03 + nr * .01; b.full.add(tube([(*n0, 0), ((n0[0] + h[0]) / 2 + .018, (n0[1] + h[1]) / 2 - .03, 0), (h[0] + .020, h[1] - .060, 0)], [.074, .066, .062], 'black', 16, .05)); b.meta['eye'] = [float(h[0] - .10), float(h[1] + .005), 0.]

def cockpit(b, base, drop=.055, back=.10, mat='black', inset=.93, floor_=True):
    """dark bowl between the screen's foot and the instruments. base = the foot line of the screen"""
    P = A(base, float); m = len(P); k = np.linspace(0, 1, m); r1 = P * [1, 1, inset] + [.008, -.010, 0]; r2 = np.c_[P[:, 0] + back * .45, P[:, 1] - drop * .6, P[:, 2] * .86]; r3 = np.c_[P[:, 0] + back, P[:, 1] - drop, P[:, 2] * .70]; r4 = np.c_[np.maximum(P[:, 0] + back * 1.8, P[-1, 0] - .02), np.full(m, P[:, 1].min() - drop - .03), P[:, 2] * .70]
    M = grid(A([resamp(r, 14) for r in (r1, r2, r3, r4)]), mat); M._fix(fnorm(M.V, M.F)[:, 1].sum() < 0); b.half.add(M)

def ledcell(b, c, w, h, a=0, mat='reflector', lit='bulb', yaw=0, half=True, on=None, out=.0185):
    """small rectangular LED projector looking forwards: c = (x, y, z) centre of its rim, or (z, y) on the surface `on`; w and h full sizes, a = turn in the front view, yaw = turned outwards"""
    if on is not None: q = cast(on, 'front', A([c], float))[0][0]; c = (q[0] - out, q[1], q[2])
    P = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], min(w, h) * .3); n = len(P); f = lambda k, x: np.c_[np.full(n, x), P[:, 1] * k, P[:, 0] * k]; S = [f(1.10, .012), f(1.10, 0), f(1.0, 0), f(.74, .009), f(.56, .011)]; M = Mesh()
    for i, m in ((0, 'gloss'), (1, 'chrome'), (2, mat), (3, 'gloss')): G = grid(np.stack([np.vstack([S[i], S[i][:1]]), np.vstack([S[i + 1], S[i + 1][:1]])]), m); G._fix((fnorm(G.V, G.F)[:, 0]).sum() > 0 if i else (fnorm(G.V, G.F) * (G.V[G.F].mean(1) - [0, 0, 0]) * [0, 1, 1]).sum() < 0); M.add(G)
    q = Mesh(np.vstack([S[4], [[.011, 0, 0]]]), [[i, (i + 1) % n, n] for i in range(n)], lit); q._fix(fnorm(q.V, q.F)[:, 0].sum() > 0); M.add(q); (b.half if half else b.full).add(M.rot('x', -a).rot('y', yaw).move(c))

def engdress(b, x, y, tilt=25, h=.36, n=4, bore=.078, side=1, filt=True, hoses=None, box_=True, w=None, cover='gloss'):
    """what one sees round a liquid-cooled engine: bolt rings, throttle bodies, air box, oil filter, coolant hoses"""
    w = w or b.ew; t = np.radians(tilt); up = A([-np.sin(t), np.cos(t)]); bk = A([np.cos(t), np.sin(t)]); F = b.full
    for s, c, r in ((1, (x + .143, y), .092), (-1, (x, y), .099)): [F.add(lathe([(.0004, .008), (.0065, .008), (.0072, .0), (.0072, -.01)], 6, 'metal').scale((1, 1, s)).move((c[0] + np.cos(q) * r, c[1] + np.sin(q) * r, s * (w + .018)))) for q in np.arange(9) * 2 * np.pi / 9]
    for s in (1, -1): F.add(plate(rounded([(-.055, 0), (.055, 0), (.045, .05), (-.045, .05)], .01), 0, .012, 'dark', .003).rot('z', tilt).move((x + up[0] * h * .74, y + up[1] * h * .74, s * (w + .002) - (.012 if s < 0 else 0))))
    p = (2 * w - .05) / n
    for i in range(n): z = (i - (n - 1) / 2) * p; o = A([x, y]) + up * h * .84 + bk * .06; q = o + bk * .085 + up * .05; F.add(tube([(*o, z), (*q, z)], .026, 'black', 12, .1)); F.add(tube([(*(o + bk * .05 + up * .03), z), (*(o + bk * .062 + up * .037), z)], .030, 'metal', 12, .1))
    if box_: q = A([x, y]) + up * (h + .06) + bk * .19; F.add(box((q[0], q[1], 0), (.20, .13, 2 * w - .02), 'black', .02))
    if filt: F.add(tube([(x - .10, y - .055, .02), (x - .19, y - .075, .02)], .033, 'black', 18, .1))
    for P, r in (hoses or []): F.add(tube(P, r, 'rubber', 10, .03)); [F.add(tube([A(P[k], float), A(P[k], float) + (A(P[k + (1 if k == 0 else -1)], float) - A(P[k], float)) * .10], r * 1.14, 'metal', 12, .1)) for k in (0, -1)]

def core(b, P, w=.09, mat='well'): b.full.add(plate(P, -w, w, mat))

def smsa_wheel_nut(b, side=1, z=.075, r=.034, mat='metal'):
    """the big centre nut on the open side of a single-sided swingarm's wheel"""
    M = lathe([(.001, .030), (r * .45, .030), (r * .5, .022), (r * .78, .022), (r * .92, .014), (r, .0), (r, -.03)], 12, mat); M.add(lathe([(.001, .010), (.070, .008), (.078, -.004), (.078, -.03)], 40, 'dark')); b.wr.add(M.scale((1, 1, side)).move((0, 0, side * z)))

def wing(b, P, chord, thick=.014, camber=.006, mat='paint2', n=10): b.half.add(foil(P, chord, thick, camber, mat, n))

def seatpad(b, S, step=.024, mat='seat', seam=True):
    """seat from sections (x, top, half width, lower edge), the cover sewn along the edge of the top"""
    M = hull([(x, [(y, 0), (y, w * .52), (y - .010, w * .92), ((y - .010 + lo) / 2 - .004, w), (lo, w * .82)]) for x, y, w, lo in S], mat, {2: .3}, step); b.half.add(M)
    Q = [q for p, q, r in zip(S, S[1:], S[2:]) if max(abs((q[1] - p[1]) / (q[0] - p[0])), abs((r[1] - q[1]) / (r[0] - q[0]))) < .75]
    if seam and b.id != 'pv4' and len(Q) > 2: b.half.add(line(M, 'top', [(x, w * .73) for x, y, w, lo in Q], .0026, 'gap', .0009))

def twinlamp(C0, b, cells, strip, strip2=None, w=.038, h=.022):
    """projectors (z, y, turn, yaw) and running-light strips on a stamped lamp"""
    for z, y, a, yw in cells: ledcell(b, (z, y), w, h, a, yaw=yw, on=C0)
    if strip: b.half.add(line(C0, 'front', strip, .006, 'led', .003))
    if strip2: b.half.add(line(C0, 'front', strip2, .003, 'chrome', .003))

def small_ninja(b, upper=(), side=(), low=(), tail=(), tank=(), four=False, can='black', capm='metal'):
    """body and engine shared by the ZX-25R and the ZX-4R; the liveries are regions traced in the side view"""
    trellis(b, [[(.592,.880,.036),(.71,.845,.112),(.89,.770,.132),(1.02,.670,.126),(1.09,.56,.115),(1.09,.44,.110)], [(.612,.785,.036),(.73,.705,.128),(.90,.625,.138),(1.03,.565,.128),(1.09,.49,.114)], [(.71,.843,.114),(.74,.70,.130)], [(.74,.70,.130),(.89,.770,.134)], [(1.00,.700,.115),(1.22,.765,.095),(1.44,.860,.072),(1.60,.920,.045)], [(1.07,.595,.112),(1.28,.735,.090),(1.44,.850,.070)]], .0145)
    sarm(b, [(1.05,.410),(1.05,.505),(1.15,.560),(1.28,.560),(1.42,.480),(1.58,.370),(1.715,.350),(1.735,.283),(1.60,.262),(1.44,.320),(1.29,.415),(1.17,.440)], .096, .126, 'black', brace=(1.18,.500,.10,.06)); b.chain((1.04,.460), r=(.036,.09)); b.shock((1.05,.600), (1.27,.610), 0, .032, 'spring')
    port = b.inline(.855, .435, 4, .055, 28, .345, wide=.165 if not four else .172, mat='case', head='case', crank=.105); core(b, [(.68,.80),(.78,.58),(.94,.48),(1.04,.48),(1.02,.68),(.92,.77)], .09); pipes4(b, port, (.90,.205,.03), .015, 'titan', front=.655, low=.225)
    b.full.add(loft([[(x, y + h * c, z + w * d) for c, d in ((-1,-.6),(-1,.6),(-.5,1),(.5,1),(1,.6),(1,-.6),(.5,-1),(-.5,-1))] for x, y, z, w, h in ((.90,.200,.03,.05,.028),(.98,.200,.05,.090,.044),(1.10,.215,.08,.085,.044),(1.18,.240,.10,.045,.036))], 'dark', (1, 1), .03))
    k = 1.0 if four else .92; can2(b, [(1.14,.234,.110,.026,.026,2), (1.21,.266,.140,.048 * k,.054 * k,3), (1.31,.310,.160,.054 * k,.070 * k,3.2), (1.46,.374,.173,.052 * k,.070 * k,3.2), (1.53,.404,.177,.045 * k,.058 * k,3)], can, 'black', d=.044, tip='metal', skew=.30)
    b.full.add(loft([[(x, y + h * j, z + d) for j, d in ((-1,.0),(-.55,.010),(.55,.010),(1,.0),(.55,.006),(-.55,.006))] for x, y, z, h in ((1.22,.272,.186,.028),(1.32,.316,.213,.046),(1.44,.367,.224,.046),(1.49,.388,.222,.030))], capm, (1, 1), .03))
    radiator(b, (.588,.705), (.680,.425), .150)
    T = hull([(.610, [(.905,0),(.905,.030),(.895,.064),(.862,.090),(.812,.082)]), (.680, [(.968,0),(.967,.044),(.945,.094),(.890,.132),(.795,.114)]), (.770, [(1.006,0),(1.004,.050),(.978,.106),(.905,.146),(.770,.122)]), (.865, [(1.000,0),(.998,.048),(.968,.102),(.888,.138),(.755,.112)]), (.950, [(.952,0),(.950,.042),(.922,.088),(.848,.114),(.742,.095)]), (1.020, [(.890,0),(.888,.037),(.862,.072),(.808,.093),(.736,.084)]), (1.075, [(.836,0),(.834,.032),(.816,.056),(.782,.075),(.735,.073)])], 'paint', {2:.6, 3:.8})
    stamp(T, 'side', [(.56,.82),(.74,.835),(.90,.835),(1.10,.815),(1.10,.70),(.56,.70)], 'black', lim=-.3); [stamp(T, 'side', o, m, lim=-.3) for o, m in tank]; b.half.add(thick(T)); b.full.add(lathe([(.001,.010),(.026,.010),(.031,.003),(.035,-.004)], 30, 'gloss', 'y').rot('z', -4).move((.79, 1.006, 0)))
    seatpad(b, [(1.045,.822,.080,.765),(1.13,.812,.118,.762),(1.24,.824,.132,.772),(1.315,.848,.122,.785),(1.350,.886,.096,.81)]); seatpad(b, [(1.355,.915,.076,.880),(1.43,.940,.086,.900),(1.52,.965,.074,.925),(1.59,.978,.054,.945)])
    TL = hull([(1.26, [(.826,0),(.826,.088),(.818,.122),(.780,.116),(.762,.085),(.762,0)]), (1.38, [(.898,0),(.898,.076),(.888,.106),(.846,.101),(.822,.072),(.822,0)]), (1.50, [(.950,0),(.950,.064),(.939,.088),(.898,.084),(.876,.060),(.876,0)]), (1.62, [(.985,0),(.985,.048),(.974,.068),(.938,.065),(.918,.045),(.918,0)]), (1.725, [(1.006,0),(1.006,.028),(.996,.042),(.970,.040),(.952,.027),(.952,0)]), (1.742, [(.988,0),(.988,.008),(.984,.015),(.976,.015),(.969,.008),(.969,0)])], 'paint', {2:1, 3:1, 4:.7}, .02)
    stamp(TL, 'side', [(1.20,.70),(1.20,.92),(1.32,.92),(1.355,.836),(1.52,.892),(1.78,.982),(1.78,.70)], 'black', lim=-.6); [stamp(TL, 'side', o, m, lim=-.3) for o, m in tail]; b.half.add(thick(TL))
    taillamp(b, 1.722, .944, .062, .020, 'vee')
    platearm(b, [(1.54,.880,.050),(1.67,.850,.046),(1.79,.755,.040),(1.850,.655,.038)], ang=20, ik=.45, iz=.125)
    N = [[(.272,.680,0),(.279,.682,.032),(.306,.690,.074),(.366,.700,.120),(.455,.708,.160),(.550,.712,.186)],
         [(.205,.722,0),(.216,.724,.040),(.254,.734,.092),(.330,.748,.146),(.440,.760,.184),(.552,.766,.203)],
         [(.190,.770,0),(.203,.773,.040),(.245,.790,.098),(.326,.815,.154),(.437,.825,.190),(.556,.824,.207)],
         [(.148,.830,0),(.168,.838,.038),(.226,.868,.098),(.320,.900,.150),(.437,.906,.184),(.562,.888,.202)],
         [(.185,.885,0),(.199,.889,.034),(.250,.912,.080),(.338,.940,.124),(.447,.953,.158),(.568,.937,.183)],
         [(.268,.956,0),(.278,.957,.028),(.318,.969,.066),(.386,.985,.102),(.478,.994,.135),(.574,.977,.163)]]
    C = shell(N, 'paint', {1:.8, 2:.5, 3:1}, .0165, to=(.48,.82)); [stamp(C, 'side', o, m, lim=-.4) for o, m in upper]
    stamp(C, 'front', [(-.01,.742),(.032,.744),(.046,.796),(.034,.820),(-.01,.822)], 'grille', .040, r=.004, wall='gloss', lim=-.1); stamp(C, 'front', [(.054,.768),(.110,.784),(.166,.828),(.192,.880),(.160,.876),(.104,.850),(.060,.815)], 'lens', .013, r=.003, wall='gloss', lim=-.1, where=lambda p: p[:, 0] < .44); C0 = C.copy(); b.half.add(thick(C)); twinlamp(C0, b, ((.082,.802,-24,16), (.124,.830,-34,28)), [(.066,.813),(.106,.842),(.158,.867),(.180,.872)], [(.070,.781),(.112,.795),(.160,.832)], .034, .020)
    base = [(.268,.957,0),(.278,.958,.028),(.318,.970,.066),(.386,.986,.102),(.478,.995,.135),(.546,.983,.155)]; topl = [(.442,1.102,0),(.446,1.100,.030),(.464,1.091,.060),(.492,1.073,.089),(.526,1.043,.115),(.552,1.003,.139)]
    b.half.add(shell([base, [(.340,1.038,0),(.347,1.037,.030),(.376,1.035,.064),(.430,1.031,.096),(.495,1.020,.125),(.549,.994,.148)], topl], 'screen', (), .025, to=(.6,.88), back=False)); b.half.add(tube(topl, .0025, 'black', 6, .03)); cockpit(b, base)
    Z = [(.34,.68,.142),(.34,.80,.155),(.46,.68,.180),(.46,.80,.196),(.58,.68,.202),(.58,.85,.200),(.70,.78,.210),(.70,.86,.190),(.92,.70,.176),(.80,.64,.208),(.53,.56,.196),(.64,.56,.214),(.58,.40,.190),(.70,.40,.208),(.62,.27,.166),(.78,.27,.180),(.92,.25,.172),(1.10,.26,.144),(.74,.17,.122),(.95,.17,.122),(1.12,.21,.120)]
    b.half.add(fair([(.345,.695),(.470,.760),(.585,.845),(.675,.838),(.830,.765),(.965,.665),(.930,.625),(.800,.635),(.690,.620),(.600,.590),(.520,.610),(.430,.665)], Z, 'paint', crease=[([(.39,.700),(.55,.690),(.74,.700),(.95,.650)], .014, .05, .05)], reg=side, sink=[([(.640,.660),(.760,.668),(.880,.655),(.790,.648),(.680,.642)], .016, 'gap')]))
    b.half.add(fair([(.520,.590),(.610,.575),(.720,.600),(.850,.605),(.890,.560),(.810,.490),(.770,.420),(.810,.340),(.940,.285),(1.08,.262),(1.10,.215),(.98,.168),(.78,.165),(.655,.225),(.588,.340),(.548,.470)], [(p[0], p[1], p[2] - .012) for p in Z], 'paint', crease=[([(.56,.54),(.645,.43),(.72,.31),(.86,.235),(1.07,.225)], .012, .05, .045)], reg=low, sink=[([(.660,.555),(.780,.565),(.800,.540),(.740,.480),(.690,.490)], .026, 'gap')]))
    b.half.add(fair([(.60,.68),(.90,.68),(.92,.60),(.86,.52),(.84,.40),(1.00,.28),(1.02,.20),(.75,.19),(.62,.34)], [(p[0], p[1], p[2] - .044) for p in Z], 'black'))
    findic(b, (.445,.722,.208), .017, (.45,.722,.18)); fmirror(b, (.412,.990,.120), (.440,1.064,.330), .158, .076); tft(b, (.515,.996,0), .068, .042, -47)

LAMPS = {'vee': ([(0, .30), (.55, .72), (1, 1), (.90, .10), (.45, -.62), (0, -1)], [[(.04, -.52), (.42, -.18), (.86, .62)], [(.04, .00), (.42, .30), (.70, .62)]]),
         'ex': ([(0, .42), (.35, .45), (1, 1), (.92, 0), (1, -.95), (.38, -.60), (0, -.55)], [[(.05, .10), (.45, .15), (.88, .66)], [(.05, -.14), (.45, -.22), (.88, -.62)]]),
         'zed': ([(0, 1), (1, .92), (.95, .30), (.62, .05), (1, -.85), (.55, -1), (0, -.95)], [[(.05, .70), (.84, .66), (.46, .02), (.82, -.68), (.30, -.72)]]),
         'bar2': ([(0, .95), (.78, 1), (1, .55), (.90, -.75), (0, -1)], [[(.03, .48), (.76, .52), (.88, .30)], [(.03, -.42), (.80, -.36)]]),
         'bar': ([(0, .85), (.80, 1), (1, .40), (.86, -.70), (0, -1)], [[(.03, .0), (.72, .04), (.88, .24)]])}
def taillamp(b, x, y, w=.066, h=.022, kind='vee', sweep=.030, slope=-.35, led=.0042, mat='red'):
    """tail lamp seen from behind: lens in a black housing, lit strips on it. (x, y) = middle of its rear face; w, h half sizes; slope = how far it leans"""
    P, L = LAMPS[kind]; P = [(u * w, v * h) for u, v in P]; X = lambda z, v: x - sweep * (np.abs(z) / w) ** 1.7 + slope * v; q = [(z, v, X(z, v)) for z in np.linspace(0, w * 1.15, 5) for v in (-h * 1.3, 0, h * 1.3)]; turn = lambda M, dx: Mesh(np.c_[M.V[:, 2] + dx, M.V[:, 1] + y, np.maximum(0, M.V[:, 0])], M.F[:, ::-1], mat)
    o = A(Polygon([*P, *[(-u, v) for u, v in P[::-1]]]).buffer(.0055, join_style=2).exterior.coords)[:-1]; o = Polygon(o).intersection(Polygon([(0, -1), (1, -1), (1, 1), (0, 1)])); o = A(o.exterior.coords)[:-1]
    for O, m, dx, t in ((o, 'black', -.004, .040), (P, mat, 0, .004)): M = fair(O, q, m, t, .016, .002, None, inner='black', solid=False); N = turn(M, dx); N.M[:] = m; N._fix(fnorm(N.V, N.F)[:, 0].sum() < 0); N = thick_x(N, t, m); b.half.add(N)
    for l in L: l = curve([(u * w, v * h) for u, v in l], .008); b.half.add(tube([(X(z, v) + .0015, v + y, z) for z, v in l], led, 'ledr', 6, .010))
def thick_x(M, t, m):
    r = rimof(M.F); V = M.V; k = ~((np.abs(V[r[:, 0], 2]) < 1e-4) & (np.abs(V[r[:, 1], 2]) < 1e-4)); r = r[k]; n = len(V); a, b_ = r[:, 0], r[:, 1]; W = Mesh(np.vstack([V, V - [t, 0, 0]]), np.vstack([np.stack([a, a + n, b_], 1), np.stack([b_, a + n, b_ + n], 1)]), m); return M.add(W)

def band(l, a, b_, st=.02, i0=0, i1=None):
    """stripe for `reg` of fair(): follows a line between the offsets a and b_, cut edge by edge, so it may be thinner than the mesh"""
    return dict(c=curve(l, st)[i0:i1], a=a, b=b_)


def side_of(l, a, close, st=.02, i0=0):
    """region on one side of a line: its offset by a, closed over the points `close`"""
    c = curve(l, st)[i0:]; t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return [*[tuple(q) for q in c + np.c_[-t[:, 1], t[:, 0]] * a], *close]

# ---------- second round: shapes cut to outlines read off photographs ----------
import os
def ride(b, *a, **k):
    """the rider; left out of quick previews (NR=1)"""
    if os.environ.get('NR'): b.meta['eye'] = [0., 1.2, 0.]; return
    rider(b, *a, **k)
def out(i): return f'./out/m/{i}.bin' if os.environ.get('NR') else f'web/m/{i}.bin'

def keep(M, P, view='side', r=.003, shrink=.004):
    """cut a surface down to an outline seen in one view (its coarse back too)"""
    ax = list(VIEW[view][0]); P = rounded(P, r) if r else A(P, float); bk = getattr(M, 'back', None); ins = split(M, psd(M.V[:, ax], P), np.ones(len(M.F), bool)); M.F = M.F[ins]; M.M = M.M[ins]
    if bk is not None: ins = split(bk, psd(bk.V[:, ax], P) - shrink, np.ones(len(bk.F), bool)); bk.F = bk.F[ins]; bk.M = bk.M[ins]; M.back = bk
    return M

def convex(P):
    """an outline cut into convex pieces (counter-clockwise)"""
    P = [tuple(map(float, p)) for p in P]; ar = lambda Q: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(Q, Q[1:] + Q[:1])); P = P if ar(P) > 0 else P[::-1]; cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); T = []; Q = P[:]
    while len(Q) > 3:
        for i in range(len(Q)):
            a, b, c = Q[i - 1], Q[i], Q[(i + 1) % len(Q)]
            if cr(a, b, c) > 1e-12 and not any(cr(a, b, q) >= 0 and cr(b, c, q) >= 0 and cr(c, a, q) >= 0 for q in Q if q not in (a, b, c)): T.append([a, b, c]); Q.pop(i); break
        else: Q.pop(int(np.argmin([abs(cr(Q[i - 1], Q[i], Q[(i + 1) % len(Q)])) for i in range(len(Q))])))
    T.append(Q); go = True
    while go:
        go = False
        for i in range(len(T)):
            for j in range(i + 1, len(T)):
                A_, B_ = T[i], T[j]
                for k in range(len(A_)):
                    a, b = A_[k], A_[(k + 1) % len(A_)]
                    if a in B_ and b in B_ and B_[(B_.index(b) + 1) % len(B_)] == a:
                        n = B_.index(a); C = A_[k + 1:] + A_[:k + 1] if k + 1 < len(A_) else A_[:]; C = C + [B_[(n + q) % len(B_)] for q in range(1, len(B_) - 1)]
                        if all(cr(C[q - 1], C[q], C[(q + 1) % len(C)]) >= -1e-9 for q in range(len(C))): T[i] = C; T.pop(j); go = True; break
                if go: break
            if go: break
    return T

def csplit(M, f, on):
    """like split(), but neighbours outside `on` are divided to match, so no hairline cracks open"""
    V, F, Mt = M.V, M.F, M.M; f = np.where(np.abs(f) < 1e-5, 1e-5, f); s = f[F] > 0; k = s.sum(1); mix = on & (k > 0) & (k < 3); inside = on & (k == 3)
    if not mix.any(): return inside
    ed = {}; new = []; cnt = len(V)
    for q in np.where(mix)[0]:
        for i in range(3):
            a, b = int(F[q][i]), int(F[q][(i + 1) % 3])
            if (f[a] > 0) != (f[b] > 0):
                key = (a, b) if a < b else (b, a)
                if key not in ed: t = f[key[0]] / (f[key[0]] - f[key[1]]); new.append(V[key[0]] * (1 - t) + V[key[1]] * t); ed[key] = cnt; cnt += 1
    ks = np.array(list(ed)); N = len(V); keys = ks[:, 0].astype(np.int64) * N + ks[:, 1]; E = np.stack([F, F[:, [1, 2, 0]]], 2); E = np.sort(E, 2); ek = E[..., 0].astype(np.int64) * N + E[..., 1]; hit = np.isin(ek, keys); touch = hit.any(1); nf, nm, ni = [], [], []
    for q in np.where(touch)[0]:
        h = hit[q]; t = [int(v) for v in F[q]]; n = h.sum(); g = lambda i: ed[tuple(sorted((t[i % 3], t[(i + 1) % 3])))]
        if n == 1: i = int(np.where(h)[0][0]); m = g(i); T = [(t[i], m, t[(i + 2) % 3]), (m, t[(i + 1) % 3], t[(i + 2) % 3])]
        elif n == 2: i = int(np.where(~h)[0][0]); m1, m2 = g(i + 1), g(i + 2); a, b, c = t[i], t[(i + 1) % 3], t[(i + 2) % 3]; T = [(m1, c, m2), (a, b, m1), (a, m1, m2)]
        else: m0, m1, m2 = g(0), g(1), g(2); T = [(t[0], m0, m2), (t[1], m1, m0), (t[2], m2, m1), (m0, m1, m2)]
        for w in T: nf.append(w); nm.append(Mt[q]); ni.append(bool(on[q]) and max((f[v] if v < N else 0) for v in w) > 0 and min((f[v] if v < N else 0) for v in w) >= 0)
    M.V = np.vstack([V, np.array(new)]); M.F = np.vstack([F[~touch], np.array(nf)]).astype(F.dtype); M.M = np.concatenate([Mt[~touch], np.array(nm, dtype=object)]); return np.concatenate([inside[~touch], np.array(ni, bool)])

def tint(M, view, P, mat, lim=-.3):
    """colour what lies inside an outline, cut along its straight edges: sharp corners and stripes as thin as you like"""
    if len(P) > 16:
        n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; ins = csplit(M, psd(M.V[:, list(VIEW[view][0])], rounded(P, .002)), np.ones(len(M.F), bool) if lim is None else n @ A(VIEW[view][1]) > lim); M.M[ins] = mat; return M
    ax, d = VIEW[view]
    for Q in convex(P):
        n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; on = np.ones(len(M.F), bool) if lim is None else n @ A(d) > lim; tr = M.V[M.F][:, :, list(ax)]; q = A(Q); on &= (tr.max(1) > q.min(0)).all(1) & (tr.min(1) < q.max(0)).all(1); E = [(a, b) for a, b in zip(Q, Q[1:] + Q[:1]) if np.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6]
        for a, b in E: e = A(b) - A(a); on &= (((tr[..., 1] - a[1]) * e[0] - (tr[..., 0] - a[0]) * e[1]) > 0).any(1)
        for a, b in E:
            e = A(b) - A(a); L = np.hypot(*e)
            on = csplit(M, ((M.V[:, ax[1]] - a[1]) * e[0] - (M.V[:, ax[0]] - a[0]) * e[1]) / L, on)
        M.M[on] = mat
    return M

def fend(b, P, mat='paint', w=.062, zs=.080, gap=.020, p=2.8, hc=.030, ang=(175, 20), n=34, reg=(), sink=(), skirt=.27, x=0, y=0, tip=.55, flare=0):
    """front mudguard: crown round the tyre and flat sides (half width w at the crown, zs lower down), cut to the outline P of the side view"""
    a = np.linspace(*ang, n); R0 = b.RF + gap; G = []; s = np.linspace(0, 1, n); nar = np.minimum(1, tip + (1 - tip) * np.clip(s[::-1] / .30, 0, 1) ** .7)
    c, q = np.cos(np.radians(a)), np.sin(np.radians(a))
    for t in np.linspace(0, np.pi / 2, 9): d = hc * (1 - np.cos(t) ** (2 / p) if t < 1.57 else 1); G.append(np.c_[b.fa + x + c * (R0 - d), b.RF + y + q * (R0 - d), w * nar * np.sin(t) ** (2 / p)])
    for k in (.08, .2, .35, .55, .78, 1.0): d = hc + skirt * k; G.append(np.c_[b.fa + x + c * (R0 - d), b.RF + y + q * (R0 - d), (w + (zs - w) * min(1, k * 3.5)) * nar + flare * k])
    M = grid(A(G), mat); cc = M.V[M.F].mean(1) - [b.fa, b.RF, 0]; M._fix((fnorm(M.V, M.F) * cc).sum() < 0); keep(M, P)
    for o, m in reg: tint(M, 'side', o, m)
    for o, dp, m in sink: stamp(M, 'side', o, m, dp, r=.003, wall=m, lim=.1)
    b.half.add(thick(M, .003, 'black')); return M

def rimtape(b, mat='paint', w=.0045, r=.2165, wheels=(0, 1)):
    """coloured ring on the wheel flanges, both sides"""
    for i, W in enumerate((b.wf, b.wr)):
        if i not in wheels: continue
        k = np.unique(W.F[np.isin(W.M.astype(str), ['rim', 'rim2', 'tyre'])]); V = W.V[k]; d = np.hypot(V[:, 0], V[:, 1])
        for s in (1, -1): q = (np.abs(d - r) < .010) & (V[:, 2] * s > 0); z = np.abs(V[q, 2]).max() + .0008; a = np.linspace(0, 2 * np.pi, 61); M = grid(np.stack([np.c_[np.cos(a) * e, np.sin(a) * e, np.full(61, z * s)] for e in (r - w / 2, r + w / 2)]), mat); M._fix((fnorm(M.V, M.F)[:, 2] * s).sum() < 0); W.add(M)

def panel(b, P, Z, mat='paint', **k):
    """fair() straight onto the bike"""
    M = fair(P, Z, mat, **k); b.half.add(M); return M

def three(a=.062, b=.030, c=.034, mat='rim', t=.50, n=3, foot=.07, **k):
    """three broad spokes that spread where they meet the rim"""
    return dict(n=n, arms=[[(0, 0, a, 0, .036), (t, 0, b, .55, .032), (.80, 0, c, .95, .026), (.93, 0, (c + foot) / 2, .95, .026), (1, 0, foot, .85, .024)]], mat=mat, lip=.012, tip=.018, **k)

def rotor(W, R, z, mat='disc', arms=6, hubr=.045, wave=0, inner=.74):
    """floating disc: drilled ring, slim carrier with V-shaped arms, a button at every fixing"""
    t = .0026; n = 72; a = np.linspace(0, 2 * np.pi, n + 1); wv = 1 + wave * np.sin(a * 18); S = np.zeros((5, n + 1, 3)); big = R > .13; inner = inner if big else .66
    for i, (r, zz, w) in enumerate(((R * inner, z - t, 0), (R, z - t, 1), (R, z + t, 1), (R * inner, z + t, 0), (R * inner, z - t, 0))): q = r * (wv if w else 1); S[i] = np.c_[np.cos(a) * q, np.sin(a) * q, np.full(n + 1, zz)]
    M = grid(S, mat); W.add(M if (fnorm(M.V, M.F)[:, 2] * (M.V[M.F].mean(1)[:, 2] - z)).sum() > 0 else Mesh(M.V, M.F[:, ::-1], mat)); m = 10 if big else 6; ro, ri = R * (inner - .015), R * (.44 if big else .40); c = lambda q, r: (np.cos(q) * r, np.sin(q) * r)
    W.add(plate([c(q, ri * 1.06) for q in np.arange(24) * np.pi / 12], z - t * .8, z + t * .8, 'dark', 0, [[c(q, max(.030, ri * .66)) for q in np.arange(16) * np.pi / 8]]))
    for k in range(m):
        for g in (-1, 1): q0 = 2 * np.pi * (k + .5) / m; q1 = q0 + g * np.pi / m * .92; P = A([c(q0 + g * .02, ri), c(q1, ro + .006)]); e = P[1] - P[0]; e /= np.linalg.norm(e); nn = A([-e[1], e[0]]) * (.0058 if big else .007); W.add(plate([P[0] - nn * 1.2, P[1] - nn, P[1] + nn, P[0] + nn * 1.2], z - t * .7, z + t * .7, 'dark'))
        q = 2 * np.pi * k / m; b0 = lathe([(.0005, t * 1.9), (.0042, t * 1.9), (.0066, t * 1.5), (.0072, 0)], 10, 'metal'); b0.add(lathe([(.0005, -t * 1.9), (.0042, -t * 1.9), (.0066, -t * 1.5), (.0072, 0)], 10, 'metal')); W.add(b0.move((*c(q, ro + .004), z)))

def amirror(b, foot, c, P, mat='gloss', depth=.055, blade=.034, lamp=None, bend=.012, inset=.88, yaw=0, r=.012, arm=True):
    """angular mirror: P = outline of the glass seen from behind, (out, up) round c; the housing narrows forwards; lamp = outline of an indicator on its front"""
    P = rounded(P, r); m = A(P).mean(0); S = [np.c_[np.full(len(P), x), m[1] + (P[:, 1] - m[1]) * k + dy, m[0] + (P[:, 0] - m[0]) * k] for x, k, dy in ((.0, .97, 0), (-depth * .12, 1.0, 0), (-depth * .55, .93, 0), (-depth * .88, .70, .001), (-depth, .42, .002))]; M = loft(S, mat, (0, 1), .03)
    g = Mesh(np.vstack([S[0], np.c_[np.full(len(P), -.004), m[1] + (P[:, 1] - m[1]) * inset, m[0] + (P[:, 0] - m[0]) * inset]]), [[i, (i + 1) % len(P), len(P) + (i + 1) % len(P)] for i in range(len(P))] + [[i, len(P) + (i + 1) % len(P), len(P) + i] for i in range(len(P))], 'black'); g._fix(fnorm(g.V, g.F)[:, 0].sum() < 0); M.add(g)
    q = plate([(z, y) for z, y in np.c_[m[0] + (P[:, 0] - m[0]) * inset, m[1] + (P[:, 1] - m[1]) * inset]], -.0045, -.0035, 'mirror'); M.add(Mesh(q.V[:, [2, 1, 0]], q.F[:, ::-1], 'mirror'))
    if lamp:
        Q = A(lamp, float); L = np.c_[np.interp(np.hypot(*(Q - m).T), [0, np.hypot(*(P - m).T).max()], [-depth * 1.01, -depth * .80]), Q[:, 1], Q[:, 0]]; o = L.mean(0) + (-.004, 0, 0); n = len(L); I = Mesh(np.vstack([L + (.010, 0, 0), L, [o]]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)] + [[n + i, n + (i + 1) % n, 2 * n] for i in range(n)], 'clear'); I._fix((fnorm(I.V, I.F) * (I.V[I.F].mean(1) - L.mean(0) - (.006, 0, 0))).sum() < 0); M.add(I)
    if yaw: M.rot('y', yaw)
    b.half.add(M.move(c)); f = A(foot, float); e = A(c, float) + (-depth * .45, m[1], P[:, 0].min() + .012)
    if arm: k = f + (e - f) * .55 + (0, bend, 0); b.half.add(loft([[(p[0] + x * q, p[1] + y * q, p[2]) for x, y in [(-blade * .5, -.005), (blade * .1, -.0085), (blade * .5, -.003), (blade * .5, .004), (blade * .1, .0085), (-blade * .5, .005)]] for p, q in ((f - (0, 0, .01), 1.35), (f + (e - f) * .10, 1.05), (k, .85), (e, .80))], mat, (1, 1), .03))

def cover(b, c, R, side=1, mat='gloss', kind='dome', bolts=8, flange=.012, h=.030, capm='metal', cap=.36, ribs=0):
    """round engine cover at c = (x, y, z of its foot): flange with bolts, raised middle"""
    pr = {'dome': [(.001, h), (R * .52, h), (R * .78, h * .82), (R * .93, h * .35), (R * .96, flange), (R * 1.08, flange), (R * 1.10, flange - .004), (R * 1.10, -.02)], 'flat': [(.001, h * .80), (R * .60, h * .80), (R * .64, h), (R * .84, h), (R * .92, h * .75), (R * .95, flange), (R * 1.08, flange), (R * 1.10, flange - .004), (R * 1.10, -.02)], 'step': [(.001, h * .86), (R * .30, h * .86), (R * .32, h), (R * .62, h * .96), (R * .66, h * .74), (R * .88, h * .66), (R * .95, flange), (R * 1.08, flange), (R * 1.10, flange - .004), (R * 1.10, -.02)]}[kind]; M = lathe(pr, 44, mat)
    if cap: M.add(lathe([(.001, h + .004), (R * cap * .90, h + .004), (R * cap, h + .001), (R * cap, h - .006)], 30, capm))
    for i in range(bolts): q = 2 * np.pi * (i + .3) / bolts; M.add(lathe([(.0004, .006), (.0048, .006), (.0056, .0), (.0056, -.01)], 6, 'metal').move((np.cos(q) * R * 1.02, np.sin(q) * R * 1.02, flange)))
    for i in range(ribs): q = 2 * np.pi * i / ribs; M.add(box((0, 0, 0), (R * .36, .006, .006), mat, .002).rot('z', np.degrees(q)).move((np.cos(q) * R * .72, np.sin(q) * R * .72, h * .78)))
    b.full.add(M.scale((1, 1, side)).move((c[0], c[1], side * c[2])))

def motor(b, parts, ports=None, n=4, pitch=.085, crank=None):
    """engine from outlines traced in the side view: parts = [(outline, half width, material, bevel)]; ports = (x, y) of the exhaust ports. Returns them as points"""
    for P, w, m, bv in parts: b.full.add(plate(rounded(P, .010), -w, w, m, bv))
    b.ew = max(q[1] for q in parts); b.crank = crank or tuple(A(parts[0][0]).mean(0)); return [(ports[0], ports[1], (i - (n - 1) / 2) * pitch) for i in range(n)] if ports else None

def can3(b, S, mat='metal', cap='metal', open_=.80, depth=.030, lip=.012, holes=((0, 0, .030),), n=40, step=.03, skew=0, tip='metal', inner='exh', exh=True):
    """silencer with a deep open end: S as in can2; open_ = opening against the shell's size; holes = (across, up, radius) of the pipes seen inside"""
    P = A([q[:3] for q in S], float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; a = np.arange(n) / n * 2 * np.pi; c, s = np.cos(a), np.sin(a)
    def ring(i, k=1., off=0.):
        x, y, z, w, h = S[i][:5]; p = S[i][5] if len(S[i]) > 5 else 2.4; t = np.radians(S[i][6]) if len(S[i]) > 6 else 0; e = T[i]; sd = np.array([0, 0, 1.]) - e * e[2]; sd /= np.linalg.norm(sd); up = np.cross(sd, e); up = up if up[1] > 0 else -up; sd, up = sd * np.cos(t) + up * np.sin(t), up * np.cos(t) - sd * np.sin(t); u = np.sign(c) * abs(c) ** (2 / p) * w * k; v = np.sign(s) * abs(s) ** (2 / p) * h * k; return P[i] + e * off + u[:, None] * sd + v[:, None] * up - (e * (skew if i in (-1, len(S) - 1) else 0))[None] * v[:, None], (sd, up, e)
    M = loft([ring(i)[0] for i in range(len(S))], mat, (1, 0), step); M.add(loft([ring(-1, 1.006, -.010)[0], ring(-1, 1.012, -.006)[0], ring(-1, 1.012, lip * .5)[0], ring(-1, (1 + open_) / 2 + .03, lip)[0], ring(-1, open_, lip * .9)[0]], cap, (0, 0), .05, crease=(1, 2))); e0, (sd, up, e) = ring(-1)
    f = lambda k, o: ring(-1, k, o)[0]; q = [f(open_, lip * .9), f(open_ * .97, -.004), f(open_ * .94, -depth)]; W = grid(np.stack([np.vstack([r, r[:1]]) for r in q]), cap); W._fix((fnorm(W.V, W.F) * (W.V[W.F].mean(1) - P[-1])).sum() > 0); W.M[len(W.M) // 2:] = inner; M.add(W); D = Mesh(np.vstack([q[-1], q[-1].mean(0)[None]]), [[i, (i + 1) % n, n] for i in range(n)], inner); D._fix((fnorm(D.V, D.F) @ e).sum() < 0); M.add(D)
    for u, v, r in holes:
        o = P[-1] + sd * u + up * v - e * (skew * v + depth * .35); t = lathe([(r, -depth * .7), (r, 0), (r * .96, .002), (r * .90, 0), (r * .90, -depth * .6)], 26, tip, 'x'); t.rot('z', np.degrees(np.arctan2(e[1], np.hypot(e[0], e[2])))).rot('y', -np.degrees(np.arctan2(e[2], e[0]))).move(o); M.add(t)
        if exh: o2 = P[-1] + sd * u + up * v + e * (lip - skew * v); b.meta['exh'] = b.meta.get('exh', []) + [[round(float(o2[0]), 4), round(float(o2[1]), 4), round(float(o2[2]), 4), round(float(2 * r), 4)]]; b.meta['exdir'] = [round(float(v_), 3) for v_ in e]
    b.full.add(M); return M

def pegs(b, a, c, e, r=.010, z=(.118, .128, .150), peg=(.020, .060, .028)):
    """passenger footrest bracket: tubes from a and c (x, y) to e and the folded peg"""
    b.half.add(tube([(*a, z[0]), ((a[0] + e[0]) / 2, (a[1] + e[1]) / 2, z[1] + .006), (*e, z[2])], r, 'black', 10, .05)); b.half.add(tube([(*c, z[0]), ((c[0] + e[0]) / 2, (c[1] + e[1]) / 2, z[1]), (*e, z[2])], r, 'black', 10, .05)); b.half.add(tube([(e[0], e[1] + .004, z[2] - .004), (e[0] + peg[0], e[1] + peg[1], z[2] + peg[2])], [.013, .011], 'rubber', 10, .05)); bolt(b, [(*a, z[0] + .010), (*c, z[0] + .010)], .009, .003)

def screen(b, base, top, bulge=.012, mat='screen', edge='black', rows=1):
    """windscreen between its foot line and its upper edge (same number of points), slightly blown"""
    B, T = A(base, float), A(top, float); m = (B + T) / 2; d = T - B; n = np.c_[-d[:, 1], d[:, 0], np.zeros(len(d))]; n /= np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]; n = np.where(n[:, 1:2] < 0, -n, n) * np.where((n[:, 0:1] > 0) & (n[:, 1:2] < .3), -1, 1); w = np.linspace(1, 0, len(B))[:, None] ** .5
    b.half.add(shell([[tuple(p) for p in q] for q in (B, m + n * bulge * w, T)], mat, (), .025, to=(B[:, 0].max() + .10, B[:, 1].mean() - .05), back=False)); b.half.add(tube([tuple(p) for p in T], .0030, edge, 6, .03))

def circ(x, y, r, n=12): return [(x + r * np.cos(t), y + r * np.sin(t)) for t in np.arange(n) * 2 * np.pi / n]

def closeup(b, M, L, mat='black', inset=(0, 0), k=.96, step=.02, z0=0, bow=0):
    """bridges the two halves of a body along an open line of the side view (rear face, belly): as wide as the half shell M is there"""
    P = curve(L, step); c = M.V[M.F].mean(1)[:, :2]; V = M.V[np.unique(M.F)]; W = []
    for p in P: d = np.hypot(*(V[:, :2] - p).T); q = d < max(.022, d.min() + .008); W.append(V[q, 2].max())
    W = gaussian_filter1d(np.maximum(A(W), z0), 1.0, mode='nearest') * k; t = np.linspace(-1, 1, 7); G = np.stack([np.c_[P[:, 0] + inset[0] + bow * (1 - q * q), np.full(len(P), 0) + P[:, 1] + inset[1], W * q] for q in t]); m = grid(G, mat); o = c.mean(0); m._fix((fnorm(m.V, m.F)[:, :2] * (m.V[m.F].mean(1)[:, :2] - o)).sum() < 0); b.full.add(m)

def hexes(b, M, P, r=.020, w=.0026, mat='paint', a=-12):
    """honeycomb of thin lines laid on M inside an outline of the side view"""
    P = A(P, float); q = np.radians(a); R0 = A([[np.cos(q), -np.sin(q)], [np.sin(q), np.cos(q)]]); c = P.mean(0); E = set(); n = int(np.ptp(P, 0).max() / r) + 2
    for i in range(-n, n):
        for j in range(-n, n):
            o = A([(i + j * .5) * r * 3 ** .5, j * r * 1.5]); V = [tuple(np.round(o + r * A([np.sin(t), np.cos(t)]), 4)) for t in np.arange(6) * np.pi / 3]
            for u, v in zip(V, V[1:] + V[:1]): E.add(tuple(sorted((u, v))))
    E = A([(u, v) for u, v in E], float); G = E @ R0.T + c; ok = (psd(G[:, 0], P) > -.002) & (psd(G[:, 1], P) > -.002); G = G[ok]; H, N = cast(M, 'side', G.reshape(-1, 2)); H = H.reshape(-1, 2, 3); N = N.reshape(-1, 2, 3); g = ~np.isnan(H).any((1, 2)); H, N = H[g], N[g]; d = H[:, 1] - H[:, 0]; X = np.cross(d, N[:, 0]); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; h = X * w / 2; L = N * .0010
    V = np.stack([H[:, 0] - h + L[:, 0], H[:, 0] + h + L[:, 0], H[:, 1] + h + L[:, 1], H[:, 1] - h + L[:, 1]], 1).reshape(-1, 3); k = np.arange(len(H))[:, None] * 4; F = np.vstack([k + [0, 1, 2], k + [0, 2, 3]]); m = Mesh(V, F, mat); m._fix(fnorm(m.V, m.F)[:, 2].sum() < 0); b.half.add(m)

def boxcan(b, S, mat='metal'):
    """flat pre-silencer under the engine: S = [(x, y, z, half width, half height)]"""
    b.full.add(loft([[(x, y + h * c, z + w * d) for c, d in ((-1,-.7),(-1,.7),(-.5,1),(.5,1),(1,.7),(1,-.7),(.5,-1),(-.5,-1))] for x, y, z, w, h in S], mat, (1, 1), .03))

def small_ninja(b, four=False):
    """ZX-25R and ZX-4RR: one body, two liveries and silencers (second round, traced from photographs)"""
    sarm(b, [(1.120,.360),(1.130,.450),(1.360,.459),(1.420,.455),(1.470,.435),(1.560,.372),(1.690,.326),(1.728,.318),(1.735,.272),(1.700,.258),(1.640,.264),(1.500,.332),(1.440,.362),(1.380,.362)], .094, .124, 'black', brace=(1.18,.41,.10,.06)); b.chain((1.09,.390), r=(.036,.09)); b.shock((1.10,.600), (1.30,.500), 0, .032, 'spring'); hugger(b, 58, 128, .080, gap=.018, skirt=.02)
    port = motor(b, [([(.840,.300),(.850,.420),(.900,.480),(.990,.500),(1.080,.470),(1.095,.330),(1.050,.255),(.930,.250)], .140, 'case', .016), ([(.830,.440),(.760,.600),(.880,.650),(.950,.470)], .150, 'case', .008), ([(.768,.590),(.720,.690),(.740,.720),(.840,.750),(.870,.730),(.890,.640)], .156, 'case', .010), ([(.860,.270),(.880,.190),(1.040,.190),(1.080,.270)], .095, 'dark', .012)], (.745,.625), 4, .070)
    cover(b, (.990,.375,.150), .084, 1, 'case', 'dome', 10, cap=0, ribs=7, h=.032); cover(b, (.880,.350,.150), .070, -1, 'case', 'step', 8, cap=0); cover(b, (.905,.430,.140), .045, 1, 'case', 'flat', 5, h=.022, cap=.3, capm='black'); core(b, [(.62,.83),(.72,.60),(.94,.48),(1.05,.46),(1.05,.67),(.95,.78)], .095)
    [b.full.add(tube([(.90,.545,z),(.835,.520,z + .004),(.800,.500,z)], .020, 'metal', 12, .05)) for z in (.120, .150)]; b.half.add(tube([(.96,.51,.13),(.90,.555,.150),(.80,.585,.165),(.72,.55,.160)], .015, 'rubber', 10, .03))
    pipes4(b, port, (.93,.170,.02), .0155, 'titan', front=.690, low=.185); b.full.add(tube([(.72,.170,.02),(.80,.160,.02),(.90,.168,.02)], .030, 'titan', 16, .04)); b.full.add(tube([(.89,.168,.02),(.90,.168,.02),(1.05,.168,.02),(1.07,.168,.02)], [.034,.040,.040,.032], 'metal', 18, .05))
    if four:
        b.full.add(tube([(1.05,.170,.02),(1.18,.200,.075),(1.32,.265,.130),(1.42,.315,.160)], .024, 'metal', 16, .04)); can3(b, [(1.410,.330,.168,.030,.045,4), (1.470,.375,.176,.042,.062,5), (1.60,.452,.186,.048,.070,5), (1.72,.522,.193,.047,.069,5), (1.785,.560,.197,.040,.058,4.5)], 'metal', 'metal', .74, .032, skew=.16, holes=((0, .010, .021),))
        panel(b, [(1.215,.232),(1.300,.262),(1.380,.300),(1.470,.340),(1.515,.370),(1.530,.425),(1.560,.470),(1.545,.520),(1.500,.500),(1.420,.420),(1.340,.345),(1.270,.300),(1.200,.275)], [(1.22,.25,.136),(1.35,.30,.190),(1.45,.36,.232),(1.52,.40,.244),(1.54,.50,.246),(1.42,.40,.228)], 'black', roll=(.012,.009), crease=[([(1.22,.255),(1.36,.320),(1.46,.400),(1.54,.490)], .006, .03, .03)], sink=[(circ(1.470,.392,.012), .008, 'gap'), (circ(1.330,.296,.011), .008, 'gap')])
    else:
        boxcan(b, [(1.045,.168,.02,.05,.022),(1.080,.170,.02,.10,.030),(1.180,.172,.03,.12,.032),(1.270,.178,.03,.12,.030),(1.322,.192,.03,.10,.016)], 'metal')
        can3(b, [(1.135,.240,.100,.018,.018,2.4), (1.180,.232,.114,.036,.040,2.3), (1.250,.232,.124,.049,.054,2.2), (1.320,.256,.131,.052,.056,2), (1.400,.304,.138,.046,.050,2), (1.420,.314,.140,.043,.047,2)], 'metal', 'metal', .80, .030, skew=.42, holes=((0, 0, .020),))
        b.full.add(plate(rounded([(1.345,.236),(1.290,.212),(1.240,.186),(1.210,.196),(1.205,.240),(1.280,.262),(1.330,.262)], .008), .158, .168, 'metal', .004)); b.full.add(tube([(1.237,.204,.166),(1.237,.204,.174)], .011, 'dark', 14, .1)); b.full.add(tube([(1.312,.238,.167),(1.300,.232,.169)], .007, 'gap', 8, .1))
    radiator(b, (.560,.660), (.655,.340), .150); shroud(b, (.560,.665), (.655,.345), .150, .222, .186)
    # frame, subframe
    panel(b, [(1.150,.622),(1.060,.642),(.965,.684),(.90,.66),(.860,.600),(.880,.582),(.990,.555),(1.060,.530),(1.086,.500),(1.100,.440),(1.096,.340),(1.095,.268),(1.146,.268),(1.150,.380),(1.156,.480),(1.146,.550)], [(1.14,.60,.128),(1.05,.60,.138),(.92,.62,.142),(1.12,.50,.132),(1.12,.40,.130),(1.12,.28,.128)], 'frame', roll=(.014,.012)); b.half.add(tube([(1.118,.391,.118),(1.118,.391,.142)], .021, 'metal', 20, .2)); b.half.add(tube([(1.118,.391,.136),(1.118,.391,.146)], .010, 'black', 12, .2))
    trellis(b, [[(1.10,.635,.120),(1.22,.665,.112),(1.40,.700,.095),(1.56,.800,.070)], [(1.14,.560,.122),(1.250,.600,.118),(1.340,.655,.110),(1.44,.735,.090)], [(1.20,.655,.114),(1.250,.600,.118)]], .0125, 'black'); pegs(b, (1.336,.652), (1.256,.602), (1.440,.525), peg=(.045,.055,.026)); b.full.add(plate(rounded([(1.10,.66),(1.42,.685),(1.40,.610),(1.12,.600)], .01), -.075, .075, 'black', .006)); bolt(b, [(1.168,.426,.134),(1.158,.350,.134)], .009, .004)
    # tank
    T = hull([(.654, [(.876,0),(.876,.034),(.874,.064),(.868,.084),(.852,.086)]), (.690, [(.905,0),(.904,.044),(.895,.084),(.868,.112),(.835,.112)]), (.760, [(.930,0),(.929,.054),(.913,.102),(.868,.140),(.815,.132)]), (.850, [(.958,0),(.956,.060),(.934,.112),(.872,.150),(.800,.142)]), (.930, [(.974,0),(.972,.060),(.944,.112),(.868,.146),(.780,.138)]), (.990, [(.975,0),(.972,.056),(.938,.104),(.850,.134),(.760,.132)]), (1.050, [(.930,0),(.927,.052),(.892,.095),(.812,.122),(.735,.126)]), (1.110, [(.872,0),(.869,.047),(.838,.083),(.775,.110),(.725,.118)]), (1.155, [(.800,0),(.798,.043),(.786,.072),(.760,.100),(.725,.114)]), (1.200, [(.770,0),(.769,.040),(.762,.068),(.745,.096),(.725,.108)])], 'paint', {2:.8})
    keep(T, [(.645,.872),(.67,.95),(.85,1.04),(1.18,1.04),(1.172,.790),(1.165,.779),(1.090,.738),(1.000,.773),(.925,.809),(.830,.829),(.750,.840),(.690,.850),(.650,.862)]); tint(T, 'side', [(1.163,.779),(1.135,.805),(1.110,.822),(1.080,.829),(1.030,.825),(.940,.812),(1.000,.778),(1.090,.746)], 'gloss')
    if four: tint(T, 'side', [(1.127,.796),(1.120,.804),(1.020,.784),(1.035,.774)], 'caliper'); tint(T, 'side', [(1.112,.782),(1.075,.782),(1.040,.768),(1.088,.752)], 'paint')
    else: tint(T, 'side', [(1.105,.788),(1.090,.798),(1.010,.782),(1.025,.774)], 'paint3'); tint(T, 'side', [(1.165,.780),(1.135,.803),(1.125,.806),(1.140,.770)], 'paint3')
    b.half.add(thick(T)); b.full.add(lathe([(.001,.012),(.034,.012),(.040,.004),(.045,-.004)], 34, 'metal' if four else 'black', 'y').rot('z', -10).move((.880, .966, 0))); b.full.add(lathe([(.001,.0145),(.024,.0145),(.026,.011)], 30, 'dark', 'y').rot('z', -10).move((.880, .966, 0)))
    # seat, tail
    sq = .020 if four else .006; seatpad(b, [(x, y + sq * k, w, lo) for (x, y, w, lo), k in zip([(1.145,.768,.055,.752),(1.170,.778,.085,.738),(1.240,.779,.116,.727),(1.310,.783,.130,.724),(1.380,.803,.128,.742),(1.430,.822,.112,.765),(1.462,.818,.086,.800)], (.3, .8, 1, 1, .9, .6, .2))])
    seatpad(b, [(1.448,.820,.052,.805),(1.480,.872,.062,.846),(1.510,.925,.072,.885),(1.540,.947,.078,.905),(1.580,.958,.074,.925),(1.680,.970,.062,.946),(1.772,.984,.034,.972)])
    if not four: panel(b, [(1.572,.940),(1.580,.958),(1.700,.972),(1.780,.984),(1.768,.972),(1.640,.935),(1.535,.904),(1.545,.924)], [(1.55,.91,.086),(1.58,.955,.074),(1.68,.965,.066),(1.77,.98,.042),(1.65,.94,.078)], 'paint', roll=(.006,.004)); b.half.add(hull([(1.565, [(.962,0),(.961,.040),(.957,.066),(.950,.074)]), (1.68, [(.975,0),(.974,.034),(.970,.056),(.964,.064)]), (1.782, [(.988,0),(.987,.020),(.984,.032),(.979,.038)])], 'paint', {}, .03))
    TL = hull([(1.080, [(.70,0),(.700,.070),(.695,.100),(.670,.114),(.650,.110),(.650,0)]), (1.250, [(.735,0),(.735,.078),(.730,.112),(.695,.126),(.655,.116),(.652,0)]), (1.400, [(.780,0),(.780,.074),(.774,.106),(.725,.122),(.672,.104),(.668,0)]), (1.500, [(.880,0),(.880,.062),(.872,.092),(.810,.112),(.738,.090),(.732,0)]), (1.600, [(.930,0),(.930,.056),(.922,.084),(.870,.100),(.800,.076),(.795,0)]), (1.700, [(.962,0),(.962,.042),(.954,.066),(.912,.084),(.855,.064),(.850,0)]), (1.780, [(.982,0),(.982,.024),(.975,.042),(.950,.058),(.905,.050),(.900,0)]), (1.822, [(.990,0),(.990,.012),(.984,.022),(.974,.030),(.962,.026),(.960,0)])], 'paint', {2:.8, 3:.6}, .020); blunt(TL, 1.52, 1.79, 1.6)
    keep(TL, [(1.830,.996),(1.770,.976),(1.650,.938),(1.540,.902),(1.500,.872),(1.450,.800),(1.420,.754),(1.340,.729),(1.280,.722),(1.120,.663),(1.095,.654),(1.240,.657),(1.330,.674),(1.410,.681),(1.450,.699),(1.520,.749),(1.620,.819),(1.700,.856),(1.765,.918),(1.805,.965)]); tint(TL, 'side', [(1.460,.700),(1.415,.683),(1.33,.675),(1.24,.659),(1.10,.655),(1.30,.700),(1.43,.735)], 'paint'); tint(TL, 'side', [(1.740,.923),(1.700,.921),(1.550,.874),(1.500,.814),(1.550,.834),(1.650,.880)], 'gloss')
    tint(TL, 'side', [(1.700,.910),(1.660,.902),(1.545,.862),(1.530,.848),(1.560,.853)], 'caliper' if four else 'paint3'); tint(TL, 'side', [(1.824,.984),(1.803,.960),(1.763,.914),(1.722,.882),(1.742,.912),(1.788,.962),(1.812,.990)], 'red'); closeup(b, TL, [(1.823,.988),(1.803,.962),(1.763,.916),(1.700,.858),(1.620,.823),(1.520,.753)], bow=-.004); b.half.add(thick(TL))
    b.full.add(plate([(1.12,.70),(1.44,.690),(1.60,.79),(1.66,.835),(1.74,.90),(1.60,.90),(1.45,.78),(1.30,.72)], -.060, .060, 'black')); taillamp(b, 1.777, .924, .078, .040, 'mask', slope=.88, sweep=.030, led=.0050); platearm(b, [(1.660,.832,.046),(1.750,.820,.042),(1.860,.808,.038),(1.912,.745,.032)], ang=26, ik=.56, iz=.120, iy=-.01)
    # nose
    N = [[(.176,.668,0),(.160,.664,.024),(.172,.668,.060),(.188,.664,.092),(.224,.672,.122),(.250,.698,.138),(.270,.722,.152)],
         [(.174,.704,0),(.174,.699,.022),(.183,.700,.060),(.196,.712,.090),(.220,.727,.115),(.250,.728,.138),(.284,.738,.165)],
         [(.155,.757,0),(.160,.757,.020),(.180,.760,.060),(.215,.762,.105),(.255,.758,.142),(.290,.755,.176),(.360,.766,.224)],
         [(.168,.775,0),(.176,.778,.028),(.200,.790,.070),(.240,.805,.115),(.290,.820,.160),(.345,.830,.200),(.420,.832,.240)],
         [(.215,.825,0),(.218,.826,.040),(.245,.845,.085),(.290,.862,.130),(.340,.877,.170),(.395,.888,.205),(.462,.868,.238)],
         [(.250,.868,0),(.254,.868,.050),(.285,.890,.085),(.320,.910,.115),(.355,.925,.145),(.385,.930,.168),(.404,.918,.188)],
         [(.264,.880,0),(.280,.893,.055),(.320,.930,.085),(.350,.955,.108),(.378,.972,.126),(.400,.976,.140),(.414,.970,.152)]]
    C = shell(N, 'paint', {1:.5, 2:.5, 3:.4, 4:.3}, .018, to=(.4,.82)); keep(C, [(.12,.757),(.12,.655),(.172,.655),(.228,.682),(.262,.721),(.283,.742),(.355,.763),(.392,.800),(.463,.868),(.435,.890),(.402,.918),(.407,.955),(.425,.985),(.30,1.0),(.14,.85)]); notch(C, .664, .024)
    if four:
        for o, m in (([(.436,.892),(.400,.925),(.330,.900),(.262,.835),(.285,.825),(.36,.855)], 'gloss'), ([(.400,.915),(.380,.920),(.338,.895),(.278,.838),(.292,.832),(.350,.880)], 'caliper'), ([(.462,.867),(.445,.880),(.395,.835),(.375,.79),(.395,.800)], 'gloss')): tint(C, 'side', o, m)
    else: tint(C, 'side', [(.436,.892),(.408,.906),(.330,.868),(.236,.812),(.252,.807),(.345,.840)], 'gloss'); tint(C, 'side', [(.430,.889),(.424,.892),(.340,.848),(.245,.811),(.252,.808),(.345,.842)], 'paint3')
    tint(C, 'front', [(-.01,.90),(.050,.90),(.080,.892),(.078,.868),(.034,.806),(.014,.790),(-.01,.788)], 'gloss', -.2); stamp(C, 'front', [(-.01,.862),(.054,.866),(.060,.857),(.022,.806),(-.01,.800)], 'grille', .030, r=.004, wall='gloss', lim=-.2)
    C0 = frontlamp(b, C, [(.022,.753),(.060,.777),(.120,.798),(.196,.826),(.190,.802),(.152,.745),(.138,.723),(.078,.730),(.042,.718),(.029,.721),(.019,.742)], ((.053,.747), .044, .030, 4, 'clear'), ((.108,.763), .048, .038, 6, 'bulb'))
    lampribs(b, C0, ([(.081,.780),(.080,.733)], [(.136,.798),(.134,.727)], [(.163,.808),(.152,.752)]), [(.060,.771),(.120,.791),(.184,.815)])
    panel(b, [(.392,.922),(.402,.918),(.408,.955),(.425,.980),(.447,1.003),(.470,1.014),(.508,1.023),(.518,1.044),(.535,1.062),(.512,1.052),(.455,1.028),(.405,1.004),(.372,.982),(.380,.95)], [(.38,.95,.132),(.40,.93,.166),(.41,.96,.156),(.41,1.0,.128),(.46,1.02,.140),(.51,1.03,.158),(.535,1.06,.158)], 'paint', roll=(.006,.004), reg=[([(.51,1.052),(.52,1.040),(.42,.995),(.40,1.0)], 'caliper')])
    base = [(.252,.872,0),(.262,.880,.045),(.300,.914,.078),(.345,.952,.104),(.395,.990,.124),(.455,1.024,.140),(.515,1.050,.152)]
    screen(b, base, [(.478,1.100,0),(.481,1.099,.040),(.489,1.094,.074),(.501,1.086,.102),(.514,1.076,.126),(.526,1.068,.144),(.534,1.061,.154)], .014); cockpit(b, base[:6])
    # fairing
    Z = [(.27,.72,.150),(.355,.763,.224),(.42,.757,.252),(.50,.77,.262),(.60,.76,.255),(.45,.66,.257),(.30,.68,.178),(.24,.68,.130),(.36,.67,.216),(.50,.57,.236),(.60,.60,.258),(.75,.57,.245),(.65,.45,.240),(.80,.49,.228),(.62,.35,.200),(.75,.38,.225),(.94,.38,.205),(.61,.16,.125),(.75,.25,.190),(.75,.165,.140),(.92,.26,.185),(.95,.19,.135),(1.0,.34,.200),(1.1,.26,.165),(1.18,.19,.135)]
    if four: reg = [([(.735,.587),(.725,.590),(.612,.505),(.792,.508)], 'paint'), ([(.800,.488),(.620,.492),(.625,.483),(.712,.450)], 'paint'), ([(.703,.638),(.688,.646),(.632,.575),(.515,.548),(.528,.533),(.645,.555)], 'caliper'), ([(.712,.625),(.706,.632),(.650,.548),(.545,.524),(.552,.516),(.660,.538)], 'paint'), ([(.760,.362),(.700,.352),(.610,.318),(.600,.140),(.95,.185),(1.22,.170),(1.17,.24),(1.10,.300),(1.07,.27),(.90,.285)], 'paint'), ([(1.050,.236),(.905,.214),(.760,.180),(.800,.170),(.92,.190),(1.22,.180),(1.15,.232)], 'caliper'), ([(1.052,.250),(1.048,.238),(.905,.216),(.735,.176),(.720,.176),(.90,.228)], 'paint3')]
    else: reg = [([(.505,.747),(.470,.750),(.390,.720)], 'paint'), ([(.440,.755),(.400,.758),(.290,.705),(.262,.680),(.420,.727)], 'paint3'), ([(.662,.692),(.636,.706),(.440,.662),(.520,.656)], 'paint3'), ([(.778,.530),(.766,.540),(.660,.503),(.695,.500)], 'paint4'), ([(.986,.352),(.940,.385),(.868,.347),(.925,.322)], 'paint'), ([(1.002,.343),(.990,.353),(.930,.322),(.955,.313)], 'caliper'), ([(.896,.307),(.835,.331),(.715,.275),(.681,.200)], 'paint'), ([(.922,.295),(.904,.306),(.680,.191),(.660,.140),(.905,.265)], 'caliper')]
    M = panel(b, [(.268,.722),(.283,.740),(.355,.761),(.420,.758),(.500,.770),(.600,.760),(.660,.710),(.700,.650),(.750,.570),(.800,.495),(.860,.450),(.940,.395),(1.003,.346),(.975,.316),(.925,.300),(.905,.262),(.940,.250),(1.050,.250),(1.090,.282),(1.150,.266),(1.196,.186),(1.080,.187),(.900,.183),(.800,.160),(.700,.155),(.608,.150),(.625,.320),(.605,.400),(.550,.475),(.500,.530),(.475,.565),(.420,.610),(.340,.655),(.260,.668),(.232,.673)], Z, 'paint2', step=.030, thr=1e-4, reg=reg, crease=[([(.300,.700),(.420,.690),(.520,.650),(.620,.500),(.660,.390)], .008, .05, .05), ([(.93,.34),(.80,.385),(.66,.480),(.56,.505)], .006, .04, .04)], sink=[([(.875,.432),(.860,.445),(.800,.452),(.738,.450),(.755,.425),(.790,.402),(.845,.410)], .022, 'gap'), ([(.478,.560),(.470,.612),(.423,.652),(.365,.645),(.420,.605)], .006, 'clear'), ([(.905,.232),(.870,.240),(.835,.228),(.775,.198),(.840,.205)], .015, 'gap')])
    b.half.add(plate(rounded([(.865,.430),(.850,.445),(.785,.438),(.768,.426),(.785,.412),(.845,.418)], .003), .200, .222, 'metal', .003)); flush(b, M, [(.478,.560),(.470,.612),(.423,.652),(.365,.645),(.420,.605)], [(.440,.622)])
    if not four: hexes(b, M, [(.735,.640),(.500,.598),(.495,.545),(.512,.505),(.748,.590)], .0165)
    else: [b.half.add(line(M, 'side', q, .0030, 'paint', smoothed=False)) for q in ([(.655,.665),(.500,.640),(.470,.620)], [(.690,.655),(.640,.585),(.600,.610),(.620,.640),(.560,.630)], [(.560,.700),(.460,.672)])]
    ZD = [(.355,.764,.224),(.46,.865,.238),(.42,.78,.246),(.55,.79,.250),(.60,.845,.205),(.74,.828,.170),(.70,.78,.225),(.83,.75,.200),(.89,.79,.168)]
    D = panel(b, [(.355,.765),(.392,.801),(.463,.867),(.500,.857),(.600,.846),(.665,.836),(.740,.828),(.790,.812),(.898,.792),(.832,.750),(.720,.772),(.600,.782),(.500,.782),(.420,.768)], ZD, 'gloss', roll=(.010,.007), step=.028, reg=[([(.898,.794),(.790,.814),(.750,.822),(.655,.800),(.605,.783),(.72,.770),(.832,.749)], 'paint3')] + ([] if four else [([(.755,.809),(.720,.806),(.655,.797),(.600,.783),(.690,.774)], 'paint')])); b.half.add(tube([(.832,.754,.206),(.780,.798,.205),(.735,.824,.190),(.668,.836,.180)], [.003,.008,.007,.003], 'gloss' if four else 'paint', 8, .03))
    M = panel(b, [(1.150,.768),(1.090,.736),(1.000,.771),(.925,.807),(.830,.827),(.745,.838),(.790,.812),(.898,.791),(.832,.749),(.800,.740),(.745,.697),(.800,.590),(.838,.525),(.858,.527),(.862,.545),(.825,.665),(.885,.695),(1.000,.685),(1.085,.675),(1.200,.680),(1.215,.708),(1.152,.732)], [(1.15,.76,.110),(1.09,.73,.130),(1.0,.77,.142),(.90,.80,.160),(.76,.835,.160),(.83,.755,.185),(.75,.70,.205),(.80,.60,.200),(.84,.53,.195),(.9,.72,.180),(1.05,.69,.150),(1.2,.69,.118)], 'black', roll=(.010,.007), step=.028, reg=[([(.973,.760),(.950,.772),(.800,.740),(.804,.722),(.86,.733)], 'paint3'), ([(.856,.555),(.850,.570),(.822,.560),(.832,.545)], 'paint4')] if not four else [([(.995,.768),(.982,.778),(.755,.690),(.765,.676)], 'caliper'), ([(.985,.752),(.975,.760),(.765,.672),(.772,.662)], 'paint')])
    if not four: hexes(b, M, [(1.060,.715),(1.010,.748),(.900,.732),(.880,.708),(1.040,.695)], .0165); hexes(b, M, [(.822,.668),(.790,.675),(.775,.650),(.800,.600),(.832,.605)], .0165)
    panel(b, [(.822,.664),(.885,.692),(.970,.683),(1.032,.616),(1.010,.588),(.900,.610),(.846,.640)], [(.83,.66,.172),(.92,.68,.168),(1.0,.61,.156),(.9,.63,.170)], 'black', roll=(.010,.008), sink=[(circ(.937,.619,.009), .008, 'gap')])
    panel(b, [(.52,.72),(.72,.70),(.70,.56),(.88,.40),(.88,.24),(.68,.20),(.65,.34),(.50,.55)], [(.6,.6,.200),(.8,.33,.150),(.7,.22,.110),(.65,.42,.185)], 'black', step=.05, roll=None)
    amirror(b, (.375,.945,.160), (.360,.995,.366), [(-.080,-.022),(-.074,.018),(-.010,.044),(.040,.046),(.092,-.020),(.088,-.040),(.020,-.046)], 'black', .080, bend=.004, blade=.040)
    fend(b, [(.149,.572),(.150,.580),(.220,.600),(.300,.615),(.400,.612),(.450,.580),(.440,.560),(.360,.530),(.335,.470),(.308,.356),(.280,.347),(.270,.420),(.278,.528),(.215,.574)], 'paint' if four else 'gloss', .066, .094, sink=[([(.355,.575),(.300,.578),(.240,.582),(.330,.560)], .008, 'gap')])
    rearset(b, 1.238, .318, .140, plate_=[(1.155,.42),(1.16,.44),(1.22,.44),(1.27,.42),(1.29,.36),(1.27,.32),(1.20,.30),(1.155,.33)]); sidestand(b, 1.06, .210); b.half.add(plate(rounded([(1.352,.480),(1.340,.484),(1.225,.448),(1.215,.400),(1.262,.372),(1.290,.405)], .008), .140, .146, 'alu', .002))

def flush(b, M, P, at, r=.010, mat='amber'):
    """indicator set flush into a panel: dark rim line, clear cover, bulbs"""
    b.half.add(line(M, 'side', list(P) + [P[0]], .0045, 'gap', smoothed=False))
    for p in at: h, n = cast(M, 'side', A([p], float)); b.half.add(ball(tuple(h[0] - n[0] * r * .35), r, mat, 12))

def nomid(M):
    """drop the walls a stamp across the middle leaves standing in the plane z = 0"""
    k = ~(np.abs(M.V[M.F][:, :, 2]) < 2e-4).all(1); M.F = M.F[k]; M.M = M.M[k]; return M

def pod(b, c, foot, l=.066, h=.026, back=False):
    """slim rectangular LED indicator on a stalk: c = its middle, foot = where the stalk starts"""
    x, y, z = c; s = -1 if not back else 1; O = lambda k, q: [(x + s * k, y + u * h * q, z + v * l * q) for u, v in ((-.5, -.36), (-.5, .30), (-.18, .5), (.22, .5), (.5, .30), (.5, -.36), (.2, -.5), (-.2, -.5))]
    b.half.add(loft([O(-.014, .55), O(-.008, .95), O(.006, 1.0), O(.009, .94)], 'black', (1, 1), .02)); b.half.add(loft([O(.0085, .86), O(.0125, .80)], 'clear', (0, 1), .02)); b.half.add(box((x + s * .0125, y, z), (.0016, h * .34, l * .62), 'amber', .0004)); b.half.add(tube([foot, (x - s * .002, y, z - l * .40)], [.012, .0085], 'black', 10, .05))

def hexlamp(b, x, y, w, h, sl=.6, rim='black', low=True):
    """six-sided projector lamp on the centre plane: raised frame, chrome bowl, projector lens with its white core when it is the low beam; sl = how far it leans back"""
    k = .62; P0 = A([(-w * k, -h / 2), (w * k, -h / 2), (w, 0), (w * k, h / 2), (-w * k, h / 2), (-w, 0)]); Q = lambda k, d: np.c_[x + d + P0[:, 1] * k * sl + .16 * abs(P0[:, 0] * k), y + P0[:, 1] * k, P0[:, 0] * k]; S = [Q(1.16, .050), Q(1.16, .004), Q(1.08, 0), Q(.90, .001), Q(.80, .012), Q(.62, .016)]
    b.full.add(loft(S[:4], rim, (0, 0), .04, crease=(1, 2, 3))); b.full.add(loft(S[3:], 'chrome', (0, 0), .04, crease=(1,))); q = Mesh(np.vstack([S[-1], S[-1].mean(0)[None] + [[.002, 0, 0]]]), [[i, (i + 1) % 6, 6] for i in range(6)], 'reflector'); q._fix(fnorm(q.V, q.F)[:, 0].sum() > 0); b.full.add(q); e = S[-1].mean(0)
    r = h * .30; f = lambda m, *p: b.full.add(lathe([(r * u, d) for u, d in p], 24, m, 'x').scale((1, 1, 1.25)).rot('z', 180).move((e[0], e[1], 0)))  # lens: a dome, wider than tall
    f('chrome', (1.12, -.004), (1.10, .006), (1.0, .0068)); f('bulb' if low else 'clear', (.02, .0105), (.45, .0098), (.80, .0082), (1.0, .0058)); b.full.add(box((e[0] - .0045, e[1] - r * 1.45, 0), (.004, .0022, w * .9), 'chrome', .0008))

def facets(L, step=.018):
    """depth points for panel() from feature lines (x, y, z): flat faces between the lines, so edges stay sharp"""
    from scipy.interpolate import LinearNDInterpolator
    K = np.vstack([np.vstack([np.linspace(a, b_, max(2, int(np.linalg.norm(A(b_) - A(a)) / step) + 1)) for a, b_ in zip(l, l[1:])]) if len(l) > 1 else A(l, float) for l in L]); K = K[np.unique(np.round(K[:, :2] / .003).astype(int), axis=0, return_index=True)[1]]
    f = LinearNDInterpolator(K[:, :2], K[:, 2]); lo, hi = K[:, :2].min(0), K[:, :2].max(0); G = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)), -1).reshape(-1, 2); z = f(G); g = ~np.isnan(z); return np.vstack([K, np.c_[G, z][g]])

def liner(b, P, z1, dx=.03, dy=0, mat='black', t=.003, taper=True):
    """closes the inside of a shroud: a wall from its front edge P (x, y, z) in to z1"""
    P = A(P, float); u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(4, int(u[-1] / .03)); q = np.linspace(0, u[-1], n); P = np.c_[tuple(np.interp(q, u, P[:, i]) for i in range(3))]; k = np.clip(np.linspace(1.6, 0, n), .08 if taper else 1, 1)[:, None]; I = P.copy(); I[:, 0] += dx; I[:, 1] += dy; I[:, 2] = np.minimum(z1, P[:, 2] - .004); I = P + (I - P) * k
    S = np.stack([P - [0, 0, .003], P * .5 + I * .5, I]); O = S + [t, 0, 0]; b.half.add(grid(S, mat)); b.half.add(grid(O, mat, True)); b.half.add(grid(np.stack([S[0], O[0]]), mat)); b.half.add(grid(np.stack([S[-1], O[-1]]), mat))

def hole(b, M, view, P, rim='dark', mat='gap', lift=.0012, w=.0022):
    """a small opening in a panel: raised rim and a dark floor laid on the surface where the outline P falls in this view"""
    P = A(P, float); c = P.mean(0); e = np.vstack([P, c[None]]); H, N = cast(M, view, e)
    if np.isnan(H).any(): return
    n = N.mean(0); n /= np.linalg.norm(n); C = H[-1]; H = H[:-1]; k = 1 + w / np.linalg.norm(H - C, axis=1).mean(); m = len(P); R = [C + (H - C) * q + n * o for q, o in ((k, -.001), (k, lift), (1, lift), (.93, .0004))]
    for i in range(3): G = grid(np.stack([np.vstack([R[i], R[i][:1]]), np.vstack([R[i + 1], R[i + 1][:1]])]), rim); G._fix((fnorm(G.V, G.F) * ((G.V[G.F].mean(1) - C) * (1 if i == 0 else 0) + (n if i == 1 else 0) + ((C - G.V[G.F].mean(1)) if i == 2 else 0))).sum() < 0); b.half.add(G)
    F = Mesh(np.vstack([R[3], R[3].mean(0)[None]]), [[i, (i + 1) % m, m] for i in range(m)], mat); F._fix((fnorm(F.V, F.F) @ n).sum() < 0); b.half.add(F)

def stub(b, p, e, r, out=.018, mat='metal', wall=.88, exh=True):
    """a pipe end standing out of a closed silencer cap at p along e, black inside; adds its flame"""
    e = A(e, float); e /= np.linalg.norm(e); p = A(p, float); t = lathe([(r * 1.10, -.004), (r * 1.10, .003), (r * 1.02, .005), (r, out - .002), (r * .97, out), (r * wall, out - .001), (r * wall, .0035)], 28, mat, 'x'); f = lathe([(r * wall, .0034), (r * .4, .0030), (.0004, .0028)], 28, 'exh', 'x')
    for M in (t, f):
        if M is f: M._fix(fnorm(M.V, M.F)[:, 0].sum() < 0)
        b.full.add(M.rot('z', np.degrees(np.arctan2(e[1], np.hypot(e[0], e[2])))).rot('y', -np.degrees(np.arctan2(e[2], e[0]))).move(p))
    if exh: o = p + e * out; b.meta['exh'] = b.meta.get('exh', []) + [[*(round(float(v), 4) for v in o), round(2 * r * wall, 4)]]; b.meta['exdir'] = [round(float(v), 3) for v in e]

def notch(C, yb, h=.022, w=.015):
    """splits the chin into two points either side of the middle (Kawasaki faces)"""
    keep(C, [(-.03, yb + h), (.003, yb + h - .002), (w, yb), (w + .012, yb - .004), (w + .02, yb - .08), (.5, yb - .08), (.5, 1.5), (-.03, 1.5)], 'front', r=0); return C

def cell(b, C0, c, w, h, a=0, lit='bulb', lean=.12, sink=-.0095, half=True):
    """lamp chamber lying in the recess of a swept lamp: c = (z, y) of its centre on the uncut surface C0, w/h true size in the front view plane, turned by a; chrome bowl, bright core with a lens edge"""
    H, N = cast(C0, 'front', A([c], float)); p, n = H[0], N[0] / np.linalg.norm(N[0]); e = n * (1 - lean) + A([-1, 0, 0]) * lean; e /= np.linalg.norm(e); u = np.cross([0, 1., 0], e); u = u / np.linalg.norm(u); u = u if u[2] > 0 else -u; v = np.cross(e, u); v = v if v[1] > 0 else -v; t = np.radians(a); u, v = u * np.cos(t) + v * np.sin(t), v * np.cos(t) - u * np.sin(t); o = p - n * sink
    P = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], min(w, h) * .30); m = len(P); f = lambda k, d: o + e * d + P[:, :1] * k * u + P[:, 1:] * k * v; M = Mesh(); S = [f(1.08, -.012), f(1.08, 0), f(1.0, .0005), f(.80, -.0055), f(.66, -.0060)]
    for i, q in ((0, 'gloss'), (1, 'chrome'), (2, 'chrome'), (3, 'gloss')): G = grid(np.stack([np.vstack([S[i], S[i][:1]]), np.vstack([S[i + 1], S[i + 1][:1]])]), q); r = G.V[G.F].mean(1) - o; G._fix(((fnorm(G.V, G.F) * (r - np.outer(r @ e, e) if i == 0 else e)).sum()) < 0); M.add(G)
    R = [S[4], f(.40, -.0036), f(.06, -.0030)]; K = Mesh()
    for i in (0, 1): G = grid(np.stack([np.vstack([R[i], R[i][:1]]), np.vstack([R[i + 1], R[i + 1][:1]])]), lit); G._fix((fnorm(G.V, G.F) @ e).sum() < 0); K.add(G)
    M.add(K); (b.half if half else b.full).add(M)

def frontlamp(b, C, P, *cells, depth=.015, rim=.0055):
    """swept headlamp cut as it is seen from ahead: outline P in (z, y), clear floor sunk into the nose, chrome wall, black edge, one chamber per entry (centre, w, h, turn, lit)"""
    F = C.copy(); stamp(C, 'front', P, 'clear', depth, r=.004, wall='chrome', lim=-.3); C0 = C.copy(); b.half.add(thick(C)); b.half.add(line(F, 'front', list(P) + [P[0]], rim, 'black'))
    for c, w, h, a, m in cells: cell(b, C, c, w, h, a, m)
    return C0

def lampribs(b, C0, ribs, led):
    """dividers between the chambers and the thin daytime light under the brow"""
    [b.half.add(line(C0, 'front', q, .0045, 'dark', .003)) for q in ribs]; b.half.add(line(C0, 'front', led, .0050, 'led', .004))

def shroud(b, top, bot, w, z0, z1):
    """dark air guides that close the gap between the radiator's edges (half width w) and the inside of the fairing (z0 above, z1 below)"""
    p, q = A((*top, 0), float), A((*bot, 0), float); G = np.array([[p + (.004, 0, w - .02), p + (.012, 0, (w + z0) / 2), p + (.034, .004, z0)], [q + (.004, 0, w - .02), q + (.010, 0, (w + z1) / 2), q + (.026, 0, z1)]]); M = grid(G, 'inside'); k = Mesh(M.V + (.0025, 0, 0), M.F[:, ::-1], 'inside'); M.add(k); b.half.add(M)

# ---------- cockpit parts (stage 2) ----------
def facing_up(M, c, tilt=45):
    """a part drawn as the rider sees it (x right, y up, z towards him) put at c, leaned back by tilt degrees"""
    t = np.radians(tilt); V = M.V.copy(); M.V = A(c, float) + V[:, :1] * A([0, 0, 1.]) + V[:, 1:2] * A([-np.sin(t), np.cos(t), 0]) + V[:, 2:3] * A([np.cos(t), np.sin(t), 0]); M.F = M.F[:, ::-1]; return M
def _gauge(b, x, y, z=0, r=.042, tilt=45, depth=.030, cup='black', ring='black', needle=-140, lcd=False):
    """round instrument whose glass looks back and up at the rider (same form as in x_cr.py: clk.py reads the call)"""
    M = lathe([(.0005, 0), (r * .90, 0), (r * .92, .006)], 36, 'gap', 'x'); M.add(lathe([(r * .90, .004), (r * .95, .010), (r * 1.02, .006), (r * 1.03, -.006), (r * 1.0, -.010)], 36, ring, 'x')); M.add(lathe([(r, -.008), (r * .97, -depth * .5), (r * .82, -depth * .9), (.0005, -depth)], 28, cup, 'x')); L = []
    for i in range(29):
        a = np.radians(-135 + 270 * i / 28); l, w = (.16, r * .020) if i % 2 == 0 else (.09, r * .012); e, t = A([0, np.cos(a), np.sin(a)]), A([0, -np.sin(a), np.cos(a)]); L.append(Mesh([A([.0008, 0, 0]) + e * r * u + t * w * v for u, v in ((.84, -1), (.84, 1), (.84 - l, 1), (.84 - l, -1))], [[0, 1, 2], [0, 2, 3]], 'white'))
    a = np.radians(needle); e, t = A([0, np.cos(a), np.sin(a)]), A([0, -np.sin(a), np.cos(a)]); L.append(Mesh([A([.002, 0, 0]) + e * r * u + t * r * v for u, v in ((.72, 0), (-.12, .045), (-.12, -.045))], [[0, 1, 2]], 'needle'))
    for q in L: q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
    M.add(lathe([(.0005, .004), (r * .10, .003), (r * .10, 0)], 12, 'black', 'x')); b.full.add(M.rot('z', tilt).move((x, y, z)))
Bike.gauge = _gauge
def binnacle(b, c, P, lcd, tilt=45, d=.034, lamps=(), glass='gloss', rim=.0032, sym=False):
    """instrument housing: P = its outline as the rider sees it (right, up), lcd = (right, up, width, height) of the display, lamps = (right, up, colour) small tell-tales"""
    P = [*P, *[(-u, v) for u, v in P[::-1]]] if sym else P; o = Polygon(rounded(P, .008)); o = o if o.exterior.is_ccw else Polygon(list(o.exterior.coords)[::-1]); q = list(o.exterior.coords)[:-1]; i = o.buffer(-.0075, join_style=2); M = plate(q, -d, 0, 'black', .004); M.add(plate(list(o.buffer(-.012).exterior.coords)[:-1], -d - .020, -d + .001, 'black', .008))
    M.add(plate(q, 0, .0046, 'black', .0012, [list(i.exterior.coords)[:-1]])); M.add(plate(list(i.buffer(.0005).exterior.coords)[:-1], 0, .0012, glass))
    if lcd: u, v, w, h = lcd; M.add(plate(rounded([(u - w / 2 - .004, v - h / 2 - .004), (u + w / 2 + .004, v - h / 2 - .004), (u + w / 2 + .004, v + h / 2 + .004), (u - w / 2 - .004, v + h / 2 + .004)], .003), .0012, .0024, 'grey', .0005)); M.add(plate([(u - w / 2, v - h / 2), (u + w / 2, v - h / 2), (u + w / 2, v + h / 2), (u - w / 2, v + h / 2)], .0024, .0030, 'dash'))
    for u, v, m in lamps: M.add(lathe([(.0004, .0026), (.0026, .0024), (.0030, .0010)], 10, m, 'z').move((u, v, 0)))
    b.full.add(facing_up(M, c, tilt))
def topdress(b, cap='alu', r=.0275, damper=None, key=.052, holes=True, nut='alu', up=.016, ky=0):
    """what lies on the upper yoke: fork caps with adjusters, steering-stem nut, ignition barrel, pockets, steering damper"""
    u = b.ax_u; f = A([u[1], -u[0]]); t = b.ax_top; rk = b.rk; at = lambda k, o, z: A([*(t + u * k + f * o), z])
    C = lathe([(.0004, .0110), (.0034, .0110), (.0036, .0085), (r * .42, .0085), (r * .46, .0050), (r * .80, .0045), (r * .92, .0030), (r, -.0010), (r, -.0100)], 32, cap, 'y'); C.add(lathe([(.0004, .0150), (.0030, .0150), (.0036, .0100)], 10, 'metal', 'y')); C.add(plate([(np.cos(a) * r * .60, np.sin(a) * r * .60) for a in np.arange(6) * np.pi / 3], .003, .0080, cap, .0012).rot('x', -90)); b.half.add(C.rot('z', rk).move(at(up, 0, b.fz)))
    N = lathe([(.006, .010), (.012, .010), (.0155, .0070), (.0165, 0), (.0165, -.012)], 28, nut, 'y'); N.add(lathe([(.0004, .004), (.0065, .005), (.0065, .010)], 16, 'gap', 'y')); b.full.add(N.rot('z', rk).move(at(.008, .028, 0)))
    if key: K = lathe([(.0004, .012), (.0060, .012), (.0062, .0150), (.0145, .0150), (.0175, .0110), (.0185, .002), (.0185, -.040)], 28, 'black', 'y'); K.add(lathe([(.0100, .0154), (.0128, .0154)], 28, 'grey', 'y')); K.add(box((0, .0130, 0), (.0100, .0022, .0022), 'metal', .0003)); b.full.add(K.rot('z', rk).move(at(-.002 + ky, -key, 0))); b.full.add(box((0, 0, 0), (.030, .012, .046), 'black', .004).rot('z', rk).move(at(-.016 + ky, -key + .022, 0)))
    if holes: [b.half.add(plate(rounded([(-.012, .036), (.013, .032), (.014, .056), (-.004, .070), (-.015, .062)], .004), .0, .0010, 'gap').rot('x', -90).mirror().rot('z', rk).move(at(-.0008, .002, 0)))]
    if damper:
        m, up_ = damper; e = at(up_, .040, 0); D = tube([e + (0, 0, -.102), e + (0, 0, -.100), e + (0, 0, .034), e + (0, 0, .036)], [.0105, .0130, .0130, .0105], m, 22, .3); D.add(tube([e + (0, 0, .030), e + (0, 0, .050)], .0160, 'black', 22, .3)); D.add(tube([e + (0, 0, .050), e + (0, 0, .122)], .0048, 'chrome', 12, .3))
        for z in (-.104, .124): D.add(tube([e + (0, -.012, z), e + (0, .010, z)], .0095, m, 16, .2)); D.add(tube([e + (0, -.034, z), e + (0, .013, z)], .0050, 'metal', 10, .2))
        b.full.add(D)
def cup(b, p, r=.0235, h=.040, body='white', cap='black', left=None):
    """brake-fluid cup on the right (and a small one on the left)"""
    for (x, y, z), k, m in [(p, 1, body)] + ([(left, .72, body)] if left else []): b.full.add(lathe([(.001, -.006), (r * .40, -.006), (r * .46, .004), (r * .84, .010), (r * .92, .016), (r, h)][::-1], 26, m, 'y').scale((k, k, k)).move((x, y, z))); b.full.add(lathe([(r * 1.02, h - .004), (r * 1.10, h), (r * 1.10, h + .013), (r * .98, h + .017), (r * .55, h + .017), (.0005, h + .015)][::-1], 26, cap, 'y').scale((k, k, k)).move((x, y, z))); b.full.add(tube([(x, y - .004, z), (x + .012, y - .030, z + .012 * np.sign(z)), (x + .010, y - .048, z + .040 * np.sign(z))], .0050, 'rubber', 8, .02)); b.full.add(tube([(x + r * k, y + .012, z), (x + .045, y + .004, z * .92), (x + .060, y - .020, z * .82)], .0042, 'black', 8, .03))
def cupbox(b, p, a=20, s=(.034, .026, .062)):
    """square fluid box of the master cylinder: lid with a lip and two screws"""
    M = plate(rounded([(-s[2] / 2, -s[0] / 2), (s[2] / 2, -s[0] / 2), (s[2] * .46, s[0] / 2), (-s[2] * .46, s[0] / 2)], .006), -s[1], 0, 'black', .003); M.add(plate(rounded([(-s[2] * .54, -s[0] * .56), (s[2] * .54, -s[0] * .56), (s[2] * .50, s[0] * .56), (-s[2] * .50, s[0] * .56)], .006), .0005, .006, 'black', .002)); [M.add(lathe([(.0004, .0072), (.0030, .0070), (.0034, .0058)], 10, 'metal', 'z').move((k * s[2] * .36, 0, 0))) for k in (-1, 1)]; b.full.add(facing_up(M, (0, 0, 0), 76).rot('y', a).move(p))
def innertrim(b, x0=.40, x1=.80, zin=.140, mat='inside', drop=(.03, .11, .22), lim=(.62, 1.02)):
    """dark inner panels between the fairing's upper edge and the fork: found from the fairing that has been built so far"""
    M = b.half; m = M.M.astype(str); ok = ~np.isin(m, ('black', 'rubber', 'dark', 'metal', 'screen', 'tint', 'alu', 'skin', 'skin2', 'mirror', 'chrome', 'clear', 'lens', 'bulb', 'led', 'amber', 'grey', 'spring', 'frame', 'inside', 'white', 'gold', 'case')); C = M.V[M.F].mean(1); xs = np.arange(x0, x1 + .001, .035); P = []
    for x in xs:
        k = ok & (np.abs(C[:, 0] - x) < .022) & (C[:, 1] > lim[0]) & (C[:, 1] < lim[1]) & (C[:, 2] > .12)
        if not k.any(): continue
        c = C[k]; w = np.quantile(c[:, 2], .98); h = c[c[:, 2] > max(w - .035, .13)]; j = np.argmax(h[:, 1]); P.append((x, h[j, 1], h[j, 2]))
    P = A(P, float); n = len(P); K = np.array([.25, .5, .25])
    for c in (1, 2): q = np.pad(P[:, c], 1, 'edge'); P[:, c] = np.minimum(P[:, c], np.convolve(q, K, 'valid') + .004)
    z1 = np.minimum(P[:, 2] - .012, np.maximum(zin + .035, P[:, 2] * .80)); z2 = np.minimum(z1 - .008, zin); G = [np.c_[P[:, 0], P[:, 1] - .010, P[:, 2] - .007], np.c_[P[:, 0], P[:, 1] - .006 - drop[0] * .5, z1], np.c_[P[:, 0], P[:, 1] - drop[1] * .75, (z1 + z2) / 2 - .004], np.c_[P[:, 0], P[:, 1] - drop[2], z2]]
    S = grid(A([resamp(r, 2 * n) for r in G]), mat); S._fix((fnorm(S.V, S.F) @ A([0, .6, -.8])).sum() < 0); b.half.add(S)
    # lid ahead of the fork, so that neither mudguard nor road is seen past the instruments
    X = np.linspace(x0 - .07, .505, 6); Y, Z = np.interp(X, P[:, 0], P[:, 1]) - .010, np.interp(X, P[:, 0], P[:, 2]) - .008; L = grid(A([np.c_[X, Y - .010 * (1 - k), Z * k] for k in (0, .33, .66, 1.)]), mat); L._fix(fnorm(L.V, L.F)[:, 1].sum() < 0); b.half.add(L); return P
def blunt(M, x0, x1, k, p=1.):
    """widen the end of a tail: a hull drawn from the side view comes out too pointed in plan"""
    t = np.clip((M.V[:, 0] - x0) / (x1 - x0), 0, 1) ** p; M.V[:, 2] *= 1 + (k - 1) * t; return M
LAMPS.update(shield=([(0, .62), (.40, .68), (.86, 1), (1, .78), (.72, -.20), (.42, -.92), (0, -1)], [[(.05, .30), (.46, .38), (.84, .74)], [(.05, -.02), (.40, .04), (.64, .24)], [(.05, -.34), (.34, -.30), (.52, -.10)], [(.05, -.66), (.36, -.62)]]),
    mask=([(0, 1), (.36, 1), (.46, .20), (1, -.18), (.95, -.52), (.46, -1), (0, -1)], [[(.04, .66), (.27, .66), (.34, .02), (.90, -.34)], [(.04, -.10), (.24, -.16), (.50, -.62), (.86, -.46)]]),
    wing=([(0, .30), (.42, .46), (.96, 1), (1, .72), (.78, .02), (.98, -.62), (.88, -.86), (.42, -.72), (0, -1)], [[(.04, .02), (.42, .18), (.88, .74)], [(.04, -.32), (.44, -.24), (.88, -.68)]]))
