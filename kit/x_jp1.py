# helpers of batch jp1: smoother skins, lamps with a clear cover, glass that lets light through when the soft shadow is baked
import os, numpy as np, kit, carlib
from scipy.interpolate import CubicSpline
from carlib import *
FAST = bool(os.environ.get('FAST'))
SEE = ['glass', 'screen']

def _open(M):
    o = Mesh(); o.V = M.V; k = ~np.isin(M.M.astype(str), [*SEE, '__hem']); o.F = M.F[k]; o.M = M.M[k]; return o
_shade, _spl = kit.shade, kit.spline
def shade2(P, N, occ, rays=48, reach=1.6, floor=True): return _shade(P, N, _open(occ), 10 if FAST else rays, reach, floor)
def prune2(M, rays=150):
    """like prune, but looks through glass, from more sides, and at four points of every face (else faces half sunk in another part vanish and leave a saw edge); keeps glass"""
    import trimesh
    g = np.isin(M.M.astype(str), SEE); O = _open(M); T = trimesh.Trimesh(O.V, O.F, process=False); P = M.V[M.F]; c = P.mean(1); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = g | np.isin(M.M.astype(str), ['__well', 'inside']); rays = 60 if FAST else rays; i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 1.75 * i / rays; s = np.sqrt(1 - y * y)
    for k in (None, 0, 1, 2):
        p = c if k is None else c * .12 + P[:, k] * .88
        for d in np.c_[s * np.cos(ph), y, s * np.sin(ph)][::1 if k is None else 2]:
            q = ~see & (n @ d > .01)
            if q.any(): h = T.ray.intersects_any(p[q] + n[q] * .002, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    M.F = M.F[see]; M.M = M.M[see]; M.M[M.M == '__well'] = 'well'; return M
_bump, _crest, _finish = kit.bump, kit.crest, kit.finish
def bump(M, *a, **k): q = np.abs(M.V[:, 2]) < 1e-6; _bump(M, *a, **k); M.V[q, 2] = 0; return M
def crest(M, *a, **k): q = np.abs(M.V[:, 2]) < 1e-6; _crest(M, *a, **k); M.V[q, 2] = 0; return M
def finishA(M, angle=34, weld=2e-4):
    """like kit.finish, but every face counts by its corner angle, not its area: creases keep an even width instead of teeth where the faces are uneven"""
    g = np.linalg.norm(fnorm(M.V, M.F), axis=1) > 1e-11; F, Mt = M.F[g], M.M[g]; q = np.round(M.V / weld).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); W = inv.ravel()[F]; n = fnorm(M.V, F); u = n / np.linalg.norm(n, axis=1)[:, None]; T = M.V[F]; w = np.zeros((len(F), 3))
    for i in range(3): a, b = T[:, (i + 1) % 3] - T[:, i], T[:, (i + 2) % 3] - T[:, i]; w[:, i] = np.arccos(np.clip((a * b).sum(1) / np.maximum(1e-12, np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1)), -1, 1))
    w = w.ravel() + 1e-6; nf = len(F); cv = W.ravel(); cf = np.repeat(np.arange(nf), 3); o = np.argsort(cv, kind='stable'); sv = cv[o]; st = np.flatnonzero(np.r_[True, sv[1:] != sv[:-1]]); ln = np.diff(np.r_[st, len(sv)]); grp = np.repeat(np.arange(len(st)), ln); N = np.zeros((nf * 3, 3)); c = np.cos(np.radians(angle))
    for k in range(int(min(ln.max(), 40))):
        t = st[grp] + (np.arange(len(sv)) - st[grp] + k) % ln[grp]; ok = k < ln[grp]; a, b = cf[o], cf[o[t]]; m = ok & ((u[a] * u[b]).sum(1) > c); N[o[m]] += (u[b] * w[o[t]][:, None])[m]
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; P = M.V[F.ravel()]; mats = sorted(set(Mt)); mi = {m: i for i, m in enumerate(mats)}; mm = np.repeat([mi[m] for m in Mt], 3); key = np.c_[np.round(P / 1e-4), np.round(N * 60), mm].astype(np.int64); _, first, inv2 = np.unique(key, axis=0, return_index=True, return_inverse=True); return P[first], N[first], mm[first], inv2.ravel().reshape(-1, 3), mats
def finish2(M, *a, **k):
    """no seam along the centre line: normals there lie in the centre plane"""
    P, N, m, F, t = finishA(M, *a, **k); q = (np.abs(P[:, 2]) < 1e-5) & (np.abs(N[:, 2]) < .35); N[q, 2] = 0; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]; return P, N, m, F, t
_pack = kit.pack
GROUPS = {}
def turned(V, piv, deg, dy=0):
    """points (x back from the nose) turned about (x, y): positive degrees lift what lies in front of the pivot; dy lifts everything"""
    a = np.radians(deg); d = np.asarray(V, float).copy(); x, y = d[:, 0] - piv[0], d[:, 1] - piv[1]; d[:, 0] = piv[0] + x * np.cos(a) + y * np.sin(a); d[:, 1] = piv[1] + dy - x * np.sin(a) + y * np.cos(a); return d
def pack2(parts, meta, path):
    for name, (M, occ, xm, piv) in GROUPS.items():      # moving parts: pop-up lamps are shaded raised, a wing at rest
        up = piv[2] if name == 'pop' else 0; P, N, mt, F, mats = finish2(M); o = M.copy(); o.V = turned(o.V, piv, up); o = o.add(o.mirror()).add(occ); Q = turned(P, piv, up); n = turned(N, (0, 0), up); ao = shade2(Q, n, o, 40); up_ = os.environ.get('UP') and piv; P, N = (turned(P, piv, piv[2], piv[3] if len(piv) > 3 else 0), n) if up_ else (P, N); parts[name] = (P * [-1, 1, 1] + [xm, 0, 0], N * [-1, 1, 1], mt, F[:, ::-1], mats, ao); meta[name] = [round(xm - piv[0], 4), *piv[1:]]
    for v in parts.values(): v[4][:] = ['black' if m == '__hem' else m for m in v[4]]
    return _pack(parts, meta, path)
carlib.pack = pack2; carlib.shade = shade2; carlib.prune = prune2; carlib.finish = finish2

def cspline(t, P, crease=()):
    """curvature-continuous version of kit.spline"""
    P = A(P, float); t = A(t, float)
    if len(t) == 2: return _spl(t, P)
    ks = [0, *sorted(set(k for k in crease if 0 < k < len(t) - 1)), len(t) - 1]; segs = []
    for a, b in zip(ks, ks[1:]):
        segs.append((t[a], t[b], CubicSpline(t[a:b + 1], P[a:b + 1], bc_type='natural') if b - a > 1 else (lambda a, b: lambda u: P[a] + (u[:, None] - t[a]) / (t[b] - t[a]) * (P[b] - P[a]))(a, b)))
    def f(u):
        u = A(u, float); o = np.zeros((len(u), P.shape[1]))
        for i, (a, b, g) in enumerate(segs):
            q = (u >= a - 1e-12) & ((u < b) | (i == len(segs) - 1))
            if q.any(): o[q] = g(np.clip(u[q], a, b))
        return o
    return f

def skin(R, crease=(), step=.03, cols=(), fair=1.0, mat='paint', across='c'):
    """kit.net with curvature-continuous curves"""
    kit.spline = cspline
    try: return kit.net(R, crease, step, cols, True, fair, mat)
    finally: kit.spline = _spl

def area(M, view, P, r=0, lim=.12, where=None):
    """cut an outline into the surface; returns the mask of the faces inside"""
    ax, d = VIEW[view]; n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1); on = n @ A(d) > lim
    if where is not None: on &= where(c)
    return split(M, psd(M.V[:, list(ax)], rounded(P, r)), on)

def take(M, sel, mat, lift=0):
    o = Mesh(); u, i = np.unique(M.F[sel], return_inverse=True); o.V = M.V[u].copy(); o.F = i.reshape(-1, 3); o.M = np.array([mat] * len(o.F), dtype=object)
    z0 = np.abs(o.V[:, 2]) < 1e-6
    if lift: o.V += vnorm(o.V, o.F) * lift
    o.V[z0, 2] = 0
    return o

def sink(M, sel, push, wall='black', shrink=0, floor=None):
    """push the faces in `sel` in by the vector push, with a wall round them; shrink pulls the bottom together"""
    V, F = M.V, M.F; I = F[sel]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]
    ids = np.unique(I); mp = -np.ones(len(V), int); mp[ids] = np.arange(len(ids)) + len(V); q = V[ids]; NV = q + A(push, float); m = NV.mean(0); NV = m + (NV - m) * (1 - shrink); NV[np.abs(q[:, 2]) < 1e-6, 2] = 0
    M.V = np.vstack([V, NV]); F = F.copy(); F[sel] = mp[I]; a, b = rim[:, 0], rim[:, 1]; W = np.vstack([np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)])
    if floor: M.M[sel] = floor
    M.F = np.vstack([F, W]); M.M = np.concatenate([M.M, np.array([wall] * len(W), dtype=object)]); return M

def hem(q, w=.007, mat='black', lift=.0012):
    """a border just inside the edge of a cut-out piece"""
    F = q.F; E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; rim = rim[np.abs(q.V[rim][:, :, 2]).max(1) > 1e-5]
    N = vnorm(q.V, F); d = np.zeros_like(q.V); e = q.V[rim[:, 1]] - q.V[rim[:, 0]]; e /= np.maximum(1e-9, np.linalg.norm(e, axis=1))[:, None]; i = np.cross((N[rim[:, 0]] + N[rim[:, 1]]) / 2, e)
    for k in (0, 1): np.add.at(d, rim[:, k], i)
    d /= np.maximum(1e-9, np.linalg.norm(d, axis=1))[:, None]; a, b = rim[:, 0], rim[:, 1]; n = len(q.V); V = np.vstack([q.V + N * lift - d * .0005, q.V + N * lift + d * w]); return Mesh(V, np.vstack([np.stack([a, b, b + n], 1), np.stack([a, b + n, a + n], 1)]), '__hem' if mat == 'black' else mat)

def lamp(c, M, pieces, push, floor='lens', wall='black', cover='screen', shrink=.02, r=.006, lift=.0008, parts=(), edge=(.007, 'black')):
    """a lamp: clear cover flush with the body over a tray. pieces = [(view, outline, where)] whose union is the lamp (front and side view for one that wraps round)"""
    tmp = '__lamp'
    for v, P, w in pieces:
        s = area(M, v, P, r, -1, w); M.M[s] = tmp
    s = M.M == tmp; q = take(M, s, cover, lift) if cover else None
    b = hem(q or take(M, s, 'x'), *edge) if edge else None
    if push is None: M.M[s] = floor
    else: sink(M, s, push, wall, shrink, floor)
    if b: c.half.add(b)
    for v, P, m in parts: stamp(q, v, P, m, 0, r=r, lim=-1)
    if q is not None: c.half.add(q)
    return M

def mirror2(x, y, z, l=.13, h=.11, w=.17, mat='paint', foot=None, arm=.05, lean=0, sq=.72, taper=0, glass=.88, footmat='gloss', nose=(.30, .64, .89), th=.03):
    """door mirror with a flat glass. taper > 0 makes the outer end lower"""
    S = []; a = np.arange(28) / 28 * 2 * np.pi; p2 = lambda v: np.sign(v) * np.abs(v) ** sq
    for t, q in [(-1, nose[0]), (-.86, nose[1]), (-.5, nose[2]), (0, 1), (.7, 1.02), (1, 1.)]: C, Sn = p2(np.cos(a)), p2(np.sin(a)); S.append(np.c_[np.full(28, t * l / 2), Sn * h / 2 * q * (1 - taper * C), C * w / 2 * q])
    M = loft(S, mat, (1, 0), .02); e = A(S[-1])
    r1, r2 = e * [1, .95, .97], e * [1, glass, glass + .04] - [.012, 0, 0]; n = len(a)
    for u, v, m in ((e, r1, mat), (r1, r2, 'black')): q = grid(np.stack([np.vstack([u, u[:1]]), np.vstack([v, v[:1]])]), m); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
    g = Mesh(np.vstack([r2, r2.mean(0)]), [[i, (i + 1) % n, n] for i in range(n)], 'mirror'); g._fix(fnorm(g.V, g.F)[:, 0].sum() < 0); M.add(g)
    if lean: M.rot('x', lean)
    M.move((x, y, z))
    if foot is not None: f = A(foot, float); e = np.array([x + .005, y - h * .30, z - w * .26]); M.add(loft([[(p[0] + a, p[1] + b, p[2]) for a, b in [(-arm * k, -th * .3), (0, -th * .45), (arm * k, -th * .3), (arm * k * .8, th * .3), (0, th * .45), (-arm * k * .8, th * .3)]] for p, k in [(f, 1.1), ((f + e) / 2, .85), (e, .8)]], footmat, (0, 0), .02))
    return M

def bowl(p, r, face=-1, depth=.03, rim='chrome', cup='reflector', eye='clear', eyer=.55, yaw=0, pitch=0, n=28, rimw=.10):
    """round lamp unit: ring, bowl and a glass eye. face -1 looks to the front, +1 to the back; yaw turns it outwards"""
    d = depth; M = lathe([(r * (1 + rimw), .004), (r * (1 + rimw * .8), -.003), (r, -.002)], n, rim, 'x'); a = np.linspace(1, .12, 6); M.add(lathe([(r * k, d * (1 - k * k)) for k in a] + [(.0004, d)], n, cup, 'x'))
    if eye: M.add(ball((d * .55, 0, 0), (d * .55, r * eyer, r * eyer), eye, 16))
    v = fnorm(M.V, M.F[:n * 2]); 
    if v[:, 0].sum() > 0: pass
    # faces must look towards -x
    o = Mesh(M.V, M.F, 'x'); o.M = M.M; k = lathe([(r * (1 + rimw), 0), (r, -.002)], n, rim, 'x')
    F = o.F[:len(o.F) - (len(ball((0, 0, 0), 1, 'x', 16).F) if eye else 0)]; s = fnorm(o.V, F)[:, 0].sum()
    if s > 0: o.F[:len(F)] = F[:, ::-1]
    if face > 0: o.V[:, 0] *= -1; o.F = o.F[:, ::-1]
    if yaw: o.rot('y', yaw * -face * -1)
    if pitch: o.rot('z', pitch)
    return o.move(p)

def lens_round(p, r, mat='red', dome=.012, face=1, yaw=0, n=28, pitch=0):
    """domed round lamp glass"""
    a = np.linspace(1, 0, 6); o = lathe([(r, -.012)] + [(max(r * k, .0004), dome * (1 - k * k)) for k in a], n, mat, 'x')
    if fnorm(o.V, o.F)[:, 0].sum() < 0: o.F = o.F[:, ::-1]
    if face < 0: o.V[:, 0] *= -1; o.F = o.F[:, ::-1]
    if yaw: o.rot('y', yaw)
    if pitch: o.rot('z', pitch)
    return o.move(p)

def hoop(p, r, w, mat='ledr', a0=0, a1=360, yaw=0, pitch=0, n=6, ry=None):
    """ring or part of a ring seen from behind (or in front); a0..a1 in degrees, 0 = outwards, 90 = up"""
    a = np.radians(np.linspace(a0, a1, max(4, int(abs(a1 - a0) / 12) + 1))); P = np.c_[np.zeros(len(a)), (ry or r) * np.sin(a), r * np.cos(a)]; full = abs(a1 - a0) >= 359; o = tube(P[:-1] if full else P, w / 2, mat, n, .02 if r > .03 else .01, closed=full)
    if yaw: o.rot('y', yaw)
    if pitch: o.rot('z', pitch)
    return o.move(p)

def on(M, view, pts, lift=0):
    """points on the surface below traced points"""
    H, N = kit.cast(M, view, A(pts, float)); return H + N * lift

def strips(c, M, items, w=.005, mat='gap'):
    for v, q in items: c.half.add(gapline(M, v, q, w, mat))

def handle(c, M, x, y, l=.14, h=.028, mat='paint', cup=True):
    """door handle lying on the door"""
    H = on(M, 'side', [(x - l / 2, y), (x, y), (x + l / 2, y)]); z = np.nanmean(H[:, 2])
    if cup: stamp(M, 'side', [(x - l * .42, y - h * .7), (x + l * .42, y - h * .7), (x + l * .42, y + h * .55), (x - l * .42, y + h * .55)], None, .014, r=h * .4, wall='paint')
    c.half.add(tube([(x - l / 2, y, H[0, 2] + .002), (x - l * .3, y, H[0, 2] * .7 + H[1, 2] * .3 + .012), (x + l * .3, y, H[2, 2] * .7 + H[1, 2] * .3 + .012), (x + l / 2, y, H[2, 2] + .002)], h * .42, mat, 8, .03))

def wiper(c, pts, mat='black'):
    c.full.add(tube(pts, .006, mat, 6, .1))

_wheel = carlib.wheel
def wheel2(size, W, disc=.17, moto=False, seg=64, side=1):
    """kit wheel with tyre and rim barrel facing the right way (they came inside out)"""
    M, i = _wheel(size, W, disc, moto, seg, side); r, R = i['r'], i['R']; V, F = M.V, M.F; c = V[F].mean(1); n = fnorm(V, F); rr = np.linalg.norm(c[:, :2], axis=1); t = M.M == 'tyre'; o = t & (rr > R - .004)
    if (n[o][:, :2] * c[o][:, :2]).sum() < 0: M.F[t] = M.F[t][:, ::-1]
    lm = W.get('lipmat', W.get('mat', 'rim')); q = np.where(~t)[0][:2 * seg * 10]; q = q[(M.M[q] == lm)]     # the first lathe added after the tyre
    a = q[(rr[q] > r - .012) & (c[q][:, 2] > i['w'] / 2 * .86 - .002)]
    if len(a) and n[a][:, 2].sum() < 0: M.F[q] = M.F[q][:, ::-1]
    return M, i
carlib.wheel = wheel2

_stamp = kit.stamp
def stamp(M, view, P, *a, where=None, **k):
    """kit.stamp, but one seen from the front or back stays at that end of the car"""
    if where is None and view in ('front', 'rear'): lo, hi = M.V[:, 0].min(), M.V[:, 0].max(); where = (lambda p: p[:, 0] < lo + .65) if view == 'front' else (lambda p: p[:, 0] > hi - .65)
    return _stamp(M, view, P, *a, where=where, **k)

def gapline(M, view, P, w=.005, mat='gap', lift=.0018, step=.022, least=.16):
    """kit.line that stops where the surface turns away from the view instead of stretching"""
    Q = curve(P, step); H, N = kit.cast(M, view, Q); d = A(VIEW[view][1]); g = ~np.isnan(H[:, 0]) & (np.nan_to_num(N) @ d > least); out = Mesh(); i = 0
    while i < len(g):
        if not g[i]: i += 1; continue
        j = i
        while j + 1 < len(g) and g[j + 1] and np.linalg.norm(H[j + 1] - H[j]) < .10: j += 1
        if j - i > 1:
            h, n = H[i:j + 1].copy(), N[i:j + 1]; k = [k for k in range(3) if abs(d[k]) > .5][0]; h[1:-1, k] = .25 * h[:-2, k] + .5 * h[1:-1, k] + .25 * h[2:, k]
            T = np.gradient(h, axis=0); X = np.cross(T, n); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; m = grid(np.stack([h - X * w / 2 + n * lift, h + X * w / 2 + n * lift], 0), mat); m._fix((fnorm(m.V, m.F) @ d).sum() < 0); out.add(m)
        i = j + 1
    return out

def seatrow(c, x, floor, top, z=.36, w=.46, back=.45, mat='seat'):
    """a lower seat, for the rear row"""
    h = floor + .10; a = [(x - .42, h), (x - .40, h + .12), (x - .06, h + .10), (x + .08, h + .30), (x + .15, top - .03), (x + .20, top), (x + .26, top - .04), (x + .24, h + .2), (x + .14, h)]
    c.half.add(loft([[(p, q - (.03 if e else 0), z + v) for p, q in a] for v, e in ((-w / 2, 1), (-w / 2 + .05, 0), (0, 1), (w / 2 - .05, 0), (w / 2, 1))], mat, (1, 1), .06))

def _ss(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)

def calm(M, x0=.34, x1=1.42, z1=.50, deg=(5, 2)):
    """takes the peak out of the middle of the bonnet: a smooth height field replaces the net there"""
    N = vnorm(M.V, M.F); V = M.V; q = (N[:, 1] > .5) & (V[:, 1] > .45) & (V[:, 2] < z1) & (V[:, 0] > x0 - .06) & (V[:, 0] < x1 + .06)
    X = lambda V: np.stack([((V[:, 0] - (x0 + x1) / 2) / (x1 - x0)) ** i * (V[:, 2] / z1) ** (2 * j) for i in range(deg[0] + 1) for j in range(deg[1] + 1)], 1)
    k, *_ = np.linalg.lstsq(X(V[q]), V[q, 1], rcond=None); d = X(V[q]) @ k - V[q, 1]; w = _ss((V[q, 0] - x0) / .14) * _ss((x1 - V[q, 0]) / .16) * _ss((z1 - V[q, 2]) / .16); M.V[q, 1] += d * w; print('calm %.4f' % np.abs(d * w).max()); return M

def swell(M, x, r, h, lobes=.10):
    """soft rounded triangle on the bonnet, one corner towards the screen"""
    N = vnorm(M.V, M.F); u = M.V[:, 0] - x; v = M.V[:, 2]; k = 1 - np.hypot(u, v) / (r * (1 + lobes * np.cos(3 * np.arctan2(v, u)))); q = (N[:, 1] > .5) & (M.V[:, 1] > .5); M.V[q, 1] += h * _ss(k[q] / .5); return M

def nose(M, pts, up=.60, hinge=.36, x1=1.5, wing=.45):
    """blunt front: returns a smooth map of space which lifts the bonnet's centre line to pts = [(x, y)] and stands the lower face upright (up = how much of its lean goes). Give it to `flare`, then to `warp` once lamps, mouths and gaps are in"""
    from scipy.interpolate import PchipInterpolator as PI
    g = np.linspace(.02, x1 + .1, 60); H, _ = cast(M, 'top', np.c_[g, np.full(60, .012)]); ok = ~np.isnan(H[:, 0]); T = PI(g[ok], H[ok, 1])
    px = np.array([p[0] for p in pts]); dy = np.array([p[1] for p in pts]) - T(px); D = PI(np.r_[0, px, x1, x1 + 3], np.r_[dy[0] * .45, dy, 0, 0]); print('nose', np.round(dy, 3))
    h = np.linspace(.12, .70, 50); H, _ = cast(M, 'front', np.c_[np.full(50, .012), h]); ok = ~np.isnan(H[:, 0]); xs = H[ok, 0]; tip = h[ok][np.argmin(xs)]; X = PI(h[ok], np.where(h[ok] < tip, xs - xs.min(), 0))
    def F(P):
        P = np.array(P, float); x, y = P[:, 0].copy(), P[:, 1].copy(); top = np.maximum(T(np.clip(x, .02, x1)), hinge + .14); P[:, 1] += D(np.clip(x, 0, x1 + 1)) * _ss((y - hinge) / (top - hinge)) * (1 - wing * _ss((np.abs(P[:, 2]) - .42) / .30) * _ss((x - .45) / .4)); P[:, 0] -= up * X(np.clip(y, h[ok][0], h[ok][-1])) * (1 - _ss((x - .12) / .50)); return P
    return F

def warp(c, M, F, small=.13):
    """moves body and everything fitted to it; small round things go along without losing their shape"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    M.V = F(M.V); h = c.half
    if not len(h.F): return
    _, i = np.unique(np.round(h.V, 5), axis=0, return_inverse=True); i = np.ravel(i); E = i[h.F]; n = i.max() + 1; _, l = cc(coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 2]])), (n, n)), False); l = l[i]; W = F(h.V)
    for k in np.unique(l):
        q = l == k; V = h.V[q]; a, b = V.min(0), V.max(0); gap = (h.M[np.isin(h.F[:, 0], np.where(q)[0])] == 'gap').all()
        if (b - a).max() < small and not gap and b[0] < 1.4: W[q] = V + (F([(a + b) / 2])[0] - (a + b) / 2)
    h.V = W

def seal(c, R, B, x0, r=.007, mat='rubber', mid=2.2, off=.002):
    """a round seal exactly where the soft top R meets the body B (B as it was before the cabin was cut), from x0 to the middle of the rear"""
    H, _ = cast(B, 'top', R.V[:, [0, 2]]); d = R.V[:, 1] - H[:, 1]; T = d[R.F]; Q = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        k = np.where(T[:, a] * T[:, b] < 0)[0]; t = (T[k, a] / (T[k, a] - T[k, b]))[:, None]; Q.append(R.V[R.F[k, a]] * (1 - t) + R.V[R.F[k, b]] * t)
    Q = np.vstack(Q); w = np.arctan2(Q[:, 2], Q[:, 0] - mid); g = np.linspace(0, np.pi, 90); P = []
    for u in g:
        k = np.abs(w - u) < .05
        if k.any(): m = np.exp(-((w[k] - u) / .022) ** 2); P.append((Q[k] * m[:, None]).sum(0) / m.sum())
    P = np.array(P); P = P[P[:, 0] > x0]; P[0, 2] = 0; c.half.add(tube(P[::2] + [0, off, 0], r, mat, 7)); return P

def flare(M, x, y, r, h=.010, w=.075, ymin=.0, F=None):
    """the lip of a wheel arch: swells towards the edge that `arches` will cut at radius r"""
    Q = F(M.V) if F else M.V; d = np.hypot(Q[:, 0] - x, Q[:, 1] - y); N = vnorm(M.V, M.F); k = np.clip(1 - (d - r) / w, 0, 1); k = k * k * (3 - 2 * k) * (d > r - .06) * (N[:, 2] > .1) * (M.V[:, 2] > .5) * np.clip((M.V[:, 1] - ymin) / .1, 0, 1); M.V = M.V + np.c_[np.zeros(len(k)), np.zeros(len(k)), h * k]; return M

def liner(c, R, gap=.014, mat='inside'):
    """roof lining and pillars as seen from inside"""
    k = ~np.isin(R.M.astype(str), ['glass', 'screen', 'rubber', 'gap']); o = take(R, k, mat); o.V = o.V - vnorm(o.V, o.F) * gap; o.F = o.F[:, ::-1]
    if len(o.F) > 2500: from x_imp import slim; o = slim(o, .28, err=.004)
    c.half.add(o)

def cockpit(c, w, floor, tunnel=(1.6, 2.6), top=.24, digital=False, reach=.17):
    """instruments behind the steering wheel (w = its centre x, y), stack and tunnel between the seats"""
    x, y = w; z = -.36; P = Mesh(); P.add(box((0, 0, 0), (.02, .105, .31), 'black', .006))
    P.add(loft([[(a, b, v) for a, b in [(-reach,-.03 if reach > .1 else .02),(.028,.048),(.042,.059),(.02,.070),(.03 - reach,.032 if reach > .1 else .052)]] for v in (-.172,-.150,0,.150,.172)], 'inside', (1, 1), .05))
    if digital: P.add(hoop((.013, -.022, 0), .110, .010, 'dash', 25, 155, ry=.050)); P.add(box((.012, -.018, 0), (.004, .026, .075), 'dash', .001))
    else:
        for u, r in ((0, .043), (-.092, .035), (.092, .035)): P.add(hoop((.013, -.004, u), r, .004, 'dash', n=5)); P.add(tube([(.014, -.004, u), (.014, -.004 + r * .55, u - r * .6)], .0014, 'needle', 4, .1))
    c.full.add(P.rot('z', -14).move((x - .135, y + .080, z)))
    a, b = tunnel; c.half.add(loft([[(a, floor, k), (a, floor + top + .20, k), (a + .16, floor + top + .16, k), (a + .30, floor + top, k), (b, floor + top - .03, k), (b, floor, k)] for k in (0, .10, .12)], 'inside', (0, 1), .08)); c.full.add(tube([(a + .34, floor + top - .01, 0), (a + .36, floor + top + .11, 0)], .008, 'metal', 6, .1)); c.full.add(ball((a + .36, floor + top + .13, 0), .024, 'black', 12))

def dent(M, view, P, r, h, lim=.05, where=None):
    """a soft hollow (h < 0) or swelling along a traced path; reach r and height h per point"""
    ax, d = VIEW[view]; L = curve(np.c_[A(P, float), r, h], .02); p = M.V[:, list(ax)]; N = vnorm(M.V, M.F); on_ = N @ A(d) > lim; z0 = np.abs(M.V[:, 2]) < 1e-6
    if where is not None: on_ &= where(M.V)
    k = np.zeros(len(p))
    for q in L: g = q[3] * np.exp(-((p - q[:2]) ** 2).sum(1) / max(1e-6, q[2]) ** 2 * 1.0); u = np.abs(g) > np.abs(k); k[u] = g[u]
    M.V = M.V + N * (k * on_)[:, None]; M.V[z0, 2] = 0; return M

def left(c, M):
    """add a part only on the left side"""
    c.full.add(M.mirror())

def seat(M, z, y, r, face=-1, gap=.006, x=None):
    """where a round unit of radius r must sit to stay just below the surface; call before the surface is cut. (z, y) as seen from the front or back"""
    a = np.arange(16) / 16 * 2 * np.pi; H = on(M, 'front' if face < 0 else 'rear', np.r_[np.c_[z + r * np.cos(a), y + r * np.sin(a)], [[z, y]]])[:, 0]
    return np.array([(np.nanmax(H) + gap) if face < 0 else (np.nanmin(H) - gap), y, z])

class Car2(Car):
    def arches(s, M, f, r, zcut=.45, **k):
        c = M.V[M.F].mean(1); up = (c[:, 2] < zcut) & (c[:, 1] > .5); hold = Mesh(M.V.copy(), M.F[up]); hold.M = M.M[up]; M.F, M.M = M.F[~up], M.M[~up]      # a low bonnet must not be cut
        Car.arches(s, M, f, r, **k); M.add(hold)
        for q, ax in ((f, s.fa), (r, s.ra)):   # the kit also lays a lip along the body's lower edge across the opening: take it out
            if q is None or np.ndim(q) != 1: continue
            P = M.V[M.F]; d = np.hypot(P[..., 0] - q[0], P[..., 1] - q[1]); fan = ((np.abs(P[..., 0] - ax) < 1e-6) & (np.abs(P[..., 1] - .12) < 1e-6)).any(1); new = np.isin(M.M.astype(str), ['well', 'paint']) & (P[..., 2].min(1) > .3) & (P[..., 1].max(1) < .30); bad = new & ~fan & (d.max(1) < q[2] - .002) ; M.F = M.F[~bad]; M.M = M.M[~bad]
        for q in (f, r):      # close the slit behind the wheel
            if q is None or np.ndim(q) != 1: continue
            a = np.linspace(-.15, np.pi + .15, 25); R = q[2] + .024; zs = (.44, .54, .64, .74, .80); row = lambda z: np.array([(q[0] + R * np.cos(t), max(.12, q[1] + R * np.sin(t)), z) for t in a]); o = grid(np.array([row(z) for z in zs]), '__well'); n = len(a); o.V = np.vstack([o.V, [(q[0], .12, zs[0])]]); e = len(o.V) - 1; cap = np.array([[j, j + 1, e] for j in range(n - 1)]); o.F = np.vstack([o.F, cap]); o.M = np.array(['__well'] * len(o.F), dtype=object); M.add(o)
        t = np.isin(M.M.astype(str), ['well', '__well']); v = np.setdiff1d(np.unique(M.F[t]), np.unique(M.F[~t])); b = Mesh(); b.V = M.V; b.F = M.F[~t]; b.M = M.M[~t]      # keep the well under a low bonnet
        H = kit.cast(b, 'top', M.V[v][:, [0, 2]])[0][:, 1]; lo = ~np.isnan(H) & (M.V[v, 1] > H - .05) & (H > .4); M.V[v[lo], 1] = H[lo] - .05
        return M
    def save(s, path, rays=40):
        k = np.abs(s.half.V[s.half.F][:, :, 2]).max(1) > 1e-5; s.half.F = s.half.F[k]; s.half.M = s.half.M[k]        # no walls on the centre plane
        GROUPS.clear()
        for g in ('pop', 'wing'):       # moving parts: c.pop / c.wing = right-hand half, c.meta['pop'] = [pivot x from the nose, y, degrees], c.meta['wing'] = [x, y, degrees, lift, from m/s]
            if getattr(s, g, None) is not None: GROUPS[g] = (getattr(s, g), s.half.copy().add(s.half.mirror()).add(s.full), s.fa + s.wb / 2, s.meta[g])
        if FAST: return Car.save(s, path.replace('.bin', 't.bin'), rays)        # quick test builds never touch the finished file
        r = Car.save(s, path + '.new', rays); os.replace(path + '.new', path); return r

# ---------- round 2: outlines measured through the camera of a photo, bodies from measured rows ----------
class Cam:
    """a solved camera (numbers from ../jp1/cam.py): position, turn, focal length, centre. Outlines given in its pixels are cut into the surface where that camera sees them. side -1: it looks at the left side"""
    def __init__(s, c, side=1): s.c = np.array(c, float); s.side = side; y, p, r = s.c[3:6]; f = np.array([np.sin(y) * np.cos(p), np.sin(p), -np.cos(y) * np.cos(p)]); R = np.array([np.cos(y), 0, np.sin(y)]); U = np.cross(R, f); s.f = f; s.r = np.cos(r) * R + np.sin(r) * U; s.u = -np.sin(r) * R + np.cos(r) * U; s.o = s.c[:3][[2, 1, 0]] * [1, 1, side]
    def uv(s, V): d = (A(V, float) * [1, 1, s.side])[:, [2, 1, 0]] - s.c[:3]; k = np.maximum(.05, d @ s.f); return np.stack([s.c[7] + s.c[6] * (d @ s.r) / k, s.c[8] - s.c[6] * (d @ s.u) / k], -1)
    def dirs(s, uv): uv = A(uv, float); d = s.f + ((uv[:, :1] - s.c[7]) / s.c[6]) * s.r - ((uv[:, 1:] - s.c[8]) / s.c[6]) * s.u; d = d[:, [2, 1, 0]] * [1, 1, s.side]; return d / np.linalg.norm(d, axis=1)[:, None]
    def px(s, V): return s.c[6] / np.linalg.norm(A(V, float).mean(0) - s.o)          # pixels per metre there
    def hit(s, M, uv): d = s.dirs(uv); return Rays(M).hit(np.repeat(s.o[None], len(d), 0), d)
    def on(s, uv, **k): (a, v), = k.items(); i = 'xyz'.index(a); d = s.dirs(np.atleast_2d(uv)); return s.o + ((A(v, float) - s.o[i]) / d[:, i])[:, None] * d

def smooth_loop(P, n=None, step=None):
    """closed outline: smooth between points; a point given as (u, v, 0) is a sharp corner"""
    c = [i for i, p in enumerate(P) if len(p) > 2]; Q = A([p[:2] for p in P], float); L = np.linalg.norm(np.diff(np.vstack([Q, Q[:1]]), axis=0), axis=1).sum(); step = step or L / (n or 72)
    if not c: return curve(Q, step, closed=True)
    out = []
    for a, b in zip(c, c[1:] + [c[0] + len(P)]): q = Q[np.arange(a, b + 1) % len(P)]; out.append(curve(q, step)[:-1] if len(q) > 2 else np.linspace(q[0], q[1], max(2, int(np.linalg.norm(q[1] - q[0]) / step) + 1))[:-1])
    return np.vstack(out)

def cut(M, view, P, where=None, lim=.05, only=None, soft=True):
    """cut an outline (metres in a named view, or pixels of a Cam) into the surface; returns the mask of the faces inside. only = materials that may be cut"""
    P = smooth_loop(P) if soft else A([p[:2] for p in P], float); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1)
    if isinstance(view, Cam): g = c - view.o; g /= np.linalg.norm(g, axis=1)[:, None]; on_ = (n * -g).sum(1) > lim; X = view.uv(M.V)
    else: ax, d = VIEW[view]; on_ = n @ A(d) > lim; X = M.V[:, list(ax)]
    if where is not None: on_ &= where(c)
    if only: on_ &= np.isin(M.M.astype(str), [only] if isinstance(only, str) else only)
    f = np.full(len(X), -1e3); v = np.unique(M.F[on_]); f[v] = psd(X[v], P); return split(M, f, on_)

def sink2(M, sel, push, wall='black', floor=None):
    """push the cut faces in by push(V) = vectors, with walls. wall may be a function of the wall faces' middles giving materials"""
    V = M.V; I = M.F[sel]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; ids = np.unique(I); mp = -np.ones(len(V), int); mp[ids] = np.arange(len(ids)) + len(V); q = V[ids]; d = push(q) if callable(push) else A(push, float); NV = q + d; NV[np.abs(q[:, 2]) < 1e-6, 2] = 0
    M.V = np.vstack([V, NV]); F = M.F.copy(); F[sel] = mp[I]; a, b = rim[:, 0], rim[:, 1]; k = np.abs(V[rim][:, :, 2]).max(1) > 1e-5; a, b = a[k], b[k]; W = np.vstack([np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)]); w = (wall(M.V[W].mean(1)) if callable(wall) else np.array([wall] * len(W), dtype=object))
    if floor: M.M[sel] = floor
    M.F = np.vstack([F, W]); M.M = np.concatenate([M.M, w]).astype(object); return M

def trace(M, view, P, w=.005, mat='gap', lift=.0015, step=None, soft=True, closed=False):
    """a thin strip along a line, traced in a named view (metres) or in the pixels of a Cam"""
    if not isinstance(view, Cam): return gapline(M, view, P, w, mat, lift, step or .022)
    P = A(P, float); Q = curve(P, (step or .02) * view.px(on3(M, view, P)), closed=closed) if soft else np.vstack([np.linspace(a, b, max(2, int(np.linalg.norm(b - a) / (.02 * view.px(on3(M, view, P)))) + 1))[:-1] for a, b in zip(P, P[1:])] + [P[-1:]])
    if closed: Q = np.vstack([Q, Q[:1]])
    H, N = view.hit(M, Q); g = ~np.isnan(H[:, 0]); out = Mesh(); i = 0
    while i < len(g):
        if not g[i]: i += 1; continue
        j = i
        while j + 1 < len(g) and g[j + 1] and np.linalg.norm(H[j + 1] - H[j]) < .10: j += 1
        if j - i > 1: out.add(ribbon(H[i:j + 1], N[i:j + 1], w, mat, lift))
        i = j + 1
    return out
def on3(M, view, P): H, N = view.hit(M, P); return H[~np.isnan(H[:, 0])]
def ribbon(h, n, w=.005, mat='gap', lift=.0015):
    h = h.copy(); h[1:-1] = .25 * h[:-2] + .5 * h[1:-1] + .25 * h[2:]; T = np.gradient(h, axis=0); X = np.cross(T, n); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; m = grid(np.stack([h - X * w / 2 + n * lift, h + X * w / 2 + n * lift], 0), mat); m._fix((fnorm(m.V, m.F) @ n.mean(0)).sum() < 0); return m

def field(P, smooth=1e-4):
    """smooth height y(x, |z|) through points (x, y, z), mirrored over the centre plane"""
    from scipy.interpolate import RBFInterpolator as RB
    P = np.array([p[:3] for p in P], float); Q = np.vstack([P, P[np.abs(P[:, 2]) > 1e-4] * [1, 1, -1]]); _, i = np.unique(np.round(Q[:, [0, 2]], 3), axis=0, return_index=True); Q = Q[i]; f = RB(Q[:, [0, 2]] * [1, 1.25], Q[:, 1], kernel='thin_plate_spline', smoothing=smooth); return lambda x, z: f(np.c_[np.ravel(x), np.abs(np.ravel(z)) * 1.25]).reshape(np.shape(x))

def body(W, top, spine, crease=(), step=.034, rings=(.13, .3, .5, .72, .9, 1.), ramp=.10, fair=1.0, smooth=1e-4, mat='paint', use=1):
    """W = wall rows from the lowest edge up to the shoulder, each running from the front's middle round the side to the back's middle; top = points (x, y, z) of the upper surfaces inside; spine = (x0, x1) where the loops close on the centre line"""
    E = A(W[-1], float); H = field([*map(tuple, E), *top], smooth); R = [A(w, float) for w in W]; t0 = (E[:, 0] - E[0, 0]) / (E[-1, 0] - E[0, 0]); sx = spine[0] + (spine[1] - spine[0]) * np.clip(t0, 0, 1)
    for t in rings: x = E[:, 0] * (1 - t) + sx * t; z = E[:, 2] * (1 - t); R.append(np.c_[x, H(x, z), z])
    M, _ = skin(R, crease, step, fair=fair, mat=mat); V = M.V; k = np.r_[E[:, [0, 2]], (E[:, [0, 2]] * [1, -1])[::-1]]; d = psd(V[:, [0, 2]], k); n = vnorm(M.V, M.F); q = (d > 0) & (n[:, 1] > .25) & (V[:, 1] > E[:, 1].min() - .05); w = _ss(d[q] / ramp); V[q, 1] = V[q, 1] * (1 - w) + H(V[q, 0], V[q, 2]) * w; return M, H

def push_line(M, view, P, h, up, down, where=None, sharp=1.6, lim=.05):
    """like crest, for a named view or a Cam; height h may be one number per point; up / down reach in metres"""
    cam = isinstance(view, Cam); ax = None if cam else list(VIEW[view][0]); h = np.broadcast_to(A(h, float), (len(P),)); k = view.px(on3(M, view, A(P, float))) if cam else 1.; L = curve(np.c_[A(P, float), h], .02 * k); p = view.uv(M.V) if cam else M.V[:, ax]; N = vnorm(M.V, M.F)
    if cam: g = M.V - view.o; on_ = -(N * g).sum(1) / np.linalg.norm(g, axis=1) > lim
    else: on_ = N @ A(VIEW[view][1]) > lim
    if where is not None: on_ &= where(M.V)
    best = np.full(len(p), 1e9); sg = np.zeros(len(p)); hh = np.zeros(len(p)); a, b = L[:-1], L[1:]
    for i in range(len(a)):
        e = b[i, :2] - a[i, :2]; w = p - a[i, :2]; tc = np.clip((w @ e) / max(1e-12, e @ e), 0, 1); q = w - tc[:, None] * e; dd = np.sqrt((q * q).sum(1)); u = dd < best; best[u] = dd[u]; sg[u] = e[0] * w[u, 1] - e[1] * w[u, 0]; hh[u] = a[i, 2] + tc[u] * (b[i, 2] - a[i, 2])
    s = np.where((sg > 0) ^ cam, up, down) * k; f = np.clip(1 - best / s, 0, 1); z0 = np.abs(M.V[:, 2]) < 1e-6; M.V = M.V + N * (hh * f ** sharp * on_)[:, None]; M.V[z0, 2] = 0; return M

def flare2(M, P, h=.010, w=.075, ymin=.10):
    """like flare, for an arch given as an outline"""
    P = curve(P, .03); d = -psd(M.V[:, :2], P); N = vnorm(M.V, M.F); k = _ss(1 - d / w) * (d > -.06) * (N[:, 2] > .1) * (M.V[:, 2] > .5) * np.clip((M.V[:, 1] - ymin) / .1, 0, 1); M.V = M.V + np.c_[np.zeros(len(k)), np.zeros(len(k)), h * k]; return M

def arch(M, P, ax, inner=.42, lip=.016, turn=.012, zmin=.50, grow=.03):
    """open one wheel arch along an outline (open list of side points from the front foot over the top to the rear foot): turned-in edge, dark well behind, floor side open"""
    L = curve(P, .025); L = np.vstack([[L[0][0], -.2], L, [L[-1][0], -.2]]); sel = cut(M, 'side', L, where=lambda p: p[:, 2] > zmin, lim=-1, soft=False)
    I = M.F[sel]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; M.F = M.F[~sel]; M.M = M.M[~sel]; V = M.V; low = V[M.F][:, :, 1].min()
    k = np.abs(psd(V[rim[:, 0], :2], L)) + np.abs(psd(V[rim[:, 1], :2], L)) < 2e-3; a, b = rim[k, 0], rim[k, 1]; C = np.array([L[1:-1, 0].mean(), .30]); W = np.vstack([V[a], V[b]]); m = len(a); i = np.arange(m); d = W[:, :2] - C; d /= np.maximum(1e-6, np.linalg.norm(d, axis=1))[:, None]
    W1 = W - [0, 0, lip]; W2 = W1.copy(); W2[:, :2] += d * turn
    for X, Y, mt in ((W, W1, 'paint'), (W1, W2, 'well')): q = Mesh(np.vstack([X, Y]), np.vstack([np.stack([i, i + m, i + 2 * m], 1), np.stack([i + m, i + 3 * m, i + 2 * m], 1)]), mt); q._fix((fnorm(q.V, q.F) * (np.r_[C, 0] - q.V[q.F].mean(1)) * [1, 1, 0]).sum() < 0 if mt == 'paint' else fnorm(q.V, q.F)[:, 2].sum() > 0); M.add(q)
    fl = L[1:-1]; o = fl - C; fl = fl + o / np.linalg.norm(o, axis=1)[:, None] * grow; H, N = cast(M, 'side', L[1:-1]); q = np.clip(H[:, 2], 0, None); zo = np.full(len(fl), np.nan)
    for j, p in enumerate(L[1:-1]): t = np.hypot(W[:, 0] - p[0], W[:, 1] - p[1]); n = np.argmin(t); zo[j] = W[n, 2] - lip - .004
    zs = np.linspace(0, 1, 5); B = Mesh.copy(M); B.F = M.F[~np.isin(M.M.astype(str), ['well', '__well'])]; B.M = np.array(['x'] * len(B.F), dtype=object); G = np.array([np.c_[fl, zo * (1 - t) + inner * t] for t in zs]); h = cast(B, 'top', G.reshape(-1, 3)[:, [0, 2]])[0][:, 1].reshape(len(zs), -1); lo = ~np.isnan(h) & (h > .45) & (G[..., 1] > h - .03); G[lo, 1] = h[lo] - .03
    w = grid(G, '__well'); c = w.V[w.F].mean(1); w._fix((fnorm(w.V, w.F) * (np.r_[C, 0] - c) * [1, 1, 0]).sum() < 0); M.add(w); e = G[-1]; cap = Mesh(np.vstack([e, [[C[0], L[1:-1, 1].min(), inner]]]), [[j, j + 1, len(e)] for j in range(len(e) - 1)], '__well'); cap._fix(fnorm(cap.V, cap.F)[:, 2].sum() < 0); M.add(cap); return M

def dots(c, M, view, pts, r=.004, mat='ledr', n=8):
    """small round lights on the surface below traced points"""
    H, N = (view.hit(M, pts) if isinstance(view, Cam) else kit.cast(M, view, A(pts, float))); g = ~np.isnan(H[:, 0])
    for h, k in zip(H[g], N[g]): c.half.add(ball((0, 0, 0), r, mat, n).move(h + k * r * .2))
ss = _ss

def side_of(p, L):
    """distance to a polyline and on which side of it"""
    a, b = L[:-1], L[1:]; best = np.full(len(p), 1e9); sg = np.zeros(len(p))
    for i in range(len(a)):
        e = b[i] - a[i]; w = p - a[i]; t = np.clip((w @ e) / max(1e-12, e @ e), 0, 1); q = w - t[:, None] * e; d = (q * q).sum(1); u = d < best; best[u] = d[u]; sg[u] = (e[0] * w[:, 1] - e[1] * w[:, 0])[u]
    return np.sqrt(best), np.where(sg >= 0, 1., -1.)

def groove(M, view, P, w=.005, mat='gap', where=None, depth=0, soft=True, closed=False, lim=.05, step=.02, only=None):
    """a gap line cut into the skin itself (cannot sink or break). P in metres of a named view or in pixels of a Cam"""
    P = A([p[:2] for p in P], float); cam = isinstance(view, Cam); k = view.px(on3(M, view, P)) if cam else 1.; L = curve(P, step * k, closed=closed) if soft else P
    if closed: L = np.vstack([L, L[:1]])
    n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1)
    if cam: g = c - view.o; on_ = -(n * g).sum(1) / np.linalg.norm(g, axis=1) > lim
    else: on_ = n @ A(VIEW[view][1]) > lim
    if where is not None: on_ &= where(c)
    if only: on_ &= np.isin(M.M.astype(str), [only] if isinstance(only, str) else only)
    X = lambda V: view.uv(V) if cam else V[:, list(VIEW[view][0])]
    for h in (0, w * k / 2):       # first along the middle, then the two edges
        x = X(M.V); v = np.unique(M.F[on_]); d = np.full(len(x), 1e6); sg = np.ones(len(x)); d[v], sg[v] = side_of(x[v], L)
        if h == 0:
            near = on_ & (d[M.F].max(1) < .10 * k); f = np.where(d < 1e5, d * sg, 1e6); M.M = np.array([f'{a}|{int(q)}' for a, q in zip(M.M, on_)], dtype=object); split(M, f, near); t = [a.split('|') for a in M.M]; on_ = np.array([a[1] == '1' for a in t]); M.M = np.array([a[0] for a in t], dtype=object)
        else: s = split(M, np.where(np.abs(h - d) < 1e-5 * k, 1e-5, h - d), on_ & (d[M.F].min(1) < h))
    x = X(M.V[M.F].mean(1)); i = np.where(s)[0]; s[i[side_of(x[i], L)[0] > h * 1.05]] = False
    if depth: n = -fnorm(M.V, M.F)[s].mean(0); sink2(M, s, n / np.linalg.norm(n) * depth, mat, mat)
    else: M.M[s] = mat
    return M

def under(c, row, arches=(), y=None, inner=.40, mat='well'):
    """underside along the body's lowest row, narrowed between the wheels"""
    q = curve(A(row, float), .06); q[0, 2] = q[-1, 2] = 0; q[:, 1] += .004
    if y is not None: q[:, 1] = np.minimum(q[:, 1], y)
    for a, b in arches:
        k = (q[:, 0] > a) & (q[:, 0] < b); q[k, 2] = np.minimum(q[k, 2], inner)
    m = q.copy(); m[:, 2] = 0; o = grid(np.stack([q, m]), mat); o._fix(fnorm(o.V, o.F)[:, 1].sum() > 0); c.half.add(o); return o

def brakes(c, dF=.18, dR=.17, angF=182, angR=2, LF=.23, LR=.20, h=.072, wd=.10, dz=.012, matF='caliper', matR='caliper'):
    """callipers of the size seen in the photos; call after wheels(..., cal=(None, None))"""
    c.half.add(caliper(c.fa, c.RF, c.zf + dz, dF, angF, matF, LF, wd, h)); c.half.add(caliper(c.ra, c.RR, c.zr + dz, dR, angR, matR, LR, wd * .9, h * .85))

def zoomed(x0, y0, k): return lambda *L: [(x0 + p[0] / k, y0 + p[1] / k, *p[2:]) for p in L]

def strap(P, n, a, b, mat='black', step=.03, k=14, caps=(1, 1)):
    """flat bar with an oval section along a path: a = half width in the plane, b = half thickness along the direction n"""
    P = A(P, float); Q = curve(P, step); T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; n = np.broadcast_to(A(n, float), Q.shape); n = n - (n * T).sum(1)[:, None] * T; n /= np.linalg.norm(n, axis=1)[:, None]; v = np.cross(T, n); u = np.arange(k) / k * 2 * np.pi; a = np.interp(np.linspace(0, 1, len(Q)), np.linspace(0, 1, len(np.atleast_1d(a))), np.atleast_1d(a)); p = lambda x: np.sign(x) * np.abs(x) ** .7
    return loft([q + a_ * p(np.cos(u))[:, None] * w + b * p(np.sin(u))[:, None] * m for q, w, m, a_ in zip(Q, v, n, a)], mat, caps, step)

def bucket(c, x, floor, top, z=.36, mat='seat', w=.50, head=.27, back=.17, cush=.50):
    """a real seat: cushion with side rolls, tapering back with a head part. x = where the back meets the cushion"""
    u = np.arange(20) / 20 * 2 * np.pi; p = lambda v: np.sign(v) * np.abs(v) ** .7; h = top - floor; S = []
    for f, dx, ww, t in ((.14,.0,.42,.15),(.30,.02,.48,.16),(.50,.05,.50,.14),(.66,.085,.47,.12),(.76,.105,.36,.11),(.84,.12,head * 1.02,.105),(.93,.135,head * .92,.09),(.98,.145,head * .70,.07),(1.0,.15,head * .40,.03)): S.append(np.c_[x + dx * back / .15 + p(np.cos(u)) * t / 2, np.full(20, floor + h * f), z + p(np.sin(u)) * ww / 2])
    c.half.add(loft(S, mat, (1, 1), .035)); y = floor + .16; S = []
    for q, dy, ww, t in ((-cush,-.02,.40,.06),(-cush + .04,.015,.45,.12),(-.25,.0,.47,.14),(-.08,-.02,.46,.14),(.04,-.02,.42,.10)): S.append(np.c_[np.full(20, x + q), y + dy + p(np.sin(u)) * t / 2, z + p(np.cos(u)) * ww / 2])
    c.half.add(loft(S, mat, (1, 1), .05))
    for s in (-1, 1): c.half.add(tube([(x - .03, floor + h * .20, z + s * .19), (x - .045, floor + h * .38, z + s * .215), (x + .01, floor + h * .56, z + s * .205), (x + .06, floor + h * .68, z + s * .15)], .042, mat, 10, .04)); c.half.add(tube([(x - cush + .05, y + .05, z + s * .19), (x - .25, y + .06, z + s * .205), (x - .06, y + .05, z + s * .19)], .040, mat, 10, .05))

def among(M, sel, view, P, where=None, soft=False, lim=-1):
    """of the cut faces keep only those also inside a second outline (cuts them there)"""
    old = M.M[sel].copy(); M.M = M.M.astype(object); M.M[sel] = np.array(['__' + str(m) for m in old], dtype=object); s2 = cut(M, view, P, where, lim, sorted(set('__' + str(m) for m in old)), soft); M.M = np.array([m[2:] if m.startswith('__') and m not in ('__well', '__hem') else m for m in M.M], dtype=object); return s2

def disk_mirror(m, e, k=.90, inset=.008):
    """black border and glass on the open end e of a mirror shell"""
    r2 = (e - e.mean(0)) * k + e.mean(0) - [inset, 0, 0]; n = len(e); q = grid(np.stack([np.vstack([e, e[:1]]), np.vstack([r2, r2[:1]])]), 'black'); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); m.add(q); q = Mesh(np.vstack([r2, r2.mean(0)]), [[i, (i + 1) % n, n] for i in range(n)], 'mirror'); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); m.add(q); return m

# ---------- round 3: relief ----------
def fine(M, view, P, r=.02, size=.012, where=None, lim=-.2, closed=False, rounds=6):
    """finer faces around a line (metres of a named view or pixels of a Cam), so that thin outlines cut cleanly and creases stay crisp. Edges longer than size within r of the line (or inside it, when closed) are halved until they fit"""
    P = A([p[:2] for p in P], float); cam = isinstance(view, Cam); k = view.px(on3(M, view, P)) if cam else 1.; L = curve(P, .01 * k, closed=closed)
    if closed: L = np.vstack([L, L[:1]])
    X = lambda V: view.uv(V) if cam else V[:, list(VIEW[view][0])]
    for _ in range(rounds):
        n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1)
        if cam: g = c - view.o; on_ = -(n * g).sum(1) / np.linalg.norm(g, axis=1) > lim
        else: on_ = n @ A(VIEW[view][1]) > lim
        if where is not None: on_ &= where(c)
        i = np.where(on_)[0]; Q = np.concatenate([X(M.V)[M.F[i]], X(c[i])[:, None]], 1); d = np.abs(side_of(Q.reshape(-1, 2), L)[0]).reshape(-1, 4).min(1)
        if closed: d = np.where((psd(Q.reshape(-1, 2), L[:-1]) > 0).reshape(-1, 4).any(1), 0, d)
        el = np.linalg.norm(M.V[M.F[i]] - M.V[np.roll(M.F[i], -1, 1)], axis=2); near = d < (r + el.max(1) * .6) * k; i = i[near]; el = el[near]
        E = np.sort(np.stack([M.F[i], np.roll(M.F[i], -1, 1)], -1), -1)[el > size]
        if not len(E): break
        E = np.unique(E, axis=0); m = len(M.V); M.V = np.vstack([M.V, M.V[E].mean(1)]); key = {(a, b): m + j for j, (a, b) in enumerate(map(tuple, E))}
        big = m + 1; codes = E[:, 0].astype(np.int64) * big + E[:, 1]; o = np.argsort(codes); S = np.sort(np.stack([M.F, np.roll(M.F, -1, 1)], -1), -1); q = S[..., 0].astype(np.int64) * big + S[..., 1]; w = np.clip(np.searchsorted(codes[o], q), 0, len(codes) - 1); hit = codes[o][w] == q; mid = np.where(hit, m + o[w], -1); t = hit.any(1); F = [M.F[~t]]; T = [M.M[~t]]
        fx, mx, mt = M.F[t], mid[t], M.M[t]; cnt = (mx >= 0).sum(1)
        for num in (1, 2, 3):
            s = cnt == num; f, e, a = fx[s], mx[s], mt[s]
            if not len(f): continue
            if num == 3: N = [np.stack(z, 1) for z in ((f[:, 0], e[:, 0], e[:, 2]), (e[:, 0], f[:, 1], e[:, 1]), (e[:, 2], e[:, 1], f[:, 2]), (e[:, 0], e[:, 1], e[:, 2]))]
            else:
                j = (e >= 0).argmax(1) if num == 1 else ((e < 0).argmax(1) + 1) % 3; idx = (j[:, None] + np.arange(3)) % 3; f = np.take_along_axis(f, idx, 1); e = np.take_along_axis(e, idx, 1)
                if num == 1: N = [np.stack(z, 1) for z in ((f[:, 0], e[:, 0], f[:, 2]), (e[:, 0], f[:, 1], f[:, 2]))]
                else: N = [np.stack(z, 1) for z in ((f[:, 0], e[:, 0], f[:, 2]), (e[:, 0], f[:, 1], e[:, 1]), (e[:, 0], e[:, 1], f[:, 2]))]
            F += N; T += [a] * len(N)
        M.F = np.vstack(F); M.M = np.concatenate(T).astype(object)
    return M

def edge_in(M, view, P, where=None, lim=.05, soft=True, off=0):
    """lays a row of mesh edges along a line, so that push_line gives a clean ridge there instead of teeth"""
    P = A([p[:2] for p in P], float); cam = isinstance(view, Cam); k = view.px(on3(M, view, P)) if cam else 1.; L = curve(P, .02 * k) if soft else P
    n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1)
    if cam: g = c - view.o; on_ = -(n * g).sum(1) / np.linalg.norm(g, axis=1) > lim
    else: on_ = n @ A(VIEW[view][1]) > lim
    if where is not None: on_ &= where(c)
    x = view.uv(M.V) if cam else M.V[:, list(VIEW[view][0])]; v = np.unique(M.F[on_]); d = np.full(len(x), 1e6); sg = np.ones(len(x)); d[v], sg[v] = side_of(x[v], L); near = on_ & (d[M.F].max(1) < .10 * k); split(M, np.where(d < 1e5, d * sg - off * k, 1e6), near); return M
def ridge(M, view, P, h, up, down, where=None, sharp=1.3, size=.022, r=.02, rows=0, hard=True):
    """a raised crease with a true edge: finer faces, an edge row along the line, then the push. hard = the two sides are shaded apart (the faces on one side get their own points, .3 mm lower)"""
    fine(M, view, P, r, size, where); edge_in(M, view, P, where); [edge_in(M, view, P, where, off=s * rows) for s in ((-1, 1) if rows else ())]
    cam = isinstance(view, Cam); k = view.px(on3(M, view, A([p[:2] for p in P], float))) if cam else 1.; H = np.broadcast_to(A(h, float), (len(P),)); L = curve(np.c_[A([p[:2] for p in P], float), H], .02 * k); x = view.uv(M.V) if cam else M.V[:, list(VIEW[view][0])]; n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1)
    if cam: g = c - view.o; on_ = -(n * g).sum(1) / np.linalg.norm(g, axis=1) > .05
    else: on_ = n @ A(VIEW[view][1]) > .05
    if where is not None: on_ &= where(c)
    push_line(M, view, P, h, up, down, where, sharp)
    if hard:
        d, _ = side_of(x, L[:, :2]); j = np.linalg.norm(x[:, None] - L[None, ::2, :2], axis=2).argmin(1); v = np.zeros(len(x), bool); v[np.unique(M.F[on_])] = True; v &= (d < 4e-4 * k) & (L[::2, 2][j] > .0015); ids = np.where(v)[0]; f = np.where(on_ & v[M.F].any(1))[0]; sg = side_of((view.uv(c[f]) if cam else c[f][:, list(VIEW[view][0])]), L[:, :2])[1]; f = f[sg > 0]; mp = np.arange(len(x)); mp[ids] = len(x) + np.arange(len(ids)); M.V = np.vstack([M.V, M.V[ids] - vnorm(M.V, M.F)[ids] * 3e-4]); M.F[f] = mp[M.F[f]]
    return M


# ---------- moving parts and lamps by function ----------
def thick(L, d=.014, edge='paint', under='black'):
    """a sheet cut from the skin gets an edge and an underside, d lower"""
    I = L.F; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); _, inv, cn = np.unique(np.sort(E, 1), axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; n = len(L.V); a, b = rim[:, 0], rim[:, 1]; O = Mesh(np.vstack([L.V, L.V - [0, d, 0]]), np.vstack([I, I[:, ::-1] + n, np.stack([b, a, a + n], 1), np.stack([b, a + n, b + n], 1)]), 'x'); O.M = np.array([*L.M, *[under] * len(I), *[edge] * (2 * len(a))], dtype=object); return O
def shrink(P, d):
    """closed outline moved inwards by d (outwards when negative)"""
    Q = smooth_loop(P, step=.012); T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); n = np.c_[-T[:, 1], T[:, 0]]; n /= np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]; s = np.sign((Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]).sum()); return Q + n * d * s
def popup(c, M, lid, piv, deg, zz, x0, x1, y0, lamp, where=None, depth=.17, gap=.0022, floor=None, inset=.014):
    """pop-up headlamp: the lid is cut from the bonnet, below it a black housing (z from zz[0] to zz[1], front at x0, ending at x1, y0 = its lower edge when raised) and lamp(put) = mesh of the lamp, all given in the raised position; the body gets a well, depth deep, but nowhere lower than floor(x). The housing's front follows the lid's front edge, inset behind it"""
    fine(M, 'top', lid, .012, .022, where, closed=False); s = cut(M, 'top', shrink(lid, -gap), where, -1, soft=False); b = Mesh(M.V.copy(), M.F[s]); b.M = M.M[s].copy(); s2 = cut(b, 'top', shrink(lid, gap), None, -1, soft=False); L = take(b, s2, 'paint', 0); sink2(M, s, (lambda v: np.c_[np.zeros(len(v)), np.minimum(-.03, np.maximum(v[:, 1] - depth, floor(v[:, 0]) if floor else -9) - v[:, 1]), np.zeros(len(v))]), 'black', 'black'); T = thick(L); up = L.copy(); up.V = turned(up.V, piv, deg); top = lambda x, z: kit.cast(up, 'top', A([(x, z)]))[0][0][1] - .013
    Z = np.linspace(zz[0], zz[1], 9); f = lambda t: y0 + (piv[1] - .03 - y0) * t ** 1.3; fl = lambda z: np.interp(z, Z, [up.V[np.abs(up.V[:, 2] - q) < .014, 0].min() for q in Z])
    lamp = lamp.copy(); o = lamp.V[:28].copy(); k = np.polyfit(o[:, 2], o[:, 0], 1); lamp.V[:, 0] += (fl(o[:, 2]) + .005 - np.polyval(k, o[:, 2])).max(); o = lamp.V[:28]; k = np.polyfit(o[:, 2], o[:, 0], 1); ins = (Z > o[:, 2].min() - .004) & (Z < o[:, 2].max() + .004); xf = np.where(ins, np.polyval(k, Z) - .002, np.maximum(np.polyval(k, Z) - .002, fl(Z) + inset)); X = np.array([xf + (x1 - xf) * t for t in np.linspace(0, 1, 7)]); H = np.array([[top(x, z) for x, z in zip(q, Z)] for q in X]); H = np.where(np.isnan(H), np.nanmin(H), H); S = [[(x, h, z) for x, h, z in zip(X[i], H[i], Z)] + [(x, min(f(i / 6), H[i].min() - .01), z) for x, z in zip(X[i][::-1], Z[::-1])] for i in range(7)]
    G = loft(S, 'black', (0, 1), .06)
    m = o.mean(0); s0 = A(S[0]); s0 = np.vstack([np.c_[np.linspace(a[0], b[0], 5)[:-1], np.linspace(a[1], b[1], 5)[:-1], np.linspace(a[2], b[2], 5)[:-1]] for a, b in zip(s0, np.roll(s0, -1, 0))]); an = lambda P: np.arctan2(P[:, 1] - m[1], P[:, 2] - m[2]); ta = np.unique(np.r_[np.linspace(-np.pi, np.pi, 41)[:-1], an(A(S[0]))[[0, len(Z) - 1, len(Z), -1]]]); ring = lambda P: (lambda q, a: np.stack([np.interp(ta, a[q], P[q, i], period=2 * np.pi) for i in range(3)], 1))(np.argsort(an(P)), an(P))
    bz = grid(np.stack([ring(s0), ring(o)]), 'black', cu=True) if 0 else Mesh(np.vstack([ring(s0), ring(o)]), [f for i in range(len(ta)) for j in [(i + 1) % len(ta)] for f in ([i, j, len(ta) + j], [i, len(ta) + j, len(ta) + i])], 'black'); bz._fix(fnorm(bz.V, bz.F)[:, 0].sum() > 0); G.add(bz); G.add(lamp); G.V = turned(G.V, piv, -deg); T.add(G); c.pop = T; c.meta['pop'] = [*piv, deg]; return T
def pad(P, n=7, r=.18):
    P = A(P, float); out = []
    for i in range(len(P)):
        a, b, d = P[i - 1], P[i], P[(i + 1) % len(P)]
        for t in np.linspace(0, 1, n): out.append(tuple(b + (a - b) * r * (1 - t) ** 2 + (d - b) * r * t ** 2))
    return out
def boxlamp(P, back, rim=.90, mat='clear', cup='reflector', frame='black', r=.18, bulge=.25):
    """lamp with a straight-edged outline P (four corners, in order): frame, bowl pushed in by back, clear cover"""
    o = pad(P, r=r); m = A(o).mean(0); i = [tuple(m + (A(p) - m) * rim) for p in o]; i2 = [tuple(A(p) + back) for p in i]; n = len(o); K = Mesh(np.vstack([o, i, i2, [A(i2).mean(0)]]), [], 'x'); F_ = []; T_ = []
    for a in range(n): b = (a + 1) % n; F_ += [[a, b, n + b], [a, n + b, n + a], [n + a, n + b, 2 * n + b], [n + a, 2 * n + b, 2 * n + a], [2 * n + a, 2 * n + b, 3 * n]]; T_ += [frame] * 2 + [cup] * 3
    K.F = np.array(F_); K.M = np.array(T_, dtype=object); K._fix((fnorm(K.V, K.F)[:, 0] * (K.M == frame)).sum() * (1 if back[0] < 0 else -1) < 0); g = Mesh(np.vstack([A(i) - A(back) * .12, [A(i).mean(0) - A(back) * bulge]]), [[a, (a + 1) % n, n] for a in range(n)], mat); g._fix(fnorm(g.V, g.F)[:, 0].sum() * (1 if back[0] < 0 else -1) < 0); K.add(g); return K
def cowl(M, G0, d=.02, back=.30, n=4, mat='black'):
    """dark panel between the bonnet's rear edge and the windscreen, reaching under the glass. G0 = lowest row of the greenhouse, d = its width before the glass"""
    p = [(x - d * (1 - .7 * i / (n - 1)), z) for i, (x, y, z) in enumerate(G0[:n])]; e = p[-1]; s = cut(M, 'top', [(p[0][0], -.1, 1), *p[:-1], (*e, 1), (e[0] + back * .5, e[1], 1), (p[0][0] + back, -.1, 1)], lambda q: q[:, 1] > .5, .2); M.M[s & (M.M == 'paint')] = mat; return M
