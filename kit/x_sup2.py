# second round of the "super" batch: shapes traced in the photos through solved cameras (x_super_cams.json)
from x_super import *
def px(x0, y0, s): return lambda *L: [(x0 + x / s, y0 + y / s) for x, y in (L[0] if len(L) == 1 and not np.isscalar(L[0][0]) else L)]
def shp(P, r=0, ang=42, sharp=()): return sh(P, r, ang, .25, sharp)          # smooth outline in photo pixels
def nose(M, x=.8): return lambda p: p[:, 0] < x
def unit(c, M, cam, p, r, back=.0, mat='reflector', core='clear', ring=None, d=(-1, 0, 0), zy=None):
    """projector or bulb in a lamp: a ball set into the floor of the recess (or `back` behind the lid) where the photo shows it"""
    h = on(M, cam, [p])[0]; d = A(d, float); d = d / np.linalg.norm(d); h = h + d * back
    if np.isnan(h).any(): print('unit: missed', p); return h
    n = lathe([(r * 1.25, -.02), (r * 1.25, .012), (r * 1.16, .016), (r * 1.02, .012), (r * .98, 0)], 28, ring or 'chrome', 'x'); n._fix(((nrm(n) * (n.V[n.F].mean(1) * [0, 1, 1] + [.02, 0, 0])).sum()) < 0); a = np.degrees(np.arctan2(d[2], d[0])); c.half.add(n.rot('y', -a).move(h)); c.half.add(ball(h, r, mat, 18)); c.half.add(ball(h + d * r * .55, r * .62, core, 14)) if core else 0; return h
def dials(c, wheel, z=None, n=3, r=.046, gap=.105, back=.17, up=.015, lcd=None, tilt=14, hood=True, w=None):
    """instrument binnacle ahead of the steering wheel: hood, black panel, glowing dials; faces the driver"""
    x, y = wheel[:2]; z = z if z is not None else (wheel[2] if len(wheel) > 2 else -.36); x0 = x - back; y0 = y + up; w = w or (gap * (n - 1) / 2 + r * 1.55); m = Mesh(); h = r * 1.35
    m.add(plate(rounded([(-w, -h), (w, -h), (w, h * .8), (w * .7, h), (-w * .7, h), (-w, h * .8)], .02), -.02, 0, 'black', .003))
    for i in range(n):
        u = (i - (n - 1) / 2) * gap; k = r * (1.18 if n % 2 and i == n // 2 else .92); a = np.linspace(np.radians(-40), np.radians(220), 27)
        m.add(grid(np.stack([np.c_[u + np.cos(a) * k, np.sin(a) * k, np.full(27, .002)], np.c_[u + np.cos(a) * k * .90, np.sin(a) * k * .90, np.full(27, .002)]]), 'dash')); b = np.radians(np.linspace(-40, 220, 9))
        for t in b: e = np.array([np.cos(t), np.sin(t)]); s = np.array([-e[1], e[0]]) * .0016; m.add(Mesh([(*(e * k * .88 + s + [u, 0]), .002), (*(e * k * .88 - s + [u, 0]), .002), (*(e * k * .72 - s + [u, 0]), .002), (*(e * k * .72 + s + [u, 0]), .002)], [[0, 1, 2], [0, 2, 3]], 'dash'))
        t = np.radians(200 if i else 160); e = np.array([np.cos(t), np.sin(t)]); s = np.array([-e[1], e[0]]) * .0018; m.add(Mesh([(*(s + [u, 0]), .004), (*(-s + [u, 0]), .004), (*(e * k * .8 + [u, 0]), .004)], [[0, 1, 2]], 'needle'))
    if lcd: m.add(plate([(lcd[0] - lcd[2] / 2, lcd[1] - lcd[3] / 2), (lcd[0] + lcd[2] / 2, lcd[1] - lcd[3] / 2), (lcd[0] + lcd[2] / 2, lcd[1] + lcd[3] / 2), (lcd[0] - lcd[2] / 2, lcd[1] + lcd[3] / 2)], .001, .002, 'dash', .0003))
    N = fnorm(m.V, m.F); q = np.isin(m.M.astype(str), ('dash', 'needle')) & (N[:, 2] < 0); m.F[q] = m.F[q][:, ::-1]
    m.V = np.c_[m.V[:, 2], m.V[:, 1], m.V[:, 0]]; m.F = m.F[:, ::-1]; c.full.add(m.rot('z', tilt).move((x0, y0, z)))
    if hood: c.full.add(slab([[(x0 + dx, y0 + (h + .012) * np.cos(t) ** .5 + dy, z + (w + .02) * np.sin(t)) for t in np.linspace(-1.45, 1.45, 15)] for dx, dy in ((.075, .004), (.0, .010), (-.12, -.01))][::-1], 'inside', .012, back='black'))
    c.meta.setdefault('dashpos', None); c.meta.pop('dashpos')
def keep(m, where):
    q = where(m.V[m.F].mean(1)); m.F = m.F[q]; m.M = m.M[q]; return m
def seam(c, M, view, P, w=.0045, where=None, **k): k.setdefault('step', .03 if isinstance(view, str) else .010); m = lay(M, view, P, w, **k); c.half.add(keep(m, where) if where else m)
def polar(P, n=40, o=None, a0=0):
    """closed outline (k,3) in a plane x = const resampled at n equal angles about its middle, so that two outlines can be lofted"""
    P = A(P, float); o = P.mean(0) if o is None else A(o, float); q = P[:, [2, 1]] - o[[2, 1]]; out = []
    for t in np.arange(n) / n * 2 * np.pi + a0:
        d = np.array([np.cos(t), np.sin(t)]); best = 0
        for a, b in zip(q, np.roll(q, -1, 0)):
            e = b - a; D = d[0] * -e[1] + d[1] * e[0]
            if abs(D) < 1e-12: continue
            u = (a[0] * -e[1] + a[1] * e[0]) / D; v = (d[0] * a[1] - d[1] * a[0]) / D
            if -1e-9 <= v <= 1 + 1e-9 and u > best: best = u
        out.append([o[0], o[1] + d[1] * best, o[2] + d[0] * best])
    return A(out)
def straight(r0, a0, r1, a1, w0, w1, dish=(0, 1), th=(.036, .026), k=1, n=4):
    """arm of a wheel that runs straight from (radius, angle) to (radius, angle); radii as fractions of the span hub..rim are worked out for a hub of 1/3 rim radius"""
    p, q = [np.array([np.cos(np.radians(a)), np.sin(np.radians(a))]) * r for r, a in ((r0, a0 * k), (r1, a1 * k))]; out = []
    for t in np.linspace(0, 1, n + 1): v = p + (q - p) * t; R = np.hypot(*v); out.append(((R - r0) / (r1 - r0), np.degrees(np.arctan2(v[1], v[0])), w0 + (w1 - w0) * t, dish[0] + (dish[1] - dish[0]) * t, th[0] + (th[1] - th[0]) * t))
    return out
def strip(M, view, P, w=.02, mat='carbon', t=.006, **k): return lay(M, view, P, w, mat, thick=t, **k)
def trough(M, view, E, D, depth, wall='grille', d=(0, 0, -1.), mat='paint', pw=1.):
    """scoop pressed into a panel: the floor falls from line D (level with the skin) to line E, where a wall (mesh) closes it. E and D run the same way"""
    P = A(list(E) + list(D)[::-1], float); cut(M, view, P, mat, .0008, wall='chrome', along=d); p = flat(M.V, view); nw = np.array([str(m) == 'chrome' for m in M.M]); near = psd2(p[M.F].mean(1), A(E, float)) < psd2(p[M.F].mean(1), P[len(E) - 1:]) ; W0 = np.where(nw)[0]; c = p[M.F].mean(1); n = nrm(M); q = ~nw & (psd(c, P) > 0) & (facing(n, M.V[M.F].mean(1), view) > .02)
    ids = np.unique(M.F[q]); rim = np.unique(M.F[~q & ~nw]); ids = np.setdiff1d(ids, rim); de, dd = psd2(p[ids], A(E, float)), psd2(p[ids], A(D, float)); w = (dd / np.maximum(1e-9, de + dd)) ** pw; M.V[ids] += np.outer(depth * w * (3 - 2 * w) if pw == 1 else depth * w, A(d, float))
    for i in np.where(q)[0]: M.M[i] = Mt(mat)
    for i in W0: M.M[i] = Mt(wall if near[i] else mat)
    return M
def skin_pts(M, view, P, step=None): return on(M, view, P if step is None else curve(A(P, float), step))
Y5 = [[(0,0,.060,0,.040),(.16,0,.052,.12,.038)]] + [[(0,s*7,.030,0,.036),(.19,s*10.5,.032,.16,.034),(.5,s*16.7,.027,.52,.030),(1,s*22.6,.034,1,.026)] for s in (1,-1)]      # five wide-forked spokes

def door_mirror(c, secs, arm=None, mat='paint', glass=.86, pw=.62, foot='paint'):
    """mirror from sections (z, x front, x back, y low, y high[, nose]) going outwards; its glass faces back. nose = how round the front is (0..1). arm = list of closed sections, joined smoothly"""
    a = np.arange(26) / 26 * 2 * np.pi; S = []
    for z, x0, x1, y0, y1, *n in secs:
        u, v = np.cos(a), np.sin(a); u, v = np.sign(u) * abs(u) ** pw, np.sign(v) * abs(v) ** pw; X = (x0 + x1) / 2 + u * (x1 - x0) / 2; k = np.clip((x1 - X) / (x1 - x0), 0, 1); q = 1 - (n[0] if n else .55) * k ** 2; Y = (y0 + y1) / 2 + v * (y1 - y0) / 2 * q; S.append(np.c_[X, Y, np.full(26, z)])
    M = loft(S, mat, (1, 1), .016); M._fix(((fnorm(M.V, M.F) * (M.V[M.F].mean(1) - M.V.mean(0))).sum()) < 0); c.half.add(M); T = A([[z, x1, (y0 + y1) / 2, (y1 - y0) / 2] for z, x0, x1, y0, y1, *n in secs]); zz = np.linspace(T[0, 0] + .012, T[-1, 0] - .014, 14); g = lambda i: np.interp(zz, T[:, 0], T[:, i])
    f = np.sqrt(np.clip(1 - (2 * (zz - zz.mean()) / (zz[-1] - zz[0] + .004)) ** 8, 0, 1)); top = np.c_[g(1) + .0015, g(2) + g(3) * glass * f, zz]; bot = np.c_[g(1) + .0015, g(2) - g(3) * glass * f, zz]; G = grid(np.stack([bot, top]), 'mirror'); G._fix(fnorm(G.V, G.F)[:, 0].sum() < 0); c.half.add(G)
    if arm: N_ = loft(arm, foot, (0, 0), .02); N_._fix(((fnorm(N_.V, N_.F) * (N_.V[N_.F].mean(1) - N_.V.mean(0))).sum()) < 0); c.half.add(N_)
def oval(p, w, h, n=14, tilt=0):
    """flat oval section in a plane z = const (or turned by tilt degrees about the vertical) for arms and stalks"""
    a = np.arange(n) / n * 2 * np.pi; q = np.c_[np.cos(a) * w / 2, np.sin(a) * h / 2, np.zeros(n)]; t = np.radians(tilt); return [(p[0] + u * np.cos(t), p[1] + v, p[2] + u * np.sin(t)) for u, v, _ in q]

def under(c, y=.14, w=.80):
    """flat floor whose corners stay inside the bumpers"""
    P = [(.30, .58), (c.fa - .38, .72), (c.fa - .05, w), (c.ra + .05, w), (c.ra + .40, .62), (c.L - .40, .48)]; n = len(P); V = [(x, y, 0) for x, _ in P] + [(x, y, z) for x, z in P]
    c.half.add(Mesh(V, [f for i in range(n - 1) for f in ((i, i + 1, i + 1 + n), (i, i + 1 + n, i + n))], 'well'))

def belt(c, M, G, a=0, b=9, w=.075, lift=.007, mat='inside'):
    """cloth ledge along the foot of the side glass, so that the driver does not see the outer paint of the door inside the car"""
    P = curve(A(G[0][a:b + 1], float), .05); S = []
    for i, p in enumerate(P):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; n = np.array([t[2], 0, -t[0]]); n /= np.linalg.norm(n); n = n if n[2] < 0 else -n
        y = p[1]
        for k in (.004, .02, .04, .06):
            q = p + n * k; h = hits(M, 'top', [(q[0], q[2])]); v = h[0][0] if len(h[0]) else None
            if v is not None and np.isfinite(v).all() and abs(v[1] - p[1]) < .06: y = max(y, v[1])
        y += lift; S.append([(p[0], y - .004, p[2]) + n * .001 * 0, np.array([p[0], y, p[2]]) + n * .010, np.array([p[0], y, p[2]]) + n * w * .8, np.array([p[0], y - .012, p[2]]) + n * w, np.array([p[0], y - .10, p[2]]) + n * (w + .012)])
    g = grid(np.array([[np.array(q, float) for q in s] for s in S]), mat); f = g.F; nn = fnorm(g.V, f)
    if nn[:, 1].sum() < 0: g.F = f[:, ::-1]
    c.half.add(g)
