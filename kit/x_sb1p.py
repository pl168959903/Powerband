# Parts for batch sb1, copied on the second round from kit/x_sb2.py so that both batches can change theirs freely.
import bikelib
from bikelib import *
import x_sb1
from x_sb1 import thick as _thick1, prune2, rounded, plate

def resamp(P, n):
    P = A(P, float); d = np.linalg.norm(np.diff(P, axis=0), axis=1); t = np.concatenate([[0], np.cumsum(np.maximum(d, 1e-6) ** .8)]); f = spline(t, P); u = np.linspace(0, t[-1], 400); Q = f(u); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); return f(np.interp(np.linspace(0, s[-1], n), s, u))


def rimof(F):
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(E, 1); _, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); return E[cn[inv.ravel()] == 1]


def thick(M, t=.004, inner='black', edge=None):
    """give a surface a back and an edge"""
    if not len(M.F): return M
    bk = getattr(M, 'back', None)
    if bk is not None:
        V, F = M.V, M.F; N = vnorm(V, F); z = np.abs(V[:, 2]) < 2e-4; N[z, 2] = 0; r = rimof(F); r = r[~(z[r[:, 0]] & z[r[:, 1]])]; ids, inv = np.unique(r, return_inverse=True); q = inv.reshape(-1, 2); n = len(ids); a, b = q[:, 0], q[:, 1]; ed = {}; [ed.setdefault(int(v), m) for f, m in zip(F, M.M) for v in f] if edge is None else None; wm = np.array([edge or ed[int(v)] for v in r[:, 0]], dtype=object); V2 = np.vstack([V[ids], V[ids] - N[ids] * t])
        o = Mesh_(np.vstack([V, V2]), [(F, M.M), (np.vstack([np.stack([a, a + n, b], 1), np.stack([b, a + n, b + n], 1)]) + len(V), np.concatenate([wm, wm]))]); k = bk.copy(); kn = vnorm(k.V, k.F); kn[np.abs(k.V[:, 2]) < 2e-4, 2] = 0; k.V = k.V - kn * (t + .005)
        from scipy.spatial import cKDTree
        T = cKDTree(k.V); vv = V[np.unique(F)]; dd, ii = T.query(vv); deep = ((vv - k.V[ii]) * kn[ii]).sum(1) < -.0015; deep &= dd < .06
        if deep.any(): bad = cKDTree(vv[deep]).query(k.V)[0] < .030; k.F = k.F[~bad[k.F].any(1)]
        k.M = np.array([inner] * len(k.F), dtype=object)
        if not len(k.F): return o
        k.F = k.F[:, ::-1]; k.M[:] = inner; return o.add(k)
    V, F = M.V, M.F; N = vnorm(V, F); z = np.abs(V[:, 2]) < 2e-4; N[z, 2] = 0; r = rimof(F); r = r[~(z[r[:, 0]] & z[r[:, 1]])]; n = len(V); a, b = r[:, 0], r[:, 1]; W = np.vstack([np.stack([a, a + n, b], 1), np.stack([b, a + n, b + n], 1)])
    ed = {}; [ed.setdefault(int(v), m) for f, m in zip(F, M.M) for v in f] if edge is None else None; wm = np.array([edge or ed[int(v)] for v in a], dtype=object); return Mesh_(np.vstack([V, V - N * t]), [(F, M.M), (F[:, ::-1] + n, np.array([inner] * len(F), dtype=object)), (W, np.concatenate([wm, wm]))])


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


def fair(P, Z, mat='paint', t=.004, step=.024, r=.004, roll=(.016, .009), crease=(), reg=(), cut=(), sink=(), inner='black', smoothed=False, solid=True, thr=2e-5, relax=0):
    """fairing panel traced in the side view. Z: depth points (x, y, z). roll: the edge turns in by [1] over the last [0]. crease: (line, height, up, down). reg: (outline, material). sink: (outline, depth, material)"""
    from scipy.spatial import Delaunay
    P = curve(P, .015, closed=True) if smoothed else rounded(P, r); cut = [rounded(h, r) for h in cut]; Z = A(Z, float); f = RBFInterpolator(Z[:, :2], Z[:, 2], kernel='thin_plate_spline', degree=1 if len(Z) > 3 else -1, smoothing=thr); g = Polygon(P, [list(h) for h in cut]); g = g if g.is_valid else g.buffer(0); g = max(g.geoms, key=lambda q: q.area) if g.geom_type != 'Polygon' else g
    es = step * .62; ring = [ringpts(A(c.coords)[:-1], es) for c in (g.exterior, *g.interiors)]; w = roll[0] if roll else step * .5; pts = [*ring]
    for k in ((.35, 1.0, 1.75) if roll and step < .04 else (.35, 1.0) if roll else (1.0,)):
        q = g.buffer(-w * k, join_style=2)
        for h in (q.geoms if hasattr(q, 'geoms') else [q]):
            if not h.is_empty: pts += [ringpts(A(c.coords)[:-1], es * (1 if k < 1 else 1.3 if k < 1.5 else 1.5)) for c in (h.exterior, *h.interiors)]
    L = [curve(c[0], step * .7) for c in crease]; inside = lambda p, m: np.min([psd(p, P)] + [-psd(p, h) for h in cut], 0) > m; L = [l[inside(l, w * .4)] for l in L]
    lo, hi = P.min(0), P.max(0); q = np.array([(x + (i % 2) * step / 2, y) for i, y in enumerate(np.arange(lo[1], hi[1], step * .87)) for x in np.arange(lo[0], hi[0], step)]); q = q[inside(q, w * (1.75 if roll and step < .04 else 1) + step * .45)]; dn = lambda q, pp, m: np.min(np.linalg.norm(q[:, None] - pp[None], axis=2), 1) > m if len(pp) and len(q) else np.ones(len(q), bool)
    for l in L: q = q[dn(q, l, step * .55)]; pts = [pts[i] if i < len(ring) else pts[i][dn(pts[i], l, es * .45)] for i in range(len(pts))]
    Q = np.vstack([*pts, *L, q]) + 0.; T = Delaunay(Q).simplices; c = Q[T].mean(1); e = np.max([np.linalg.norm(Q[T[:, i]] - Q[T[:, i - 1]], axis=1) for i in range(3)], 0); ar = np.abs(np.cross(np.c_[Q[T[:, 1]] - Q[T[:, 0]], np.zeros(len(T))], np.c_[Q[T[:, 2]] - Q[T[:, 0]], np.zeros(len(T))])[:, 2]); T = T[inside(c, 1e-5) & (ar > e * e * 1e-4)]; z = f(Q); d = np.min([psd(Q, P)] + [-psd(Q, h) for h in cut], 0)
    for l, cr in zip([curve(c[0], .02) for c in crease], crease):
        h, up, dw = cr[1], cr[2] if len(cr) > 2 else .03, cr[3] if len(cr) > 3 else .06; D, sg, en = near(Q, l); e_ = np.clip(np.minimum(en, 1 - en) * 4, 0, 1); z = z + h * np.clip(1 - D / (np.where(sg >= 0, up, dw) * 1.25), 0, 1) ** 1.9 * e_ * e_ * (3 - 2 * e_)
    if roll: z = z - roll[1] * np.clip(1 - d / w, 0, 1) ** 2
    if relax:
        ed = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); free = np.arange(len(Q)) >= sum(map(len, ring)); cnt = np.maximum(1, np.bincount(ed.ravel(), minlength=len(Q)))
        for l in L:
            if len(l): free &= np.min(np.linalg.norm(Q[:, None] - l[None], axis=2), 1) > 1e-5
        for _ in range(relax): z = np.where(free, z * .4 + .6 * (np.bincount(ed[:, 0], z[ed[:, 1]], len(Q)) + np.bincount(ed[:, 1], z[ed[:, 0]], len(Q))) / cnt, z)
    M = Mesh(np.c_[Q, z], T, mat); n = fnorm(M.V, M.F)[:, 2]; M.F[n < 0] = M.F[n < 0][:, ::-1]
    for o, m in reg:
        if isinstance(o, dict):
            c = o['c']; g = lambda: (lambda D, sg, en: (D * np.where(sg >= 0, 1, -1), en))(*near(M.V[:, :2], c)); on = split(M, g()[0] - o['a'], np.ones(len(M.F), bool)); on = split(M, o['b'] - g()[0], on); on = split(M, np.minimum(g()[1] - .004, .996 - g()[1]), on); M.M[on] = m; continue
        ins = split(M, psd(M.V[:, :2], rounded(o, .002)), np.ones(len(M.F), bool)); M.M[ins] = m
    for o, dp, m in sink: stamp(M, 'side', o, m, dp, r=r, wall=m)
    if not solid: return M
    if step < .04: M.back = fair(P, Z, mat, t, max(.055, step * 2.2), 0, roll and (roll[0] * 1.3, roll[1] * 1.3), (), (), cut, (), inner, False, False, thr, 0)
    return thick(M, t, inner)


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
    pv = g - d * .045 + A([-.038, -.002, 0]); H.add(tube([pv, pv + d * .06 + A([-.022, -.004, 0]), e + A([-.060, -.012, 0]) - d * .01], [.0075, .0068, .0055], lever, 8, .03)); b.gd = d; b.hand = [float(v) for v in (e - d * grip * .52)]
    if res: q = g - d * .075; b.full.add(tube([q + (-.035, .0, 0), q + (-.045, .030, 0)], .008, 'black', 8, .05)); b.full.add(lathe([(.0215, .034), (.0205, .030), (.0190, .003), (.0170, 0), (.001, 0)], 22, 'white', 'y').move(q + (-.046, .028, 0))); b.full.add(lathe([(.001, .049), (.0205, .049), (.0225, .047), (.0225, .035), (.0205, .033)], 22, 'black', 'y').move(q + (-.046, .028, 0)))
    if res == 2: q = g - d * .075; m = q * [1, 1, -1]; b.full.add(lathe([(.001, .036), (.016, .036), (.016, .030), (.015, .028), (.014, 0), (.001, 0)], 18, 'black', 'y').move(m + (-.044, .026, 0)))
    b.full.add(tube([g * [1, 1, 1] - d * .08 + (-.04, -.005, 0), (x - .05, y - .02, .06), (x - .02, y - .20, .0)], .0042, 'rubber', 6, .06)); fhose(b)
    b.full.add(tube([(g - d * .06) * [1, 1, -1] + (-.03, -.008, 0), (x - .06, y - .03, -.10), (x + .02, y - .16, -.09), (x + .14, y - .30, -.10)], .0045, 'rubber', 6, .06))


def fhose(b):
    u, f = b.ax_u, A([b.ax_u[1], -b.ax_u[0]]); a = A([b.fa, b.RF]); L = np.linalg.norm(b.ax_top - a); p = lambda k, o, z: (*(a + u * k + f * o), z); z = b.fz; b.half.add(tube([p(L * .84, .012, z * .62), p(L * .70, .030, z * .84), p(L * .55, .038, z * .97), p(L * .38, .046, z + .004), p(.155, .072, z - .008)], .0042, 'rubber', 6, .04))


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
    M = loft(R, mat, (1, 0), step); e0, (sd, up, e) = ring(-1); C = [ring(-1, 1.012, -.004)[0], ring(-1, 1.012, .012)[0], ring(-1, fl, .012 + capd)[0]]; M.add(loft(C, cap, (0, 0), .05, crease=(1,)))
    q9 = S[-1]; p9 = q9[5] if len(q9) > 5 else 2.4; ring2 = np.c_[np.sign(c) * abs(c) ** (2 / p9) * q9[3] * fl, np.sign(s) * abs(s) ** (2 / p9) * q9[4] * fl]; circ = lambda u, v, r: [(u + r * np.cos(k), v + r * np.sin(k)) for k in np.arange(22) / 22 * 2 * np.pi]
    E9 = plate(ring2, -.004, 0, cap, 0, holes=[circ(q[0], q[1], (q[2] if len(q) > 2 else d) / 2 - .0008) for q in outs]); V9 = E9.V.copy(); E9.V = P[-1] + e * (.012 + capd) + V9[:, :1] * sd + V9[:, 1:2] * up + (V9[:, 2:3] - skew * V9[:, 1:2]) * e; E9.F = E9.F[:, ::-1]; M.add(E9)
    for q in outs:
        u, v = q[:2]; dd = q[2] if len(q) > 2 else d; o = P[-1] + e * (.012 + capd - skew * v) + sd * u + up * v; t = lathe([(dd / 2, -.012), (dd / 2, .005), (dd / 2 - .002, .007), (dd / 2 - .004, .004), (dd / 2 - .004, -.045), (.0005, -.045)], 26, tip, 'x'); t.M[-26 * 4:] = 'exh'; t.rot('z', np.degrees(np.arctan2(e[1], np.hypot(e[0], e[2])))).rot('y', -np.degrees(np.arctan2(e[2], e[0]))).move(o); M.add(t)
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
        for s in (1, -1): b.full.add(tube([(x, y, s * q[2] * .8), (x + .006, y + .004, s * (iz - .02))], [.010, .0065], 'black', 8, .04)); M = ball((0, 0, 0), (size * .62, size * .60, size * 1.75), 'black', 14); M.M[M.V[M.F].mean(1)[:, 0] > size * .10] = ind; b.full.add(M.move((x + .008, y + .005, s * (iz + .012))))


def findic(b, c, size=.022, stalk=None, mat='amber'):
    """front indicator: slim pod on a short stalk. c = centre, stalk = foot"""
    c = A(c, float); M = ball((0, 0, 0), (size * 1.0, size * .60, size * 1.5), 'black', 14); M.M[M.V[M.F].mean(1)[:, 0] < -size * .10] = mat; b.half.add(M.move(c))
    if stalk is not None: b.half.add(tube([stalk, c - (0, 0, size)], [.011, .007], 'black', 8, .04))


def tft(b, c, w=.075, h=.050, tilt=-38, d=.028, shell_='black'):
    """instrument pod facing the rider: c = centre; w, h half sizes; tilt = lean back from upright (minus = top forwards)"""
    M = plate(rounded([(-w, -h), (w, -h), (w * 1.05, h * .6), (w * .85, h), (-w * .85, h), (-w * 1.05, h * .6)], .012), -d, 0, shell_, .004); M.add(plate(rounded([(-w * .84, -h * .76), (w * .84, -h * .76), (w * .84, h * .76), (-w * .84, h * .76)], .004), 0, .0012, 'tint')); M.add(box((0, h * .15, .0018), (w * 1.1, h * .16, .0012), 'dash', .0002)); M.add(box((-w * .30, -h * .32, .0018), (w * .7, h * .34, .0012), 'dash', .0002)); M.add(box((w * .52, -h * .30, .0018), (w * .34, h * .22, .0012), 'dash', .0002)); b.full.add(M.rot('y', 90).rot('z', -tilt).move(c))


def hose(b, P, r=.012, mat='rubber', half=False): (b.half if half else b.full).add(tube(P, r, mat, 10, .025))

def bolt(b, P, r=.007, h=.004, mat='metal'): [b.half.add(lathe([(.0004, h), (r * .8, h), (r, h * .6), (r, -h)], 10, mat).move(p)) for p in P]

def spar(b, P, z, h, t=.034, mat='frame'): b.half.add(loft([[(x, y - k / 2, q - t), (x, y - k / 2 + .006, q), (x, y, q + .003), (x, y + k / 2 - .006, q - .002), (x, y + k / 2, q - t)] for (x, y), q, k in zip(P, z, h)], mat, (1, 1), .025))

def cutmat(M, mat, *fs):
    """give the faces where every f(points) > 0 another material, with clean edges"""
    on = np.ones(len(M.F), bool)
    for f in fs: on = split(M, f(M.V), on)
    M.M[on] = mat; return M


def ledcell(b, c, w, h, a=0, mat='reflector', lit='bulb', yaw=0, half=True, on=None, out=.0185):
    """small rectangular LED projector looking forwards: c = (x, y, z) centre of its rim, or (z, y) on the surface `on`; w and h full sizes, a = turn in the front view, yaw = turned outwards"""
    if on is not None: q = cast(on, 'front', A([c], float))[0][0]; c = (q[0] - out, q[1], q[2])
    P = rounded([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], min(w, h) * .3); n = len(P); f = lambda k, x: np.c_[np.full(n, x), P[:, 1] * k, P[:, 0] * k]; S = [f(1.10, .012), f(1.10, 0), f(1.0, 0), f(.62, .010), f(.42, .012)]; M = Mesh()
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


def taillamp(b, x, y, w=.066, h=.022, kind='vee', sweep=.030, slope=-.35, led=.0042, mat='red'):
    """tail lamp seen from behind: lens in a black housing, lit strips on it. (x, y) = middle of its rear face; w, h half sizes; slope = how far it leans"""
    P, L = LAMPS[kind]; P = [(u * w, v * h) for u, v in P]; X = lambda z, v: x - sweep * (np.abs(z) / w) ** 1.7 + slope * v; q = [(z, v, X(z, v)) for z in np.linspace(0, w * 1.15, 5) for v in (-h * 1.3, 0, h * 1.3)]; turn = lambda M, dx: Mesh(np.c_[M.V[:, 2] + dx, M.V[:, 1] + y, np.maximum(0, M.V[:, 0])], M.F[:, ::-1], mat)
    o = A(Polygon([*P, *[(-u, v) for u, v in P[::-1]]]).buffer(.0055, join_style=2).exterior.coords)[:-1]; o = Polygon(o).intersection(Polygon([(0, -1), (1, -1), (1, 1), (0, 1)])); o = A(o.exterior.coords)[:-1]
    for O, m, dx, t in ((o, 'black', -.004, .040), (P, mat, 0, .004)): M = fair(O, q, m, t, .016, .002, None, inner='black', solid=False); N = turn(M, dx); N.M[:] = m; N._fix(fnorm(N.V, N.F)[:, 0].sum() < 0); N = thick_x(N, t, m); b.half.add(N)
    for l in L: l = curve([(u * w, v * h) for u, v in l], .008); b.half.add(tube([(X(z, v) + .0015, v + y, z) for z, v in l], led, 'ledr', 6, .010))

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


LAMPS = {'vee': ([(0, .30), (.55, .72), (1, 1), (.90, .10), (.45, -.62), (0, -1)], [[(.04, -.52), (.42, -.18), (.86, .62)], [(.04, .00), (.42, .30), (.70, .62)]]),
         'ex': ([(0, .42), (.35, .45), (1, 1), (.92, 0), (1, -.95), (.38, -.60), (0, -.55)], [[(.05, .10), (.45, .15), (.88, .66)], [(.05, -.14), (.45, -.22), (.88, -.62)]]),
         'zed': ([(0, 1), (1, .92), (.95, .30), (.62, .05), (1, -.85), (.55, -1), (0, -.95)], [[(.05, .70), (.84, .66), (.46, .02), (.82, -.68), (.30, -.72)]]),
         'bar2': ([(0, .95), (.78, 1), (1, .55), (.90, -.75), (0, -1)], [[(.03, .48), (.76, .52), (.88, .30)], [(.03, -.42), (.80, -.36)]]),
         'bar': ([(0, .85), (.80, 1), (1, .40), (.86, -.70), (0, -1)], [[(.03, .0), (.72, .04), (.88, .24)]])}
def thick_x(M, t, m):
    r = rimof(M.F); V = M.V; k = ~((np.abs(V[r[:, 0], 2]) < 1e-4) & (np.abs(V[r[:, 1], 2]) < 1e-4)); r = r[k]; n = len(V); a, b_ = r[:, 0], r[:, 1]; W = Mesh(np.vstack([V, V - [t, 0, 0]]), np.vstack([np.stack([a, a + n, b_], 1), np.stack([b_, a + n, b_ + n], 1)]), m); return M.add(W)
