# Helpers for full-fairing sports bikes (batch sb1): skins cut from a traced outline, noses, tanks, mudguards, silencers, small parts.
import os, kit, carlib, bikelib
from bikelib import *
from shapely.geometry import MultiPolygon
from shapely.prepared import prep
MZ = A([1, 1, -1.])

def rounded(P, r=0, k=3):
    q = Polygon(P); q = q if q.is_valid else q.buffer(0)
    if r: q = q.buffer(-r, k).buffer(2 * r, k).buffer(-r, k)
    if q.geom_type != 'Polygon': q = max(q.geoms, key=lambda g: g.area)
    return A(q.exterior.coords)[:-1]

def plate(P, z0, z1, mat='metal', bevel=0, holes=()):
    """as in the kit, with the side walls facing outwards"""
    q = Polygon(P, holes); q = q if q.is_valid else q.buffer(0)
    if q.geom_type != 'Polygon': q = max(q.geoms, key=lambda g: g.area)
    M = Mesh(); lo, hi = min(z0, z1), max(z0, z1); rings = []
    for k, r in enumerate([q.exterior, *q.interiors]):
        c = A(r.coords)[:-1]; c = c if Polygon(c).exterior.is_ccw == (k == 0) else c[::-1]; ci = c
        if bevel: t = np.roll(c, -1, 0) - c; t /= np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]; nn = np.c_[-t[:, 1], t[:, 0]]; b = nn + np.roll(nn, 1, 0); b /= np.maximum(.35, (b * nn).sum(1))[:, None]; ci = c + b * bevel
        n = len(c); L = [(ci, lo), (c, lo + bevel), (c, hi - bevel), (ci, hi)] if bevel else [(c, lo), (c, hi)]; i = np.arange(n); j = (i + 1) % n
        for (a, za), (d, zb) in zip(L, L[1:]): M.add(Mesh(np.vstack([np.c_[a, np.full(n, za)], np.c_[d, np.full(n, zb)]]), np.vstack([np.stack([i, j, n + j], 1), np.stack([i, n + j, n + i], 1)]), mat))
        rings.append(ci)
    v, f = tri(rings[0], rings[1:]); e1, e2 = v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]; a = (e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum(); f = f if a > 0 else f[:, ::-1]
    M.add(Mesh(np.c_[v, np.full(len(v), hi)], f, mat)); M.add(Mesh(np.c_[v, np.full(len(v), lo)], f[:, ::-1], mat)); return M
for _m in (kit, carlib, bikelib): _m.plate = plate

def cutx(M, view, P, on):
    """cut the triangles in `on` exactly along an outline; returns the mask of the faces inside"""
    ax, _ = VIEW[view]; g = Polygon(P); g = g if g.is_valid else g.buffer(0); pg = prep(g); bd = g.boundary; pb = prep(bd); q = M.V[:, list(ax)]; F = M.F; T = q[F]; lo, hi = T.min(1), T.max(1); x0, y0, x1, y1 = g.bounds; near = on & (hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= y0) & (lo[:, 1] <= y1); ins = np.zeros(len(F), bool); cut = np.zeros(len(F), bool); idx = np.where(near)[0]; f = psd(T[idx].mean(1), A(g.exterior.coords)[:-1]) if len(idx) else []; rad_ = np.linalg.norm(T[idx] - T[idx].mean(1)[:, None], axis=2).max(1) if len(idx) else []
    nV, nF, nM, nI = [], [], [], []; cnt = len(M.V); pool = {}
    def vid(p, tri3, tq, Ti):
        nonlocal cnt
        d = np.hypot(tq[:, 0] - p[0], tq[:, 1] - p[1])
        if d.min() < 1e-7: return Ti[int(d.argmin())]
        e1, e2, w = tq[1] - tq[0], tq[2] - tq[0], A(p) - tq[0]; D = e1[0] * e2[1] - e1[1] * e2[0]; b = (w[0] * e2[1] - w[1] * e2[0]) / D; c = (e1[0] * w[1] - e1[1] * w[0]) / D; X = tri3[0] + b * (tri3[1] - tri3[0]) + c * (tri3[2] - tri3[0]); k = tuple(np.round(X / 2e-6).astype(np.int64))
        for dx in (0, 1, -1):
            for dy in (0, 1, -1):
                for dz in (0, 1, -1):
                    r = pool.get((k[0] + dx, k[1] + dy, k[2] + dz))
                    if r is not None: return r
        nV.append(X); pool[k] = cnt; cnt += 1; return cnt - 1
    for i, d, r in zip(idx, f, rad_):
        if d > r: ins[i] = True; continue
        if d < -r: continue
        tq = T[i]; area = (tq[1, 0] - tq[0, 0]) * (tq[2, 1] - tq[0, 1]) - (tq[1, 1] - tq[0, 1]) * (tq[2, 0] - tq[0, 0])
        if abs(area) < 1e-11: continue
        t = Polygon(tq)
        if not pb.intersects(t):
            ins[i] = d > 0; continue
        a, b = t.intersection(g), t.difference(g); pa, pb_ = [[h for h in (x.geoms if hasattr(x, 'geoms') else [x]) if h.geom_type == 'Polygon' and h.area > 1e-10] for x in (a, b)]
        if not pa: continue
        if not pb_: ins[i] = True; continue
        cut[i] = True
        for L, inside in ((pa, True), (pb_, False)):
            for h in L:
                v, ff = tri(A(h.exterior.coords)[:-1], [A(k.coords)[:-1] for k in h.interiors]); id_ = [vid(p, M.V[F[i]], tq, F[i]) for p in v]
                for w in ff:
                    s = (v[w[1], 0] - v[w[0], 0]) * (v[w[2], 1] - v[w[0], 1]) - (v[w[1], 1] - v[w[0], 1]) * (v[w[2], 0] - v[w[0], 0]); u = [id_[k] for k in (w if s * area > 0 else w[::-1])]
                    if len(set(u)) == 3: nF.append(u); nM.append(M.M[i]); nI.append(inside)
    k = ~cut
    if nV: M.V = np.vstack([M.V, A(nV)])
    if nF: M.F = np.vstack([F[k], A(nF)]); M.M = np.concatenate([M.M[k], np.array(nM, dtype=object)]); return np.concatenate([ins[k], A(nI, bool)])
    return ins

def st(M, view, P, mat=None, depth=0, r=0, wall=None, where=None, lim=.05, smoothed=False, along=None, taper=0, only=None):
    """stamp with exact edges (see kit.stamp); taper: 0..1, how much the floor of a recess shrinks"""
    ax, d = VIEW[view]; d = A(d); P = curve(A(P, float), .015, closed=True) if smoothed else rounded(P, r); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; on = n @ d > lim
    if where is not None: on &= where(M.V[M.F].mean(1))
    if only: on &= np.isin(M.M.astype(str), only)
    ins = cutx(M, view, P, on)
    if mat is not None: M.M[ins] = mat
    if depth and ins.any():
        M.rec = getattr(M, 'rec', []) + [[view, P, lim, where, 1]]
        F = M.F; I = F[ins]; rim = rimedges(I); ids = np.unique(I); mp = -np.ones(len(M.V), int); mp[ids] = np.arange(len(ids)) + len(M.V); NV = M.V[ids] - (A(along, float) if along is not None else d) * depth
        if taper: c = A(P).mean(0); NV[:, list(ax)] = c + (NV[:, list(ax)] - c) * (1 - taper)
        M.V = np.vstack([M.V, NV]); F = F.copy(); F[ins] = mp[I]; a, b = rim[:, 0], rim[:, 1]; M.F = np.vstack([F, np.stack([a, b, mp[b]], 1), np.stack([a, mp[b], mp[a]], 1)]); M.M = np.concatenate([M.M, np.array([wall or mat or 'paint'] * (2 * len(a)), dtype=object)])
    return M

def on(M, view, p, off=0, dz=0):
    """the point of the surface behind (z, y) in the front view or (x, y) in the side view, off = metres in front of it"""
    H, N = cast(M, view, A([p], float)); return H[0] + A(VIEW[view][1]) * off

def sheet(R, mirror='col', crease=None, step=.02, mat='paint', fair=1.0, cols=(), fix=None):
    """smooth skin through R[ring][column]. mirror 'col': column 0 lies on the centre plane (noses, screens); 'ring': ring 0 does (tanks, tails, seats); None: one side only. The whole width is built, so the reflections run across the middle"""
    R = A([[tuple(p) for p in r] for r in R], float); crease = dict(crease or {}); n, m = R.shape[:2]; cols = list(cols)
    if mirror == 'col': Q = np.concatenate([R[:, :0:-1] * MZ, R], 1); cols = sorted({m - 1 + c for c in cols} | {m - 1 - c for c in cols}); cr = crease
    elif mirror == 'ring': Q = np.concatenate([R[:0:-1] * MZ, R], 0); cr = {**{n - 1 + k: v for k, v in crease.items()}, **{n - 1 - k: v for k, v in crease.items()}}
    else: Q, cr = R, crease
    M, S = net(Q, cr, step, cols, sym=False, fair=fair, mat=mat); f = fnorm(M.V, M.F); c = M.V[M.F].mean(1)
    if mirror is None: M._fix(f[:, 2].sum() < 0)
    else: o = A([M.V[:, 0].max(), M.V[:, 1].mean(), 0]) if mirror == 'col' else A([M.V[:, 0].mean(), M.V[:, 1].min(), 0]); M._fix((f * (c - (fix or o))).sum() < 0)
    return M

class Depth:
    """how far out the bodywork stands, from a few points (x, y, z); smooth in between"""
    def __init__(s, Z, sm=None): s.Z = A(Z, float); sm = sm or (2.5e-3 if np.ptp(s.Z[:, 0]) > .5 else 1e-6); s.f = RBFInterpolator(s.Z[:, :2], s.Z[:, 2], kernel='thin_plate_spline', degree=1, smoothing=sm)
    def __call__(s, x, y): return float(s.f([[x, y]])[0])
    def off(s, d): o = Depth.__new__(Depth); o.Z = s.Z + [0, 0, d]; o.f = lambda q: s.f(q) + d; return o

def skin(P, D, mat='paint', step=.02, r=.006, smoothed=False, holes=(), cr=()):
    """open surface over the traced side-view outline P, standing out as D says"""
    P = curve(P, .015, closed=True, crease=cr) if smoothed else rounded(P, r); lo, hi = P.min(0) - .01, P.max(0) + .01; nx, ny = [max(4, int((hi[i] - lo[i]) / step) + 2) for i in (0, 1)]; X, Y = np.meshgrid(np.linspace(lo[0], hi[0], nx), np.linspace(lo[1], hi[1], ny)); q = np.c_[X.ravel(), Y.ravel()]
    M = grid(np.c_[q, D.f(q)].reshape(ny, nx, 3), mat); M._fix(fnorm(M.V, M.F)[:, 2].sum() < 0); keep(M, 'side', P)
    for h in holes: keep(M, 'side', rounded(h, r), out=True)
    return M

def keep(M, view, P, out=False, r=0, where=None):
    """cut the skin along an outline and keep the inside (or, with out, the outside)"""
    ax, _ = VIEW[view]; P = rounded(P, r) if r else A(P, float); ins = cutx(M, view, P, np.ones(len(M.F), bool) if where is None else where(M.V[M.F].mean(1)))
    if where is None: g = ins != out
    else: g = ~ins if out else (ins | ~where(M.V[M.F].mean(1)))
    M.F = M.F[g]; M.M = M.M[g]; return M

def rimedges(F): E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); return E[cn[inv.ravel()] == 1]

def thick(M, t=.004, lip=None, inner='black', edge=None, back=None):
    """give a skin its thickness: a rolled edge lip deep and a dark back"""
    lip = lip or t; F = M.F; N = vnorm(M.V, F); n = len(M.V); rim = rimedges(F); a, b = rim[:, 0], rim[:, 1]; V2 = M.V - N * t; e = np.unique(rim); V2[e] = M.V[e] - N[e] * lip
    mt = {}
    for k in range(3):
        for i, j, m in zip(F[:, k], F[:, (k + 1) % 3], M.M): mt[(i, j)] = m
    wm = np.array([edge or mt.get((i, j), 'black') for i, j in zip(a, b)], dtype=object); W = np.vstack([np.stack([a, a + n, b], 1), np.stack([b, a + n, b + n], 1)])
    M.V = np.vstack([M.V, V2])
    if back is None: M.F = np.vstack([F, F[:, ::-1] + n, W]); M.M = np.concatenate([M.M, np.array([inner] * len(F), dtype=object), wm, wm]); return M
    M.F = np.vstack([F, W]); M.M = np.concatenate([M.M, wm, wm]); B = back; B.V = B.V - vnorm(B.V, B.F) * t; B.F = B.F[:, ::-1]; B.M[:] = inner; return M.add(B)

def zon(M, x, y):
    """z of the surface at (x, y) seen from the side"""
    H, N = cast(M, 'side', A([[x, y]], float)); return float(H[0, 2])

def fender(b, prof, w, lift=.022, mat='paint', rear=False, t=.004, trim=None, step=.02, shoulder=.30):
    """mudguard: prof = [(angle, width share, how far its sides reach down)], angle 0 = back, 90 = top, 180 = front"""
    cx, cy, R = (b.ra, b.RR, b.RR + lift) if rear else (b.fa, b.RF, b.RF + lift); S = [[], [], [], [], [], []]
    for q in prof:
        an, k, d = q[:3]; up = q[3] if len(q) > 3 else 0; a = np.radians(an); W = w * k; c, s = np.cos(a), np.sin(a)
        for i, (z, dr) in enumerate([(0, 0), (.42, -.004), (.76, -.016), (.95, -.036), (1.0, -.060), (1.03, -.060 - d)]): r = R + up + (dr if i < 5 else dr) * min(1, W / .06); S[i].append((cx + c * r, cy + s * r, z * W))
    M = sheet(S, 'ring', {}, step, mat, fix=(cx, cy, 0) and tuple((cx, cy, 0)))
    if trim is not None: keep(M, 'side', trim)
    return thick(M, t)

def ngon(kind, n=36):
    """silencer sections of about unit half height"""
    P = {'tri': [(-.95, -.72), (.95, -.72), (1.0, -.35), (.38, .95), (-.38, .95), (-1.0, -.35)], 'pent': [(-.62, -.95), (.62, -.95), (1, .1), (.55, .92), (-.55, .92), (-1, .1)], 'hex': [(-.55, -1), (.55, -1), (1, 0), (.55, 1), (-.55, 1), (-1, 0)], 'oval': [(-.8, -.7), (.8, -.7), (1, 0), (.8, .7), (-.8, .7), (-1, 0)], 'box': [(-1, -.9), (1, -.9), (1, .9), (-1, .9)]}[kind]
    q = rounded(P, .28); L = Polygon(q).exterior; return A([L.interpolate(i / n, normalized=True).coords[0] for i in range(n)])

def can(b, P, sizes, kind='tri', mat='titan', cap='black', tip='dark', d=.05, roll=0, wide=1.0, slash=0, tipoff=(0, 0), capl=.03, outlets=None, n=36, band=None, step=.05, tl=.012):
    """silencer with a shaped section along P; sizes = half height at each point; roll turns it, slash cuts the end on a slant. outlets: list of (across, up, d)"""
    P = A(P, float); C = P; T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; Q = ngon(kind, n) * [wide, 1]; a = np.radians(roll); Q = Q @ A([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]); S = []
    def sec(c, e, k, sl=0): v = np.cross([0, 1, 0], e); v /= np.linalg.norm(v); u = np.cross(e, v); sg = 1 if v[2] > 0 else -1; return c + Q[:, :1] * k * v * sg + Q[:, 1:] * k * u + (Q[:, 1:] * k * sl) * e
    for i, (c, e, k) in enumerate(zip(C, T, sizes)): S.append(sec(c, e, k, slash if i == len(C) - 1 else 0))
    e = T[-1]; M = loft(S, mat, (1, 0), step); k = sizes[-1]; c = C[-1]; M.add(loft([sec(c - e * .004, e, k * 1.02, slash), sec(c + e * capl * .7, e, k * .99, slash), sec(c + e * capl, e, k * .86, slash)], cap, (0, 1), .03)); v = np.cross([0, 1, 0], e); v /= np.linalg.norm(v); v = v * (1 if v[2] > 0 else -1); u = np.cross(v, e); u = u * (1 if u[1] > 0 else -1)
    if band: i = band; M.add(loft([sec(C[i] - T[i] * .010, T[i], sizes[i] * 1.03), sec(C[i] + T[i] * .010, T[i], sizes[i] * 1.03)], 'dark', (0, 0), .03))
    for (dx, dy, dd) in (outlets or [(tipoff[0], tipoff[1], d)]):
        T1 = lathe([(dd / 2, -.03), (dd / 2, tl), (dd / 2 - .002, tl + .002), (dd / 2 - .005, tl - .002), (dd / 2 - .005, -.02)], 26, tip, 'x'); T1.add(lathe([(dd / 2 - .005, -.02), (.0005, -.02)], 26, 'exh', 'x')); o = c + e * capl + v * dx + u * dy + e * slash * dy; T1.rot('z', np.degrees(np.arctan2(e[1], np.hypot(e[0], e[2])))).rot('y', -np.degrees(np.arcsin(np.clip(e[2], -1, 1)))); M.add(T1.move(o)); q = o + e * tl; b.meta['exh'] = b.meta.get('exh', []) + [[round(float(q[0]), 4), round(float(q[1]), 4), round(float(q[2]), 4), round(float(dd), 4)]]
    b.meta['exdir'] = [round(float(x), 3) for x in e]; b.full.add(M); return M

def arm2(b, P, z0, z1, mat='frame', holes=(), bevel=.008, spread=0, x0=None, sides=(1, -1), r=.008):
    """swingarm side traced in the side view; spread = how much further out it stands per metre towards the axle"""
    M = plate(rounded(P, r), z0, z1, mat, bevel, holes=[rounded(h, .006) for h in holes]); x0 = x0 or A(P)[:, 0].min(); M.V[:, 2] += spread * (M.V[:, 0] - x0)
    for s in sides: b.full.add(M.copy() if s > 0 else M.mirror())
    b.full.add(tube([(b.ra, b.RR, -z1 - spread * (b.ra - x0) - .010), (b.ra, b.RR, z1 + spread * (b.ra - x0) + .010)], .014, 'metal', 14, .3)); b.full.add(lathe([(.001, .008), (.022, .008), (.022, -.004)], 6, 'dark').move((b.ra, b.RR, z1 + spread * (b.ra - x0) + .008)))

def ribbon(Q, w, t, mat, z=None):
    """flat bar through points (x, y, z), w high and t thick"""
    S = []
    for q in Q: x, y, zz = q[:3]; ww = q[3] if len(q) > 3 else w; S.append([(x, y - ww / 2, zz - t / 2), (x, y + ww / 2, zz - t / 2), (x, y + ww / 2, zz + t / 2), (x, y - ww / 2, zz + t / 2)])
    return loft(S, mat, (1, 1), .03)

def slab(Q, mat='black', step=.03):
    """flat tongue along x: (x, y, half width, thickness)"""
    return loft([[(x, y - t / 2, -w), (x, y + t / 2, -w), (x, y + t / 2, w), (x, y - t / 2, w)] for x, y, w, t in Q], mat, (1, 1), step)

def blade(P, chord, th=.010, mat='paint', camber=.004, sweep=0): return foil(P, chord, th, camber, mat, 10)

def winker(b, x, y, z, l=.075, back=.02, mat='black', lens='amber', w=.013, half=True, clearl=False):
    """slim LED indicator on a stalk, z = where it starts"""
    M = tube([(x, y, z), (x + back * .4, y, z + l * .45)], [.007, .006], mat, 8, .04); M.add(loft([[(x + back * f + a, y + c, zz) for a, c in ((-q, -w * .7), (q * .7, -w * .7), (q, 0), (q * .7, w * .7), (-q, w * .7), (-q * 1.3, 0))] for f, zz, q in ((.4, z + l * .42, .008), (.7, z + l * .7, .013), (1, z + l, .010))], mat, (1, 1), .02)); s = 1 if lens else 0
    if lens: M.add(loft([[(x + back * f + a, y + c, zz) for a, c in ((0, -w * .55), (q * 1.25, -w * .55), (q * 1.25, w * .55), (0, w * .55))] for f, zz, q in ((.55, z + l * .52, .011), (1, z + l * .97, .010))], lens, (1, 1), .02))
    (b.half if half else b.full).add(M)

def platehold(b, P, tilt=18, w=.0, y=None, x=None, lamp=True, wk=.12, ind=True, mat='black', pw=.19, ph=.12, z0=.03):
    """rear number-plate arm: P = [(x, y, half width)] down to the plate"""
    b.full.add(slab([(p[0], p[1], p[2], .014) for p in P], mat)); e = P[-1]; px, py = e[0] + .008, e[1] - ph * .30; b.full.add(box((px, py, 0), (.006, ph, pw), 'plate', .002).rot('z', tilt, (px, py, 0))); b.full.add(box((px - .006, py, 0), (.006, ph * 1.02, pw * .98), 'black', .002).rot('z', tilt, (px, py, 0))); b.full.add(box((e[0] + .012, e[1] + ph * .28, 0), (.03, .014, .05), 'black', .004))
    if ind: i = P[max(0, len(P) - 2)]; winker(b, i[0] + .012, i[1] - .006, i[2] * .8, wk - i[2] * .8 + .03)
    b.full.add(box((px - .004, py - ph * .62, 0), (.008, .035, .05), 'red', .003).rot('z', tilt, (px, py, 0)))

def frame2(b, P, D, mat='frame', t=.022, holes=(), step=.03, r=.010):
    """twin-spar frame side traced in the side view"""
    b.half.add(thick(skin(P, D, mat, step, r, holes=holes), t, t, mat, mat))

def rad(b, a=(.545, .66), c=(.665, .30), w=.155, t=.032, bow=.02, y2=None):
    """radiator from its top edge a to its foot c"""
    a, c = A(a), A(c); L = np.linalg.norm(c - a); u = (c - a) / L; n = A([-u[1], u[0]]); n = n if n[0] < 0 else -n; Z = np.linspace(-w, w, 9)
    def pl(f, m, k=1.0): S = np.array([[(a[0] + u[0] * v * L + n[0] * (f + bow * (z / w) ** 2), a[1] + u[1] * v * L + n[1] * (f + bow * (z / w) ** 2), z * k) for z in Z] for v in np.linspace(0, 1, 3)]); M = grid(S, m); M._fix(fnorm(M.V, M.F)[:, 0].sum() > 0); return M
    b.full.add(pl(0, 'grille')); B = pl(-t, 'black'); B._fix(True); b.full.add(B)
    for s in (1, -1): b.full.add(loft([[(p[0] + n[0] * (bow + q), p[1] + n[1] * (bow + q), s * (w + e)) for q, e in ((.002, 0), (.002, .010), (-t, .010), (-t, 0))] for p in (a, c)], 'dark', (1, 1), .1))
    for p in (a, c): b.full.add(tube([(p[0] + n[0] * (bow * (z / w) ** 2 - t * .4), p[1] + n[1] * (bow * (z / w) ** 2 - t * .4), z) for z in np.linspace(-w - .015, w + .015, 7)], .017, 'dark', 10, .05))

def hoses(b, y0=None, mat='rubber'):
    """front brake lines from the bars to the callipers, and the clutch cable"""
    t = b.ax_top; z = b.fz; b.half.add(tube([(t[0] - .02, t[1] - .02, z * .5), (t[0] - .085, t[1] - .12, z * .6), (b.fa + .04, b.RF + .36, z * .72), (b.fa + .055, b.RF + .18, z + .010), (b.fa + .085, b.RF + .10, z + .012)], .0045, mat, 7, .04))

def sidestand(b, x=1.02, y=.24): b.full.add(tube([(x, y, -.13), (x + .20, y - .03, -.15), (x + .27, y - .035, -.155)], [.011, .009, .009], 'black', 8, .1)); b.full.add(box((x + .285, y - .036, -.158), (.05, .012, .035), 'black', .004))

def rearset(b, x, y, z=.150, plate_mat='frame', up=.16, back=.02, guard='dark', levers=True):
    """footrest, its hanger with heel guard, brake and gear pedals"""
    b.half.add(plate(rounded([(x - .06, y + up), (x + .03, y + up * .95), (x + .075, y + .055), (x + .055, y - .02), (x + .01, y - .035), (x - .025, y - .01), (x - .035, y + .06)], .012), z - .018, z - .006, guard, .003, holes=[rounded([(x - .02, y + up * .75), (x + .015, y + up * .72), (x + .035, y + .06), (x - .005, y + .05)], .008)])); b.half.add(tube([(x, y, z - .012), (x, y, z + .085)], [.012, .0095], 'metal', 10, .04)); b.half.add(tube([(x, y, z + .01), (x, y, z + .083)], .0125, 'rubber', 10, .04))
    if levers: b.half.add(tube([(x + .01, y - .02, z + .002), (x - .07, y - .025, z + .008), (x - .145, y + .0, z + .02)], [.007, .006, .006], 'metal', 8, .04)); b.half.add(tube([(x - .145, y, z + .012), (x - .145, y, z + .050)], .0075, 'black', 8, .04))
    b.foot = (x + .02, y + .012, z + .045)

def clocks(b, x, y, tilt=-38, w=.085, h=.05): b.full.add(box((x, y, 0), (.022, h * 2, w * 2), 'black', .006).rot('z', tilt, (x, y, 0))); b.full.add(box((x + .013, y, 0), (.004, h * 1.6, w * 1.8), 'dash', .001).rot('z', tilt, (x, y, 0)))

def mirror(b, base, head, w=.165, h=.075, l=.05, mat='gloss', stalk=.009, sq=0, lean=6):
    """fairing mirror: stalk from base to the back of the shell"""
    B, H = A(base, float), A(head, float); m = (B + H) / 2 + A([.004, .012, 0]); b.half.add(loft([[(p[0] + a * k, p[1] + c * k, p[2]) for a, c in ((-.026, -.004), (.0, -.009), (.026, -.004), (.022, .006), (0, .010), (-.022, .006))] for p, k in ((B, 1.25), (B * .85 + m * .15, .95), (m, .75), (H - A([0, .008, w * .30]), .70))], mat, (1, 1), .03)); b.half.add(mirror_shell(*H, l, h, w, mat, lean=lean))

def cap(b, x, y, tilt=-8, r=.034): b.full.add(lathe([(.001, .012), (r * .82, .012), (r * .95, .004), (r, .0), (r * 1.05, -.006)], 28, 'black', 'y').rot('z', tilt).move((x, y, 0))); b.full.add(lathe([(r * .80, .0125), (r * .94, .0045)], 28, 'metal', 'y').rot('z', tilt).move((x, y, 0)))

class SB(Bike):
    """superbike: Bike, with a switch to leave the rider out while working (NR=1)"""
    def rider(s, *a, **k):
        if not os.environ.get('NR'): return Bike.rider(s, *a, **k)
        s.meta['eye'] = [a[2][0] - .10, a[2][1] + .005, 0.]
    def save(s, path, rays=40):
        r = Bike.save(s, path, rays if not os.environ.get('NR') else 12); return r

def tank(S, crease=None, step=.018, mat='paint', fair=1.0):
    """tank from sections [(x, y top, (y, z) shoulder, (y, z) widest, (y, z) knee, (y, z) foot)]; the top is domed"""
    R = [[] for _ in range(7)]
    for x, yt, sh, wd, kn, ft in S:
        dx = 0; pts = [(yt, 0), (yt - (yt - sh[0]) * .13, sh[1] * .42), (yt - (yt - sh[0]) * .45, sh[1] * .76), sh, wd, kn, ft]
        for r, (y, z) in zip(R, pts): r.append((x, y, z))
    return sheet(R, 'ring', crease or {3: .35}, step, mat, fair)

def pad(S, mat='seat', step=.022, crease=None):
    """seat cushion from sections (x, y top, half width, y low)"""
    R = [[(x, y, 0) for x, y, w, lo in S], [(x, y - .002, w * .45) for x, y, w, lo in S], [(x, y - .010, w * .84) for x, y, w, lo in S], [(x, y - .032, w) for x, y, w, lo in S], [(x, lo, w * .96) for x, y, w, lo in S]]
    return sheet(R, 'ring', crease or {}, step, mat)

def tail(S, crease=None, step=.030, mat='paint', blunt=True, cols=()):
    """tail unit from sections (x, y top, half width up there, y and half width of the shoulder, y and half width of the lower edge, y underneath); the end is closed with a flat face for the lamp"""
    R = [[] for _ in range(7)]
    for q in S:
        x, yt, wt, ys, ws, yl, wl, yb = q[:8]; e = q[8] if len(q) > 8 else 0      # e: how far the lower edge lies ahead of the top
        for r, (y, z, f) in zip(R, [(yt, 0, 0), (yt - .001, wt * .55, 0), (yt - .008, wt, .1), (ys, ws, .4), (yl, wl, .9), (yb, wl * .55, 1), (yb, 0, 1)]): r.append((x - e * f, y, z))
    cc = list(cols)
    if blunt:
        c = A([r[-1] for r in R]); m = c.mean(0); m[2] = 0; n = len(S)
        for r in R: r.append(tuple(m + (A(r[-1]) - m) * .02 + A([.003, 0, 0])))
        cc.append(n - 1)
    return sheet(R, 'ring', crease or {2: .5, 4: .6}, step, mat, cols=cc)

def shock2(b, a, c, r=.030, mat='spring', turns=6):
    a, c = A(a, float), A(c, float); L = np.linalg.norm(c - a); u = (c - a) / L; t = np.linspace(0, 1, turns * 10 + 1); M = tube([(0, 0, 0), (L * .45, 0, 0)], r * .66, 'black', 12, .2); M.add(tube([(L * .4, 0, 0), (L, 0, 0)], r * .5, 'metal', 10, .3)); M.add(tube(np.c_[L * (.14 + .72 * t), np.cos(t * turns * 2 * np.pi) * r * .92, np.sin(t * turns * 2 * np.pi) * r * .92], r * .19, mat, 5, .018)); b.full.add(M.rot('z', np.degrees(np.arctan2(u[1], u[0]))).move((*a, 0)))

def brakes(b, R=.16, col='caliper', ang=150, L=.125):
    """front callipers where they belong, behind the fork legs"""
    for s in (1, -1):
        b.full.add(caliper(b.fa, b.RF, 0, R, ang, col, L, .070, .052).move((0, 0, s * (b.dz + .010) + .014))); a = np.radians(180 - ang)
        for da in (-.30, .30): b.full.add(tube([(b.fa + np.cos(a + da) * (R - .012), b.RF + np.sin(a + da) * (R - .012), s * (b.dz + .046)), (b.fa + np.cos(a + da) * (R - .012), b.RF + np.sin(a + da) * (R - .012), s * (b.dz + .030))], .013, col, 10, .1))
        b.full.add(ribbon([(b.fa + np.cos(a) * (R - .02), b.RF + np.sin(a) * (R - .02), s * (b.dz + .040), .085), (b.fa + .028, b.RF + .085, s * (b.dz + .040), .10)], .05, .012, 'black'))

def side(b, P, D, fn=None, mat='paint', step=.03, r=.006, lip=.012, inner='black', smoothed=False, holes=(), t=.005, full=False, cr=()):
    """one fairing panel over the outline P; fn(M) adds its creases and colours before the edges are rolled"""
    M = skin(P, D, mat, step, r, smoothed, holes, cr)
    if fn: fn(M)
    M = thick(M, t, lip, inner, back=unlid(skin(P, D, inner, max(.06, step * 2), 0, smoothed, holes, cr), M)); (b.full if full else b.half).add(M); return M

def nose(b, N, outline, fn=None, crease=None, step=.028, lip=.010, mat='paint', cols=(), t=.005):
    """front cowl from rings N[chin .. screen foot][middle .. side], trimmed to a side-view outline; fn(M) cuts lamps and slots"""
    M = keep(sheet(N, 'col', crease, step, mat, cols=cols), 'side', outline)
    if fn: fn(M)
    b.full.add(thick(M, t, lip, back=unlid(keep(sheet(N, 'col', crease, .075, 'black', cols=cols), 'side', outline), M))); return M

def screen(b, S, step=.028, mat='screen', edge=True):
    k = min(len(r) for r in S); S = [r[:k] for r in S]; M = sheet(S, 'col', None, step, mat); b.full.add(M); E = [tuple(p) for p in S[-1]]; E = [(x, y, -z) for x, y, z in E[:0:-1]] + E
    if edge: b.full.add(tube(E, .0016, 'gloss', 5, .035))
    return M

def forks(b, top, z=.106, mat='gold', d=.054, gold=.40, low='black', stan='chrome', cal='caliper', usd=True, R=None, axl=.0):
    """upside-down fork with cast feet, clamps and callipers behind the legs. gold = where the outer tube begins, as a share of the length"""
    a = A([b.fa, b.RF]); t = A(top, float); u = (t - a) / np.linalg.norm(t - a); L = np.linalg.norm(t - a); f = A([-u[1], u[0]]); f = f if f[0] < 0 else -f; b.ax_u, b.ax_top, b.fz = u, t, z; p = lambda k, o=0: (*(a + u * k + f * o), z); h = b.half
    if usd: h.add(tube([p(.05), p(L * gold)], d * .40, stan, 14, .4, (0, 0))); h.add(tube([p(L * gold - .006), p(L * gold + .004), p(L * gold + .012), p(L)], [d * .50, d * .56, d * .53, d * .53], mat, 18, .4))
    else: h.add(tube([p(L * .40), p(L)], d * .37, stan, 14, .4, (0, 0))); h.add(tube([p(.0), p(L * .28), p(L * .43), p(L * .44)], [d * .46, d * .54, d * .54, d * .46], mat, 18, .3)); h.add(tube([p(L * .43), p(L * .45)], d * .47, 'rubber', 16, .1))
    if usd: h.add(loft([[tuple(A([*(a + u * k + f * q), z]) + A([0, 0, s])) for q, s in ((-wd, -tk), (wd, -tk), (wd, tk), (-wd, tk))] for k, wd, tk in ((-.032, .016, .014), (-.02, .030, .018), (.02, .030, .018), (.06, .024, .022), (.15, .023, .022), (.165, .020, .020))], low, (1, 1), .04))
    b.full.add(tube([(a[0], a[1], -z - .024), (a[0], a[1], z + .024)], .013, 'metal', 14, .3)); h.add(lathe([(.001, .006), (.017, .006), (.017, -.003)], 6, 'dark').move((a[0], a[1], z + .024)))
    for k in (L * .72, L - .025): c = a + u * k - f * .016; q = plate(rounded([(-.032, -z - .036), (.028, -z - .036), (.042, -.05), (.042, .05), (.028, z + .036), (-.032, z + .036)], .014), -.013, .013, 'black', .003); q.rot('x', 90).rot('z', np.degrees(np.arctan2(-u[0], u[1])) if 0 else -np.degrees(np.arctan2(u[0], u[1]))); b.full.add(q.move((c[0], c[1], 0)))
    if cal: brakes(b, R or b.discF, cal)

def lr(M, fn):
    """do the same work on the right and on the left of a full-width part"""
    for _ in (0, 1):
        fn(M); M.V[:, 2] *= -1; M.F = M.F[:, ::-1]
        for r in getattr(M, 'rec', []): r[4] *= -1
    return M

def unlid(B, M, grow=.004):
    """open the back sheet B of a skin where M has recesses, so that it does not stand in front of their floors"""
    for sg in (1, -1):
        for view, P, lim, where, s in getattr(M, 'rec', []):
            if s != sg: continue
            q = Polygon(P).buffer(grow).simplify(.002); ax, d = VIEW[view]; n = fnorm(B.V, B.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; o = n @ A(d) > min(lim, 0) - .1
            if where is not None: o &= where(B.V[B.F].mean(1))
            if q.geom_type != 'Polygon' or not o.any(): continue
            i = cutx(B, view, A(q.exterior.coords)[:-1], o); B.F = B.F[~i]; B.M = B.M[~i]
        B.V[:, 2] *= -1; B.F = B.F[:, ::-1]
    return B

def mirror2(b, base, head, w=.17, h=.085, mat='black', d=.05, tip=.6, back=.012, arm=.7, foot=1.0, winkr=False):
    """fairing mirror in one flowing piece: foot on the cowl, arm, teardrop shell, glass at the back. head = middle of the shell, w across, h high"""
    B, H = A(base, float), A(head, float); i = H - A([0, .10 * h, w * .5]); o = H + A([back, .06 * h, w * .5]); S = []; n = 20; a = np.arange(n) / n * 2 * np.pi; ca, sa = np.sign(np.cos(a)) * abs(np.cos(a)) ** .8, np.sign(np.sin(a)) * abs(np.sin(a)) ** .8
    m = B * .5 + i * .5 + A([.004, .012, 0]); K = [(B - A([0, .012, .012]), .036 * foot, .013), (B * .8 + m * .2, .026 * foot, .012), (m, .018, .010 * arm / .7), (i, .020, .013), (i * .86 + o * .14, d * .72, h * .30), (i * .66 + o * .34, d * .95, h * .46), (i * .38 + o * .62, d, h * .50), (i * .14 + o * .86, d * .92, h * .46 * (tip + .4)), (o, d * .70, h * .44 * tip), (o + A([.004, 0, .010]), d * .3, h * .22 * tip)]
    for k, (c, dx, dy) in enumerate(K):
        x = ca * dx; cut = c[0] + (.55 * dx if k > 3 else 1); X = np.minimum(c[0] + x, cut); S.append(np.c_[X, c[1] + sa * dy, np.full(n, c[2])])
    M = loft(S, mat, (0, 1), .02); st(M, 'rear', [(z, y) for z, y in [(i[2] + w * .12, H[1] - h * .24), (H[2], H[1] - h * .42), (o[2] - w * .10, H[1] - h * .36 * tip), (o[2] - w * .05, H[1] + h * .06), (o[2] - w * .12, H[1] + h * .42 * tip), (H[2], H[1] + h * .42), (i[2] + w * .14, H[1] + h * .26)]], 'mirror', .003, r=.006, wall='black', lim=.3); b.half.add(M)
    if winkr: b.half.add(tube([i * .5 + o * .5 - A([d * .98, .004, 0]), i * .1 + o * .9 - A([d * .86, .004, 0])], .006, 'amber', 8, .05))

ARMS = {'gull': ([(-.03, .030), (.10, .078), (.30, .085), (.52, .045), (.74, .030), (.94, .036), (1.05, .034)], [(1.07, -.030), (.92, -.042), (.66, -.050), (.40, -.055), (.16, -.058), (-.03, -.045)], [[(.20, .045), (.33, .048), (.52, .010), (.62, -.018), (.42, -.022), (.22, -.018)]]),
        'up': ([(-.03, .030), (.06, .105), (.14, .125), (.30, .118), (.52, .068), (.74, .034), (.94, .036), (1.05, .034)], [(1.07, -.030), (.92, -.040), (.66, -.042), (.40, -.046), (.16, -.052), (-.03, -.045)], [[(.13, .080), (.28, .082), (.50, .036), (.60, .004), (.40, .004), (.18, .010)]]),
        'down': ([(-.03, .032), (.10, .042), (.40, .040), (.70, .036), (.94, .036), (1.05, .034)], [(1.07, -.032), (.92, -.044), (.74, -.055), (.55, -.098), (.36, -.128), (.20, -.125), (.08, -.070), (-.03, -.040)], [[(.20, -.030), (.34, -.028), (.62, -.028), (.50, -.062), (.35, -.092), (.24, -.088)]]),
        'box': ([(-.03, .034), (.2, .040), (.6, .034), (.94, .034), (1.05, .032)], [(1.07, -.028), (.92, -.034), (.6, -.034), (.2, -.040), (-.03, -.040)], [])}

def chassis(b, piv=None, head=None, arm='gull', fmat='frame', amat='frame', frame=None, D=None, crank=None, n=4, tilt=28, h=.36, wide=.168, bore=.076, col=None, under=None, shock=True, chain=True, rads=((.590, .665), (.690, .30), .150), pipe='titan', armz=(.092, .124), beam=1.0, fz=0, engine='i'):
    """frame, swingarm, engine, headers, radiator, chain: the parts behind the fairing. Returns the collector point"""
    px, py = piv or (b.ra - .585, .455); hx, hy = head or (b.ax_top[0] + .01, b.ax_top[1] - .06); ax = A([b.ra, b.RR]); p = A([px, py]); u = (ax - p) / np.linalg.norm(ax - p); L = np.linalg.norm(ax - p); nn = A([-u[1], u[0]]); nn = nn if nn[1] > 0 else -nn; tr = lambda Q: [tuple(p + u * t * L + nn * o) for t, o in Q]; top, bot, holes = ARMS[arm] if isinstance(arm, str) else arm
    frame = frame or [(hx, hy + .035), (hx + .07, hy + .050), (hx + .27, hy - .020), (px - .10, py + .295), (px, py + .19), (px + .085, py + .08), (px + .085, py - .055), (px + .02, py - .09), (px - .04, py - .035), (px - .055, py + .065), (px - .15, py + .175), (hx + .21, hy - .115), (hx + .03, hy - .065)]
    D = D or Depth([(hx, hy, .110 + fz), (hx + .15, hy, .138 + fz), (hx + .30, hy - .08, .150 + fz), (px - .08, py + .21, .142 + fz), (px + .01, py + .05, .130 + fz), (px + .03, py - .05, .125 + fz), (hx + .25, hy - .16, .156 + fz), (px - .13, py + .10, .148 + fz)]); frame2(b, frame, D, fmat)
    arm2(b, tr(top + bot), *armz, amat, [tr(q) for q in holes], spread=.02); b.full.add(box((px + .10, py + .005, 0), (.10, .08, .19), amat, .012)); cx, cy = crank or (px - .25, py - .025)
    if chain: b.chain((cx + .19, py + .03))
    if shock: shock2(b, (px + .04, py + .285), (px + .08, py - .005))
    if engine == 'v': pt = b.vtwin(cx, cy, (-52, 13), .078, .34, 'case', 'case', 'gloss', False, .115, .165, .0, False); q = [(pt[0][0], pt[0][1], z) for z in (-.06, .06)]
    else: q = b.inline(cx, cy, n, bore, tilt, h, wide=wide)
    c = col or (cx + .10, .185, .02); headers(b, q, c, .019, pipe)
    if rads: rad(b, *rads)
    U = under or [(px - .04, .165, .80, .075), (px + .08, .21, .80, .085), (px + .24, .30, .80, .085), (px + .44, .365, .865, .075), (px + .62, .42, .90, .050)]
    b.full.add(body([(x, .45 + lo if False else lo + .45, hi, w, 3.2) for x, lo, hi, w in U], 'black', 20, .05)); return c

def prune2(M, rays=90):
    """drop faces nobody can see, but keep the neighbours of every visible one, so that no edge gets ragged"""
    import trimesh
    s = ~np.isin(M.M.astype(str), ['glass', 'screen']); T = trimesh.Trimesh(M.V, M.F[s], process=False); c = M.V[M.F].mean(1); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = np.isin(M.M.astype(str), ['gap', 'exh', 'lens', 'reflector', 'clear', 'glass', 'screen']); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; r = np.sqrt(1 - y * y)
    for d in np.c_[r * np.cos(ph), y, r * np.sin(ph)]:
        q = ~see & (n @ d > .02)
        if q.any(): h = T.ray.intersects_any(c[q] + n[q] * .002, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    _, inv = np.unique(np.round(M.V / 2e-4).astype(np.int64), axis=0, return_inverse=True); W = inv.ravel()[M.F]; v = np.zeros(inv.max() + 1, bool); v[W[see].ravel()] = True; see |= v[W].any(1); M.F = M.F[see]; M.M = M.M[see]; return M
bikelib.prune = prune2

FEND = [(18,.45,.004),(32,.78,.03),(50,.98,.085),(68,1,.135),(86,1,.120),(102,1,.045),(118,.94,.020),(132,.72,.008),(141,.40,.0)]
def setup(b, W, WR=None, top=(.580, .925), fork='gold', disc=.16, rdisc=.11, twin=True, cal='caliper', hand=(.335, .605, .905, .13, .045), fend=FEND, fendw=.073, fendm='paint', hug='black', hugp=None, dash=(.615, 1.0, -38), usd=True, d=.054, low='black', foot=None, gold=.40, z=.106, inner=True, rs=1, **k):
    """wheels, brakes, fork, bars, front and rear mudguards, instruments, footrests, side stand"""
    b.wheels({'mat': 'rim', 'lip': .012, 'tip': .02, 'hub': .045, 'w': .026, **W}, {'mat': 'rim', 'lip': .012, 'tip': .02, 'hub': .055, 'w': .028, **(WR or W)}, disc, rdisc, twin=twin, dz=.068, cal=None, **k)
    forks(b, top, z, fork, d, gold, low, 'chrome', cal if twin else None, usd)
    if not twin: brakes1(b, disc, cal)
    b.full.add(caliper(b.ra, b.RR, .07 * rs, rdisc, 200, 'black', .08, .05, .035)); b.bars('clip', hand[0], x=hand[1], y=hand[2], back=hand[3], tilt=hand[4]); hoses(b)
    if fend: b.full.add(fender(b, fend, fendw, .014, fendm, step=.028))
    if hug: b.full.add(fender(b, hugp or [(60,.75,.0),(80,.95,.02),(105,1,.05),(130,1,.03),(150,.9,.0)], b.tyR and tyre_r(b.tyR)[0] / 2 + .010, .022, hug, True, step=.03))
    if dash: clocks(b, *dash); inner and b.full.add(box((dash[0] - .085, dash[1] - .07, 0), (.14, .05, .18), 'black', .01).rot('z', 20, (dash[0] - .085, dash[1] - .07, 0)))
    rearset(b, *(foot or (b.ra - .532, .40, .145))); sidestand(b)

def brakes1(b, R, col, ang=150):
    b.full.add(caliper(b.fa, b.RF, 0, R, ang, col, .12, .070, .052).move((0, 0, b.dz + .024))); a = np.radians(180 - ang); b.full.add(ribbon([(b.fa + np.cos(a) * (R - .02), b.RF + np.sin(a) * (R - .02), b.dz + .040, .085), (b.fa + .028, b.RF + .085, b.dz + .040, .10)], .05, .012, 'black'))

def stripes(M, P, mats, view='side', d=(0, -.012), **k):
    """parallel bands of colour: the same shape repeated, moved by d each time"""
    for i, m in enumerate(mats): st(M, view, [(x + d[0] * i, y + d[1] * i) for x, y in P], m, **k)

PAINTS = ['paint', 'paint2', 'paint3', 'paint4', 'gloss']
def pt(M, P, mat, up=None, **k):
    """colour on the right half of a full-width part, right up to the middle line (use inside lr); up = only faces above/below"""
    return st(M, 'side', P, mat, lim=-2, where=lambda p: p[:, 2] > 0, only=PAINTS, **k)

def headers(b, ports, to, r=.019, mat='titan', sweep=.10):
    """header pipes, as light as they can be: mostly hidden behind the fairing"""
    to = A(to, float); n = len(ports)
    for i, p in enumerate(ports): p = A(p, float); k = i - (n - 1) / 2; b.full.add(tube([p + (.02, .01, 0), p + (-sweep * .45, -.03, 0), [p[0] - sweep * .8, p[1] - (p[1] - to[1]) * .55, p[2]], [to[0] - .14, to[1] + .01, p[2] * .5 + to[2] * .5], to + (0, 0, k * r * .9)], r, mat, 10, .055, (0, 0)))
    b.full.add(tube([to + (-.03, 0, 0), to + (.03, 0, 0)], r * 1.9, mat, 12, .05))

_wheel = carlib.wheel
bikelib.wheel = lambda size, W, disc=.17, moto=False, seg=48, side=1: _wheel(size, W, disc, moto, seg, side)

def disk(z, y, r, n=14, ky=1): return [(z + np.cos(a) * r, y + np.sin(a) * r * ky) for a in np.linspace(0, 2 * np.pi, n + 1)[:-1]]

def projector(b, M, z, y, r=.024, depth=.012, view='front', ring='gloss', where=None, off=0):
    """small LED projector lamp: a black ring, a clear lens in it, lit in the middle"""
    w = where or (lambda p: p[:, 0] < .60)
    for s in ((1, -1) if z else (1,)):
        c = on(M, view, (z * s, y)); st(M, view, disk(z * s, y, r), 'lens', depth, wall=ring, lim=-.3, where=w); b.full.add(ball(c + A([depth * .55 + off, 0, 0]), (.010, r * .74, r * .74), 'clear', 14)); b.full.add(ball(c + A([depth * .55 - .006 + off, 0, 0]), (.006, r * .36, r * .36), 'bulb', 10))

def mz(P, s): return [(z * s, y) for z, y in P]

BELLY = [(.75,.185,.10,.012),(.90,.160,.11,.012),(1.12,.175,.10,.012),(1.20,.23,.09,.012)]

def trim(b, M, P, w=.012, mat='chrome', lift=.0015, **k):
    """a strip along a traced side-view line, on both sides"""
    b.half.add(line(M, 'side', P, w, mat, lift, **k))

LOWR = lambda: [[(.50,.10,0),(.51,.10,.03),(.53,.10,.06),(.56,.12,.09),(.60,.15,.115),(.74,.155,.130),(.92,.150,.125),(1.32,.165,.09)],
                [(.45,.30,0),(.46,.30,.05),(.48,.30,.10),(.52,.30,.145),(.58,.30,.178),(.70,.29,.195),(.90,.27,.198),(1.32,.27,.140)],
                [(.38,.54,0),(.39,.54,.05),(.41,.54,.106),(.46,.54,.160),(.55,.53,.202),(.69,.50,.225),(.89,.47,.238),(1.30,.43,.180)]]
def eyes(b, C, P, f, dark='gloss', depth=.010, proj=(), drl=(), refl=None):
    """a pair of lamps: P = outline of the right one in the front view; proj = [(z, y, r)]; drl = lit strips"""
    for s in (1, -1):
        st(C, 'front', mz(P, s), dark, depth, r=.003, wall='gloss', lim=-.2, where=f)
        if refl: st(C, 'front', mz(refl, s), 'clear', .003, r=.002, wall='lens', lim=-.3, where=f)
        for q in drl: st(C, 'front', mz(q, s), 'led', lim=-.4, where=f)
        for z, y, r in proj: c = on(C, 'front', (z * s, y)); b.full.add(ball(c, (.010, r, r), 'clear', 14)); b.full.add(ball(c + A([-.007, 0, 0]), (.006, r * .5, r * .5), 'bulb', 10))

def brow(C, P, h=.010, up=.045, down=.012, xm=.56):
    """a sharp edge drawn on the nose in the front view, on both sides: brow above the lamps, cheek line below them"""
    for s in (1, -1): crest(C, 'front', mz(P, s), h, up, down, lim=-.3, where=lambda p: (p[:, 0] < xm) & (p[:, 2] * s > -.004))
