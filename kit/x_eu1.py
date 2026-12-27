# Helpers for the "eu1" cars: a body and cabin in one skin, clear lamp covers, a furnished cabin, small parts.
# Rings run from the nose round the side to the tail. Lower rings are given as height and inset from the fullest outline (seen from above).
from carlib import *
from scipy.interpolate import PchipInterpolator, Akima1DInterpolator as Ak

def _t(base): b = A(base, float); return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(b, axis=0), axis=1))])
def kn(d, t):
    """values at every column from a few: number, list, or {column: value}"""
    n = len(t)
    if np.isscalar(d): return np.full(n, float(d))
    if isinstance(d, dict):
        k = sorted(d); v = A([d[i] for i in k], float); tk = np.interp(k, np.arange(n), t)
        if len(k) == 1: return np.full(n, v[0])
        o = PchipInterpolator(tk, v, extrapolate=False)(np.clip(t, tk[0], tk[-1])); return o
    return A(d, float)
def kn3(d, t):
    """a ring from a few 3D points {column: (x, y, z)}, the others spaced like the outline"""
    k = sorted(d); P = A([d[i] for i in k], float); s = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(P, axis=0), axis=1), 1e-4) ** .8)]); m = A([1, 1, -1.])
    PP = np.vstack([P[2:0:-1] * m, P, P[-2:-4:-1] * m]); ss = np.concatenate([-s[2:0:-1], s, 2 * s[-1] - s[-2:-4:-1]]); f = Ak(ss, PP, method='makima'); tk = t[k]; u = np.interp(t, tk, s); return f(u)

def skin(R, crease, step=.034, fair=1., mat='paint', snap=.008):
    """like net, but every column has its own spacing and a ring's sharpness can change along the car. crease = {ring: number or {column: number}}"""
    R = A(R, float); nr, nc = R.shape[:2]; d = np.linalg.norm(np.diff(R, axis=1), axis=2).max(0); t = np.concatenate([[0], np.cumsum(np.maximum(d, .004))]); T = t[-1]; m = A([1, 1, -1.])
    rows = [spline(np.concatenate([-t[2:0:-1], t, 2 * T - t[-2:-4:-1]]), np.vstack([P[2:0:-1] * m, P, P[-2:-4:-1] * m])) for P in R]
    u = np.linspace(0, T, 1500); ln = np.array([np.linalg.norm(np.diff(f(u), axis=0), axis=1) for f in rows]).max(0); s = np.concatenate([[0], np.cumsum(ln)]); us = np.interp(np.linspace(0, s[-1], int(s[-1] / step) + 1), s, u); G = np.stack([f(us) for f in rows]); nu = len(us)
    ci = np.interp(us, t, np.arange(nc)); tt = np.arange(nc, dtype=float); W = np.zeros((nr, nu))
    for k, w in crease.items(): W[k] = np.interp(ci, tt, kn(w, t) if isinstance(w, dict) else np.full(nc, float(w)))
    h = np.linalg.norm(np.diff(G, axis=0), axis=2); cnt = [max(1, int(np.ceil(np.percentile(h[k], 92) / step))) for k in range(nr - 1)]; q = np.concatenate([[k + i / c for i in range(c)] for k, c in enumerate(cnt)] + [[nr - 1]]); full = [0, *[k for k in range(1, nr - 1) if W[k].max() > 0], nr - 1]; S = np.zeros((len(q), nu, 3)); mark = [i for i, x in enumerate(q) if abs(x - round(x)) < 1e-9]
    for j in range(nu):
        v = np.concatenate([[0], np.cumsum(np.maximum(h[:, j], .0015) ** .85)]); vs = np.interp(q, np.arange(nr), v); a = Ak(v, G[:, j], method='makima')(vs); b = spline(v, G[:, j], full)(vs); near = np.zeros(len(q))
        for k in range(1, nr - 1):
            if W[k, j] > 0: dv = vs - v[k]; w = np.where(dv < 0, v[k] - v[k - 1], v[k + 1] - v[k]); near = np.maximum(near, W[k, j] * np.clip(1.7 - abs(dv) / w, 0, 1))
        S[:, j] = a * (1 - near[:, None]) + b * near[:, None]
    if fair: S = smooth(S, fair, [mark[k] for k in range(nr) if W[k].max() > .5], True, [])
    ms = set(mark)
    if snap:
        for j in range(nu):
            p = S[0, j].copy()
            for i in range(1, len(S)):
                if i not in ms and np.linalg.norm(S[i, j] - p) < snap: S[i, j] = p
                else: p = S[i, j].copy()
    M = grid(S, mat); c = M.V[M.F].mean(1); o = c - [0, .55, 0]; o[:, 0] = c[:, 0] - np.clip(c[:, 0], R[..., 0].min() + .7, R[..., 0].max() - .7); M._fix((fnorm(M.V, M.F) * o).sum() < 0); return M

class Shell:
    """base = fullest outline from above, nose middle to tail middle. low = [(height, inset), …] from the bottom edge up to the shoulder. foot = ring of the glass foot, edge = ring of the roof edge, roof = [(x, y), …] centre line of the roof"""
    def __init__(s, base, low, foot, edge, roof, crease, hood=(.05, .0), boot=(.0, .0), glass=.02, step=.034, fair=1., hx=(.34, .68), crown=.8, hoodf=None):
        b = A(base, float); t = s.t = _t(b); n = len(b); s.n = n; e = np.vstack([b[1] * [1, -1], b, b[-2] * [1, -1]]); T = e[2:] - e[:-2]; T /= np.linalg.norm(T, axis=1)[:, None]; nn = np.c_[T[:, 1], -T[:, 0]] * -1; nn = np.where((nn * (b - [b[:, 0].mean(), 0])).sum(1)[:, None] < 0, -nn, nn); s.nn = nn; R = []
        for y, i in low: p = b - nn * kn(i, t)[:, None]; R.append(np.c_[p[:, 0], kn(y, t), np.maximum(p[:, 1], 0)]); R[-1][[0, -1], 2] = 0
        W, E = kn3(foot, t), kn3(edge, t); W[[0, -1], 2] = 0; E[[0, -1], 2] = 0; S0 = R[-1]; ar = np.arange(n); mid = n // 2
        for f, h, bt in zip(hx, *zip(*[(hood[i] if i < len(hood) else 0, boot[i] if i < len(boot) else 0) for i in range(len(hx))])):
            p = S0 * (1 - f) + W * f; dd = np.linalg.norm((W - S0)[:, [0, 2]], axis=1); k = np.clip(dd / .5, 0, 1); hh = kn(h, t) if isinstance(h, dict) else np.full(n, h); bb = kn(bt, t) if isinstance(bt, dict) else np.full(n, bt); p[:, 1] += np.where(ar < mid, hh, bb) * k; R.append(p)
        R.append(W); g = kn(glass, t); ex = E - W; up = np.c_[nn[:, 0], np.zeros(n), nn[:, 1]]; nm = up - ex * ((up * ex).sum(1) / np.maximum(1e-9, (ex * ex).sum(1)))[:, None]; nm /= np.maximum(1e-9, np.linalg.norm(nm, axis=1))[:, None]; R.append(W * .5 + E * .5 + nm * g[:, None]); s.iw = len(R) - 2; R.append(E); s.ie = len(R) - 1
        r = A(roof, float); fr = PchipInterpolator(r[:, 0], r[:, 1]); a0, a1 = E[0, 0], E[-1, 0]; sp = a1 - a0; xc = a0 + .12 * sp + .76 * (E[:, 0] - a0); C = np.c_[xc, fr(np.clip(xc, r[0, 0], r[-1, 0])), np.zeros(n)]; q = E * .5 + C * .5; q[:, 1] = E[:, 1] + (fr(np.clip(q[:, 0], r[0, 0], r[-1, 0])) - E[:, 1]) * (1 - (1 - crown) * (E[:, 2] / E[:, 2].max()) ** 1.5); q[[0, -1], 1] = fr(np.clip(q[[0, -1], 0], r[0, 0], r[-1, 0])); R += [q, C]; s.R = A(R); s.M = skin(s.R, {dict(foot=s.iw, edge=s.ie).get(k, k): w for k, w in crease.items()}, step, fair)

def flare(M, x, y, r, h, w=.10, zmin=.5, ylo=-1, pw=1.6):
    """wheel arch standing out: full height at the opening, fading over w"""
    d = np.hypot(M.V[:, 0] - x, M.V[:, 1] - y) - r; t = np.clip(1 - np.maximum(d, 0) / w, 0, 1) ** pw; on = (M.V[:, 2] > zmin) & (M.V[:, 1] > ylo); M.V[:, 2] += h * t * on; return M

def pick(M, mats, where=None):
    q = np.isin(M.M, mats)
    if where is not None: q &= where(M.V[M.F].mean(1))
    o = Mesh(); u, inv = np.unique(M.F[q], return_inverse=True); o.V = M.V[u].copy(); o.F = inv.reshape(-1, 3); o.M = M.M[q].copy(); return o

def lamp(M, view, P, where, depth=.09, mat='black', wall='black', r=.008, cover='screen', lift=.001, along=None, smoothed=False):
    """a lamp housing with a clear cover flush with the body. Returns the cover"""
    stamp(M, view, P, 'x_c', 0, r=r, lim=-1, where=where, smoothed=smoothed); C = pick(M, ['x_c']); n = vnorm(C.V, C.F); C.V = C.V + n * lift; C.mat(cover)
    I = M.M == 'x_c'; V, F = M.V, M.F; In = F[I]; E = np.vstack([In[:, [0, 1]], In[:, [1, 2]], In[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; ids = np.unique(In); mp = -np.ones(len(V), int); mp[ids] = np.arange(len(ids)) + len(V)
    d = A(along, float) if along is not None else -A(VIEW[view][1]); NV = V[ids] + d * depth; M.V = np.vstack([V, NV]); F = F.copy(); F[I] = mp[In]; M.F = F; M.M[I] = mat; a, b = rim[:, 0], rim[:, 1]; Wl = np.vstack([np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)]); M.F = np.vstack([M.F, Wl]); M.M = np.concatenate([M.M, np.array([wall] * len(Wl), dtype=object)]); return C

def on(M, view, p):
    """point and normal of the surface under a traced point"""
    H, N = cast(M, view, A([p], float)); return H[0], N[0]

def unit(c, r, d, mat='reflector', ring='chrome', bulb='bulb', L=.05, lens=None):
    """round lamp unit looking along d: rim, bowl, bulb or projector lens"""
    d = A(d, float); d /= np.linalg.norm(d); up = lambda m: (m._fix(fnorm(m.V, m.F)[:, 2].sum() < 0), m)[1]; M = up(lathe([(r * 1.06, -.012), (r * 1.06, 0), (r * .97, .002), (r * .93, -.004)], 24, ring)); a = np.linspace(0, 1, 6); M.add(up(lathe([(max(.0004, r * .93 * (1 - k)), -.004 - L * (1 - (1 - k) ** 2)) for k in a], 24, mat)))
    if lens: M.add(ball((0, 0, -L * .45), r * lens, 'clear', 16))
    elif bulb: M.add(ball((0, 0, -L * .55), r * .2, bulb, 8))
    B = basis(d); M.V = np.c_[-M.V[:, 2], M.V[:, 1], M.V[:, 0]] @ B; return M.move(c)

def number(c, M, y, w=.52, h=.11, out=.006, t=.008):
    """number plate standing just clear of whatever is behind it at height y"""
    ys = np.linspace(-h / 2, h / 2, 5); X = np.array([max(on(M, 'rear', (z, y + d))[0][0] for z in np.linspace(.004, w / 2, 7)) for d in ys]); b, a = np.polyfit(ys, X, 1); a += (X - a - b * ys).max() + out + t / 2; o = box((0, 0, 0), (t, h, w), 'plate', .002).rot('z', -np.degrees(np.arctan(b))); c.full.add(o.move((a, y, 0))); return a
def handle(M, x, y, L=.21, h=.026, mat='paint', up=.0, out=.030, cup=True):
    """pull handle on the door"""
    a, _ = on(M, 'side', (x, y)); b, _ = on(M, 'side', (x + L, y + up)); S = []; o = Mesh()
    for t, w, q in ((0, .35, 0), (.04, .8, .55), (.14, 1, .95), (.5, 1.06, 1), (.86, 1, .95), (.96, .8, .55), (1, .35, 0)):
        c = a * (1 - t) + b * t + [0, 0, out * q - .004]; S.append([c + [0, np.sin(k) * h / 2 * w, np.cos(k) * .008] for k in np.arange(10) / 10 * 2 * np.pi])
    o.add(loft(S, mat, (1, 1), .03))
    if cup: th = np.arange(20) / 20 * 2 * np.pi; o.add(line(M, 'side', np.c_[x + L * .5 + np.cos(th) * L * .27, y + up * .5 + np.sin(th) * h * .95], .010, 'gap', closed=True) if 0 else line(M, 'side', [(x + L * .25, y + up * .3), (x + L * .75, y + up * .7)], h * 1.5, 'black', .0015))
    return o

def wiper(M, view, a, b, pivot, lift=.014):
    """wiper: blade from a to b on the glass, arm from the pivot to its middle"""
    o = line(M, view, [a, b], .012, 'black', lift * .5, smoothed=False); m = (A(a) + A(b)) / 2; q, n = on(M, view, m); p, n2 = on(M, view, pivot); o.add(tube([p + [0, .004, 0], (p + q) / 2 + n * .03, q + n * lift], [.007, .006, .004], 'black', 6, .1)); return o

def seat(x, y, z, top, w=.25, lean=.20, mat='seat', head=True, inb=0):
    """x = where back and cushion meet, y = cushion height, top = head restraint's top"""
    M = Mesh(); bt = top - (.17 if head else .02); B = []
    for e, dx, dy in ((-1, -.055, -.02), (-.80, -.05, 0), (-.55, 0, 0), (0, .012, 0), (.55, 0, 0), (.80, -.05, 0), (1, -.055, -.02)):
        a = [(x + dx + .02, y - .02), (x + dx * 1.2 + lean * .25, y + .22), (x + dx + lean * .72, bt - .10), (x + dx * .4 + lean * .95, bt + dy), (x + .07 + lean, bt - .01 + dy), (x + .11 + lean * .75, bt - .18), (x + .13 + lean * .2, y + .2), (x + .11, y - .08)]; B.append([(p, q, z + e * w * (1 if q < bt - .15 else .86)) for p, q in a])
    M.add(loft(B, mat, (1, 1), .05)); C = []
    for e, dy in ((-1, .015), (-.82, .035), (-.55, 0), (0, -.012), (.55, 0), (.82, .035), (1, .015)): C.append([(p, q + (dy if u else 0), z + e * w) for p, q, u in [(x - .50, y - .10, 0), (x - .52, y - .03, 0), (x - .46, y + .01, 1), (x - .2, y - .01, 1), (x + .04, y - .03, 1), (x + .06, y - .14, 0)]])
    M.add(loft(C, mat, (1, 1), .06))
    if head: hx = x + lean * .98; M.add(loft([[(hx + p, bt + q, z + e) for p, q in ([(-.045, .03), (-.055, .09), (-.035, .165), (.025, .17), (.05, .10), (.035, .03)] if k else [(-.03, .04), (-.035, .09), (-.02, .15), (.015, .155), (.035, .10), (.025, .04)])] for e, k in ((-.13, 0), (-.11, 1), (.11, 1), (.13, 0))], mat, (1, 1), .06)); M.add(tube([(hx, bt - .03, z - .05), (hx, bt + .05, z - .05)], .006, 'metal', 6)); M.add(tube([(hx, bt - .03, z + .05), (hx, bt + .05, z + .05)], .006, 'metal', 6))
    return M

def interior(c, S, belt, ka, kc, floor=.34, dash=None, seats=(2.3, .36), top=1.12, rear=None, rtop=None, wheel=None, left=True, shelf=None, sm='seat', w2=.24, scr=(.20, .06)):
    """floor, door cards, dashboard, seats, roof lining under the one-piece skin. ka, kc = first and last columns of the side of the glass foot ring; belt is not used for more than its height"""
    W = S.R[S.iw]; H = c.half; side = W[ka:kc + 1]; n = len(side); fr = W[:ka + 1]; re = W[kc:]; ins = lambda P, k: np.c_[P[:, 0], P[:, 1] - .015, np.maximum(0, P[:, 2] - k)]
    def sheet(rows, mat='inside'): return grid(A(rows, float), mat)
    def face(M, d): a = (fnorm(M.V, M.F) @ A(d, float)).sum(); M._fix(a < 0); return M
    a = ins(side, .035); b = a.copy(); b[:, 1] -= .10; b[:, 2] -= .035; d = b.copy(); d[:, 1] = floor + .12; d[:, 2] -= .01; e = d.copy(); e[:, 1] = floor; H.add(face(sheet([a, b, d, e]), (0, 0, -1)))
    x0, x1 = side[0, 0] - .05, side[-1, 0]; zz = e[:, 2].max(); H.add(face(sheet([[(x0 - .2, floor, 0), (x1 + .3, floor, 0)], [(x0 - .2, floor, zz), (x1 + .3, floor, zz)]]), (0, 1, 0)))
    dx, dy = dash; t = np.linspace(0, 1, ka + 1); P = []; f = ins(fr, .02); zd = side[2, 2] - .06
    for i in range(ka + 1): z = t[i] * zd; g = f[i]; P.append([(g[0], g[1], g[2]), (max(g[0] + .02, dx - .25), dy + .005, (z + g[2]) / 2), (max(g[0] + .04, dx - .06), dy, z), (dx, dy - .035, z), (dx - .02, dy - .12, z), (dx - .10, dy - .30, z), (dx - .25, floor, z)])
    H.add(face(sheet(np.swapaxes(A(P), 0, 1)), (.6, 1, 0))); sx, sz = seats; H.add(seat(sx, floor + .19, sz, top, w2, mat=sm))
    H.add(loft([[(dx - .10, floor + p, z), (dx + .75, floor + p * .9, z), (dx + .75, floor, z), (dx - .10, floor, z)] for p, z in ((.30, 0), (.30, .07), (.27, .095))], 'inside', (0, 1), .1)); H.add(tube([(dx + .28, floor + .28, 0), (dx + .25, floor + .40, 0)], .008, 'metal', 6)); H.add(ball((dx + .25, floor + .41, 0), .024, 'black', 12))
    if rear: H.add(seat(rear, floor + .20, .36, rtop or top - .06, .30, .22, head=True))
    if shelf is None and rear: shelf = (rear + .22, (rtop or top) - .20)
    if shelf: g = ins(re[::-1], .03); H.add(face(sheet([[(shelf[0], shelf[1], z) for z in np.linspace(0, side[-1, 2] - .07, len(re))], g]), (0, 1, 0))); H.add(face(sheet([[(shelf[0], floor, z) for z in (0, side[-1, 2] - .07)], [(shelf[0], shelf[1], z) for z in (0, side[-1, 2] - .07)]]), (-1, 0, 0)))
    if wheel:
        wx, wy = wheel; z = -sz if left else sz; R = .182; w = lathe([(R + .015 * np.cos(q), .015 * np.sin(q)) for q in np.linspace(0, 2 * np.pi, 9)], 30, 'black', 'x'); w.add(ball((-.01, 0, 0), (.022, .055, .065), 'black', 14))
        for an in (0, 180, 270): w.add(tube([(-.008, 0, 0), (0, np.sin(np.radians(an)) * R, np.cos(np.radians(an)) * R)], [.022, .012], 'black', 8, .2))
        w.add(tube([(-.02, 0, 0), (-.30, -.06, 0)], .03, 'black', 8, .3)); c.full.add(w.rot('z', 22).move((wx, wy, z))); c.full.add(loft([[(wx - .30 + p, dy + q, z + k) for p, q in ((0, -.05), (0, .045), (.10, .055), (.16, .03), (.14, -.05))] for k in (-.19, -.13, .13, .19)], 'inside', (1, 1), .06)); c.full.add(box((wx - .135, dy - .002, z), (.004, .05, .22), 'dash', .001).rot('z', 12, (wx - .135, dy, z))); c.full.add(box((dx + .004, dy - .02 + scr[1], 0), (.012, .11, .24), 'gloss', .003)); c.meta['wheel'] = [wx, wy, z]

def liner(c, M, S, skip=('glass',), off=.009, over=.011):
    """roof lining, pillar trims and window sills seen from inside: the skin above the foot of the glass, turned inwards"""
    W = S.R[S.iw] if isinstance(S, Shell) else S; k = np.argsort(W[:, 0]); f = lambda p: (p[:, 0] > W[0, 0] - .01) & (p[:, 0] < W[-1, 0]) & (p[:, 1] > np.interp(p[:, 0], W[k, 0], W[k, 1]) - np.where(p[:, 0] > W[0, 0] + .30, .06, .012))
    # close behind the skin and a little over the edges of the windows, so that neither daylight nor the thin seal walls show from the seats
    o = clean(pick(M, [m for m in set(M.M) if m not in skip and m not in ('screen', 'red', 'ledr', 'rubber')], f)); _, i, v = np.unique(np.round(o.V / 1e-4).astype(np.int64), axis=0, return_index=True, return_inverse=True); V = o.V[i]; F = v.ravel()[o.F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
    n = fnorm(V, F); ar = np.linalg.norm(n, axis=1); p = V[F].mean(1); u = p - np.c_[np.clip(p[:, 0], W[0, 0] + .8, W[-1, 0] - .7), np.full(len(p), .9), np.zeros(len(p))]; w = (n * u).sum(1) / np.maximum(1e-12, ar * np.linalg.norm(u, axis=1)); l = np.linalg.norm(V[F] - V[np.roll(F, 1, 1)], axis=2).max(1); F = F[~((w < .3) & (ar / np.maximum(1e-9, l) < .006))]    # without the ledges of the seals
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
    _, lab = cc(sp.coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), (len(V), len(V))), directed=False); F = F[np.bincount(lab[F[:, 0]], np.linalg.norm(fnorm(V, F), axis=1) / 2)[lab[F[:, 0]]] > 4e-3]    # no loose islands
    n = fnorm(V, F); N = np.zeros_like(V); [np.add.at(N, F[:, k], n) for k in range(3)]; N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]
    e = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(e, 1) @ [len(V), 1]; _, j, k = np.unique(key, return_inverse=True, return_counts=True); t = np.tile(n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None], (3, 1)); q = (k[j.ravel()] == 1) & ~(V[e][:, :, 2] < 2e-3).all(1); e, t = e[q], t[q]      # the middle plane is no edge
    d = np.cross(V[e[:, 1]] - V[e[:, 0]], t); O = np.zeros_like(V); [np.add.at(O, e[:, z], d) for z in (0, 1)]; L = np.linalg.norm(O, axis=1); O[V[:, 2] < 2e-3, 2] = 0; L = np.linalg.norm(O, axis=1); O /= np.maximum(1e-12, L)[:, None]; V = V - N * off + O * over; V[:, 2] = np.where(V[:, 2] < 2e-3, 0, V[:, 2]); c.half.add(Mesh(V, F[:, ::-1], 'inside'))

def clean(M):
    """drop the walls the cutter leaves standing on the centre plane"""
    n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; z = np.abs(M.V[M.F][:, :, 2]); q = (z < 2e-4).all(1) | ((z < 4e-3).all(1) & (np.abs(n[:, 2]) > .9)); M.F = M.F[~q]; M.M = M.M[~q]; return M

def circle(x, y, r, n=28, ry=None): a = np.arange(n) / n * 2 * np.pi; return [(x + r * np.cos(t), y + (ry or r) * np.sin(t)) for t in a]

# ---------- cutting seen from any direction ----------
def basis(d, up=(0, 1., 0)):
    """d points from the surface to the viewer. In the turned frame the viewer is where the front view has it"""
    a = -A(d, float); a /= np.linalg.norm(a); b = A(up, float) - a * (A(up, float) @ a); b /= np.linalg.norm(b); return np.array([a, b, np.cross(a, b)])
def turned(M, d, fn, where=None):
    B = basis(d); M.V = M.V @ B.T; w = None if where is None else (lambda c: where(c @ B)); r = fn(B, w); M.V = M.V @ B
    for m in (r if isinstance(r, (list, tuple)) else [r]):
        if isinstance(m, Mesh) and m is not M: m.V = m.V @ B
    return r
def P2(B, P3): q = A(P3, float) @ B.T; return q[:, [2, 1]]
def cut(M, d, P3, mat=None, depth=0, where=None, lim=.05, **k):
    """stamp seen from direction d, outline given as 3D points near the surface"""
    def go(B, w):
        if FINE: refine(M, P2(B, P3), FINE, w, lim)
        return stamp(M, 'front', P2(B, P3), mat, depth, where=w, lim=lim, **k)
    turned(M, d, go, where); return M
FINE = 0
def fine(v): global FINE; FINE = v
def refine(M, P, size=.012, where=None, lim=.05, rounds=5, curve=.8):
    """smaller triangles along an outline (turned frame, z and y), so that its corners come out; new points follow the curve of the skin"""
    for _ in range(rounds):
        n = fnorm(M.V, M.F); L = np.linalg.norm(n, axis=1); n /= np.maximum(1e-12, L)[:, None]; on = -n[:, 0] > lim
        if where is not None: on &= where(M.V[M.F].mean(1))
        F = M.F; E = np.stack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); l = np.linalg.norm(M.V[E[:, :, 0]] - M.V[E[:, :, 1]], axis=2); I = np.unique(F[on]); f = np.full(len(M.V), 9.); f[I] = np.abs(psd(M.V[I][:, [2, 1]], A(P, float))); m = on[:, None] & (l > size) & (np.minimum(f[E[:, :, 0]], f[E[:, :, 1]]) < l * .9)
        if not m.any(): break
        key = np.sort(E.reshape(-1, 2), 1); u, inv = np.unique(key[:, 0] * len(M.V) + key[:, 1], return_inverse=True); inv = inv.reshape(-1, 3); mk = np.zeros(len(u), bool); mk[inv[m]] = True
        for _ in range(12):        # the longest side goes first, so no slivers
            t = mk[inv]; a = t.any(1); lo = inv[np.arange(len(F)), l.argmax(1)]; w = a & ~mk[lo]
            if not w.any(): break
            mk[lo[w]] = True
        a, b = u // len(M.V), u % len(M.V); N = vnorm(M.V, M.F); ids = -np.ones(len(u), int); g = np.flatnonzero(mk); ids[g] = len(M.V) + np.arange(len(g)); A0, B0 = M.V[a[g]], M.V[b[g]]; C = (A0 + B0) / 2; h = (((A0 - C) * N[a[g]]).sum(1)[:, None] * N[a[g]] + ((B0 - C) * N[b[g]]).sum(1)[:, None] * N[b[g]]) / 2; cs = (N[a[g]] * N[b[g]]).sum(1); C = C + h * curve * np.clip((cs - .8) / .15, 0, 1)[:, None]; t = mk[inv]; k = t.sum(1); out = [F[k == 0]]; mt = [M.M[k == 0]]
        def put(q, *T):
            for i in T: out.append(np.stack(i, 1)); mt.append(M.M[q])
        for r in range(3):
            i, j, o = r, (r + 1) % 3, (r + 2) % 3; q = (k == 1) & t[:, r]
            if q.any(): e = ids[inv[q, r]]; put(q, (F[q, i], e, F[q, o]), (e, F[q, j], F[q, o]))
            q = (k == 2) & ~t[:, r]
            if q.any(): e1, e2 = ids[inv[q, j]], ids[inv[q, o]]; put(q, (F[q, o], e2, e1), (F[q, i], F[q, j], e1), (F[q, i], e1, e2))
        q = k == 3
        if q.any(): e = [ids[inv[q, r]] for r in range(3)]; put(q, (F[q, 0], e[0], e[2]), (e[0], F[q, 1], e[1]), (e[2], e[1], F[q, 2]), (e[0], e[1], e[2]))
        M.V = np.vstack([M.V, C]); M.F = np.vstack(out); M.M = np.concatenate(mt)
    return M
def lampcut(M, d, P3, where, **k): return turned(M, d, lambda B, w: lamp(M, 'front', P2(B, P3), w, **k), where)
def trace(M, d, P3, w=.005, mat='gap', lift=.0012, **k): return turned(M, d, lambda B, _: line(M, 'front', P2(B, P3), w, mat, lift, **k))
def at(M, d, p):
    """surface point and normal under p seen from d"""
    B = basis(d); V = M.V; M.V = V @ B.T; q = P2(B, [p])[0]; H, N = cast(M, 'front', A([q])); M.V = V; return H[0] @ B, N[0] @ B
def lines(c, M, L, w=.005, mat='gap'):
    k = np.abs(M.V[M.F][:, :, 2]).min(1) < .06; b = Mesh(M.V, M.F[k]).copy().mirror(); M = Mesh(M.V, M.F).add(b)
    for v, q in L:
        if len(q[0]) == 3: q = mid(q)
        else: q = [tuple(-.002 if x == 0 and i == (0 if v in ('front', 'rear') else len(a) - 1) and v != 'side' else x for i, x in enumerate(a)) for a in q]
        d = np.linalg.norm(np.diff(A(q, float), axis=0), axis=1); st = float(np.clip(np.median(d), .010, .035)); c.half.add(line(M, v, q, w, mat, .002, step=st) if isinstance(v, str) else trace(M, v, q, w, mat, .002, step=st))
def ring(M, view, P, w=.016, mat='gloss', lift=.0015, closed=True, **k):
    """frame laid round a window"""
    return line(M, view, P, w, mat, lift, closed=closed, **k)
def curvex(P, step=.02, crease=(), closed=False): return curve(P, step, crease, closed)

def poly(c, M, P3, mat, d=(0, 0, 1), lift=.0025, where=None):
    """a flat trim laid on the surface: copies the skin under the outline"""
    m = M.copy(); cut(m, d, P3, 'x_t', 0, where, lim=.0 if where is None else -1); o = pick(m, ['x_t']); o.V = o.V + vnorm(o.V, o.F) * lift; c.half.add(o.mat(mat)); return o
def hfoil(P, chord, thick, camber, mat, aoa=6):
    """half wing: sections from the middle outwards, open at the middle. aoa in degrees, tail up"""
    P = A(P, float); C = np.full(len(P), chord) if np.isscalar(chord) else A(chord, float); t = (1 - np.cos(np.linspace(0, np.pi, 12))) / 2; S = []; a = np.radians(aoa)
    for p, k in zip(P, C):
        th = thick * 2.6 * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); cb = -camber * 4 * t * (1 - t); s = np.vstack([np.c_[t * k, cb + th], np.c_[t * k, cb - th][::-1][1:-1]]); S.append(np.c_[s[:, 0] * np.cos(a) - s[:, 1] * np.sin(a) + p[0], s[:, 0] * np.sin(a) + s[:, 1] * np.cos(a) + p[1], np.full(len(s), p[2])])
    return loft(S, mat, (0, 1), .05)
def fin(P, z, t=.008, mat='black'): return plate(P, -t / 2, t / 2, mat, min(.002, t / 3)).move((0, 0, z))
def shark(x, y, mat='paint', L=.17, h=.062, w=.036):
    """roof aerial"""
    S = [[(x + L * a, y + b, k) for a, b, k in ((0, 0, 0), (.25, 0, w / 2 * q), (.8, 0, w / 2 * q), (1, 0, 0), (.8, 0, -w / 2 * q), (.25, 0, -w / 2 * q))] for q in (1,)]; T = []
    for f, g in ((0, 1), (.35, .72), (.75, .36), (1, .08)): T.append([(x + L * (a * (1 - f * .55) + f * .52), y + h * f, k * g) for a, k in ((0, 0), (.15, w * .38), (.5, w * .5), (.9, w * .3), (1, 0), (.9, -w * .3), (.5, -w * .5), (.15, -w * .38))])
    return loft(T, mat, (0, 1), .02)

def slim(M, K):
    """fewer triangles where nobody looks closely; the edges between materials stay as they are. K = {material: share of the triangles to drop}"""
    from fast_simplification import simplify
    for m, k in K.items():
        q = M.M == m
        if q.sum() < 60: continue
        o = pick(M, [m]); r = np.round(o.V / 2e-5).astype(np.int64); _, f, inv = np.unique(r, axis=0, return_index=True, return_inverse=True); V = o.V[f]; F = inv.ravel()[o.F]; g = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); V2, F2 = simplify(V, F[g].astype(np.int32), float(k), agg=3, preserve_border=True); M.F = M.F[~q]; M.M = M.M[~q]; M.add(Mesh(V2, F2, m))
    return M
def done(c, K=None, share=.55, err=.0009):
    """last step: thin out, save"""
    if FINE: import x_imp; c.half = x_imp.slim(c.half, share, err=err)
    slim(c.half, {'glass': .6, 'inside': .5, 'seat': .3, **(K or {})}); import os
    o = os.environ.get('EU1_OUT', 'web/m'); r = c.save(f'{o}/{c.id}.new.bin'); os.replace(f'{o}/{c.id}.new.bin', f'{o}/{c.id}.bin'); return r

def strip(P, w):
    """outline of a band of width w (or one width per point) along a path in the plane"""
    P = curve(A(P, float), .015) if len(P) > 2 else A(P, float); w = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(w)), w) if not np.isscalar(w) else np.full(len(P), w); T = np.gradient(P, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; N = np.c_[-T[:, 1], T[:, 0]]; return np.vstack([P + N * w[:, None] / 2, (P - N * w[:, None] / 2)[::-1]])
def score(M, P, where=None, lim=.02):
    """cut the triangles along an outline (turned frame) without changing anything, so that thin shapes find points to hold on to"""
    n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; q = -n[:, 0] > lim; c = M.V[M.F].mean(1)
    if where is not None: q &= where(c)
    split(M, psd(M.V[:, [2, 1]], A(P, float)), q)
def band(c, M, d, P3, w, mat, depth=0, where=None, near=.12):
    """a lit or coloured strip along a path, put straight into the skin"""
    B = basis(d); u = P2(B, P3); q = strip(u, w); k = len(q) // 2; mid = (q[:k] + q[k:][::-1]) / 2; T = np.gradient(mid, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; side = np.vstack([mid, (mid + np.c_[-T[:, 1], T[:, 0]] * .05)[::-1]]); a0, a1 = A(P3).min(0) - near, A(P3).max(0) + near; w0 = where
    def f(B, wh): score(M, side, wh); return stamp(M, 'front', q, mat, depth, lim=.02, where=wh, wall='gap' if depth else None)
    return turned(M, d, f, lambda p: ((p > a0) & (p < a1)).all(1) & (w0(p) if w0 else True))
def edgering(c, M, view, P, w, mat, r=.008, where=None):
    """frame round a window, put straight into the skin; cut the window afterwards"""
    q = Polygon(rounded(P, r)); ax, d = VIEW[view]; n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; o = n @ A(d) > .05
    if where is not None: o &= where(M.V[M.F].mean(1))
    split(M, psd(M.V[:, list(ax)], A(q.exterior.coords)[:-1]), o); return stamp(M, view, A(q.buffer(w, 6).exterior.coords)[:-1], mat, 0, lim=.05, where=where)

def edgeband(M, d, P3, i0, i1, ins, w, mat, where=None, near=.12):
    """strip of width w running inside an outline, ins from its edge, from corner i0 to corner i1 (daytime running light along the rim of a lamp)"""
    from shapely.geometry import LineString
    B = basis(d); q = P2(B, P3); g = Polygon(q).buffer(0); half = g.buffer(-ins - w / 2); n = len(q); idx = [k % n for k in range(i0, i1 + 1 if i1 >= i0 else i1 + n + 1)]; path = LineString(q[idx]); g = g.buffer(-ins).difference(g.buffer(-ins - w)).intersection(path.buffer(ins + w * 1.6, cap_style=2))
    if g.geom_type != 'Polygon': g = max((x for x in g.geoms if x.geom_type == 'Polygon'), key=lambda x: x.area)
    a0, a1 = A(P3).min(0) - near, A(P3).max(0) + near; return turned(M, d, lambda B, w0: (score(M, A((half if half.geom_type == 'Polygon' else max(half.geoms, key=lambda x: x.area)).exterior.coords)[:-1], w0), stamp(M, 'front', A(g.exterior.coords)[:-1], mat, 0, lim=.02, where=w0))[1], lambda p: ((p > a0) & (p < a1)).all(1))
def lampunit(c, C, p, r, look=(-1, 0, .1), sink=.03, d=(-1, 0, 0), **k):
    """round lamp unit set behind the clear cover C at p = (y, z) (front) or a 3D point"""
    q = (0, p[0], p[1]) if len(p) == 2 else p; h, _ = at(C, d, q); u = A(look, float); u /= np.linalg.norm(u); o = unit(h - u * sink, r, look, **k); c.half.add(o); return h
def oval(d, p, rx, ry, tilt=0, n=32, sq=1.0, egg=0):
    """points of an oval round p in the plane seen from d; rx to the side (outwards), ry up; egg = narrower at the outer end"""
    B = basis(d); a = np.arange(n) / n * 2 * np.pi; f = lambda v: np.sign(v) * abs(v) ** sq; x, y = rx * f(np.cos(a)), ry * f(np.sin(a)) * (1 - egg * np.cos(a)); t = np.radians(tilt); x, y = x * np.cos(t) - y * np.sin(t), x * np.sin(t) + y * np.cos(t); return [tuple(A(p) + u * B[2] + v * B[1]) for u, v in zip(x, y)]
def outl(q, n=72):
    """an arch opening as an outline: (x, y, r) or a list of points going over the top"""
    q = A(q, float)
    if q.ndim == 1: a = np.linspace(0, 2 * np.pi, n + 1)[:-1]; return np.c_[q[0] + q[2] * np.cos(a), q[1] + q[2] * np.sin(a)]
    P = curve(q, .03); P = P if P[0, 0] < P[-1, 0] else P[::-1]; return np.vstack([[P[0, 0], -.1], P, [P[-1, 0], -.1]])
def arch(c, M, f, r):
    """wheel arches, plus a ring closing the slit the kit leaves between the tunnel wall and the disc behind the wheel"""
    n0 = len(M.F); Q = [outl(f), outl(r)]; both = lambda q: q if A(q).ndim == 1 else None; c_arches(c, M, Q)
    for P, x in zip(Q, (c.fa, c.ra)):
        g = Polygon(P); k = M.V[M.F].mean(1); y = c.RF; d = (psd(k[:, :2], P) > .012) & (k[:, 2] > .5) & (k[:, 1] < y) & ((M.M != 'well') | (k[:, 2] > .7)); M.F, M.M = M.F[~d], M.M[~d]   # strip left across the opening at the sill
        a = A(P); a = a[a[:, 1] > .05]; b = np.gradient(a, axis=0); b /= np.maximum(1e-9, np.linalg.norm(b, axis=1))[:, None]; nn = np.c_[-b[:, 1], b[:, 0]]; nn *= np.sign((nn * (a - [x, .3])).sum(1).mean()); w = M.V[M.F[M.M == 'well']].reshape(-1, 3); w = w[(np.abs(w[:, 0] - x) < .6) & (w[:, 2] > .3)]; z = w[:, 2].min() + .004; n = len(a); i = np.arange(n - 1); R = lambda t, z: np.c_[a + nn * t, np.full(n, z)]
        for p, p1 in ((R(-.012, z), R(.034, z)), (R(.0205, z + .001), R(.0205, z + .05))): c.half.add(Mesh(np.vstack([p, p1]), np.vstack([np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1)]), 'well'))
def c_arches(c, M, Q):
    """the kit's Car.arches for outlines that are already evenly spaced (it would round them again)"""
    out = Mesh()
    for P, ax in zip(Q, (c.fa, c.ra)):
        n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; k = M.V[M.F].mean(1); on = (k[:, 2] > .45) & ((n[:, 2] > -.2) | (k[:, 1] < .3)) & (np.abs(k[:, 0] - ax) < .7); ins = split(M, psd(M.V[:, :2], P), on); I = M.F[ins]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; M.F = M.F[~ins]; M.M = M.M[~ins]
        V = M.V; a, b = rim[:, 0], rim[:, 1]; k = (V[a][:, 1] > .1) & (V[b][:, 1] > .1); a, b = a[k], b[k]; W = np.vstack([V[a], V[b]]); m = len(a); W1 = W - [0, 0, .022]; ctr = np.array([ax, P[:, 1].max() - .33, 0]); d = W1 - ctr; d[:, 2] = 0; W2 = W1 + d / np.maximum(1e-6, np.linalg.norm(d, axis=1))[:, None] * .02; W3 = W2.copy(); W3[:, 2] = np.maximum(.3, W2[:, 2] - .30); i = np.arange(m)
        for X, Y, mt in ((W, W1, 'paint'), (W1, W2, 'well'), (W2, W3, 'well')): q2 = Mesh(np.vstack([X, Y]), np.vstack([np.stack([i, i + m, i + 2 * m], 1), np.stack([i + m, i + 3 * m, i + 2 * m], 1)]), mt); q2._fix((fnorm(q2.V, q2.F) * (ctr - q2.V[q2.F].mean(1)) * [1, 1, 0]).sum() < 0); out.add(q2)
        e = P[P[:, 1] > .1]; fl = e[np.argsort(np.arctan2(e[:, 1] - ctr[1], e[:, 0] - ctr[0]))]; zi = max(.3, V[a][:, 2].mean() - .32); q3 = Mesh(np.vstack([np.c_[fl, np.full(len(fl), zi)], [[ax, .12, zi]]]), [[j, j + 1, len(fl)] for j in range(len(fl) - 1)], 'well'); q3._fix(fnorm(q3.V, q3.F)[:, 2].sum() < 0); out.add(q3)
    M.add(out); return M
def blister(M, P, zt, w=.14, hold=.015, pw=1.5, zmin=.45, ylo=.0, soft=8):
    """wing standing out round an arch opening: at the opening (outline P or (x, y, r)) the skin reaches z = zt, fading over w"""
    P = outl(P); d = -psd(M.V[:, :2], P); t = np.clip(1 - np.maximum(d - hold, 0) / w, 0, 1); t = (t * t * (3 - 2 * t)) ** (pw / 1.5); z = zt if np.isscalar(zt) else np.interp(M.V[:, 1], *zip(*zt)); on = (M.V[:, 2] > zmin) & (M.V[:, 1] > ylo); M.V[:, 2] += np.maximum(0, z - M.V[:, 2]) * t * on
    if soft: v = M.V.copy(); ease(v, M.F, np.clip(4 * t * (1 - t), 0, 1) * on * (d < w + hold) * (M.V[:, 1] > .22), soft); M.V[:, 2] = np.where(on, v[:, 2], M.V[:, 2])
    return M
def near(M, P):
    """nearest point of the skin (from samples on every face), its normal and the distance along it"""
    from scipy.spatial import cKDTree
    n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; k = 5; W = A([(i / k, j / k, 1 - (i + j) / k) for i in range(k + 1) for j in range(k + 1 - i)]); Q = np.einsum('wi,fij->fwj', W, M.V[M.F]); _, i = cKDTree(Q.reshape(-1, 3)).query(P); f = i // len(W); q = Q.reshape(-1, 3)[i]; h = ((P - q) * n[f]).sum(1); return q, n[f], h
def warp(M, P, reach=.28, lam=.02, lim=.06, show=False):
    """pull the skin softly through measured points (authoring axes, z made positive)"""
    P = A(P, float).copy(); P[:, 2] = np.abs(P[:, 2]); q, nf, h = near(M, P); n = vnorm(M.V, M.F); h = np.where(np.linalg.norm(P - q, axis=1) > .12, 0, np.clip(h, -lim, lim))
    if show: print('off by', np.round(h * 1000).astype(int))
    Q = np.vstack([q, q * [1, 1, -1]]); H = np.r_[h, h]; k = lambda a, b: (lambda r: np.maximum(0, 1 - r) ** 4 * (4 * r + 1))(np.linalg.norm(a[:, None] - b[None], axis=2) / reach); w = np.linalg.solve(k(Q, Q) + lam * np.eye(len(Q)), H); M.V = M.V + n * (k(M.V, Q) @ w)[:, None]; M.V[:, 2] = np.maximum(M.V[:, 2], 0); return M
def fold(M, d, P3, h, up=.03, down=.10, where=None, lim=.05, ends=.12, pw=1.0):
    """crisp body line: the skin is cut along the traced line, raised by h there and falls away over `up` above and `down` below it"""
    B = basis(VIEW[d][1] if isinstance(d, str) else d)
    def f(B, wh):
        p = P2(B, mid(P3)); L = curve(p, .02); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; o = -n[:, 0] > lim
        if wh is not None: o &= wh(M.V[M.F].mean(1))
        T = np.gradient(L, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; N = np.c_[-T[:, 1], T[:, 0]]; N = N * np.sign(N[:, 1].sum() or 1); split(M, psd(M.V[:, [2, 1]], np.vstack([L, (L + N * .25)[::-1]])), o); q = M.V[:, [2, 1]]; b = np.full(len(q), 1e9); sg = np.zeros(len(q)); en = np.zeros(len(q))
        for i in range(len(L) - 1): e = L[i + 1] - L[i]; w = q - L[i]; t = np.clip((w @ e) / (e @ e), 0, 1); r = w - t[:, None] * e; dd = np.hypot(*r.T); u = dd < b; b[u] = dd[u]; sg[u] = (r[u] * N[i]).sum(1); en[u] = i + t[u]
        s = np.where(sg > 0, up, down); k = np.clip(1 - b / s, 0, 1) ** pw; vn = vnorm(M.V, M.F); on = -vn[:, 0] > lim
        if wh is not None: on &= wh(M.V)
        en = np.minimum(en, len(L) - 1 - en) * .02; k *= np.clip(en / max(1e-6, ends), 0, 1) ** .7 if ends else 1; M.V = M.V + vn * (h * k * on)[:, None]
    turned(M, VIEW[d][1] if isinstance(d, str) else d, f, where); return M
def frame(M, d, P3, w, h, mat='chrome', r=0, sink=.004, step=.012, prof=((0, -1), (.12, .55), (.4, 1), (.7, .9), (.95, .45), (1, -1))):
    """raised frame following an outline on the surface (grille surround, lamp bezel); w = width inwards, h = height. An outline that crosses the centre plane (see cl) stays open there"""
    B = basis(VIEW[d][1] if isinstance(d, str) else d); p = rounded(P2(B, P3), r); p = p if Polygon(p).exterior.is_ccw else p[::-1]; op = A(P3)[:, 2].min() < -.01
    if op: z = p @ A([B[2][2], B[1][2]]); k = z < -.004; i = int(np.flatnonzero(k & ~np.roll(k, -1))[0]); p = np.roll(p, -i, 0); m = len(p) - int(k.sum()) + 2; L = p[:m] if m <= len(p) else np.vstack([p, p[:1]])
    else: L = np.vstack([p, p[:1]])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]); n = max(12, int(s[-1] / step)); u = np.linspace(0, s[-1], n + 1); L = np.c_[np.interp(u, s, L[:, 0]), np.interp(u, s, L[:, 1])]; L = L if op else L[:-1]; n = len(L)
    T = np.gradient(L, axis=0) if op else np.roll(L, -1, 0) - np.roll(L, 1, 0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; N = np.c_[-T[:, 1], T[:, 0]]; Q = Mesh(M.V @ B.T, M.F)
    if op: Q.add(Mesh(M.V * [1, 1, -1] @ B.T, M.F[:, ::-1]))
    H, _ = cast(Q, 'front', L + N * .002); z = H[:, 0]; ok = ~np.isnan(z); z = np.interp(np.arange(n), np.where(ok)[0], z[ok]); S = []
    for a, b in prof: q = L + N * a * w; S.append(np.c_[z - np.where(b > 0, b * h, 0) + (sink if b < 0 else 0), q[:, 1], q[:, 0]])
    S = np.stack(S); S = S if op else np.concatenate([S, S[:, :1]], 1); o = grid(S, mat); o._fix(fnorm(o.V, o.F)[:, 0].sum() > 0); o.V = o.V @ B
    if op: k = o.V[o.F][:, :, 2].min(1) > -.012; o.F, o.M = o.F[k], o.M[k]; o.V[:, 2] = np.maximum(o.V[:, 2], 0)
    return o
def specks(M, area=2e-4, to='paint', mats=('metal', 'red', 'black', 'gloss', 'gap', 'grille')):
    """tiny leftover islands of a material in the skin take the colour round them"""
    import trimesh, scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
    _, inv = np.unique(np.round(M.V / 2e-5).astype(np.int64), axis=0, return_inverse=True); G = inv.ravel()[M.F]; n = inv.max() + 1; ar = np.linalg.norm(fnorm(M.V, M.F), axis=1) / 2
    for m in mats:
        q = np.flatnonzero(M.M == m)
        if not len(q): continue
        g = G[q]; W = sp.coo_matrix((np.ones(len(q) * 2), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 2]])), (n, n)); k, lab = cc(W, directed=False); a = np.bincount(lab[g[:, 0]], ar[q], k); M.M[q[a[lab[g[:, 0]]] < area]] = to
    return M
def rod(M, d, P3, r, mat='metal', lift=0, n=8, step=.04):
    """round bar lying on the surface along a traced line"""
    e = A(VIEW[d][1] if isinstance(d, str) else d, float); e /= np.linalg.norm(e); P = [at(M, d, p) for p in P3]; g = [np.isnan(p[0]) or abs((p - A(o)) @ e) > .25 for (p, q), o in zip(P, P3)]; h = np.mean([(p - A(o)) @ e for (p, q), o, k in zip(P, P3, g) if not k] or [0])
    return tube([A(o) + e * h if k else p + q * lift for (p, q), o, k in zip(P, P3, g)], r, mat, n, step)

import carlib as _cl, kit as _kit
def prune3(M, rays=90):
    """the kit's prune looks only from the middle of each face, which leaves black splinters next to parts laid on the body: look from the corners too"""
    import trimesh
    O = _kit._opaque(M); T = trimesh.Trimesh(O.V, O.F, process=False); P = M.V[M.F]; n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = np.isin(M.M.astype(str), _kit.CLEAR); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; s = np.sqrt(1 - y * y); D = np.c_[s * np.cos(ph), y, s * np.sin(ph)]
    for w in ((1/3, 1/3, 1/3), (.86, .07, .07), (.07, .86, .07), (.07, .07, .86)):
        c = np.einsum('ijk,j->ik', P, A(w))
        for d in D:
            q = ~see & (n @ d > .02)
            if q.any(): h = T.ray.intersects_any(c[q] + n[q] * .002, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    M.F = M.F[see]; M.M = M.M[see]; return M
_cl.prune = prune3
def ease(V, F, k, it=20):
    """even out the points of V in place, k = how much (0 to 1) for each"""
    import scipy.sparse as sp
    _, f, inv = np.unique(np.round(V / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); G = inv[F]; E = np.vstack([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]); E = np.vstack([E, E[:, ::-1]]); n = len(f); W = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)).tocsr(); W.data[:] = 1; W = sp.diags(1 / np.maximum(1, np.asarray(W.sum(1)).ravel())) @ W; U = V[f].copy(); kk = k[f][:, None]
    for i in range(it): U += (W @ U - U) * kk * .6
    V[:] = U[inv]
def pod(M, D, p, rx, ry, dome=.018, blend=.75, push=0, reach=.22, it=6):
    """swell the skin into a round, gently domed pad facing D at p (for a round lamp in a wing). rx sideways, ry up, seen from D"""
    B = basis(D); q = M.V @ B.T; o = B @ A(p, float); u, v, w = q[:, 2] - o[2], q[:, 1] - o[1], q[:, 0] - o[0]; rho = np.hypot(u / rx, v / ry); n = vnorm(M.V, M.F) @ -B[0]; k = (np.abs(w) < reach) & (rho < 1 + blend + .3) & (n > -.15)
    s = np.clip((1 + blend - rho) / (blend - .06), 0, 1); s = s * s * (3 - 2 * s); t = -push - dome * (1 - np.minimum(rho, 1.6) ** 2); q[k, 0] += ((t - w) * s)[k]; ease(q, M.F, np.clip((rho - 1.12) / .15, 0, 1) * np.clip((1 + blend + .7 - rho) / .4, 0, 1) * (np.abs(w) < reach + .05), it); M.V = q @ B; return M

def _cast(M, view, P2, far=12):
    """the kit's cast starts its rays 4 m from the origin, inside the car when a tail is seen in a turned frame"""
    ax, d = VIEW[view]; O = np.zeros((len(P2), 3)); O[:, ax[0]] = P2[:, 0]; O[:, ax[1]] = P2[:, 1]; k = [i for i in range(3) if i not in ax][0]; O[:, k] = d[k] * far; return Rays(M).hit(O, np.repeat(-A(d)[None], len(P2), 0))
_kit.cast = cast = _cast
_fin = _kit.finish
def _finish(M, *a, **k):
    """no seam in the shading where the two halves meet"""
    P, N, *r = _fin(M, *a, **k); q = (np.abs(P[:, 2]) < 3e-4) & (np.abs(N[:, 2]) < .6); N[q, 2] = 0; N[q] /= np.linalg.norm(N[q], axis=1)[:, None]; return (P, N, *r)
_cl.finish = _finish

# ---------- round two: numbers traced from photographs, wheels cut from one piece ----------
def traced(id):
    """outlines measured on the photos and laid on the bare skin (eu1/p2.py trsave): {name: [(x, y, z), …]}"""
    import json, os; return {k: A(v, float) for k, v in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'x_eu1_{id}.json'))).items()}
def sm(P, ang=48, step=.012, closed=True):
    """a traced outline made smooth, corners sharper than ang degrees stay corners"""
    P = A(P, float); n = len(P)
    if not closed: P = np.vstack([P]); d = np.diff(P, axis=0); d /= np.maximum(1e-9, np.linalg.norm(d, axis=1))[:, None]; k = [i + 1 for i in range(n - 2) if (d[i] * d[i + 1]).sum() < np.cos(np.radians(ang))]; return curve(P, step, k)
    d = np.roll(P, -1, 0) - P; d /= np.maximum(1e-9, np.linalg.norm(d, axis=1))[:, None]; k = [i for i in range(n) if (d[i - 1] * d[i]).sum() < np.cos(np.radians(ang))]
    if not k: return curve(P, step, closed=True)
    P = np.roll(P, -k[0], 0); k = [i - k[0] for i in k] + [n]; Q = np.vstack([P, P[:1]]); return np.vstack([curve(Q[a:b + 1], step)[:-1] for a, b in zip(k, k[1:])])
def mid(P):
    """a line that ends at the centre plane goes a little beyond it"""
    P = [tuple(p) for p in P]
    if abs(P[-1][2]) < .02: P = P[:-1] + [(*P[-1][:2], 0.), (*P[-1][:2], -.03)]
    if abs(P[0][2]) < .02: P = [(*P[0][:2], -.03), (*P[0][:2], 0.)] + P[1:]
    return P
def edgering2(M, d, P3, w, mat, where=None, r=0, near=.15):
    """seal round a lamp, put straight into the skin (cut the lamp afterwards)"""
    B = basis(VIEW[d][1] if isinstance(d, str) else d); p = Polygon(rounded(P2(B, P3), r)); a0, a1 = A(P3).min(0) - near, A(P3).max(0) + near; w0 = where; q = A(p.buffer(w, 4).exterior.coords)[:-1]; turned(M, VIEW[d][1] if isinstance(d, str) else d, lambda B, wh: stamp(M, 'front', q, mat, 0, lim=.0, where=wh), lambda c: ((c > a0) & (c < a1)).all(1) & (w0(c) if w0 else True)); return M
def cl(P, z=-.02):
    """closed outline that reaches the centre plane: its middle points go a little beyond"""
    return [(p[0], p[1], z) if abs(p[2]) < .02 else tuple(p) for p in P]
def rrect(x0, x1, y0, y1, r=.02, skew=0):
    """rounded rectangle, points close together, first point repeated at the end"""
    q = Polygon(rounded([(x0, y0), (x1, y0), (x1 + skew, y1), (x0 + skew, y1)], r)).segmentize(.02); return [tuple(p) for p in q.exterior.coords]
def loop(P, r=0, st=.012):
    """closed outline (2D) as densely spaced points with rounded corners, for lines"""
    return [tuple(p) for p in Polygon(rounded(P, r)).segmentize(st).exterior.coords]
def star(r1, prof, hub, spokes, n, slots=(), fil=.007, t=.024, bev=.0025, mat='rim', holes=(), tip=.004, side=1, step=.012, back='rim2', centre=0):
    """wheel face in one piece: hub disc + n times the spokes, joined with fillets, up to the rim at radius r1. spokes and slots = [[(radius, angle in degrees, width), …], …]; prof = [(radius, z), …]; holes = [(radius, angle, r), …] repeated n times"""
    from shapely.ops import unary_union
    from shapely.geometry import Point
    from shapely.affinity import rotate
    pz = A(prof, float); zf = lambda p: np.interp(np.hypot(p[:, 0], p[:, 1]), pz[:, 0], pz[:, 1])
    def pol(q):
        q = A(q, float); a = np.radians(q[:, 1] * side + 90); P = np.c_[q[:, 0] * np.cos(a), q[:, 0] * np.sin(a)]; w = q[:, 2]
        if len(P) > 2: u = np.linspace(0, 1, 9); s = np.linspace(0, 1, len(P)); P = np.c_[PchipInterpolator(s, P[:, 0])(u), PchipInterpolator(s, P[:, 1])(u)]; w = np.interp(u, s, w)
        T = np.gradient(P, axis=0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; N = np.c_[-T[:, 1], T[:, 0]]; return Polygon(np.vstack([P + N * w[:, None] / 2, (P - N * w[:, None] / 2)[::-1]])).buffer(0)
    R = lambda gs: [rotate(g, 360 / n * i, origin=(0, 0)) for i in range(n) for g in gs]; ring_ = Point(0, 0).buffer(r1 + tip, 24).difference(Point(0, 0).buffer(r1 - .004, 24)); g = unary_union(R([pol(q) for q in spokes]) + [Point(0, 0).buffer(hub, 16)]).intersection(Point(0, 0).buffer(r1 + tip, 24)); g = unary_union([g, ring_]).buffer(fil, 3).buffer(-fil, 3)
    if slots: g = g.difference(unary_union(R([pol(q).buffer(-.0012).buffer(.0012, 3) for q in slots])))
    if holes: g = g.difference(unary_union(R([Point(r * np.cos(np.radians(a * side + 90)), r * np.sin(np.radians(a * side + 90))).buffer(q, 4) for r, a, q in holes])))
    g = g if g.geom_type == 'Polygon' else max(g.geoms, key=lambda x: x.area); g = g.simplify(.0005); M = Mesh(); rings = []
    for k, L in enumerate([g.exterior, *g.interiors]):
        c = A(L.coords)[:-1]; cc = []
        for a, b in zip(c, np.roll(c, -1, 0)): m = max(1, int(np.hypot(*(b - a)) / .03)); cc += [a + (b - a) * i / m for i in range(m)]
        c = A(cc); ccw = Polygon(c).exterior.is_ccw; c = c if ccw == (k == 0) else c[::-1]; T = np.roll(c, -1, 0) - np.roll(c, 1, 0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]; ci = c + np.c_[-T[:, 1], T[:, 0]] * bev; z = zf(c); m = len(c); i = np.arange(m); j = (i + 1) % m; rings.append(ci)
        if k == 0: continue
        for A0, B0, mt in ((np.c_[ci, zf(ci)], np.c_[c, z - bev], mat), (np.c_[c, z - bev], np.c_[c, z - t], back)): o = Mesh(np.vstack([A0, B0]), np.vstack([np.stack([i, i + m, j + m], 1), np.stack([i, j + m, j], 1)]), mt); M.add(o)
    f = Polygon(rings[0], rings[1:]); f = f if f.is_valid else f.buffer(0); f = f.difference(Point(0, 0).buffer(centre, 12)) if centre else f; rs = [0, *[r for r in pz[1:-1, 0]], 1]; mn = Mesh()
    for a, b in zip(rs, rs[1:]):
        d = f.intersection(Point(0, 0).buffer(b, 24)); d = d.difference(Point(0, 0).buffer(a, 24)) if a else d
        for h in (d.geoms if hasattr(d, 'geoms') else [d]):
            if h.geom_type != 'Polygon' or h.area < 1e-7: continue
            v, q = tri(A(h.exterior.coords)[:-1], [A(x.coords)[:-1] for x in h.interiors]); o = Mesh(np.c_[v, zf(v)], q, mat); s = fnorm(o.V, o.F)[:, 2] < 0; o.F[s] = o.F[s][:, ::-1]; mn.add(o)
    M.add(mn); w = M.V[M.F]; return M
def wheels(c, F, R=None, disc=(.18, .17), cal=('caliper', 'caliper'), size=None, **star_k):
    """both axles with a one-piece face. F, R = dict(prof=[(share of rim radius, how deep behind the lip), …], hub, spokes in shares of the rim radius, n, slots, holes, lip, nuts, cap …)"""
    R = R or F
    def one(ty, s, d, cl, x, y, z):
        w, r, _ = tyre_r(ty); f = w / 2 * .86; e = r - s.get('lip', .010) - .004; pr = [(q * e, f - k) for q, k in s['prof']]; hz = np.interp(s['hub'] * e * .4, *zip(*pr)); W = dict(arms=[], n=1, hub=.028, dish=f - hz + .004, lip=s.get('lip', .010), nuts=0, cap=s.get('cap', 'gloss'), mat=s.get('mat', 'rim'), lipmat=s.get('lipmat', s.get('mat', 'rim'))); M, _ = wheel(ty, W, d); S = lambda q: [[(a * e, b, k) for a, b, k in g] for g in q]
        rc = min([s['hub'] * e - .003] + [g[0][0] * e - .008 for g in [*s.get('slots', []), *s.get('groove', [])]] + [(a - 0) * e - k - .003 for a, b, k in s.get('holes', [])]); rc = max(rc, .036)
        M.add(star(e, pr, s['hub'] * e, S(s['spokes']), s['n'], S([*s.get('slots', []), *s.get('groove', [])]), centre=rc, holes=[(a * e, b, k) for a, b, k in s.get('holes', [])], side=s.get('side', 1), mat=s.get('mat', 'rim'), **{k: s[k] for k in ('fil', 't', 'bev', 'back') if k in s}))
        nb = s.get('nuts', 5); br = s.get('pcd', .056); zf = lambda q: float(np.interp(q, *zip(*pr))); bo = s.get('boss', .031)
        M.add(lathe([(.0004, zf(0) + .009), (bo - .006, zf(0) + .0085), (bo - .0015, zf(0) + .006), (bo, zf(0) + .002), (bo, zf(0) - .010)], 40, s.get('cap', 'gloss'))); q = [bo - .001, *[p for p, _ in pr if bo < p < rc - .004], rc + .0006]; M.add(lathe([(p, zf(p)) for p in q], 48, s.get('mat', 'rim')))
        zs = [zf(br + d) for d in (-.015, 0, .015)]
        if nb and max(zs) - min(zs) < .0025:    # sunk seats round the bolts
            for i in range(nb): a = np.radians(i * 360 / nb + 90 + s.get('nuta', 0)); M.add(lathe([(.009, max(zs) + .0004), (.0148, max(zs) + .0004)], 16, 'gap').move((np.cos(a) * br, np.sin(a) * br, 0)))
        for q in s.get('groove', []):           # grooves down the arms: floor of the slots
            for i in range(s['n']):
                P = []
                for u in np.linspace(0, 1, 7):
                    t = np.interp(u, np.linspace(0, 1, len(q)), np.arange(len(q))); k = min(int(t), len(q) - 2); r_, a_, w_ = A(q[k]) * (1 - t + k) + A(q[k + 1]) * (t - k); r_ *= e; an = np.radians(a_ * s.get('side', 1) + 90 + 360 / s['n'] * i); d_ = A([np.cos(an), np.sin(an)]); n_ = A([-d_[1], d_[0]]); P.append([(*(d_ * r_ + n_ * v), zf(r_) - s.get('gdep', .006)) for v in (w_ / 2 + .0015, -w_ / 2 - .0015)])
                o = grid(A(P), s.get('gmat', 'rim2')); o.F = o.F if fnorm(o.V, o.F)[:, 2].sum() > 0 else o.F[:, ::-1]; M.add(o)
        for i in range(nb): a = np.radians(i * 360 / nb + 90 + s.get('nuta', 0)); zz = np.interp(br, *zip(*pr)); M.add(lathe([(.0004, .006), (.009, .005), (.0105, -.001), (.0105, -.012)], 6, s.get('nutm', 'metal')).move((np.cos(a) * br, np.sin(a) * br, zz + s.get('nutz', 0))))
        if cl: c.half.add(caliper(x, y, z, d, 170 if x == c.fa else 10, cl, *((.17, .09, .055) if x == c.fa else (.13, .08, .05))))
        return M
    c.zf, c.zr = c.tf / 2, c.tr / 2; c.wf = one(c.tyF, F, disc[0], cal[0], c.fa, c.RF, c.zf); c.wr = one(c.tyR, R, disc[1], cal[1], c.ra, c.RR, c.zr)
    for x, y, z in ((c.fa, c.RF, c.zf), (c.ra, c.RR, c.zr)): c.half.add(tube([(x, y, 0), (x, y, z - .05)], .035, 'black', 8, .3))
def mirror(x, y, z, l, h, w, sq=.85, mat='paint', yaw=8, foot=None, footw=(.05, .016), footm='paint', nose=.35, top=None, low=None, glass=.86):
    """door mirror with a rounded housing; sq = 1 oval … .6 boxy; low = material of the lower part"""
    S = []; a = np.arange(28) / 28 * 2 * np.pi; f = lambda v: np.sign(v) * np.abs(v) ** sq
    for t, q in ((-1, nose * .55), (-.93, nose), (-.75, .66), (-.42, .90), (.05, 1), (.6, 1.0), (.92, .97), (1, .92)): S.append(np.c_[np.full(28, t * l / 2), f(np.sin(a)) * h / 2 * q - (1 - q) * h * .06, f(np.cos(a)) * w / 2 * q])
    M = loft(S, mat, (1, 0), .018)
    if low: k = M.V[M.F].mean(1); M.M[k[:, 1] < -h * .22] = low
    g = A(S[-1]); i = np.arange(28); j = (i + 1) % 28; q = np.vstack([g, g * [1, glass, glass] - [.006, 0, 0], [[l / 2 - .006, 0, 0]]]); o = Mesh(q, np.vstack([np.c_[i, j, 28 + j], np.c_[i, 28 + j, 28 + i], np.c_[28 + i, 28 + j, np.full(28, 56)]]), 'black'); o.M[-28:] = 'mirror'; o._fix(fnorm(o.V, o.F)[:, 0].sum() < 0); M.add(o); M.rot('y', yaw).move((x, y, z))
    if foot is not None: p = A(foot, float); e = A([x + .005, y - h * .30, z - w * .30]); M.add(tube([p, p * .45 + e * .55 + [0, .004, 0], e], [footw[0] * .55, footw[0] * .4, footw[0] * .45], footm, 10, .03).copy()) if footw[1] == 0 else M.add(loft([[(b[0] + np.cos(k) * footw[0] * m, b[1] + np.sin(k) * footw[1] * m, b[2]) for k in np.arange(12) / 12 * 2 * np.pi] for b, m in ((p, 1.15), (p * .5 + e * .5, .85), (e, .9))], footm, (0, 0), .03))
    return M
def hexmesh(c, M, d, P3, a, s, h, r=.0035, mat='grey', off=.004, z0=0, y0=0, where=None, e=0, deep=0, dmat='gap'):
    """coarse honeycomb of wires over an opening that has been cut already: flat side a, slanted end s, cell height h. The wires follow the surface under them"""
    from shapely.geometry import LineString
    from shapely.ops import unary_union
    B = basis(VIEW[d][1] if isinstance(d, str) else d); u = P2(B, P3); g = Polygon(u).buffer(0); x0, q0, x1, q1 = g.bounds; L = []; p = a + s; n = int(max(abs(x0 - z0), abs(x1 - z0)) / p) + 2; k = int(max(abs(q0 - y0), abs(q1 - y0)) / h) + 2
    for i in range(-n, n + 1):
        for j in range(-k, k + 1):
            x, y = z0 + i * p, y0 + (j + (.5 if i % 2 else 0)) * h
            for w in ((((-a / 2, h / 2), (a / 2, h / 2)), ((a / 2, h / 2), (a / 2 + s, 0)), ((a / 2 + s, 0), (a / 2, -h / 2))) if not e else tuple(((q0_, r0_), (q1_, r1_)) for q0_, r0_, q1_, r1_ in ((-a/2, h/2-e, a/2, h/2-e), (-a/2, e-h/2, a/2, e-h/2), (a/2, h/2-e, a/2+s, e), (a/2+s, e, a/2+s, -e), (a/2+s, -e, a/2, e-h/2), (-a/2-s, e, -a/2, h/2-e), (-a/2-s, -e, -a/2, e-h/2)))):
                t = LineString([(x + q[0], y + q[1]) for q in w]).intersection(g)
                if t.length > .006: L.append(A(t.coords))
    Q = Mesh(M.V @ B.T, M.F)
    if where is not None: Q.F = Q.F[where(M.V[M.F].mean(1))]
    o = Mesh()
    for t in L:
        if (t @ A([B[2][2], B[1][2]])).max() < -.002: continue
        H, _ = cast(Q, 'front', np.abs(t) * [1, 1] if d == 'front' else t); ok = ~np.isnan(H[:, 0])
        if not ok.any(): continue
        z = np.where(ok, H[:, 0], H[ok, 0].mean()); o.add(tube([(z[i] - off, t[i, 1], t[i, 0]) for i in (0, 1)], r, mat, 4, .5))
        if deep: b_ = [(z[i] - off + k, t[i, 1], t[i, 0]) for k in (0, deep) for i in (0, 1)]; m = Mesh(A(b_), [[0, 1, 3], [0, 3, 2]], dmat); o.add(m); o.add(Mesh(m.V, m.F[:, ::-1], dmat))
    o.V = o.V @ B; c.half.add(o); return o
def shapely_in(P, w):
    """an outline (3D, seen from above) moved inwards by w; an outline that crosses the centre plane (z < 0) stays there"""
    P = A(P, float); q = Polygon(np.vstack([P[:, [0, 2]], P[::-1][:, [0, 2]] * [1, -1]])).buffer(0) if P[:, 2].min() < 0 else Polygon(P[:, [0, 2]]); r = A(q.buffer(-w).exterior.coords)[:-1]; r = r[r[:, 1] > -.02] if P[:, 2].min() < 0 else r
    from scipy.spatial import cKDTree
    d, i = cKDTree(P[:, [0, 2]]).query(r, k=2); k = 1 / np.maximum(d, 1e-6); return np.c_[r[:, 0], (P[i, 1] * k).sum(1) / k.sum(1), r[:, 1]]
def press(M, P, dome=.010, fade=.11, reach=.16):
    """press the skin onto the plane of the closed outline P (a lamp), domed in the middle, easing out over `fade` around it"""
    P = A(P, float); c = P.mean(0); u, s, vt = np.linalg.svd(P - c); e1, e2, n = vt; n = n * np.sign(n[1] + n[0] * -1); q = Polygon(np.c_[(P - c) @ e1, (P - c) @ e2]).buffer(0); V = M.V - c; h = V @ n; near = (np.linalg.norm(V, axis=1) < np.linalg.norm(P - c, axis=1).max() + fade) & (abs(h) < reach) & (M.V[:, 2] > .02); I = np.flatnonzero(near); R = np.sqrt(q.area / np.pi)
    import shapely
    pt = shapely.points(np.c_[V[I] @ e1, V[I] @ e2]); d = shapely.distance(q, pt); r = shapely.distance(q.exterior, pt); w = np.clip(1 - d / fade, 0, 1); w = w * w * (3 - 2 * w); t = np.where(d > 0, 0, dome * (1 - np.clip(1 - r / R, 0, 1) ** 2)); M.V[I] += ((t - h[I]) * w)[:, None] * n; return M
def tug(M, P, keep=(), rad=.35, d=(0,1,0), lim=.15, where=None):
    """pull the skin through the points P along direction d, smoothly (compact radial functions); points in `keep` stay where they are"""
    d = A(d, float); d /= np.linalg.norm(d); P = A(P, float).reshape(-1, 3); K = A(keep, float).reshape(-1, 3); a = np.linalg.svd(d[None])[2][1:]; n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
    import trimesh
    ok = n @ d > lim; V2 = np.vstack([M.V, M.V * [1, 1, -1]]); F2 = np.vstack([M.F[ok], M.F[ok][:, ::-1] + len(M.V)]); T = trimesh.Trimesh(V2, F2, process=False); C = np.vstack([P, K]); L, r, _ = T.ray.intersects_location(C + d * .5, np.repeat(-d[None], len(C), 0), multiple_hits=False); h = np.full(len(C), np.nan); h[r] = (C[r] - L) @ d; h[len(P):] = np.where(np.isnan(h[len(P):]), np.nan, 0); g = ~np.isnan(h)
    if not g[:len(P)].all(): print('tug: no skin under', P[~g[:len(P)]].round(3).tolist())
    C = C[g]; h = h[g]; s = C[:, 2] > .01; C = np.vstack([C, C[s] * [1, 1, -1]]); h = np.r_[h, h[s]] if abs(d[2]) < 1e-9 else np.r_[h, h[s] * 0]; f = lambda r: np.clip(1 - r / rad, 0, 1) ** 4 * (4 * r / rad + 1); U = C @ a.T; w = np.linalg.solve(f(np.linalg.norm(U[:, None] - U[None], axis=2)) + np.eye(len(U)) * 1e-4, h)
    vn = np.zeros_like(M.V); [np.add.at(vn, M.F[:, k], n) for k in range(3)]; vn /= np.maximum(1e-12, np.linalg.norm(vn, axis=1))[:, None]; e = np.clip((vn @ d - lim) / .25, 0, 1)
    if where is not None: e = e * where(M.V)
    I = np.flatnonzero(e > 0); M.V[I] += d * ((f(np.linalg.norm((M.V[I] @ a.T)[:, None] - U[None], axis=2)) @ w) * e[I])[:, None]; print('tug mm', (h[:len(P)] * 1000).round().astype(int).tolist()); return M
def drape(M, P, region, fade=.07, lim=.10, d=1, smooth=2e-4):
    """lay the upward skin inside `region` (x, z outline) onto a thin-plate surface y(x, z) through the points P, easing out over `fade` around it"""
    import shapely
    from scipy.interpolate import RBFInterpolator
    P = A(P, float); s = P[:, 2] > .01; P = np.vstack([P, P[s] * [1, 1, -1]]); f = RBFInterpolator(P[:, [0, 2]], P[:, 1], smoothing=smooth, kernel='thin_plate_spline'); g = Polygon(region); n = vnorm(M.V, M.F)[:, 1]; I = np.flatnonzero((n > lim) & (M.V[:, 1] > P[:, 1].min() - .15)); q = M.V[I][:, [0, 2]]; r = shapely.distance(g, shapely.points(q)); k = r < fade; I = I[k]; w = np.clip(1 - r[k] / fade, 0, 1); w = w * w * (3 - 2 * w) * np.clip((n[I] - lim) / .2, 0, 1); M.V[I, 1] += (f(M.V[I][:, [0, 2]]) - M.V[I, 1]) * w; return M
def kidney(c, M, d, out, inn, slats, where, h=.011, well=.012, inw=.0, deep=.085, back=.006, sw=.0034, sd=.020, seal=.004, up=.0, bar=.5, crown=((0,-.006),(0,.35),(.07,.72),(.30,1),(.70,.92),(.92,.66),(1,.30)), wm='chrome', N=96, bow=.004):
    """kidney grille: chrome ring of real section standing proud of the skin (out → inn, traced outlines), a funnel (`well` deep, `inw` narrower) behind it, a black shaft and solid slats with a bright front edge.
    slats: list of (top point, bottom point) as traced; seal: dark joint round the ring, wider above by `up`"""
    B = basis(VIEW[d][1] if isinstance(d, str) else d); Q = Mesh(M.V @ B.T, M.F); cc = lambda P: (lambda q: q if Polygon(q).exterior.is_ccw else q[::-1])(A(curve(A(P2(B, P)), .004, closed=True)))
    o, i = cc(out), cc(inn); g = i.mean(0); k = np.linspace(0, len(i), N, endpoint=False).astype(int); i = i[k]; D = i - g; D /= np.linalg.norm(D, axis=1)[:, None]
    from shapely.geometry import LineString
    ring_ = Polygon(o).exterior; oo = []
    T = np.roll(i, -1, 0) - np.roll(i, 1, 0); T /= np.linalg.norm(T, axis=1)[:, None]; Nn = np.c_[T[:, 1], -T[:, 0]]                 # outwards
    for p, a, b in zip(i, Nn, D):
        r = (a + b); r /= np.linalg.norm(r); x = LineString([p, p + r * .08]).intersection(ring_); q = A(x.coords[0] if x.geom_type == 'Point' else x.geoms[0].coords[0]) if not x.is_empty else A(ring_.interpolate(ring_.project(__import__('shapely').Point(p))).coords[0]); oo.append(q)
    o = A(oo); o = (np.roll(o, 1, 0) + 2 * o + np.roll(o, -1, 0)) / 4
    def dep(P):
        H, _ = cast(Q, 'front', P); z = H[:, 0]; ok = ~np.isnan(z); n = np.arange(len(z)); return np.interp(n, n[ok], z[ok])
    zo = dep(o + (o - i) * .15); f = np.linspace(-1, 1, 25); zo = np.convolve(np.r_[zo[-8:], zo, zo[:8]], np.ones(5) / 5, 'same')[8:-8]
    X = np.c_[o, np.ones(N)]; X2 = np.c_[o[:, 0]**2, o[:, 1]**2, o[:, 0] * o[:, 1], X]; co = np.linalg.lstsq(X2, zo, rcond=None)[0]; face = lambda P: np.c_[P[:, 0]**2, P[:, 1]**2, P[:, 0] * P[:, 1], P, np.ones(len(P))] @ co     # smooth face of the grille
    zi = zo + (face(i) - face(o)) ; S = [np.c_[zo + (zi - zo) * s - (v * h if v > 0 else v), (o + (i - o) * s)[:, ::-1]] for s, v in crown]
    nI = Nn; S1 = S + [np.c_[zi + well * t, (i - nI * inw * t)[:, ::-1]] for t in (.35, .7, 1)]
    def put(m): m.V = m.V @ B; c.half.add(m)
    def tube_(S, mat, flip=False):
        m = loft(S, mat, (0, 1), None) if False else grid_([np.vstack([s, s[:1]]) for s in S], mat); put(m)
    def grid_(S, mat):
        n = len(S[0]); V = np.vstack(S); F = []
        for a in range(len(S) - 1):
            for b in range(n - 1): p, q, r, s = a * n + b, a * n + b + 1, (a + 1) * n + b, (a + 1) * n + b + 1; F += [(p, q, s), (p, s, r)]
        m = Mesh(V, A(F), mat); nn = fnorm(m.V, m.F); m._fix(nn[2 * (n - 1) * 2: 2 * (n - 1) * 3, 0].sum() > 0) if len(S) > 4 else None; return m
    # joint and shaft in the skin first
    tu = lambda P2_, dz=0: [tuple(p) for p in (np.c_[face(P2_) + dz, P2_[:, ::-1]] @ B)]
    if seal:
        q = Polygon(o).buffer(seal); q = q.union(__import__('shapely').affinity.translate(q, 0, up)) if up else q; s = A(q.simplify(.0004).exterior.coords)[:-1]; cut(M, d, tu(s), 'gap', .0015, where, r=0, wall='gap', lim=.05)
    m_ = (o * .45 + i * .55); cut(M, d, tu(m_), 'gap', deep, where, r=0, wall='black', lim=.05)
    tube_(S1, wm)
    W = Polygon(i - nI * inw); j = i - nI * inw; tube_([np.c_[zi + well, j[:, ::-1]], np.c_[zi + well, (j + nI * .004)[:, ::-1]], np.c_[zi + well + .035, (j + nI * .004)[:, ::-1]]], 'black')
    # slats
    P = lambda p: A(P2(B, [p]))[0]
    for t, b in slats:
        t, b = P(t), P(b); u = (b - t) / np.linalg.norm(b - t); L = LineString([t - u * .06, b + u * .06]).intersection(W)
        if L.is_empty: continue
        L = L if L.geom_type == 'LineString' else max(L.geoms, key=lambda g: g.length); a, e = A(L.coords[0]), A(L.coords[-1]); a, e = a - u * .003, e + u * .003; n = 9; q = a + (e - a) * np.linspace(0, 1, n)[:, None]; z = face(q) + (zi - face(i)).mean() + well + back - bow * np.sin(np.pi * np.linspace(0, 1, n)); w = sw / 2
        sec = lambda pr, mat: put(loft([[(zz + dx, p[1], p[0] + dy) for dx, dy in pr] for p, zz in zip(q, z)], mat, (0, 1), .6))
        sec([(.0035, w), (.0008, w * .85), (0, w * .3), (0, -w * .3), (.0008, -w * .85), (.0035, -w), (.0050, -w * .8), (.0050, w * .8)], wm); sec([(.0045, w * .72), (.0045, -w * .72), (sd, -w * .5), (sd, w * .5)], 'black')
    if bar:
        lo, hi = i.min(0), i.max(0); y = lo[1] + (hi[1] - lo[1]) * bar; q = np.c_[np.linspace(lo[0] + .008, hi[0] - .008, 9), np.full(9, y)]; z = face(q) + well + back + sd; put(loft([[(zz + a, p[1] + b, p[0]) for a, b in ((0,-.004),(0,.004),(.008,.004),(.008,-.004))] for p, zz in zip(q, z)], 'black', (1,1), .4))
def shove(M, T, zero=(), smooth=1e-4, where=None):
    """move the nose skin along x until it goes through the points T (x, y, z); the shift is a smooth field over height and width, nothing at the points `zero` (y, z)"""
    from scipy.interpolate import RBFInterpolator
    T = A(T, float); H, _ = cast(M, 'front', T[:, [2, 1]]); ok = ~np.isnan(H[:, 0]); T, H = T[ok], H[ok]; Y = np.vstack([T[:, 1:], A(zero, float).reshape(-1, 2)]); D = np.r_[T[:, 0] - H[:, 0], np.zeros(len(Y) - len(T))]; k = Y[:, 1] > .01
    f = RBFInterpolator(np.vstack([Y, Y[k] * [1, -1]]) * [1.6, 1], np.r_[D, D[k]], smoothing=smooth, kernel='thin_plate_spline'); lo, hi = Y[:, 0].min(), Y[:, 0].max(); zm = Y[:, 1].max()
    I = np.flatnonzero((M.V[:, 0] < 1.0) & (M.V[:, 1] > lo) & (M.V[:, 1] < hi) & (M.V[:, 2] < zm) & (where(M.V) if where else True)); M.V[I, 0] += f(M.V[I][:, 1:] * [1.6, 1]); return M
def bars(C, d, poly, n, mat, k=.62, where=None, r=0, along=1):
    """ribbed field: n bars clipped to the outline, put straight into a skin (lens ribs); along=1 lying, 0 standing"""
    B = basis(d); q = Polygon(P2(B, poly)); a, b, c_, e = q.bounds; lo, hi = (b, e) if along else (a, c_); s = (hi - lo) / n
    for i in range(n):
        u = lo + (i + .5 * (1 - k)) * s; g = q.intersection(__import__('shapely').geometry.box(*((a - 1, u, c_ + 1, u + k * s) if along else (u, b - 1, u + k * s, e + 1))))
        for g in getattr(g, 'geoms', [g]):
            if g.geom_type == 'Polygon' and g.area > 2e-6: P = A(g.exterior.coords)[:-1]; turned(C, d, lambda _, w: stamp(C, 'front', P, mat, 0, where=w, lim=-1, r=r), where)
def torus(c, d, R, r, mat='bulb', a0=0, a1=360, n=36):
    """light ring looking along d; from angle a0 to a1 (0 = outwards, 90 = up)"""
    d = A(d, float); d /= np.linalg.norm(d); B = basis(d); t = np.radians(np.linspace(a0, a1, n + 1)); P = [A(c) + R * (np.cos(x) * B[2] + np.sin(x) * B[1]) for x in t]; return tube(P, r, mat, 8, .02)
def backing(c, C, d, poly, off, mat, res=.012):
    """smooth layer `off` behind the lamp glass C, filling the outline (reflector or coloured shell behind the clear cover)"""
    import shapely
    from scipy.spatial import Delaunay
    B = basis(d); q = Polygon(P2(B, poly)).buffer(0); a, b, e, f = q.bounds; g = A([(u, v) for u in np.arange(a, e, res) for v in np.arange(b, f, res)]); g = g[shapely.contains(q.buffer(-res * .4), shapely.points(g))]; r = A(q.exterior.segmentize(res).coords)[:-1]; P = np.vstack([r, g]); t = Delaunay(P).simplices; t = t[shapely.contains(q.buffer(1e-5), shapely.points(P[t].mean(1)))]
    H, _ = cast(Mesh(C.V @ B.T, C.F), 'front', P); z = H[:, 0]; ok = ~np.isnan(z); from scipy.interpolate import NearestNDInterpolator as NN; z = np.where(ok, z, NN(P[ok], z[ok])(P)); m = Mesh(np.c_[z + off, P[:, ::-1]], t, mat); m._fix(fnorm(m.V, m.F)[:, 0].sum() > 0); m.V = m.V @ B; c.half.add(m); return m
def ribs(c, C, d, poly, n, mat, off=.004, k=.62, h=.003):
    """n lying half-round ribs inside the outline, `off` behind the lamp glass C"""
    import shapely
    B = basis(d); q = Polygon(P2(B, poly)).buffer(0); a, b, e, f = q.bounds; s = (f - b) / n; Q = Mesh(C.V @ B.T, C.F)
    for i in range(n):
        v = b + (i + .5) * s; L = q.intersection(shapely.LineString([(a - 1, v), (e + 1, v)]))
        for l in getattr(L, 'geoms', [L]):
            if l.is_empty or l.length < .006: continue
            u0, u1 = l.bounds[0], l.bounds[2]; m = max(3, int(l.length / .015)); P = np.c_[np.linspace(u0, u1, m), np.full(m, v)]; H, _ = cast(Q, 'front', P); z = H[:, 0]; ok = ~np.isnan(z)
            if not ok.any(): continue
            z = np.interp(P[:, 0], P[ok, 0], z[ok]) + off; r = loft([[(zz + x, y + v, u) for x, y in ((h, -k * s / 2), (0, -k * s / 5), (0, k * s / 5), (h, k * s / 2))] for (u, _), zz in zip(P, z)], mat, (1, 1), .5); r.V = r.V @ B; c.half.add(r)
def stoplamp(c, M, x, w=.30, h=.016, mat='stop', lift=.0015, n=5):
    """third brake lamp lying on (behind) the glass or skin seen from above at x: w wide, h along the slope"""
    P = []
    for z in np.linspace(.006, w / 2, n):
        a, N = on(M, 'top', (x, z))
        if np.isnan(a).any(): continue
        u = A([N[1], -N[0], 0]); u /= np.linalg.norm(u); P.append([a + u * s * h / 2 + N * t for s, t in ((-1, -.004), (-1, lift), (1, lift), (1, -.004))])
    P[0] = [A([p[0], p[1], 0.]) for p in P[0]]; c.half.add(loft(P, mat, (0, 1), .3))
def groove(M, d, P3, depth, deep, shallow, mat=None, where=None, wall='paint', p=1.0):
    """ramp-shaped hollow: `depth` at the point `deep`, running out to nothing at `shallow` (air slots in bumpers)"""
    B = basis(VIEW[d][1] if isinstance(d, str) else d); Q = Mesh(M.V @ B.T, M.F); q = Polygon(P2(B, P3)).buffer(.0015); cut(M, d, P3, mat, depth, where, r=.004, wall=wall)
    import shapely
    a, b = (A(P2(B, [k]))[0] for k in (deep, shallow)); W = M.V @ B.T; u = W[:, [2, 1]]; I = np.flatnonzero(shapely.contains(q, shapely.points(u)) & (where(M.V) if where else True)); H, _ = cast(Q, 'front', u[I]); dx = W[I, 0] - H[:, 0]; k = np.abs(dx - depth) < depth * .35; I = I[k]
    t = np.clip(((u[I] - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); W[I, 0] -= (depth - .0006) * t ** p; M.V = W @ B; return M
def bowl(c, p, d, rx, ry, depth=.05, mat='reflector', rim='chrome', bulb=None, br=.012, shield=0, n=28):
    """oval reflector bowl with its rim at p, looking along d; bulb and shield stand in its middle"""
    d = A(d, float); d /= np.linalg.norm(d); B = basis(d); up = lambda m: (m._fix(fnorm(m.V, m.F)[:, 2].sum() < 0), m)[1]
    m = up(lathe([(1.05, -.010), (1.05, 0), (.985, .0018), (.95, -.004)], n, rim)); a = np.linspace(0, 1, 7); m.add(up(lathe([(max(.0004, .95 * (1 - k)), -.004 - depth * (1 - (1 - k) ** 2)) for k in a], n, mat))); m.V = m.V * [rx, ry, 1]
    if bulb: m.add(ball((0, 0, -depth * .45), br, bulb, 12))
    if shield: m.add(up(lathe([(.0004, -depth * .30), (shield * .8, -depth * .32), (shield, -depth * .5)], 14, 'chrome')))
    m.V = np.c_[-m.V[:, 2], m.V[:, 1], m.V[:, 0]] @ B; c.half.add(m.move(p)); return m

def orient(m, d, p):
    """turn a lathe part (axis x) so that its front looks along d, put it at p"""
    B = basis(d); m.V = np.c_[-m.V[:, 2], m.V[:, 1], m.V[:, 0]] @ B; m._fix((fnorm(m.V, m.F) @ A(d, float)).sum() < 0); return m.move(tuple(p))
def module(c, p, d, w, h, mat='bulb', pw=4., rim='chrome', body='dark'):
    """rounded square lamp module at p looking along d: rim, dark step, domed lens in mat"""
    t = np.arange(28) / 28 * 2 * np.pi; ca, sa = np.cos(t), np.sin(t); ex = np.sign(ca) * np.abs(ca) ** (2 / pw); ey = np.sign(sa) * np.abs(sa) ** (2 / pw); B = basis(d)
    def ring(k, z): return [tuple(A(p) + A((-z, b * h / 2 * k, a * w / 2 * k)) @ B) for a, b in zip(ex, ey)]
    for mt, R in ((rim, [(1.0, -.030), (1.0, .0), (.94, .003), (.88, -.002)]), (body, [(.88, -.002), (.74, -.012)]), (mat, [(.74, -.012), (.62, -.003), (.35, .001), (.02, .002)])):
        m = loft([ring(k, z) for k, z in R], mt, (0, 0), .4); m._fix((fnorm(m.V, m.F) @ A(d, float)).sum() < 0) if mt != rim else None; c.half.add(m)
def surround(c, Po, Pi, d, sec, mat='metal', step=.02, step2=.03):
    """moulded frame between two traced outlines with the same count of points. sec: closed section as (share from the outer to the inner outline, height towards the viewer); shares may leave 0..1"""
    d = A(d, float); d /= np.linalg.norm(d); O, I = A(Po, float), A(Pi, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff((O + I) / 2, axis=0), axis=1))]); u = np.unique(np.concatenate([s, np.linspace(0, s[-1], int(s[-1] / step) + 1)])); g = lambda P: np.stack([np.interp(u, s, P[:, k]) for k in range(3)], 1); O, I = g(O), g(I)
    def ease(P): Q = P.copy(); Q[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4; return Q
    O, I = ease(O), ease(I); w = np.linalg.norm(I - O, axis=1)[:, None]; m = loft(np.stack([O + (I - O) * (k if 0 <= k <= 1 else 0 if k < 0 else 1) + (I - O) / w * (k if k < 0 else k - 1 if k > 1 else 0) + d * z for k, z in sec], 1), mat, (0, 0), step2); c.half.add(m); return m
def post(c, P, mat='rubber', out=.0015, t=.014):
    """slim post between two panes: P = 4 traced points on the glass (top rear, top front, bottom front, bottom rear), solid, seen from both sides"""
    P = A(P, float); n = np.cross(P[1] - P[0], P[2] - P[1]); n /= np.linalg.norm(n); n *= np.sign(n[2]) or 1; f = [(P[0] * (1 - u) + P[3] * u, P[1] * (1 - u) + P[2] * u) for u in np.linspace(.05, .95, 5)]
    m = loft([[a + n * out, b + n * out, b - n * t, a - n * t] for a, b in f], mat, (1, 1), .08); c.half.add(m); return m
def gills(c, M, P, n, h=.005, mat='chrome', depth=.024, back='black', t0=0, t1=1):
    """side vent in the wing: opening with n bright slats lying flush with the skin"""
    from shapely.geometry import LineString
    P = A(P, float)[:, :2]; g = Polygon(P).buffer(-.0025); x0, y0, x1, y1 = g.bounds; X = np.linspace(x0, x1, 25)[1:-1]
    def span(x): b = g.intersection(LineString([(x, y0 - 1), (x, y1 + 1)])).bounds; return b[1], b[3]
    xr = x0 + (x1 - x0) * .75; lo, hi = span(xr); lo2, hi2 = span(x0 + (x1 - x0) * .45); L = []
    for i in range(n):
        t = t0 + (t1 - t0) * (i + .5) / n; ya, yb = lo + (hi - lo) * t, lo2 + (hi2 - lo2) * t; k = (yb - ya) / ((x1 - x0) * -.30); l = g.intersection(LineString([(x0 - .1, ya + k * (x0 - .1 - xr)), (x1 + .1, ya + k * (x1 + .1 - xr))])).bounds
        q = [on(M, 'side', (x, ya + k * (x - xr)))[0] for x in np.linspace(l[0] + .001, l[2] - .001, 6)]; L.append([[(p[0], p[1] + b, p[2] + a) for a, b in ((-.0015, -h / 2), (.0012, 0), (-.0015, h / 2), (-.014, h / 2), (-.014, -h / 2))] for p in q])
    stamp(M, 'side', [tuple(p) for p in P], back, depth, r=.006, wall=back)
    for q in L: c.half.add(loft(q, mat, (1, 1), .1))
