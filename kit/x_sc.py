# Scooter parts: shells for apron and body, belt-drive unit, silencer, floor, seat, mirrors, plate, rider.
import os
from bikelib import *
from shapely.geometry import Point, MultiPoint
from shapely.ops import unary_union
NR = os.environ.get('NR')

def _prune(M, rays=90):
    """as in the kit, but a face stays when any part of it can be seen, not only its middle"""
    import trimesh, kit as K
    O = K._opaque(M); T = trimesh.Trimesh(O.V, O.F, process=False); t = M.V[M.F]; c = t.mean(1); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = np.isin(M.M.astype(str), K.CLEAR); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; s = np.sqrt(1 - y * y); far = np.linalg.norm(t - c[:, None], axis=2).max(1) > .004
    for k in range(4):
        p = c if k == 0 else c * .14 + t[:, k - 1] * .86
        for d in np.c_[s * np.cos(ph), y, s * np.sin(ph)]:
            q = ~see & (n @ d > .02) & (far | (k == 0))
            if q.any(): h = T.ray.intersects_any(p[q] + n[q] * .0008, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    M.F = M.F[see]; M.M = M.M[see]; return M
import bikelib as _bl
_bl.prune = _prune                                                        # for the bikes of this helper only

def onskin(M, view, pts, lift=0):
    """depth table for panel(): where the skin lies at these places, plus lift"""
    out = []
    for a, b in pts:
        p, _ = hit(M, view, a, b)
        if not np.isnan(p[0]): out.append((a, b, abs(p[2]) + lift))
    return out

def rows(*q):
    """rings written as (y, (x, z[, dy]), ...) -> list of 3D points"""
    return [[(p[0], y + (p[2] if len(p) > 2 else 0), p[1]) for p in P] for y, *P in q]
def stns(*q):
    """cross sections written as (x, (y, z[, dx]), ...)"""
    return [[(x + (p[2] if len(p) > 2 else 0), p[0], p[1]) for p in P] for x, *P in q]

def shell(R, cols=(), parts=None, crease=(), step=.02, fair=1., caps=(0, 0), mat='paint', capmat=None):
    """half skin whose first and last columns lie on the centre plane. cols = sharp columns; parts = [(from column, to column, material)]"""
    R = A(R, float); q, S = net(R, crease, step, cols, True, fair, mat); mid = S.shape[0] // 2; tr = R.reshape(-1, 3)
    if parts is None: parts = [(0, R.shape[1] - 1, mat)]
    def at(c):
        if c <= 0: return 0
        if c >= R.shape[1] - 1: return S.shape[1] - 1
        d = np.zeros(S.shape[1])
        for r in range(R.shape[0]): d += np.linalg.norm(S - R[r, c], axis=2).min(0)
        return int(d.argmin())
    M = Mesh()
    for a, b, m in parts:
        g = grid(S[:, at(a):at(b) + 1], m); M.add(g)
    cen = S.mean(1) * [1, 1, 0]; cc = M.V[M.F].mean(1); n = fnorm(M.V, M.F)
    k = np.argmin(np.linalg.norm(cc[:, None] * [1, 1, 0] - cen[None], axis=2), 1) if len(cen) < 400 else 0; o = cc - cen[k]; M._fix((n * o).sum() < 0)
    for e, w in ((0, caps[0]), (-1, caps[1])):
        if w:
            s = S[e]; m = s.mean(0) * [1, 1, 0]; f = Mesh(np.vstack([s, m]), [[i, i + 1, len(s)] for i in range(len(s) - 1)], capmat or (w if isinstance(w, str) else mat)); d = S[e].mean(0) - S[1 if e == 0 else -2].mean(0); f._fix((fnorm(f.V, f.F) @ d).sum() < 0); M.add(f)
    return M

def half(R, mat='paint', crease=(), cols=(), step=.02, out=(0, .3, 1), fair=1.):
    """open half surface, rows from the middle outwards; `out` = roughly the way it faces"""
    M = net(R, crease, step, cols, False, fair, mat)[0]; M._fix((fnorm(M.V, M.F) @ A(out, float)).sum() < 0); return M

def thick(M, t=.004, mat='black'):
    """give an open surface a back"""
    N = vnorm(M.V, M.F); B = Mesh(M.V - N * t, M.F[:, ::-1], mat); return M.copy().add(B)

def hit(M, view, a, b):
    P, N = cast(M, view, A([[a, b]], float)); return P[0], N[0]

def lathe1(prof, n=26, mat='black'):
    """turning about the x axis with one skin, facing the way the last ring (the middle, towards -x) faces"""
    M = lathe(prof, n, mat, 'x'); k = M.F[-n:]; M._fix(fnorm(M.V, k)[:, 0].sum() > 0); return M

def eye(b, M, a, y, r=.022, view='front', depth=.004, mat='bulb', ring='reflector', squash=.6, turn=.92, out=.003):
    """lamp projector let into the skin, one turning: dark barrel, bright edge, lens. turn = how far it leans with the surface"""
    p, n = hit(M, view, a, y)
    if np.isnan(p[0]): print('eye missed', a, y); return
    q = lathe1([(r * 1.32, .022), (r * 1.32, -.003), (r * 1.24, -.0055), (r * 1.10, -.0045), (r * 1.06, -.002), (.0004, -.002)], 26, 'gloss'); q.add(lathe1([(r * 1.06, -.0024), (r * .98, -.0050), (r * .90, -.0030), (.0004, -.0030)], 26, ring)); q.add(lathe1([(r * .90, -.0032), (r * .74, -.0072), (r * .48, -.0105), (r * .22, -.0122), (.0004, -.0126)], 26, mat))
    f = A([-1., 0, 0]) if view == 'front' else A([1., 0, 0]); e = n * turn + f * (1 - turn); e /= np.linalg.norm(e); u = np.cross([0, 1., 0], -e); u /= np.linalg.norm(u); w = np.cross(-e, u); B = np.stack([-e, w, u], 1) if np.linalg.det(np.stack([-e, w, u], 1)) > 0 else np.stack([-e, w, -u], 1); q.V = q.V @ B.T + p + e * out; b.half.add(q)

def panel(P, Z, mat='paint', t=.004, step=.022, r=.004, inner='black', smoothed=False, holes=()):
    """fairing panel as in bikelib, but with its edge cut exactly along the outline"""
    P = curve(A(P, float), .015, closed=True) if smoothed else rounded(P, r); Z = A(Z, float); lo, hi = P.min(0) - .02, P.max(0) + .02; nx, ny = [max(4, int((hi[i] - lo[i]) / step) + 1) for i in (0, 1)]; X, Y = np.meshgrid(np.linspace(lo[0], hi[0], nx), np.linspace(lo[1], hi[1], ny)); q = np.c_[X.ravel(), Y.ravel()]
    f = RBFInterpolator(Z[:, :2], Z[:, 2], kernel='thin_plate_spline', degree=1 if len(Z) > 3 else -1, smoothing=1e-6); V = np.c_[q, f(q)].reshape(ny, nx, 3); M = grid(V, mat); M._fix(fnorm(M.V, M.F)[:, 2].sum() < 0); i = clip(M, 'side', P, -2); M.F = M.F[i]; M.M = M.M[i]
    for h in holes: trim(M, 'side', h, r=r)
    u, l = weld(M.V); F = l[M.F]; g = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F = F[g]; N = vnorm(u, F); V2 = u - N * t; E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(E, 1); _, iv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[iv.ravel()] == 1]; n = len(u); a, c = rim[:, 0], rim[:, 1]
    W = np.vstack([np.stack([a, a + n, c], 1), np.stack([c, a + n, c + n], 1)]); o = Mesh(np.vstack([u, V2]), np.vstack([F, F[:, ::-1] + n, W]), mat); o.M = np.array([mat] * len(F) + [inner] * len(F) + [mat] * len(W), dtype=object); return o

def bolts(b, pts, z, r=.006, h=.005, mat='metal'):
    for x, y in pts: b.full.add(lathe([(.0004, h), (r * .9, h), (r, h * .5), (r, -h)], 6, mat).scale((1, 1, np.sign(z))).move((x, y, z)))

def fender(b, cx, cy, S, mat='paint', t=.004, n=26, edge=None):
    """mudguard from stations (angle: 0 back, 90 top, 180 front; radius at the crown; half width; how far the side reaches down; crown drop)"""
    S = A(S, float); an = np.linspace(S[0, 0], S[-1, 0], n); f = Akima1DInterpolator(S[:, 0], S[:, 1:], method='makima') if len(S) > 2 else (lambda q: np.array([np.interp(q, S[:, 0], S[:, k]) for k in range(1, S.shape[1])]).T); K = f(an); u = np.linspace(-1, 1, 15); G = []
    for a, (R, w, sd, cr) in zip(np.radians(an), K):
        v = np.abs(u); zz = np.sign(u) * w * np.minimum(1, v / .62) ** .9; r = R - cr * np.minimum(1, v / .62) ** 2 - sd * np.clip((v - .62) / .38, 0, 1); zz *= 1 + .06 * np.clip((v - .62) / .38, 0, 1); G.append(np.c_[cx + np.cos(a) * r, cy + np.sin(a) * r, zz])
    M = grid(A(G), mat); c = A([cx, cy, 0]); M._fix((fnorm(M.V, M.F) * (M.V[M.F].mean(1) - c)).sum() < 0); N = vnorm(M.V, M.F); B = Mesh(M.V - N * t, M.F[:, ::-1], 'black'); b.full.add(M.copy().add(B)); return M

def wheels(b, WF, WR=None, dF=.115, dR=.105, side=-1, cal='black', twin=False, dz=.052, rear=1):
    """side = side of the single front disc (1 right, -1 left)"""
    b.wheels(WF, WR, dF, dR, True if twin else (False if side > 0 else None), dz, rearside=rear, cal=None, chain=False)
    for z in ((dz, -dz) if twin else (dz * side,)): b.full.add(caliper(b.fa, b.RF, z + .014, dF, -28, cal, .085, .055, .045))
    if dR: b.full.add(caliper(b.ra, b.RR, .06 * rear + .014, dR, 150, cal, .07, .05, .04))

def fork(b, top, z=.085, d=.044, low='dark', stan='chrome', boot=None):
    b.fork(top, False, z, low, d, low=low)
    if boot: u = b.ax_u; a = A([b.fa, b.RF]); q = lambda s: (*(a + u * s), z); b.half.add(tube([q(.26), q(.40)], d * .55, boot, 14, .05))

def bars(b, w=.335, x=None, y=None, rise=.03, back=.09, grip='rubber', end='metal', boxes=True, lever='metal'):
    """scooter handlebar with switch boxes, brake levers, fluid pots"""
    b.bars('flat', w, y, x, rise, back, 'black', grip, end); h = A(b.hand); e = h + 0; x0, y0 = b.ax_top; g = h + A([-.028, .006, -.075]); 
    if boxes:
        b.half.add(box((g[0] + .006, g[1] - .004, g[2] - .006), (.052, .050, .060), 'black', .012)); b.half.add(box((g[0] + .030, g[1] + .006, g[2] - .006), (.006, .022, .036), 'grey', .002)); b.half.add(box((g[0] - .034, g[1] + .018, g[2] - .012), (.048, .034, .046), 'black', .008)); b.half.add(box((g[0] - .034, g[1] + .037, g[2] - .012), (.044, .006, .042), 'gloss', .002))
    b.half.add(tube([g + (-.045, -.002, -.005), g + (-.062, -.004, .05), h + (-.058, -.012, .075)], [.0065, .0065, .0055], lever, 8, .03))

def stalk(b, base, pos, w=.15, h=.10, mat='black', arm='black', l=.045, r=.0065, via=None, yaw=0, corner=.72):
    """mirror on a stalk; base, pos = (x, y, z)"""
    base, pos = A(base, float), A(pos, float); v = A(via, float) if via is not None else (base + pos) / 2 + (-.01, .02, .0); b.half.add(tube([base, v, pos + (-.005, -h * .30, -w * .15)], r, arm, 10, .03)); b.half.add(lathe([(.0005, .012), (r * 1.7, .012), (r * 2.0, 0), (r * 2.0, -.016)], 12, arm, 'y').move(base)); m = mirror_shell(0, 0, 0, l, h, w, mat)
    if yaw: m.rot('y', yaw)
    b.half.add(m.move(pos))

def hull(cs, n=24): return A(MultiPoint([tuple(p) for x, y, r in cs for p in A(Point(x, y).buffer(r, n).exterior.coords)]).convex_hull.exterior.coords)[:-1]

def unit(b, cvt='black', cover='case', liquid=True, air='black', cyl=(-.47, .05, 12), R1=.086, R2=.074, zo=-.170, front=-.42, dy=0, back=-.075, by=.035, rad='black', airbox=True, port=.17, right=True, fins=10, stand=True, radpos=(-.40, .02), radsize=(.155, .165), airP=None):
    """belt-drive swing unit: belt case and air box on the left, crankcase, forward cylinder, radiator or fan on the right, right-hand arm. Offsets are from the rear axle"""
    ax, ay = b.ra, b.RR; P = lambda x, y: (ax + x, ay + dy + y); f, g = P(front, .01), P(back, by); O = hull([(*f, R1), (*g, R2)])
    b.full.add(plate(O, -.078, zo + .022, cvt, .004)); q = A(Polygon(O).buffer(-.007).exterior.coords)[:-1]; b.full.add(plate(q[::2], zo + .024, zo, cover, .010)); 
    b.full.add(lathe([(.0004, .012), (R2 * .30, .012), (R2 * .36, .006), (R2 * .62, .005), (R2 * .70, -.002)], 28, cvt).scale((1, 1, -1)).move((*g, zo))); b.full.add(lathe([(R1 * .30, .003), (R1 * .34, .008), (R1 * .74, .008), (R1 * .80, -.002)], 32, cvt).scale((1, 1, -1)).move((*f, zo)))
    d = A(g) - A(f); L = np.linalg.norm(d); an = np.degrees(np.arctan2(d[1], d[0]))
    for k in (-1.5, -.5, .5, 1.5): b.full.add(box((0, 0, 0), (L * .42, .006, .010), cvt, 0).rot('z', an).move((*((A(f) + A(g)) / 2 + A([-d[1], d[0]]) / L * k * .024 + d * .06), zo - .001)))
    Q = A(Polygon(O).buffer(-.013).exterior.coords)[:-1]; s = np.linspace(0, len(Q) - 1, 11).astype(int)[:-1]; bolts(b, [Q[i] for i in s], zo - .002, .0055)
    b.full.add(tube([P(-.02, .0) + (-.075,), P(-.02, 0) + (-.150,)], [.060, .050], 'case', 20, .1)); b.full.add(lathe([(.0004, .010), (.012, .010), (.014, 0)], 6, 'metal').scale((1, 1, -1)).move((ax, ay, -.152)))
    # crankcase, cylinder
    b.full.add(plate(curve([P(-.53, .00), P(-.50, .075), P(-.40, .11), P(-.26, .085), P(-.24, .0), P(-.27, -.08), P(-.42, -.105), P(-.51, -.07)], .02, closed=True), -.085, .085, 'case', .012))
    cx, cyy, tl = cyl; C = Mesh(); C.add(plate(rounded([(-.0, -.055), (-.115, -.055), (-.115, .055), (0, .055)], .008), -.060, .060, 'case', .006)); C.add(plate(rounded([(-.112, -.064), (-.165, -.066), (-.165, .066), (-.112, .064)], .008), -.066, .066, 'case', .006)); C.add(plate(rounded([(-.165, -.060), (-.205, -.045), (-.205, .045), (-.165, .060)], .010), -.060, .060, 'dark', .010))
    for i in range(fins if not liquid else 5): C.add(box((-.018 - .10 * i / max(1, (fins if not liquid else 5) - 1), 0, 0), (.004, .135, .142) if not liquid else (.004, .118, .128), 'case', 0))
    C.add(tube([(-.14, .06, 0), (-.13, .105, 0), (-.08, .135, 0)], .020, 'black', 14, .02)); C.add(box((-.05, .14, 0), (.07, .055, .07), 'dark', .01)); C.add(tube([(-.172, .02, -.02), (-.20, .05, -.05), (-.16, .10, -.10), (-.05, .12, -.12)], .005, 'rubber', 6, .03)); b.full.add(C.rot('z', -tl).move((*P(cx, cyy), 0)))
    t = np.radians(-tl); po = P(cx + np.cos(t) * -.138 - np.sin(t) * -.06, cyy + np.sin(t) * -.138 + np.cos(t) * -.06); b.port = (po[0], po[1], .0)
    # right side: radiator with its shroud or fan cover
    rx, ry = P(*radpos); w, h = radsize
    if rad is None: b.full.add(lathe([(.0004, .030), (.050, .029), (.078, .018), (.088, 0), (.088, -.05)], 36, cover).move((rx, ry, port - .03)))
    elif liquid:
        b.full.add(plate(rounded([(rx - w / 2, ry - h / 2 + .02), (rx - w / 2 + .02, ry - h / 2), (rx + w / 2 - .02, ry - h / 2), (rx + w / 2, ry - h / 2 + .03), (rx + w / 2, ry + h / 2 - .02), (rx + w / 2 - .03, ry + h / 2), (rx - w / 2 + .03, ry + h / 2), (rx - w / 2, ry + h / 2 - .03)], .012), .083, port, rad, .014)); b.full.add(box((rx, ry, port + .0005), (w * .74, h * .72, .004), 'gap', .001))
        for i in range(7): b.full.add(box((rx, ry - h * .32 + h * .64 * i / 6, port + .002), (w * .76, .0055, .006), rad, 0))
        b.full.add(box((rx, ry, port + .002), (.006, h * .72, .007), rad, 0)); b.full.add(tube([(rx - .03, ry + h / 2 - .02, .11), (rx - .07, ry + h / 2 + .03, .09), P(cx - .08, cyy + .09) + (.05,)], .012, 'rubber', 10, .02))
    else:
        b.full.add(lathe([(.03, port - .035), (.066, port - .032), (.082, port - .012), (.088, port - .05), (.088, .08)], 36, rad).move((rx, ry, 0))); b.full.add(lathe([(.001, port - .03), (.062, port - .03)], 24, 'gap').move((rx, ry, 0)))
        for i in range(12): a = i * 30; b.full.add(box((.044, 0, 0), (.044, .005, .006), rad, .001).rot('z', a).move((rx, ry, port - .026)))
    if right: b.full.add(loft([[(x, y - h2, z), (x, y + h2, z), (x, y + h2 * .9, z - .022), (x, y - h2 * .9, z - .022)] for x, y, z, h2 in ((*P(-.30, .01), .100, .045), (*P(-.15, .015), .112, .030), (ax, ay, .118, .034), (ax + .035, ay, .118, .020))], 'case', (1, 1), .03)); b.full.add(lathe([(.0004, .014), (.013, .014), (.015, 0)], 6, 'metal').move((ax, ay, .120))); b.full.add(tube([(ax, ay, .0), (ax, ay, .12)], .011, 'metal', 12, .2))
    if airbox:
        B = airP or [(-.30, .105), (-.27, .195), (-.05, .245), (.085, .225), (.105, .135), (.06, .098), (-.10, .108)]; O2 = rounded([P(*p) for p in B], .016); b.full.add(plate(O2, -.080, zo + .012, air, .014)); q = A(Polygon(O2).buffer(-.016).exterior.coords)[:-1]; b.full.add(plate(q[::2] if len(q) > 40 else q, zo + .014, zo + .004, air, .005)); c = A(Polygon(O2).centroid.coords)[0]; bolts(b, q[np.linspace(0, len(q) - 1, 7).astype(int)[:-1]], zo + .003, .005, .003, 'dark'); b.full.add(tube([P(-.27, .15) + (-.11,), P(-.36, .17) + (-.07,), P(-.42, .19) + (-.02,)], .026, 'rubber', 14, .025))
    if stand:
        b.half.add(tube([P(-.40, -.135) + (.09,), P(-.24, -.165) + (.10,), P(-.10, -.150) + (.115,), P(-.055, -.135) + (.12,)], .011, 'black', 10, .04)); b.full.add(tube([P(-.33, -.150) + (-.095,), P(-.33, -.150) + (.095,)], .011, 'black', 10, .1)); b.half.add(tube([P(-.40, -.135) + (.09,), P(-.42, -.08) + (.07,)], .015, 'black', 10, .05))
    b.full.add(tube([P(-.30, -.12) + (-.12,), P(-.18, -.13) + (-.135,), P(-.06, -.115) + (-.15,)], .010, 'black', 8, .04))

def header(b, via=None, end=(0, 0, .15), r=.0145, mat='burnt'):
    """exhaust pipe from the port under the engine to the silencer's front end"""
    p = A(b.port, float); e = A(end, float); v = via or [(p[0] - .02, p[1] - .07, .02), (p[0] + .05, p[1] - .125, .06), ((p[0] + e[0]) / 2 + .02, min(p[1], e[1]) - .055, .115)]; b.full.add(tube([p, *v, e], r, mat, 14, .025)); b.full.add(tube([p + (0, .008, 0), p + (0, -.010, 0)], r * 1.9, 'case', 14, .05))

def muffler(b, P, H, W, mat='dark', q=2.5, shield=None, smat='metal', cap=None, tip=None, tipmat='metal', slots=0, band=True, plate_=None):
    """silencer: P = path points, H, W = half heights and half widths there. shield = (t0, t1, angle0, angle1): heat shield on the outside (0 = straight out, 90 = up). tip = (dx, dy, dz, d, length, degrees down, degrees out)"""
    P = A(P, float); n = 28; a = np.arange(n) / n * 2 * np.pi; t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t /= t[-1]; u = np.linspace(0, 1, 21); F = Akima1DInterpolator(t, np.c_[P, H, W], method='makima') if len(P) > 2 else (lambda k: P[0]); K = F(u); T = np.gradient(K[:, :3], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    def ring(i, ang, k=1., d=0): Y = A([-T[i][1], T[i][0], 0]); Y /= np.linalg.norm(Y); Z = np.cross(T[i], Y); Z = Z if Z[2] > 0 else -Z; c, s = np.cos(ang), np.sin(ang); return K[i, :3] + Y * ((np.sign(s) * abs(s) ** (2 / q) * (K[i, 3] * k + d))[:, None]) + Z * ((np.sign(c) * abs(c) ** (2 / q) * (K[i, 4] * k + d))[:, None])
    S = np.array([ring(i, a) for i in range(len(u))]); M = grid(np.concatenate([S, S[:, :1]], 1), mat)
    for e in (0, -1): o = S[e]; c0 = K[e, :3] + T[e] * (.012 if e else -.02); f = Mesh(np.vstack([o, (o - K[e, :3]) * .72 + c0, [c0]]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)] + [[n + i, n + (i + 1) % n, 2 * n] for i in range(n)], cap or mat); f._fix((fnorm(f.V, f.F)[2 * n:] @ (T[e] * (1 if e else -1))).sum() < 0); M.add(f)
    c = K[:, :3]; m = M.V[M.F].mean(1); k = np.argmin(np.linalg.norm(m[:, None] - c[None], axis=2), 1); nn = 2 * n * (len(u) - 1); M.F[:nn] = M.F[:nn] if (fnorm(M.V, M.F)[:nn] * (m - c[k])[:nn]).sum() > 0 else M.F[:nn, ::-1]
    if band and cap: 
        i = len(u) - 1; o = [ring(i, a, 1, .003) + T[i] * k for k in (-.014, .004)]; g = grid(np.concatenate([A(o), A(o)[:, :1]], 1), cap); g._fix((fnorm(g.V, g.F) * (g.V[g.F].mean(1) - K[i, :3])).sum() < 0); M.add(g)
    b.full.add(M)
    for sh in ([shield] if shield and not isinstance(shield[0], tuple) else (shield or [])):
        i0, i1 = int(sh[0] * 20), int(sh[1] * 20); m2 = sh[4] if len(sh) > 4 else smat; an = np.radians(np.linspace(sh[2], sh[3], 11)); L = []; m0 = (i0 + i1) / 2
        for i in range(i0, i1 + 1): e = min(1, (min(i - i0, i1 - i) + .6) / 2.2); mm = (an[0] + an[-1]) / 2; L.append(ring(i, mm + (an - mm) * (.78 + .22 * e), 1, .007))
        G = grid(A(L), m2); G._fix((fnorm(G.V, G.F) * (G.V[G.F].mean(1) - K[int(m0), :3]))[:, 1:].sum() < 0)
        for k in range(slots):
            x0, x1 = K[i0, 0] + (K[i1, 0] - K[i0, 0]) * (.14 + .74 * k / max(1, slots)), 0; x1 = x0 + (K[i1, 0] - K[i0, 0]) * .74 / slots * .55; yc = np.interp((x0 + x1) / 2, K[:, 0], K[:, 1]); hh = np.interp((x0 + x1) / 2, K[:, 0], K[:, 3]) * .42; stamp(G, 'side', [(x0, yc - hh), (x1, yc - hh), (x1 + .012, yc + hh), (x0 + .012, yc + hh)], 'gap', .004, r=.004, lim=.1)
        b.full.add(thick(G, .003, 'black'))
    e = K[-1, :3]
    if tip: dx, dy, dz, d, ln, dn, ou = tip; x, y, z = e + A([dx, dy, dz]); b.full.add(tail_pipe(x, y, z, d, ln, 'round', tipmat, down=dn, out=ou)); b.meta['exh'] = b.meta.get('exh', []) + [[round(float(x), 4), round(float(y), 4), round(float(z), 4), d]]; r = np.radians; v = A([1, -np.sin(r(dn)), np.sin(r(-ou))]); b.meta['exdir'] = [round(float(k), 3) for k in v / np.linalg.norm(v)]

def seat(b, S, mat='seat', step=.03, seams=(), n=30, crease=()):
    M = body(S, mat, n, step, crease=crease); 
    for s in seams: b.full.add(line(M, 'top', s, .0045, 'black', .001))
    b.full.add(M); return M

def boards(b, x0, x1, y, w, z0=0., mat='black', ribs=7, t=.018, along=True, slope=None):
    """foot boards with rubber ribs; z0 > 0 leaves room for a tunnel"""
    P = rounded([(x0, z0 - (.03 if z0 == 0 else 0)), (x1, z0 - (.03 if z0 == 0 else 0)), (x1, w * .95), (x1 - .04, w), (x0 + .06, w), (x0, w * .90)], .012); M = plate(P, -t, 0, mat, .004).rot('x', -90); M.V[:, 2] = np.abs(M.V[:, 2]) if M.V[:, 2].mean() < 0 else M.V[:, 2]; M = orient(M); f = (lambda x: y) if slope is None else (lambda x: np.interp(x, [q[0] for q in slope], [q[1] for q in slope])); M.V[:, 1] += f(M.V[:, 0]); b.half.add(M)
    zz = np.linspace(z0 + .025, w - .022, ribs)
    for z in zz: X = np.linspace(x0 + .04, x1 - .03, 5); b.half.add(tube([(x, f(x) + .001, z) for x in X], .0045, 'rubber', 6, .05))

def rearplate(b, S, at=None, ang=18, mat='black', w=.25, h=.135, text='SIM-0125', kind='plate', ink='black'):
    """number plate on its holder: S = [(x, y, half width)] from under the tail down to the plate. Taiwan: white up to 250 cc, yellow (kind='paint4', hex4) above, red with white signs above 550"""
    b.full.add(loft([[(x - .000, y - .007, -k), (x, y + .007, -k), (x, y + .007, k), (x, y - .007, k)] for x, y, k in S], mat, (1, 1), .025)); x, y = at or (S[-1][0] + .008, S[-1][1] + .005); x += .012; b.full.add(box((x, y, 0), (.004, h, w), kind, .001).rot('z', ang, (x, y, 0))); b.full.add(box((x - .006, y, 0), (.006, h + .012, w + .012), 'black', .002).rot('z', ang, (x, y, 0)))
    c, s = np.cos(np.radians(ang)), np.sin(np.radians(ang)); b.full.add(box((x - s * (h / 2 + .02) - .012, y + c * (h / 2 + .02), 0), (.018, .014, .05), 'black', .004))
    if text:
        L, G = signs(text, w * .90, h * .62, w, h); L.mat(ink); G.mat(kind); L.add(G); L.V = np.c_[np.full(len(L.V), .0030), L.V[:, 1], L.V[:, 0]]; L._fix(fnorm(L.V, L.F)[:, 0].sum() < 0); b.full.add(L.rot('z', ang).move((x, y, 0)))
        for sg in (1, -1): b.full.add(lathe([(.0004, .0045), (.0045, .004), (.005, 0)], 8, 'metal', 'x').move((.003, h * .40, sg * w * .28)).rot('z', ang).move((x, y, 0)))

def signs(t, w, h, W, H):
    """flat letters filling w x h, centred, and the W x H ground around them in the same plane (nothing to flicker)"""
    from matplotlib.textpath import TextPath; from matplotlib.font_manager import FontProperties; from shapely.affinity import affine_transform as at
    P = [Polygon(q).buffer(0) for q in TextPath((0, 0), t, size=1, prop=FontProperties(family='DejaVu Sans Mono', weight='bold')).to_polygons() if len(q) > 3]; P.sort(key=lambda q: -q.area); G = []
    for q in P:
        for k, g in enumerate(G):
            if g.contains(q.representative_point()): G[k] = g.difference(q); break
        else: G.append(q)
    g = unary_union(G).simplify(.008); x0, y0, x1, y1 = g.bounds; kx, ky = w / (x1 - x0), h / (y1 - y0); g = at(g, [kx, 0, 0, ky, -(x0 + x1) / 2 * kx, -(y0 + y1) / 2 * ky - H * .03]); r = Polygon([(-W / 2, -H / 2), (W / 2, -H / 2), (W / 2, H / 2), (-W / 2, H / 2)]).difference(g)
    def flat(g):
        M = Mesh()
        for q in (g.geoms if hasattr(g, 'geoms') else [g]):
            v, f = tri(A(q.exterior.coords)[:-1], [A(c.coords)[:-1] for c in q.interiors]); M.add(Mesh(np.c_[v, np.zeros(len(v))], f, 'black'))
        return M
    return flat(g), flat(r)

def blinker(b, base, pos, size=(.022, .014, .032), mat='amber', arm='black'):
    b.half.add(tube([base, pos], .006, arm, 8, .04)); b.half.add(ball(pos, size, 'black', 14)); b.half.add(ball(A(pos) + (size[0] * .3, 0, 0), (size[0] * .85, size[1] * .9, size[2] * .9), mat, 12))

def pilpeg(b, x, y, z, mat='alu'):
    """folded pillion foot rest"""
    b.half.add(loft([[(x + a, y + c, z + k) for a, c in ((-.045, -.012), (.045, -.006), (.045, .010), (-.045, .010))] for k in (0, .014, .022)], mat, (1, 1), .02)); b.half.add(tube([(x - .04, y - .02, z - .03), (x - .035, y, z + .01)], .010, 'black', 8, .03))

def person(b, hip, foot, lean=.10, tall=.466, head=None, **k):
    """seated rider; does nothing when NR is set (to look at the body)"""
    sh = (hip[0] - lean, hip[1] + np.sqrt(tall ** 2 - lean ** 2)); hd = head or (sh[0] - .085, sh[1] + .232)
    if NR: b.meta['eye'] = [hd[0] - .10, hd[1], 0.]; return
    b.rider(hip, sh, hd, foot, **k)

def hose(b, P, r=.0045, both=False, mat='rubber'): (b.half if both else b.full).add(tube(P, r, mat, 7, .03))

def cowl(b, S, mat='black', step=.015, smooth_=True, cap=1, n=36, crease=(), add=True):
    """handlebar cover or any part built across the vehicle: S = [(z, [(x, y), ...]), ...] from the middle outwards, all with the same number of corners"""
    L = []
    for z, P in S: q = curve(P, .008, closed=True) if smooth_ else rounded(P, .006); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([q, q[:1]]), axis=0), axis=1))]; k = np.linspace(0, d[-1], n + 1)[:-1]; Q = np.vstack([q, q[:1]]); L.append(np.c_[np.interp(k, d, Q[:, 0]), np.interp(k, d, Q[:, 1]), np.full(n, z)])
    M = loft(L, mat, (0, cap), step, crease=crease)
    if add: b.half.add(M)
    return M

def belly(b, x0, x1, y0, y1, w, mat='black', skirt=None, sk=(.03, .10)):
    """closed box under a flat floor, with a coloured strip along its side"""
    m = (x0 + x1) / 2; M = shell(stns((x0, (y0 + .05, 0), (y0 + .05, w * .6), (y0 + .09, w * .9), (y1, w), (y1 + .002, w * .5), (y1 + .002, 0)), (x0 + .10, (y0, 0), (y0, w * .72), (y0 + .05, w * .97), (y1, w), (y1 + .002, w * .5), (y1 + .002, 0)), (x1 - .10, (y0, 0), (y0, w * .72), (y0 + .05, w * .95), (y1, w * .98), (y1 + .002, w * .5), (y1 + .002, 0)), (x1, (y0 + .02, 0), (y0 + .02, w * .6), (y0 + .06, w * .86), (y1, w * .92), (y1 + .002, w * .5), (y1 + .002, 0))), cols=(3,), mat=mat, step=.03, caps=(1, 1))
    if skirt: stamp(M, 'side', [(x0 - .02, y1 - sk[0]), (x1 + .02, y1 - sk[0]), (x1 + .02, y1 - sk[0] - (sk[1] - sk[0]) * .5), (x1 - .12, y1 - sk[1]), (x0 + .06, y1 - sk[1])], skirt, -.004, r=.006, lim=0)
    b.half.add(M); return M

def frontpipe(b, x, y0, y1, z=.0): b.full.add(tube([(x, y0, z), (x + .02, y1, z)], .02, 'black', 10, .1))

def guards(b, mat='black', drop=.04, a=(42, 160), gap=.030): fender(b, b.ra, b.RR, [(a[0], b.RR + gap, .072, .035, .01), (90, b.RR + gap, .076, drop + .01, .012), (a[1], b.RR + gap, .072, drop, .01)], mat)

def leghook(b, x, y): b.full.add(tube([(x, y, 0), (x + .03, y - .01, 0), (x + .035, y + .02, 0)], .006, 'black', 8, .01))
def keyhole(b, x, y, z=.0, ang=20): b.full.add(lathe([(.0004, .008), (.012, .008), (.018, .004), (.020, 0)], 20, 'metal', 'x').rot('z', ang).move((x, y, z)))

def ds(M):
    """both sides of a sheet; the unseen side is dropped again when saving"""
    q = M.copy(); q.F = q.F[:, ::-1]; return M.copy().add(q)
def lx(prof, n=36, mat='black'): return ds(lathe(prof, n, mat, 'x'))

def round_lamp(b, x, y, r, z=0, ring='chrome', shell='gloss', half=False, led='ring', depth=.08, lens='lens'):
    """round headlamp: chrome ring, dark or bright bowl, light ring or reflector"""
    M = lx([(.001, depth), (r * .6, depth * .9), (r * .95, depth * .4), (r * 1.0, .012)], 44, shell); M.add(lx([(r * .99, .012), (r * 1.07, .006), (r * 1.08, -.006), (r * 1.02, -.016), (r * .94, -.012), (r * .92, -.002)], 48, ring)); a = np.linspace(0, .93, 8)
    if led == 'ring': M.add(lx([(r * k + .0004, -.006 - .014 * (1 - k * k)) for k in a], 40, lens)); M.add(lx([(r * .72, -.013), (r * .76, -.019), (r * .82, -.016), (r * .84, -.010)], 44, 'led')); M.add(box((-.0205, 0, 0), (.006, .008, r * .9), 'bulb', .002)); M.add(lx([(.0004, -.0215), (r * .38, -.0205), (r * .40, -.017)], 32, 'reflector'))
    else:                                                                 # bright faceted bowl, close behind the glass so that the headset cannot show through
        M.add(lx([(r * k + .0004, .006 - .010 * k * k) for k in a], 28, 'reflector')); M.add(lx([(r * .92, -.004), (r * .86, -.008), (r * .80, -.003)], 44, 'gloss')); M.add(lx([(r * .50, .004), (r * .48, -.010), (r * .42, -.012), (r * .40, -.006)], 32, 'chrome')); M.add(lx([(r * .40, -.006), (r * .28, -.012), (r * .12, -.0145), (.0004, -.015)], 28, 'bulb'))
        for sg in (1, -1): M.add(box((-.004, 0, sg * r * .66), (.006, .007, r * .30), 'chrome', .001))
    (b.half if half else b.full).add(M.move((x, y, z)))

def round_tail(b, x, y, r, ring='chrome', half=False, z=0):
    M = lx([(r * .98, -.012), (r * 1.08, .0), (r * 1.0, .010), (r * .90, .006)], 40, ring); M.add(lx([(r * .92, .0), (r * .86, .014), (r * .55, .022), (.0004, .024)], 36, 'red')); M.add(lx([(r * .46, .0235), (r * .58, .0245), (r * .66, .0195)], 36, 'ledr')); M.add(lx([(.001, -.04), (r * .8, -.036), (r * .98, -.012)], 32, 'gloss')); (b.half if half else b.full).add(M.move((x, y, z)))

def round_mirror(b, base, pos, r=.052, mat='chrome', arm='chrome', via=None, k=1.0, yaw=-6):
    base, pos = A(base, float), A(pos, float); v = A(via, float) if via is not None else (base + pos) / 2 + (-.01, .01, .01); b.half.add(tube([base, v, pos + (-.012, -r * .5, -r * .2)], .0058, arm, 10, .03)); m = lx([(.0004, -.024), (r * .55, -.021), (r * .92, -.009), (r, .003), (r * .95, .008)], 36, mat); m.add(lx([(r * .95, .008), (r * .5, .0065), (.0004, .006)], 36, 'mirror')); m.V[:, 2] *= k; b.half.add(m.rot('y', yaw).move(pos))

def dip(S, x0, x1, a=.02, c=.06):
    """let the body sink under the saddle between x0 and x1: the last point (middle) by c, the one before by a"""
    for s in S:
        if x0 <= s[2][0] <= x1: s[-1] = (s[-1][0], s[-1][1] - c, s[-1][2]); s[-2] = (s[-2][0], s[-2][1] - a, s[-2][2])
    return S

def refine(M, view, P, lim=-2, where=None, emin=.0135, whole=False):
    """quarter the triangles that an outline passes through, so that its corners come out clean"""
    ax, d = VIEW[view]; f = np.abs(psd(M.V[:, list(ax)], P)); V, F = M.V, M.F; e = np.max([np.linalg.norm(V[F[:, i]][:, list(ax)] - V[F[:, j]][:, list(ax)], axis=1) for i, j in ((0, 1), (1, 2), (2, 0))], 0); n = fnorm(V, F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; Pq = A(P, float); t = np.roll(Pq, -1, 0) - Pq; g = t / np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]; turn = np.degrees(np.arccos(np.clip((g * np.roll(g, 1, 0)).sum(1), -1, 1))); K = Pq[turn > 7]; c2 = V[F].mean(1)[:, list(ax)]; near = np.zeros(len(F), bool)
    for k in K: near |= ((c2 - k) ** 2).sum(1) < (e * .75) ** 2
    near = f[F].min(1) < e * .75 if whole else near; q = near & (n @ A(d) > lim) & (e > emin)
    if where is not None: q &= where(V[F].mean(1))
    if not q.any(): return M
    ed = {}; nv = []; c = len(V); nf = []; nm = []
    def mid(i, j):
        nonlocal c
        k = (min(i, j), max(i, j))
        if k not in ed: ed[k] = c; nv.append((V[i] + V[j]) / 2); c += 1
        return ed[k]
    for t in np.where(q)[0]:
        a, b_, g = F[t]; x, y, z = mid(a, b_), mid(b_, g), mid(g, a); nf += [[a, x, z], [x, b_, y], [z, y, g], [x, y, z]]; nm += [M.M[t]] * 4
    M.V = np.vstack([V, A(nv)]); M.F = np.vstack([F[~q], A(nf)]); M.M = np.concatenate([M.M[~q], np.array(nm, dtype=object)]); return M

def clip(M, view, Q, lim=.12, where=None):
    """cut the triangles exactly along an outline as seen in one view; returns the mask of faces inside it"""
    from shapely.prepared import prep
    ax, d = VIEW[view]; ax = list(ax); G = Polygon(A(Q, float)).buffer(0); pg = prep(G); bd = prep(G.boundary); V, F = M.V, M.F; n = fnorm(V, F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; on = n @ A(d) > lim
    if where is not None: on &= where(V[F].mean(1))
    p = V[F][:, :, ax]; x0, y0, x1, y1 = G.bounds; on &= (p[:, :, 0].max(1) >= x0) & (p[:, :, 0].min(1) <= x1) & (p[:, :, 1].max(1) >= y0) & (p[:, :, 1].min(1) <= y1); ins = np.zeros(len(F), bool); keep = np.ones(len(F), bool); nv, nf, nm, ni = [], [], [], []; c = len(V)
    for i in np.where(on)[0]:
        t = Polygon(p[i])
        if t.area < 1e-10: ins[i] = pg.contains(Point(p[i].mean(0))); continue
        if not bd.intersects(t): ins[i] = pg.contains(Point(p[i].mean(0))); continue
        a, b, e = p[i]; D = np.linalg.inv(np.stack([b - a, e - a], 1)); P3 = V[F[i]]; got = []
        for g, w in ((t.intersection(G), True), (t.difference(G), False)):
            for q in (g.geoms if hasattr(g, 'geoms') else [g]):
                if q.geom_type != 'Polygon' or q.area < 1e-9: continue
                v, f = tri(A(q.exterior.coords)[:-1], [A(r.coords)[:-1] for r in q.interiors]); st = (v - a) @ D.T; X = P3[0] + st[:, :1] * (P3[1] - P3[0]) + st[:, 1:] * (P3[2] - P3[0]); f = A(f, int).reshape(-1, 3)
                if (fnorm(X, f) @ n[i]).sum() < 0: f = f[:, ::-1]
                got.append((X, f, w))
        if not got: continue
        keep[i] = False
        for X, f, w in got: nv.append(X); nf.append(f + c); nm += [M.M[i]] * len(f); ni += [w] * len(f); c += len(X)
    if nf: M.V = np.vstack([V] + nv); M.F = np.vstack([F[keep]] + nf); M.M = np.concatenate([M.M[keep], np.array(nm, dtype=object)]); ins = np.concatenate([ins[keep], A(ni, bool)])
    return ins

def weld(V, e=3e-5):
    """group vertices at the same place"""
    from scipy.spatial import cKDTree; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    q = cKDTree(V).query_pairs(e, output_type='ndarray'); k, l = cc(coo_matrix((np.ones(len(q)), (q[:, 0], q[:, 1])), shape=(len(V),) * 2), False); u = np.zeros((k, 3)); u[l] = V; return u, l

def trim(M, view, P, lim=-2, r=0, where=None):
    """take away what lies inside an outline, along a clean edge"""
    i = clip(M, view, rounded(P, r) if r else A(P, float), lim, where); M.F = M.F[~i]; M.M = M.M[~i]; return M

def onfloor(M, slope, x0=None, x1=None, d=.007):
    """end a tunnel or body side just under the foot boards"""
    q = [p for p in slope]; x0 = q[0][0] - .3 if x0 is None else x0; x1 = q[-1][0] if x1 is None else x1; P = [(x0, q[0][1] - d + (.3 if x0 < q[0][0] - .2 else 0) * 0)] + [(x, y - d) for x, y in q if x0 < x < x1] + [(x1, np.interp(x1, [p[0] for p in q], [p[1] for p in q]) - d), (x1, -.5), (x0, -.5)]; return trim(M, 'side', P)

def cut(M, view, P, mat=None, depth=0, r=0, wall=None, where=None, lim=.12, smoothed=False, keep=.955, fine=0, **k):
    """give what lies inside an outline another material and sink it by depth, with a wall round it"""
    Q = curve(A(P, float), .02, closed=True) if smoothed else rounded(P, r)
    if view in ('front', 'rear') and where is None and keep: Q = inside(M, view, Q, keep)
    ins = clip(M, view, Q, lim, where)
    if mat is not None: M.M[ins] = mat
    return sink(M, ins, view, Q, depth, wall or mat or 'paint') if depth and ins.any() else M

def inside(M, view, Q, keep):
    """draw an outline back from the edge of the shape, where a cut would only leave ragged bits"""
    v = M.V if view == 'front' else M.V; F = v[M.F]; y = np.linspace(v[:, 1].min(), v[:, 1].max(), 60); w = np.array([max([0] + [v[:, 2][np.abs(v[:, 1] - q) < .012].max(initial=0)]) for q in y]); w = np.convolve(np.pad(w, 2, 'edge'), np.ones(5) / 5, 'valid'); Q = A(Q, float).copy(); m = np.interp(Q[:, 1], y, w) * keep; Q[:, 0] = np.where(Q[:, 0] > m, m, Q[:, 0]); g = Polygon(Q).buffer(0); g = max(g.geoms, key=lambda a: a.area) if hasattr(g, 'geoms') else g; return A(g.exterior.coords)[:-1]

def sink(M, ins, view, Q, depth, wall):
    """push the marked faces along the skin's own normals (so that it works where the surface turns away from the view) and wall them round"""
    ax = list(VIEW[view][0]); F = M.F; u, inv = weld(M.V); I = inv[F[ins]]; fn = fnorm(M.V, F[ins]); N = np.zeros((len(u), 3))
    for k in range(3): np.add.at(N, I[:, k], fn)
    for _ in range(6):
        S = N / np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; T = S * .5
        for a, b in ((0, 1), (1, 2), (2, 0)): np.add.at(T, I[:, a], S[I[:, b]]); np.add.at(T, I[:, b], S[I[:, a]])
        N = T
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); E = E[E[:, 0] != E[:, 1]]; key = np.sort(E, 1); _, iv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[iv.ravel()] == 1]; NV = u - N * depth
    if mid_plane(M.V): m = np.abs(u[:, 2]) < 1e-4; NV[m, 2] = 0; rim = rim[~(m[rim[:, 0]] & m[rim[:, 1]])]
    if len(rim):                                                           # edges on the outline get a wall; loose ones inside come from hanging nodes
        edge = Polygon(Q).exterior; md = (u[rim[:, 0]] + u[rim[:, 1]]) / 2; good = np.array([edge.distance(Point(p)) < 2e-4 for p in md[:, ax]])
        if (~good).any():
            tr = u[I]; k = np.where(~good)[0]
            for i in k:
                o = ~((I == rim[i, 0]).any(1) & (I == rim[i, 1]).any(1)); q, _ = nearest(Mesh(tr[o].reshape(-1, 3), np.arange(3 * o.sum()).reshape(-1, 3)), md[i:i + 1]); good[i] = np.linalg.norm(q[0] - md[i]) > 4e-5
        rim = rim[good]
    c = len(M.V); M.V = np.vstack([M.V, NV, u]); F = F.copy(); F[ins] = I + c; o = c + len(u); a, b = rim[:, 0], rim[:, 1]; W = np.vstack([np.stack([a + o, b + o, b + c], 1), np.stack([a + o, b + c, a + c], 1)]); M.F = np.vstack([F, W]); M.M = np.concatenate([M.M, np.array([wall] * len(W), dtype=object)]); return M

def mid_plane(V): return V[:, 2].min() > -.03

def nearest(M, Q):
    """closest point of a mesh for each point of Q, and its face"""
    a, b, c = (M.V[M.F[:, k]] for k in range(3)); u, v = b - a, c - a; n = np.cross(u, v); nn = np.maximum((n * n).sum(1), 1e-18); ok = nn > 1e-16; O, G = [], []
    for p in Q:
        w = p - a; s = (np.cross(w, v) * n).sum(1) / nn; t = (np.cross(u, w) * n).sum(1) / nn; r = a + s[:, None] * u + t[:, None] * v; best = np.where((s >= 0) & (t >= 0) & (s + t <= 1) & ok, ((r - p) ** 2).sum(1), 1e9)
        for x, y in ((a, b), (b, c), (c, a)):
            e = y - x; k = np.clip(((p - x) * e).sum(1) / np.maximum((e * e).sum(1), 1e-12), 0, 1); z = x + k[:, None] * e; d = ((z - p) ** 2).sum(1); m = d < best; best = np.where(m, d, best); r[m] = z[m]
        i = int(best.argmin()); O.append(r[i]); G.append(i)
    return A(O), A(G)

def snap(M, P, step=.012, ease=2):
    """lay a 3D path on the skin: nearest points and calm normals"""
    Q = curve(A(P, float), step); q, f = nearest(M, Q); vn = vnorm(M.V, M.F); n = vn[M.F[f]].mean(1)
    for _ in range(ease): n[1:-1] = (n[:-2] + 2 * n[1:-1] + n[2:]) / 4; q[1:-1] = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
    return q, n / np.maximum(1e-9, np.linalg.norm(n, axis=1))[:, None]

def trace(M, P, w=.009, mat='led', lift=.004, taper=1., step=.012):
    """a raised light bar or trim that follows the skin round corners; P = 3D points near it"""
    q, n = snap(M, P, step); t = np.gradient(q, axis=0); t /= np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]; x = np.cross(n, t); x /= np.maximum(1e-9, np.linalg.norm(x, axis=1))[:, None]; k = np.interp(np.linspace(0, 1, len(q)), [0, .5, 1], [1, 1, taper])[:, None] * w / 2
    S = [q - x * k - n * .004, q - x * k + n * lift, q + x * k + n * lift, q + x * k - n * .004]; G = Mesh()
    for a, b in zip(S, S[1:]): g = grid(np.stack([a, b], 1), mat); o = g.V[g.F].mean(1); c = q[np.argmin(((o[:, None] - q[None]) ** 2).sum(2), 1)]; g._fix((fnorm(g.V, g.F) * (o - c)).sum() < 0); G.add(g)
    for e in (0, -1): v = A([r[e] for r in S]); g = Mesh(v, [[0, 1, 2], [0, 2, 3]], mat); g._fix((fnorm(g.V, g.F) @ (t[e] * (-1 if e == 0 else 1))).sum() < 0); G.add(g)
    return G

def screen(b, C, R, mat='tint', gap=.008, seal=.006, out=(-1, 1, .3), step=.02):
    """windscreen standing on the body: nothing dips into it, a rubber seal runs along the foot"""
    W, S = net(R, (), step, (), False, 1., mat); W._fix((fnorm(W.V, W.F) @ A(out, float)).sum() < 0); H, _ = cast(C, 'front', np.c_[np.abs(W.V[:, 2]), W.V[:, 1]]); g = ~np.isnan(H[:, 0]); W.V[g, 0] = np.minimum(W.V[g, 0], H[g, 0] - gap); b.half.add(thick(W) if mat == 'tint' else W)
    e = A(S[0], float); H, _ = cast(C, 'front', np.c_[np.abs(e[:, 2]), e[:, 1]]); g = ~np.isnan(H[:, 0]); e[g, 0] = np.minimum(e[g, 0], H[g, 0] - gap); b.half.add(tube(e, seal, 'black', 8, .02)); return W

def sill(P, Z, Q, base='black', top='paint', lift=.004, step=.026, r=.014, t=.005):
    """one side panel with a second colour cut into it"""
    M = panel(P, Z, base, t, step, r); cut(M, 'side', Q, top, -lift, r * .7, top, lim=.05); return M

def ridge(M, view, P, h, up=.02, down=.10, lim=.05, where=None):
    """body line whose sharp edge follows the traced line exactly: the mesh is cut along it first"""
    L = curve(P, .02); f0 = L[0], L[-1]; x = np.linspace(-.02, .02, 2); ax, d = VIEW[view]; e = L[-1] - L[0]; n = A([-e[1], e[0]]) / np.linalg.norm(e); Q = np.vstack([L, L[-1] - n * .5, L[0] - n * .5]); fn = fnorm(M.V, M.F); fn /= np.maximum(1e-12, np.linalg.norm(fn, axis=1))[:, None]; on = fn @ A(d) > lim
    if where is not None: on &= where(M.V[M.F].mean(1))
    split(M, psd(M.V[:, list(ax)], Q), on); return crest(M, view, P, h, up, down, lim, where)

def lcd(b, x, y, w=.11, h=.055, ang=30, rim=.008):
    """instrument panel lying in the handlebar cover; ang = how far it is tipped towards the rider from flat"""
    M = plate(rounded([(-h / 2 - rim, -w / 2 - rim), (h / 2 + rim, -w / 2 - rim), (h / 2 + rim, w / 2 + rim), (-h / 2 - rim, w / 2 + rim)], .012), -.012, .004, 'gloss', .003); q = plate(rounded([(-h / 2, -w / 2), (h / 2, -w / 2), (h / 2, w / 2), (-h / 2, w / 2)], .008), .0035, .0048, 'dash', 0); M.add(q); b.full.add(M.rot('x', -90).rot('z', -ang).move((x, y, 0)))

def P3(M, q, view='front'):
    """points of the skin under a path drawn in one view"""
    o = [hit(M, view, *a)[0] for a in q]; return [p for p in o if not np.isnan(p[0])]
def glow(b, M, q, w=.008, mat='led', view='front', lift=.003, taper=.6):
    """light bar on the skin along a path drawn in one view"""
    b.half.add(trace(M, P3(M, q, view), w, mat, lift, taper))

_line = line
def line(M, view, P, w=.005, mat='gap', lift=.0012, crease=(), step=.035, smoothed=True, closed=False):
    """lamps become raised bars that follow the skin; panel gaps and trims stay as in the kit"""
    if mat in ('led', 'ledr', 'amber') and not closed: return trace(M, P3(M, P, view), w, mat, max(lift, .003), .7)
    return _line(M, view, P, w, mat, lift, crease, step, smoothed, closed)

def dial(b, x, y, z, r, ang=40, mat='dash'):
    """round instrument facing the rider; ang = how far it leans back from upright"""
    D = lathe1([(r * 1.12, .030), (r * 1.12, -.006), (r * 1.04, -.009), (r * .96, -.002), (.0004, -.002)], 32, 'gloss'); D.add(lathe1([(r * .90, -.0022), (r * .88, -.0036), (.0004, -.0036)], 28, mat)); D.add(lathe1([(r * .60, -.0038), (r * .58, -.0056), (.0004, -.0056)], 24, 'gloss')); b.full.add(D.rot('y', 180).rot('z', ang).move((x, y, z)))
