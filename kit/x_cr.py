# Shared parts for cruisers, classics and tourers (batch cr). Same axes as SPEC.md: x back, y up, z right.
from bikelib import *
from shapely.ops import unary_union

# ---------- shapes ----------
def rr(w, h, r, n=4, c=(0, 0)):
    """rounded rectangle, half sizes w, h"""
    r = min(r, w * .999, h * .999); P = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n + 1)): P.append((c[0] + sx * (w - r) + r * np.cos(a), c[1] + sy * (h - r) + r * np.sin(a)))
    return A(P)
def circ(r, n=24, c=(0, 0)): a = np.arange(n) / n * 2 * np.pi; return np.c_[c[0] + r * np.cos(a), c[1] + r * np.sin(a)]
def slab(P, y0, y1, mat='alu', bevel=0): """flat plate lying level, outline in (x, z)"""; return plate(A(P, float) * [1, -1], y0, y1, mat, bevel).rot('x', -90)
def band(P, ys, mat='gap'):
    """upright wall round an outline (x, z), one strip between each pair of heights: the dark core seen between fins"""
    P = A(P, float); S = np.stack([np.c_[P[:, 0], np.full(len(P), y), P[:, 1]] for y in ys]); M = grid(np.concatenate([S, S[:, :1]], 1), mat); c = M.V[M.F].mean(1) - A([P[:, 0].mean(), 0, P[:, 1].mean()]); c[:, 1] = 0; M._fix((fnorm(M.V, M.F) * c).sum() < 0); return M
def edge(M, mat, ax=1): """other material on the narrow edges (machined fins)"""; n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; M.M[np.abs(n[:, ax]) < .5] = mat; return M
def lz(M): return M.scale((1, 1, -1))
def both(M): return M.copy().add(M.mirror())
def val(v, x):
    if np.isscalar(v): return np.full(len(x), float(v))
    P = A(sorted(v), float)
    if len(P) < 3: return np.interp(x, P[:, 0], P[:, 1])
    return spline(P[:, 0], P[:, 1:])(np.clip(x, P[0, 0], P[-1, 0]))[:, 0]

def pillow(P, z0, z1, mat='chrome', r=.012, k=4, dome=0, smoothed=True, step=.016, crease=()):
    """cast cover: outline in the side view, standing from z0 out to z1, edge rounded by r; dome bulges the face"""
    P = curve(P, step, closed=True) if smoothed else rounded(P, 0); q = Polygon(P); q = q if q.is_valid else q.buffer(0)
    if q.geom_type != 'Polygon': q = max(q.geoms, key=lambda g: g.area)
    c = A(q.exterior.coords)[:-1]; c = c if q.exterior.is_ccw else c[::-1]; t = np.roll(c, -1, 0) - c; t /= np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]; nn = np.c_[-t[:, 1], t[:, 0]]; b = nn + np.roll(nn, 1, 0); b /= np.maximum(.5, (b * nn).sum(1))[:, None]; rz = min(r, (z1 - z0) * .98); n = len(c)
    L = [np.c_[c, np.full(n, z0)]] + [np.c_[c + b * r * (1 - np.cos(a)), np.full(n, z1 - rz + rz * np.sin(a))] for a in np.linspace(0, np.pi / 2, k + 1)]
    m = L[-1][:, :2].mean(0); e = L[-1][:, :2]
    if dome: L += [np.c_[m + (e - m) * s, np.full(n, z1 + dome * (1 - s * s))] for s in (.92, .82, .72, .62, .52, .40, .25, .02)]
    S = A(L); M = grid(np.concatenate([S, S[:, :1]], 1), mat); o = Mesh(M.V, M.F[:2 * n]); M._fix((fnorm(o.V, o.F)[:, :2] * (o.V[o.F].mean(1)[:, :2] - m)).sum() < 0)
    if not dome: v, f = tri(e); w = Mesh(np.c_[v, np.full(len(v), z1)], f, mat); w._fix(fnorm(w.V, w.F)[:, 2].sum() < 0); M.add(w)
    return M
def dome(R, h, mat='chrome', n=36, r=None, base=.02):
    """round cover facing out along z, its foot at 0"""
    r = r or h * .7; return lathe([(.0005, h), (R * .45, h * .985), (R - r, h * .93), (R - r * .55, h * .80), (R - r * .18, h * .52), (R, h * .12), (R, -base)], n, mat)
def bolts(L, z, r=.0055, h=.005, mat='metal', n=6): 
    M = Mesh()
    for x, y in L: M.add(lathe([(.0004, h), (r * .9, h * .9), (r, h * .4), (r, -.004)], n, mat).move((x, y, z)))
    return M

def sweep(P, r, n=16, step=.03, crease=()):
    P = A(P, float); rr_ = np.full(len(P), float(r)) if np.isscalar(r) else A(r, float); Q = curve(np.hstack([P, rr_[:, None]]), step, crease); C, R = Q[:, :3], Q[:, 3]; T = np.gradient(C, axis=0) if len(C) > 2 else np.repeat(C[-1:] - C[:1], len(C), 0); T /= np.maximum(1e-9, np.linalg.norm(T, axis=1))[:, None]
    up = A([0, 0, 1.]) if abs(T[0][2]) < .9 else A([1., 0, 0]); X = np.cross(up, T[0]); X /= np.linalg.norm(X); a = np.arange(n) / n * 2 * np.pi; S = []
    for i in range(len(C)): X = X - T[i] * (X @ T[i]); X /= max(1e-9, np.linalg.norm(X)); Y = np.cross(T[i], X); S.append(C[i] + R[i] * (np.cos(a)[:, None] * X + np.sin(a)[:, None] * Y))
    return A(S), C, R, T
def skin(S, C, mat, out=1):
    M = grid(np.concatenate([S, S[:, :1]], 1), mat); q = len(M.F) // 2; c = M.V[M.F].mean(1); d = c - C[np.argmin(((c[:, None] - C[None]) ** 2).sum(2), 1)]; M._fix(((fnorm(M.V, M.F) * d).sum() < 0) == (out > 0)); return M

def sil(top, bot, plan, mat='paint', p=2.5, tp=1, k=.5, bp=1, n=40, m=46, half=False, rib=None, dent=None):
    """body from three traced outlines, each running front to back: top edge and bottom edge in the side view (x, y), half width in the top view (x, z).
       p squareness, tp / bp = width share at the very top / bottom, k = height of the widest line; each a number or [(x, value)]. rib = (x0, x1, pitch, depth) pleats on top"""
    f = lambda P: (lambda c: (np.maximum.accumulate(c[:, 0]), c[:, 1]))(curve(P, .003)); T, B, W = f(top), f(bot), f(plan); x0, x1 = min(T[0][0], B[0][0]), max(T[0][-1], B[0][-1]); t = np.linspace(0, 1, m); x = x0 + (x1 - x0) * (.55 * (1 - np.cos(np.pi * t)) / 2 + .45 * t); x[1] = x0 + (x[2] - x0) * .22; x[-2] = x1 - (x1 - x[-3]) * .22
    hi, lo, w = np.interp(x, *T), np.interp(x, *B), np.maximum(np.interp(x, *W), 5e-4); hi = np.maximum(hi, lo + 5e-4); pp, tt, kk, bb = val(p, x), val(tp, x), val(k, x), val(bp, x); a = np.linspace(-np.pi / 2, np.pi / 2, n // 2 + 1) if half else np.arange(n) / n * 2 * np.pi - np.pi / 2; S = []
    for i in range(m):
        c, s = np.cos(a), np.sin(a); y = np.sign(s) * np.abs(s) ** (2 / pp[i]); z = np.sign(c) * np.abs(c) ** (2 / pp[i]); z = np.where(np.abs(c) < 1e-9, 0, z); z = z * np.where(y > 0, 1 - (1 - tt[i]) * np.abs(y) ** 1.6, 1 - (1 - bb[i]) * np.abs(y) ** 1.6) * w[i]; mid = lo[i] + (hi[i] - lo[i]) * kk[i]; Y = np.where(y > 0, mid + y * (hi[i] - mid), mid + y * (mid - lo[i]))
        if rib and rib[0] < x[i] < rib[1]: q = abs(((x[i] - rib[0]) / rib[2]) % 1 - .5) * 2; Y = Y - np.clip((y - .75) * 4, 0, 1) * rib[3] * q ** 4
        S.append(np.c_[np.full(len(a), x[i]), Y, z])
    S = A(S)
    if dent: S = dent(S)
    M = grid(S if half else np.concatenate([S, S[:, :1]], 1), mat)
    if half: c = M.V[M.F].mean(1); M._fix((fnorm(M.V, M.F) * (c - A([0, 1, 0]) * np.interp(c[:, 0], x, (hi + lo) / 2)[:, None] - A([1, 0, 0]) * c)).sum() < 0)
    for e in (0, -1):
        o = S[e]
        if w[e] > .004 and hi[e] - lo[e] > .004:
            j = len(o); q = Mesh(np.vstack([o, [[o[0, 0], o[:, 1].mean(), 0]]]), [[i, (i + 1) % j, j] for i in range(j if not half else j - 1)], mat); q._fix((fnorm(q.V, q.F)[:, 0].sum() > 0) == (e == 0)); M.add(q)
    return M if half else orient(M)

def fender(c, R, a0, a1, w, d, mat='paint', crown=.55, n=34, t=.0035, flare=0, inner='black', ns=8, k=2.2, half=False):
    """mudguard with a rounded crown and flat sides. angles: 0 = back, 90 = top, 180 = front. R, w (half width), d (how deep the sides reach) = number or [(angle, value)]"""
    an = np.linspace(a0, a1, n); RR, ww, dd = [val(q if np.isscalar(q) else q, an) for q in (R, w, d)]; b = np.linspace(0, np.pi / 2, ns); S = []
    for i, q in enumerate(np.radians(an)):
        h = min(crown * ww[i], dd[i] * .98); z = np.sin(b) ** (2 / k) * ww[i]; r = -h * (1 - np.cos(b) ** (2 / k)); e = np.linspace(0, 1, 4)[1:]; z = np.r_[z, ww[i] * (1 + flare * e)]; r = np.r_[r, -h - (dd[i] - h) * e]; z, r = (np.r_[-z[:0:-1], z], np.r_[r[:0:-1], r]) if not half else (z, r); S.append(np.c_[c[0] + np.cos(q) * (RR[i] + r), c[1] + np.sin(q) * (RR[i] + r), z])
    S = A(S); M = grid(S, mat); g = M.V[M.F].mean(1) - A([c[0], c[1], 0]); M._fix((fnorm(M.V, M.F) * g).sum() < 0); N = vnorm(M.V, M.F); I = (M.V - N * t); B = Mesh(I, M.F[:, ::-1], inner); G = np.arange(len(S) * S.shape[1]).reshape(S.shape[:2]); W = Mesh()
    for q in (G[0], G[-1], G[:, 0], G[:, -1]) if not half else (G[0], G[-1], G[:, -1]):
        m = len(q); v = np.vstack([M.V[q], I[q]]); f = [[i, i + 1, m + i + 1] for i in range(m - 1)] + [[i, m + i + 1, m + i] for i in range(m - 1)]; x = Mesh(v, f, mat); mid = S.reshape(-1, 3).mean(0); o = v.mean(0) - S[len(S) // 2].mean(0); x._fix((fnorm(x.V, x.F) * o).sum() < 0); W.add(x)
    return M.add(B).add(W)

# ---------- wheels ----------
def rimring(r, h, mat='chrome', seg=72, deep=.022, f=.72):
    f = h * f; return lathe([(r + .015, f - .003), (r + .015, f), (r + .008, f + .003), (r - .001, f - .001), (r - .003, f - .006), (r - deep * .55, f * .80), (r - deep * .9, f * .48), (r - deep, 0), (r - deep * .9, -f * .48), (r - deep * .55, -f * .80), (r - .003, -f + .006), (r - .001, -f + .001), (r + .008, -f - .003), (r + .015, -f), (r + .015, -f + .003)][::-1], seg, mat)
def mkwheel(size, W, seg=72):
    """kind: wire (n, cross), cast (arms = lists of (share 0 hub..1 rim, angle, width, depth[, z]) repeated n times), solid"""
    M, w, r, R = tyre(size, True, seg); h = w / 2; mat = W.get('mat', 'chrome'); deep = W.get('deep', .020); M.add(rimring(r, h, W.get('rim', mat), seg, deep)); hr, hw, hm = W.get('hub', .045), W.get('hubw', min(.05, h * .75)), W.get('hubmat', 'metal'); k = W.get('kind', 'wire')
    hz = W.get('hubprof') or [(.0005, hw + .022), (.022, hw + .022), (.024, hw + .004), (hr * .8, hw + .003), (hr, hw), (hr, hw - .006), (hr * .72, hw - .012), (hr * .68, 0), (hr * .72, -hw + .012), (hr, -hw + .006), (hr, -hw), (hr * .8, -hw - .003), (.024, -hw - .004), (.022, -hw - .022), (.0005, -hw - .022)]
    M.add(lathe(hz, 28, hm)); n = W.get('n', 36)
    if k == 'wire':
        cr = W.get('cross', 38); re = r - deep * .85
        for i in range(n): a = np.radians(i * 360 / n); s = 1 if i % 2 else -1; b = a - np.radians(cr if (i // 2) % 2 else -cr); M.add(tube([((hr - .004) * np.cos(b), (hr - .004) * np.sin(b), s * (hw - .003)), (re * np.cos(a), re * np.sin(a), s * .004)], W.get('sr', .0021), W.get('spoke', 'chrome'), 5, 1, (0, 0)))
    elif k == 'cast':
        for i in range(n):
            for arm_ in W['arms']:
                S = []
                for q in arm_: u, an, wd, dp = q[:4]; z = q[4] if len(q) > 4 else 0; ra = hr * .6 + (r - deep * .75 - hr * .6) * u; an = np.radians(an + i * 360 / n + W.get('turn', 90)); er, et = A([np.cos(an), np.sin(an), 0]), A([-np.sin(an), np.cos(an), 0]); b = min(.35 * wd, .3 * dp, .007); S.append([er * ra + et * x + A([0, 0, y + z]) for x, y in [(-wd / 2, dp / 2 - b), (-wd / 2 + b, dp / 2), (wd / 2 - b, dp / 2), (wd / 2, dp / 2 - b), (wd / 2, -dp / 2 + b), (wd / 2 - b, -dp / 2), (-wd / 2 + b, -dp / 2), (-wd / 2, -dp / 2 + b)]])
                q = loft(S, mat, (0, 0), .035)
                if W.get('face'): u = fnorm(q.V, q.F); u /= np.maximum(1e-12, np.linalg.norm(u, axis=1))[:, None]; q.M[np.abs(u[:, 2]) > .93] = W['face']
                M.add(q)
    elif k == 'solid':
        f = h * .70; pr = W['prof']; M.add(lathe([(q[0] * r, q[1] * f) for q in pr], seg, mat)); M.add(lathe([(q[0] * r, q[1] * f) for q in pr], seg, mat).scale((1, 1, -1)))
    return M, dict(w=w, r=r, R=R)

class Cr(Bike):
    def __init__(s, id, L, wb, fa, tyreF, tyreR): Bike.__init__(s, id, L, wb, fa, tyreF.replace('B', 'R'), tyreR.replace('B', 'R'))
    def wheels(s, WF, WR, discF=.15, discR=.13, twin=False, dz=.062, side=1, rearside=1, rz=.075, sprocket=.10, spz=-.085, belt=None, cal='black', calr='black', ang=152, rang=20, inner=(.62, .55), carrier='dark', calk=(.12, .062, .05)):
        """side: which side a single front disc is on (1 right, -1 left)"""
        s.wf, i = mkwheel(s.tyF, WF); s.wr, j = mkwheel(s.tyR, WR); s.zf = s.zr = 0; s.belt = belt; s.spz = spz; s.spr = sprocket
        def disc(R, z, W, q):
            t = .0025; W.add(lathe([(R * q, z - t), (R, z - t), (R, z + t), (R * q, z + t), (R * q, z - t)][::-1], 56, 'disc'))
            ca = lathe([(R * (q - .10), z - t), (R * (q + .03), z - t), (R * (q + .03), z + t), (R * (q - .10), z + t), (R * (q - .10), z - t)][::-1], 40, carrier); ca.add(lathe([(.02, z + t), (R * .36, z + t), (R * .36, z - t), (.02, z - t)], 24, carrier))
            for i_ in range(6): ca.add(plate([(R * .33, -.016), (R * (q - .06), -.009), (R * (q - .06), .009), (R * .33, .016)], z - t, z + t, carrier).rot('z', i_ * 60 + 15))
            W.add(ca); W.add(lathe([(.034, abs(z) + .008), (.034, .02)], 20, carrier).scale((1, 1, np.sign(z))))
        zs = ((dz, -dz) if twin else (dz * side,)) if discF else ()
        for z in zs: disc(discF, z, s.wf, inner[0]); s.full.add(caliper(s.fa, s.RF, 0, discF, ang, cal, *calk).move((0, 0, z + .014)))
        if discR: disc(discR, rz * rearside, s.wr, inner[1]); s.full.add(caliper(s.ra, s.RR, 0, discR, rang, calr, .10, .055, .042).move((0, 0, rz * rearside + .014)))
        if sprocket: q = belt or .007; s.wr.add(lathe([(sprocket * .80, spz + q / 2), (sprocket, spz + q / 2), (sprocket, spz - q / 2), (sprocket * .80, spz - q / 2)], 48, 'dark')); s.wr.add(lathe([(.03, spz + .003), (sprocket * .82, spz + .003), (sprocket * .82, spz - .003), (.03, spz - .003)], 8, carrier))
    def chain(s, front, r=.040, w=None, mat='dark'):
        w = w or (s.belt or .013); a, b, z = A(front, float), A([s.ra, s.RR]), s.spz; r = (r, s.spr); d = b - a; L = np.linalg.norm(d); th = np.arctan2(d[1], d[0])
        for sg in (1, -1): q = th + sg * (np.pi / 2 + np.arcsin((r[1] - r[0]) / L)) ; n = A([np.cos(q), np.sin(q)]); p, e = a + n * r[0], b + n * r[1]; v = e - p; s.full.add(box((0, 0, 0), (np.linalg.norm(v), .010 if not s.belt else .006, w), mat, .001).rot('z', np.degrees(np.arctan2(v[1], v[0]))).move((*(p + e) / 2, z)))
        s.full.add(lathe([(.001, w / 2), (r[0], w / 2), (r[0], -w / 2), (.001, -w / 2)], 24, 'dark').move((*a, z)))
    def tele(s, top, foot=(-.03, .02), z=.10, d=.043, low='metal', stan='chrome', split=.46, cover=None, boots=None, clamp='black', clamps=(.80, .97), nut='chrome', cap=True, clz=None, dl=1.42):
        """telescopic fork: sliders below (material low), stanchions above. foot = lower end relative to the axle; split = share of the length where the slider ends; cover = (from, to, radius, material); boots = (from, to)"""
        a = A([s.fa + foot[0], s.RF + foot[1]]); b = A(top, float); L = np.linalg.norm(b - a); u = (b - a) / L; f = A([-u[1], u[0]]); f = f if f[0] < 0 else -f; p = lambda t, o=0: (*(a + u * L * t + f * o), z); s.ax_u, s.ax_top, s.fz, s.fp = u, b, z, p; r = d / 2
        s.half.add(tube([p(split - .05), p(1.0)], r, stan, 18, .05)); s.half.add(tube([p(-.05), p(.02), p(.10), p(split - .015), p(split - .012), p(split)], [r * 1.10, r * dl, r * dl, r * dl, r * dl * 1.07, r * dl * 1.07], low, 20, .06, crease=(3, 4))); s.half.add(tube([p(split), p(split + .012)], r * 1.28, 'rubber', 18, .3))
        s.half.add(loft([[(s.fa + x, s.RF + y, q) for x, y in circ(.026, 14)] for q in (z - .026, z + .020)], low, (1, 1), .1)); s.half.add(tube([(s.fa, s.RF, z + .018), (s.fa, s.RF, z + .030)], .015, nut, 6, .3)); s.full.add(tube([(s.fa, s.RF, -z), (s.fa, s.RF, z)], .010, 'metal', 10, .4))
        if cover: s.half.add(tube([p(cover[0]), p(cover[1])], cover[2], cover[3], 22, .03))
        if boots:
            t = np.linspace(boots[0], boots[1], 23); s.half.add(tube([p(q) for q in t], [r * (1.75 if i % 2 else 1.35) for i in range(23)], 'rubber', 16, .008))
        for t, o in zip(clamps, (.0, .0)): c = a + u * L * t; q = z + r * 1.5; s.full.add(slab([(-.030, -q), (.028, -q), (.045, -z * .55), (.052, 0), (.045, z * .55), (.028, q), (-.030, q), (-.036, 0)], -.014, .014, clamp, .004).rot('z', np.degrees(np.arctan2(-u[0], u[1]))).move((c[0], c[1], 0)))
        s.half.add(tube([p(clamps[1] + .02), p(clamps[1] + .045)], r * .95, nut, 16, .3)) if cap else 0
        s.stem = [a + u * L * t - f * .05 for t in clamps]; s.full.add(tube([(*s.stem[0], 0), (*s.stem[1], 0)], .034, 'frame', 16, .3))
    def usd(s, top, foot=(-.025, .02), z=.108, D=.054, d=.043, outer='black', inner='chrome', low='black', split=.40, clamp='black', clamps=(.76, .97), nut='metal', guard=None):
        """upside-down fork: thick tubes above, thin sliding legs below with the axle clamps"""
        a = A([s.fa + foot[0], s.RF + foot[1]]); b = A(top, float); L = np.linalg.norm(b - a); u = (b - a) / L; f = A([-u[1], u[0]]); f = f if f[0] < 0 else -f; p = lambda t, o=0: (*(a + u * L * t + f * o), z); s.ax_u, s.ax_top, s.fz, s.fp = u, b, z, p; r = D / 2
        s.half.add(tube([p(.02), p(split + .04)], d / 2, inner, 18, .05)); s.half.add(tube([p(split), p(split + .012), p(split + .05), p(split + .055), p(1.0)], [r * 1.08, r * 1.10, r * 1.10, r, r], outer, 20, .06, crease=(1, 2, 3)))
        s.half.add(loft([[(s.fa + x, s.RF + y, q) for x, y in rr(.030, .034, .018, 3)] for q in (z - .024, z + .020)], low, (1, 1), .1)); s.half.add(tube([p(-.02), p(.03), p(.13), p(.15)], [d * .58, d * .66, d * .62, d * .54], low, 18, .03)); s.half.add(tube([(s.fa, s.RF, z + .018), (s.fa, s.RF, z + .028)], .015, nut, 6, .3)); s.full.add(tube([(s.fa, s.RF, -z), (s.fa, s.RF, z)], .011, 'metal', 10, .4))
        for t in clamps: c = a + u * L * t; q = z + r * 1.25; s.full.add(slab([(-.032, -q), (.030, -q), (.045, -z * .55), (.054, 0), (.045, z * .55), (.030, q), (-.032, q), (-.036, 0)], -.015, .015, clamp, .004).rot('z', np.degrees(np.arctan2(-u[0], u[1]))).move((c[0], c[1], 0)))
        s.half.add(tube([p(clamps[1] + .02), p(clamps[1] + .04)], r * .85, nut, 16, .3)); s.stem = [a + u * L * t - f * .05 for t in clamps]; s.full.add(tube([(*s.stem[0], 0), (*s.stem[1], 0)], .034, 'frame', 16, .3))
        if guard: s.half.add(tube([p(.10, .010), p(split + .02, .010)], d * .62, guard, 16, .3))
    def hbar(s, P, r=.0127, mat='chrome', grip=.125, gmat='rubber', lever='chrome', house='black', end='chrome', res=True, gr=.0175, step=.025):
        """handlebar through the points P, from the middle (z = 0) to the right end"""
        P = A(P, float); s.half.add(tube(P, r, mat, 12, step)); C = curve(P, .01); e = C[-1]; g0 = C[max(0, len(C) - 1 - int(grip / .01))]; d = (e - g0) / np.linalg.norm(e - g0); s.half.add(tube([g0, g0 + d * .006, g0 + d * .010, e], [gr * 1.25, gr * 1.25, gr, gr], gmat, 16, .05, crease=(1, 2))); s.half.add(tube([e, e + d * .012, e + d * .02], [gr * 1.02, gr * .95, gr * .5], end, 16, .01)); s.hand = [float(v) for v in e - d * .062]
        f = np.cross(d, [0, 1., 0]); f /= np.linalg.norm(f); s.half.add(tube([g0 - d * .055, g0 - d * .004], .0215, house, 14, .03)); q = g0 - d * .035
        s.half.add(loft([[q + f * a + A([0, b, 0]) + d * c for a, b in ((0, -.012), (.045, -.010), (.045, .008), (0, .012))] for c in (-.018, .018)], house, (1, 1), .1)); s.half.add(tube([q + f * .040, q + f * .052 + d * .04, g0 + f * .058 + d * .05, e + f * .050 - d * .010, e + f * .046 + d * .008], [.0065, .006, .0055, .0055, .0065], lever, 8, .03))
        if res:
            c0 = q + f * .030 + A([0, .010, 0]); M = pillow(rr(.030, .021, .012), 0, .032, house, .004, 2, 0, False); M.add(pillow(rr(.0315, .0225, .013), .032, .040, 'black' if house == 'black' else 'dark', .004, 2, 0, False)); M.rot('x', -90); X = d - A([0, d[1], 0]); X /= np.linalg.norm(X); Z = np.cross(X, [0, 1., 0]); M.V = M.V[:, :1] * X + M.V[:, 1:2] * A([0, 1., 0]) + M.V[:, 2:] * Z; s.full.add(M.move(c0))
        s.lev = q + f * .045
    def cable(s, P, r=.004, mat='rubber', full=False): (s.full if full else s.half).add(tube(P, r, mat, 7, .03))
    def head(s, x, y, r=.09, depth=.13, shell='chrome', ring='chrome', style='bulb', z=0, half=False, tilt=0, lw=.030, vis=None):
        """headlamp; x, y = middle of the glass rim"""
        M = lathe([(.0005, depth), (r * .30, depth * .985), (r * .58, depth * .88), (r * .82, depth * .62), (r * .95, depth * .30), (r, .012), (r, .0)], 40, shell, 'x'); M.add(lathe([(r, .004), (r * 1.055, .002), (r * 1.07, -.008), (r * 1.05, -.020), (r * .99, -.026), (r * .94, -.022), (r * .93, -.014)], 40, ring, 'x'))
        if style in ('bulb', 'bulbdrl', 'multi'): M.add(lathe([(r * .93, -.014), (r * .86, .010), (r * .62, .035), (r * .34, .048), (.0005, .050)], 40, 'reflector', 'x')); M.add(ball((.028, 0, 0), (.020, r * .17, r * .17), 'bulb', 14)); M.add(lathe([(r * .20, .004), (r * .19, -.004), (.0005, -.006)], 18, 'chrome', 'x'))
        if style == 'bulb':
            for q in np.linspace(-.54, .54, 7): h_ = r * (.64 ** 2 - (abs(q) - .02) ** 2) ** .5; M.add(face([(r * (q - .078), -h_), (r * (q + .078), -h_), (r * (q + .078), h_), (r * (q - .078), h_)], .010, .004, 'bulb', .001))
        if style in ('bulbdrl', 'multi'):
            for a in (18, 98): M.add(face(sector(r * .28, r * .74, a, a + 64, 9), .006, .006, 'bulb', .003))
            for a in (196, 280): M.add(face(sector(r * .28, r * .74, a, a + 64, 9), .006, .006, 'reflector', .003))
        if style == 'bulbdrl': [M.add(face(sector(r * .79, r * .87, a, a + 48), -.014, .003, 'led')) for a in (200, 292)]; M.add(face([(-r * .20, -r * .70), (r * .20, -r * .70), (r * .27, -r * .87), (-r * .27, -r * .87)], -.014, .003, 'led'))
        if style not in ('bulb', 'bulbdrl', 'multi'):
            M.add(lathe([(r * .93, -.014), (r * .90, .006), (.0005, .008)], 40, 'gloss', 'x'))
            if style == 'halo':
                for a in (22, 202): M.add(face(sector(r * .79, r * .97, a, a + 136), -.012, .010, 'led', .002))
                M.add(lathe([(r * .64, .004), (r * .66, -.008), (r * .61, -.010), (r * .58, .002)], 32, 'dark', 'x')); M.add(lathe([(r * .60, .002), (.0005, .003)], 32, 'reflector', 'x')); M.add(face([(r * .56 * np.cos(a), r * .56 * np.sin(a)) for a in np.linspace(.10, np.pi - .10, 15)], -.006, .006, 'bulb', .002)); [M.add(face(sector(r * .08, r * .52, a, a + 58), -.004, .004, 'clear', .002)) for a in (194, 288)]; M.add(face([(-r * .56, r * .03), (r * .56, r * .03), (r * .56, -r * .03), (-r * .56, -r * .03)], -.007, .004, 'chrome', .001))
            if style == 'cross':
                M.add(lathe([(r * .92, -.008), (r * .60, .004), (.0005, .005)], 36, 'reflector', 'x'))
                for a in (0, 90, 180, 270): M.add(face(sector(r * .30, r * .86, a + 11, a + 79, 8), -.002, .005, 'clear', .003)); M.add(face(sector(r * .42, r * .74, a + 24, a + 66, 6), -.008, .007, 'bulb' if a < 180 else 'lens', .003))
                M.add(box((-.008, 0, 0), (.012, r * .13, r * 1.76), 'chrome', .003)); M.add(box((-.008, 0, 0), (.012, r * 1.76, r * .13), 'chrome', .003)); M.add(face(rr(r * .20, r * .24, r * .10), -.018, .012, 'chrome', .003)); M.add(face(rr(r * .13, r * .16, r * .07), -.021, .004, 'lens', .001))
            if style == 'line':
                M.add(face([(q * r, y_ * r) for q, y_ in ((-.60, .28), (.60, .28), (.50, .58), (.30, .72), (-.30, .72), (-.50, .58))], -.004, .006, 'bulb', .003)); M.add(face([(q * r, y_ * r) for q, y_ in ((-.86, .22), (.86, .22), (.88, .08), (-.88, .08))], -.010, .006, 'bulb', .002)); M.add(face([(q * r, y_ * r) for q, y_ in ((-.86, .05), (.86, .05), (.86, .01), (-.86, .01))], -.012, .006, 'metal', .001))
                for a in (-1, 1): M.add(face([(q * r * a, y_ * r) for q, y_ in ((.06, -.08), (.74, -.08), (.62, -.48), (.36, -.66), (.06, -.70))], -.002, .006, 'clear', .004))
            if style == 'eagle':
                M.add(face([(r * .86 * np.cos(a), r * .86 * np.sin(a)) for a in np.linspace(.30, np.pi - .30, 17)], .0, .004, 'clear', .001)); M.add(face([(r * .86 * np.cos(a), r * .86 * np.sin(a)) for a in np.linspace(np.pi + .24, 2 * np.pi - .24, 17)], .0, .004, 'clear', .001))
                for q in np.linspace(-.42, .42, 5): M.add(face([(r * (q - .075), r * .34), (r * (q + .075), r * .34), (r * (q + .075), r * (.80 - .5 * q * q)), (r * (q - .075), r * (.80 - .5 * q * q))], -.006, .008, 'bulb', .002))
                for q in np.linspace(-.6, .6, 7): M.add(face([(r * (q - .06), -r * .30), (r * (q + .06), -r * .30), (r * (q + .06), -r * (.74 - .5 * q * q)), (r * (q - .06), -r * (.74 - .5 * q * q))], -.005, .007, 'lens', .002))
                M.add(face([(r * a, r * b) for a, b in ((-.92, .22), (.92, .22), (.92, -.16), (-.92, -.16))], -.006, .008, 'dark', .002)); W_ = [(-.90, .02), (-.80, .13), (-.44, .13), (-.24, .04), (0, -.05), (.24, .04), (.44, .13), (.80, .13), (.90, .02)]; M.add(tube([(-.012, r * b, r * a) for a, b in W_], r * .048, 'led', 8, .01)); M.add(tube([(-.012, r * (b - .12) if abs(a) < .5 else r * (b - .10), r * a * .96) for a, b in W_[1:-1]], r * .034, 'led', 8, .01))
            if style == 'indian':
                T_ = [(-.40, .70), (.40, .70), (.74, .12), (-.74, .12)]; M.add(tube([(-.010, r * b, r * a) for a, b in rounded(T_, .10)], r * .045, 'led', 8, .02, closed=True))
                for q in (-.27, 0, .27): M.add(face(rr(r * .11, r * .19, r * .03, 3, (r * q, r * .41)), -.006, .010, 'bulb', .003))
                for q, y_ in ((-.42, -.26), (.42, -.26), (0, -.52)): M.add(lathe([(r * .24, .006), (r * .24, -.007), (r * .21, -.009), (r * .18, -.002), (r * .10, .002), (.0005, .003)], 22, 'chrome', 'x').move((0, r * y_, r * q))); M.add(ball((.002, r * y_, r * q), (.008, r * .15, r * .15), 'lens', 14))
            if style == 'led4':
                for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1)): M.add(loft([[(q, a * r * .33 + yy, b * r * .33 + zz) for yy, zz in rr(r * .25 * k, r * .25 * k, r * .07, 3)] for q, k in ((.006, 1), (-.006, 1), (-.009, .8))], 'bulb', (0, 1), .1))
            if style == 'led4r':
                for a in (-62, 118): M.add(face(sector(r * .855, r * .925, a, a + 124, 18), -.012, .004, 'led', .001))
                M.add(lathe([(r * .90, .004), (r * .84, .016), (r * .80, .018)], 36, 'reflector', 'x'))
                for a, c in ((1, 1), (-1, 1), (-1, -1), (1, -1)): M.add(lathe([(r * .27, .008), (r * .27, -.006), (r * .24, -.009), (r * .20, -.006)], 24, 'reflector', 'x').move((0, a * r * .34, c * r * .34))); M.add(ball((0, a * r * .34, c * r * .34), (.010, r * .21, r * .21), 'bulb' if a > 0 else 'lens', 14))
            if style in ('ring', 'ringbar'): M.add(tube([(-.004, r * .80 * np.cos(a), r * .80 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 33)[:-1]], r * .055, 'led', 6, .02, closed=True))
            if style == 'ringbar': M.add(box((-.002, 0, 0), (.008, r * .13, r * 1.45), 'led', .002)); M.add(ball((.008, r * .38, 0), (.018, r * .28, r * .34), 'bulb', 16)); M.add(ball((.008, -r * .38, 0), (.018, r * .28, r * .34), 'reflector', 16))
            if style == 'ring': M.add(box((-.001, 0, 0), (.012, r * .10, r * 1.30), 'chrome', .002)); M.add(ball((.010, r * .36, 0), (.018, r * .28, r * .40), 'bulb', 16)); M.add(ball((.010, -r * .36, 0), (.018, r * .28, r * .40), 'reflector', 16))
            if style == 'bar': M.add(box((-.002, 0, 0), (.012, r * .26, r * 1.55), 'bulb', .003)); M.add(box((.002, r * .48, 0), (.010, r * .26, r * 1.1), 'reflector', .003)); M.add(box((.002, -r * .48, 0), (.010, r * .26, r * 1.1), 'reflector', .003))
        q = np.linspace(.94, 0, 7); M.add(lathe([(r * k + .0004, -.022 - lw * (1 - k * k)) for k in q], 40, 'screen', 'x'))
        if vis: M.add(lathe([(r * 1.075, .03), (r * 1.085, -.02), (r * 1.07, -.02 - vis)], 24, ring, 'x', (-62, 62))); g = M.copy()
        M.rot('z', tilt).move((x, y, z)); (s.half if half else s.full).add(M)
    def gauge(s, x, y, z=0, r=.042, tilt=62, depth=.05, cup='chrome', ring='chrome', n=24, half=False, needle=-60, lcd=False):
        """round instrument whose glass looks back and up at the rider"""
        M = lathe([(.0005, 0), (r * .90, .0), (r * .92, .006)], 36, 'gap', 'x'); M.add(lathe([(r * .90, .004), (r * .95, .010), (r * 1.02, .006), (r * 1.03, -.006), (r * 1.0, -.010)], 36, ring, 'x')); M.add(lathe([(r, -.008), (r * .97, -depth * .5), (r * .82, -depth * .9), (r * .45, -depth), (.0005, -depth)], 30, cup, 'x'))
        for i in range(n + 1):
            a = np.radians(-135 + 270 * i / n); l = .16 if i % 3 == 0 else .09; w = r * (.022 if i % 3 == 0 else .013); e, t = A([0, np.cos(a), np.sin(a)]), A([0, -np.sin(a), np.cos(a)]); q = Mesh([A([.0008, 0, 0]) + e * r * u + t * w * v for u, v in ((.84, -1), (.84, 1), (.84 - l, 1), (.84 - l, -1))], [[0, 1, 2], [0, 2, 3]], 'white'); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
        a = np.radians(needle); e, t = A([0, np.cos(a), np.sin(a)]), A([0, -np.sin(a), np.cos(a)]); q = Mesh([A([.002, 0, 0]) + e * r * u + t * r * v for u, v in ((.72, 0), (-.12, .045), (-.12, -.045))], [[0, 1, 2]], 'needle'); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q); M.add(lathe([(.0005, .004), (r * .10, .003), (r * .10, 0)], 12, 'black', 'x'))
        if lcd: q = Mesh([(.001, -r * .30, -r * .32), (.001, -r * .30, r * .32), (.001, -r * .58, r * .32), (.001, -r * .58, -r * .32)], [[0, 1, 2], [0, 2, 3]], 'dash'); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
        M.rot('z', tilt).move((x, y, z)); (s.half if half else s.full).add(M)
    def blink(s, x, y, z, r=.022, l=.045, d=-1, stalk=None, shell='chrome', lens='amber', oval=1):
        """round indicator, lens facing d (-1 front, 1 back); stalk = where its arm starts"""
        M = lathe([(.0005, l * .55), (r * .45, l * .50), (r * .85, l * .22), (r, 0), (r, -l * .30)], 20, shell, 'x'); M.add(lathe([(r * 1.03, -l * .28), (r * 1.03, -l * .36), (r * .9, -l * .44)], 20, shell, 'x')); M.add(lathe([(r * .96, -l * .36), (r * .80, -l * .56), (r * .45, -l * .66), (.0005, -l * .68)], 20, lens, 'x')); M.scale((1, 1, oval))
        if d > 0: M.rot('y', 180)
        s.half.add(M.move((x, y, z)))
        if stalk is not None: s.half.add(tube([stalk, (x, y, z)], .0055, shell, 8, .1))
    def mirr(s, c, base, r=.05, kind='round', mat='chrome', stem='chrome', w=None, mid=None, turn=8, sr=.0055):
        """mirror on a stem from the bar"""
        c = A(c, float); w = w or r; a = np.arange(32) / 32 * 2 * np.pi; sq = 2 if kind == 'round' else 3.4; ring = lambda k, x: np.c_[np.full(32, x), np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / sq) * r * k, np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / sq) * w * k]
        M = loft([ring(k, x) for k, x in ((.25, -.026), (.62, -.022), (.90, -.010), (1, .002), (1, .008))], mat, (1, 0), .02); g = ring(.93, .009); e = ring(1, .008); M.add(Mesh(np.vstack([e, g]), [[i, (i + 1) % 32, 32 + (i + 1) % 32] for i in range(32)] + [[i, 32 + (i + 1) % 32, 32 + i] for i in range(32)], mat)); q = Mesh(np.vstack([g, [[.009, 0, 0]]]), [[i, (i + 1) % 32, 32] for i in range(32)], 'mirror'); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
        n = 64; F = M.F[-96:-32]; o = fnorm(M.V, F)[:, 0].sum(); M.F[-96:-32] = F if o > 0 else F[:, ::-1]
        s.half.add(M.rot('y', turn).move(c)); m = A(mid, float) if mid is not None else (A(base, float) + c) / 2 + A([-.01, .02, 0]); s.half.add(tube([base, m, c + A([-.02, -r * .25, -w * .2])], sr, stem, 8, .03))
    def muff(s, P, R, mat='chrome', cut=0, cdir=(0, 1, 0), n=24, step=.04, lip=.003, cap=None, capmat='dark', crease=(), out=True, d=None, half=False, inner='exh'):
        """pipe or silencer with an open end: P path, R radii. cut = slant of the end in degrees towards cdir; cap = (outlet diameter, length): closed end with a small pipe. Adds the outlet for the flames"""
        S, C, RR, T = sweep(P, R, n, step, crease); e = T[-1]; u = A(cdir, float); u = u - e * (u @ e); u /= np.linalg.norm(u); M = Mesh(); tn = np.tan(np.radians(cut))
        if cut:
            for j in range(len(S)): D = np.linalg.norm(C[-1] - C[j]); k = max(0, 1 - D / max(1e-6, 2.2 * RR[-1] * abs(tn))); S[j] += e * (tn * k * ((S[j] - C[j]) @ u))[:, None]
        M.add(skin(S, C, mat)); i1 = C[-1] + (S[-1] - C[-1]) * (1 - lip / RR[-1]); a, b, r_ = S[-1], i1, RR[-1]
        q = Mesh(np.vstack([a, b]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)], mat); q._fix((fnorm(q.V, q.F) @ e).sum() < 0); M.add(q); o = C[-1]; dd = 2 * (r_ - lip)
        if cap:
            z = cap[2] if len(cap) > 2 else 0; o0 = C[-1] + A([0, z, 0]); h_ = b - b.mean(0); h_ /= np.linalg.norm(h_, axis=1)[:, None]; q = Mesh(np.vstack([b, o0 - e * .002 + h_ * cap[0] * .49]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)], capmat); q._fix((fnorm(q.V, q.F) @ e).sum() < 0); M.add(q); s.muffpipe(M, o0 - e * .01, e, cap[0], cap[1], capmat); o = o0 + e * cap[1]; dd = cap[0]
        else: s.bore(M, b, e, .08)
        (s.half if half else s.full).add(M)
        if out:
            dd = d or dd
            for z in ((1, -1) if half else (1,)): s.meta['exh'] = s.meta.get('exh', []) + [[round(float(o[0]), 4), round(float(o[1]), 4), round(float(o[2]) * z, 4), round(float(dd), 4)]]
            s.meta['exdir'] = [round(float(e[0]), 3), round(float(e[1]), 3), 0 if half else round(float(e[2]), 3)]; s.meta['exhd'] = s.meta.get('exhd', []) + [[round(float(e[0]), 3), round(float(e[1]), 3), round(float(e[2]) * z, 3)] for z in ((1, -1) if half else (1,))]
    def bore(s, M, I, e, deep):
        """dark inside of an open end: wall from the lip I inwards, black at its bottom"""
        n = len(I); I = A(I, float); J = I - e * deep; g = Mesh(np.vstack([I, J]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)], 'exh'); m = g.V[g.F].mean(1); c = J.mean(0) + e * deep * .5; bad = ((fnorm(g.V, g.F) * (c - m)).sum(1) < 0); g.F[bad] = g.F[bad][:, ::-1]; M.add(g)
        g = Mesh(np.vstack([J, J.mean(0)[None]]), [[i, (i + 1) % n, n] for i in range(n)], 'gap'); g._fix((fnorm(g.V, g.F) @ e).sum() < 0); M.add(g)
    def muffpipe(s, M, p, e, d, L, mat):
        S, C, RR, T = sweep([p, p + e * (L * .5), p + e * (L + .01)], d / 2, 18, .05); M.add(skin(S, C, mat)); I = C[-1] + (S[-1] - C[-1]) * .86; n = 18; q = Mesh(np.vstack([S[-1], I]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)], mat); q._fix((fnorm(q.V, q.F) @ e).sum() < 0); M.add(q); s.bore(M, I, e, .05)
    def pipe(s, P, r=.019, mat='chrome', half=False, n=16, step=.025, crease=()): (s.half if half else s.full).add(tube(P, r, mat, n, step, crease=crease))
    def f(s, *a, **k): s.half.add(tube(*a, **{'mat': 'frame', 'n': 12, 'step': .04, **k}))
    def ff(s, *a, **k): s.full.add(tube(*a, **{'mat': 'frame', 'n': 12, 'step': .04, **k}))
    def put(s, M, d=(0, 0, 0), half=False): (s.half if half else s.full).add(M.move(d))
    def plateholder(s, x, y, tilt=15, w=.18, h=.12, arm=None):
        s.full.add(plate(rr(w / 2, h / 2, .006, 2), -.0012, .0012, 'plate').rot('y', 90).rot('z', tilt).move((x, y, 0))); s.full.add(plate(rr(w / 2 + .004, h / 2 + .004, .007, 2), -.0012, .0012, 'black').rot('y', 90).rot('z', tilt).move((x - .003, y, 0)))
        if arm is not None:
            arm = [(p[0] - .012, *p[1:]) for p in arm]; s.full.add(loft([[(p[0], p[1], p[2] * q) for q in (-1, 1)] + [(p[0] + .006, p[1] - .008, p[2] * q) for q in (1, -1)] for p in arm], 'black', (1, 1), .04))
    def stand(s, x, y, l=.26, z=-.12, mat='black'): s.full.add(tube([(x - .004, y + .060, z + .045), (x - .002, y + .022, z + .016), (x, y, z)], [.013, .013, .0115], mat, 8, .03)); s.full.add(tube([(x, y - .002, z - .013), (x, y - .002, z + .010)], .011, 'dark', 8, .1)); s.full.add(tube([(x, y, z), (x + l * .5, y - .02, z - .015), (x + l, y - .03, z - .02)], .010, mat, 8, .06)); s.full.add(box((x + l, y - .035, z - .025), (.05, .008, .03), mat, .002))
    def twinshock(s, a, b, z=.135, r=.030, spring='chrome', turns=9, cover=None, body_='chrome', res=False):
        """one of a pair of rear shocks from its upper eye a to the lower eye b"""
        a, b = A(a, float), A(b, float); L = np.linalg.norm(b - a); u = (b - a) / L; an = np.degrees(np.arctan2(u[1], u[0])); M = tube([(.02, 0, 0), (L - .02, 0, 0)], .008, 'chrome', 10, .3); M.add(tube([(L * .52, 0, 0), (L - .02, 0, 0)], r * .62, 'black', 14, .3)); t = np.linspace(0, 1, turns * 12 + 1); M.add(tube(np.c_[L * (.14 + .68 * t), np.cos(t * turns * 2 * np.pi) * r * .86, np.sin(t * turns * 2 * np.pi) * r * .86], r * .15, spring, 6, .012)); M.add(lathe([(.001, .01), (r, .008), (r, -.012), (.001, -.014)], 20, body_, 'x').move((L * .84, 0, 0))); M.add(lathe([(.001, .01), (r * .98, .008), (r * .98, -.012), (.001, -.014)], 20, body_, 'x').move((L * .12, 0, 0)))
        if cover: M.add(lathe([(.001, L * cover[1]), (r * .8, L * cover[1]), (r * 1.06, L * cover[1] - .006), (r * 1.10, L * cover[0]), (r * .7, L * cover[0])][::1], 24, cover[2], 'x')) if 0 else M.add(tube([(L * cover[0], 0, 0), (L * cover[1], 0, 0)], r * 1.10, cover[2], 22, .3))
        for q in (0, L): M.add(tube([(q, 0, -.016), (q, 0, .016)], .016, body_, 14, .1)); M.add(tube([(q, 0, .014), (q, 0, .024)], .010, 'metal', 6, .1))
        s.half.add(M.rot('z', an).move((a[0], a[1], z)))
    # ---------- engines ----------
    def ptwin(s, x, y, W=.150, D=.082, pitch=.150, base=.105, nb=8, nh=4, fp=.0125, t=.0028, barrel='alu', headm='alu', top='metal', lean=0, r=.03, topm=(.070, .050), tops=1, notch=.012, single=False, core='gap', hd=1.06, flange='metal', topw=None, nut=True, edges=None):
        """upright air-cooled block: W half width across, D half depth fore and aft, fins every fp from base upwards (nb on the barrel, nh on the head), polished top cover. Returns the exhaust ports and the inlet ports"""
        M = Mesh(); fin = lambda k, rr_=r: rr(D * k, W * k, rr_) if single else A(unary_union([Polygon(rr(D * k, (W * k - notch / 2) / 2, rr_, 4, (0, q * (W * k + notch / 2) / 2))) for q in (-1, 1)] + [Polygon(rr(D * k - .016, W * .5, .004))]).exterior.coords)[:-1]
        yb = base + fp * nb; yh = yb + .010 + fp * nh; M.add(band(rr(D - .012, W - .012, r * .8), [base - .03] + [base + fp * i for i in range(nb + 1)] + [yb + .012 + fp * i for i in range(nh + 1)], core)); M.add(slab(rr(D * .95, W * .97, r * .6), base - .035, base - .008, barrel, .004)); M.add(slab(rr(D * .97, W * .98, r), yb - .002, yb + .008, headm))
        for i in range(nb): q = slab(fin(1), base + fp * i, base + fp * i + t, barrel); M.add(edge(q, edges) if edges else q)
        for i in range(nh): q = slab(fin(hd), yb + .012 + fp * i, yb + .012 + fp * i + t, headm); M.add(edge(q, edges) if edges else q)
        h1, h2 = topm; tw = topw or W * .98
        if tops: q = pillow(rr(D * .86, tw, .035), 0, h2, top, .022, 4, .006, False); M.add(q.rot('x', -90).move((0, yh - .002, 0))); M.add(slab(rr(D * .92, tw + .006, .036), yh - .006, yh + .006, top, .002))
        if nut:
            for a in (-1, 1):
                for b_ in ((-.75, 0, .75) if not single else (-.6, .6)): M.add(lathe([(.0004, .010), (.007, .009), (.008, 0), (.008, -.012)], 6, 'metal', 'y').move((a * D * .62, yh + h2 * .92, b_ * tw)))
        ye = yb + .012 + fp * nh * .42; ports, inl = [], []
        for z in ((-pitch / 2, pitch / 2) if not single else (0,)): M.add(tube([(-D * .8, ye, z), (-D * hd - .012, ye - .006, z)], .031, headm, 20, .1)); M.add(tube([(-D * hd - .010, ye - .006, z), (-D * hd - .020, ye - .010, z)], .034, flange, 20, .1)); ports.append((-D * hd - .016, ye - .008, z)); M.add(tube([(D * .8, ye, z), (D * hd + .02, ye + .004, z)], .027, 'black', 18, .1)); inl.append((D * hd + .02, ye + .004, z))
        M.rot('z', -lean).move((x, y, 0)); s.full.add(M); c, n = np.cos(np.radians(lean)), np.sin(np.radians(lean)); g = lambda p: (x + p[0] * c + p[1] * n, y - p[0] * n + p[1] * c, p[2]); s.crank = (x, y); s.ytop = y + yh + h2; return [g(p) for p in ports], [g(p) for p in inl]
    def cases(s, P, w, mat='case', bevel=.012, step=.02): """crankcase: outline round the crank (absolute x, y), half width w"""; s.full.add(plate(curve(P, step, closed=True), -w, w, mat, bevel))
    def cover(s, P, side, z0, z1, mat='metal', **k): """cast cover on the right (side 1) or left (-1)"""; M = pillow(P, z0, z1, mat, **k); s.full.add(M if side > 0 else lz(M))
    def domec(s, x, y, side, z, R, h, mat='metal', **k): M = dome(R, h, mat, **k); s.full.add((M if side > 0 else lz(M)).move((x, y, side * z)))
    def screws(s, L, side, z, **k): M = bolts(L, z, **k); s.full.add(M if side > 0 else lz(M))
    def hvt(s, x, y, ang=(-22.5, 22.5), base=.120, nb=9, nh=6, fp=.0118, D=.070, W=.074, HD=.080, HW=.082, r=.048, barrel='case', headm='case', edges='alu', top='chrome', tiers=((.018, 1.0), (.040, .97), (.062, .90)), push=((-.066, -.024), (.024, .066)), pz=.092, py=.105, ptop=.225, pr=.0105, pmat='chrome', t=.0030, port=.045, portm='metal', z=0, core='gap', rk=.84, ht0=0, bolt=True):
        """Harley-style V-twin along the bike: finned barrels and heads, pushrod tubes on the right, chrome rocker boxes. Returns the two exhaust ports with their directions"""
        M = Mesh(); out = []
        for k, a in enumerate(ang):
            C = Mesh(); lv = [base + fp * i for i in range(nb)]; hb = base + fp * nb + .006; hv = [hb + fp * 1.05 * i for i in range(nh)]; ht = hb + fp * 1.05 * nh + ht0
            C.add(band(rr(D - .014, W - .014, r * .85, 4), [base - .05] + lv + hv + [ht], core)); C.add(slab(rr(D * .9, W * .9, r * .9), base - .055, base - .010, barrel, .004)); C.add(slab(rr(HD * .97, HW * .97, .024), hb - .008, hb - .001, headm))
            for q in lv: o = slab(rr(D, W, r, 5), q, q + t, barrel); C.add(edge(o, edges) if edges else o)
            for q in hv: o = slab(rr(HD, HW, .026, 4), q, q + t, headm); C.add(edge(o, edges) if edges else o)
            y0 = ht - .002
            for h, w in tiers[:-1]: C.add(slab(rr(HD * .98 * w, HW * rk * w, .026), y0, ht + h - .002, top, .003)); y0 = ht + h - .002; 
            h, w = tiers[-1]; C.add(pillow(rr(HD * .98 * w, HW * rk * w, .026), y0, ht + h, top, .014, 4, .005, False).rot('x', -90).move((0, 0, 0)))
            for bx in (-.62, .62) if bolt else ():
                for bz in (-.55, .55): C.add(lathe([(.0004, .010), (.0065, .009), (.0075, 0), (.0075, -.010)], 6, 'chrome', 'y').move((bx * HD * w, ht + h * .985, bz * HW)))
            sd = -1 if k == 0 else 1; ye = hb + fp * nh * .50; C.add(tube([(sd * HD * .7, ye, port * .7), (sd * (HD + .012), ye, port)], .031, headm, 18, .1)); C.add(tube([(sd * (HD + .008), ye, port), (sd * (HD + .020), ye, port + .008)], .036, portm, 18, .1))
            C.add(tube([(-sd * HD * .7, ye, .0), (-sd * (HD + .020), ye - .004, 0)], .026, 'black', 14, .1)); C.add(tube([(sd * .020, ye + .006, -HW), (sd * .020, ye + .006, -HW - .030)], .009, 'rubber', 10, .1))
            C.rot('z', -a); C.move((x, y, z)); M.add(C); c, n = np.cos(np.radians(a)), np.sin(np.radians(a)); g = lambda p: A([x + p[0] * c + p[1] * n, y - p[0] * n + p[1] * c, z + p[2]]); out.append((g((sd * (HD + .014), ye, port + .005)), g((sd, 0, 0)) - g((0, 0, 0))))
            if push:
                for i, px in enumerate(push[k]):
                    lo = A([x + px, y + py, pz]); hi = g(((i * 2 - 1) * .026, hb - .004, HW * .80)); u = hi - lo; M.add(tube([lo, hi], pr, pmat, 14, .3)); M.add(tube([lo, lo + u * .10], pr * 1.45, pmat, 14, .1)); M.add(tube([lo + u * .44, lo + u * .50], pr * 1.30, pmat, 14, .1)); M.add(tube([lo + u * .90, hi], pr * 1.40, pmat, 14, .1))
        s.full.add(M); s.crank = (x, y); return out
    def shield(s, P, r, mat='dark', a0=-62, a1=62, slots=0, side=1, cut=(4, 5), half=False):
        """heat shield lying on the outside of a silencer along P"""
        q = curve(P, .01); S = []; Q = q[cut[0]:len(q) - cut[1]:4]; G = np.gradient(q, axis=0)[cut[0]:len(q) - cut[1]:4]
        for c, t in zip(Q, G): t = t / np.linalg.norm(t); n = np.cross(t, [0, 0, 1.]); n /= np.linalg.norm(n); n = n if n[1] > 0 else -n; S.append([c + r * (np.cos(a) * A([0, 0, side * 1.]) + np.sin(a) * n) for a in np.radians(np.linspace(a0, a1, 13))])
        M = grid(A(S), mat); M._fix((fnorm(M.V, M.F)[:, 2] * side).sum() < 0)
        for j in range(2, len(S) - 2, slots) if slots else (): c = A(S[j])[6]; o = plate(rr(.004, min(.021, r * .4), .004, 3), 0, .0008, 'gap'); o = o if side > 0 else lz(o); M.add(o.rot('z', np.degrees(np.arctan2(G[j][1], G[j][0]))).move((c[0], c[1], c[2] + .0004 * side)))
        (s.half if half else s.full).add(M)
    def horn(s, L, mat='metal', deep=2, lip=.006, inner='gap', n=6, half=True, step=.02):
        """scoop open to the front: L = [(x, y, z, half height, half width, corner radius, lean)], front to back"""
        P = lambda q, k=0: [(q[0] + (q[6] if len(q) > 6 else 0) * a, q[1] + a, q[2] + z) for a, z in rr(q[3] - k, q[4] - k, max(.003, q[5] - k), n)]
        M = loft([P(q) for q in L], mat, (0, 1), step); I = [P(L[0]), P(L[0], lip)]; m = len(I[0]); q = Mesh(np.vstack(I), [[i, (i + 1) % m, m + (i + 1) % m] for i in range(m)] + [[i, m + (i + 1) % m, m + i] for i in range(m)], mat); q._fix(fnorm(q.V, q.F)[:, 0].sum() > 0); M.add(q)
        B = np.stack([P(q, lip) for q in L[:deep + 1]]); g = grid(np.concatenate([B, B[:, :1]], 1), inner); c = g.V[g.F].mean(1); ax = A([[q[0], q[1], q[2]] for q in L[:deep + 1]]); t = ax[np.argmin(((c[:, None] - ax[None]) ** 2).sum(2), 1)] - c; g._fix((fnorm(g.V, g.F) * t).sum() < 0); M.add(g); e = B[-1]; q = Mesh(np.vstack([e, e.mean(0)]), [[i, (i + 1) % m, m] for i in range(m)], inner); q._fix(fnorm(q.V, q.F)[:, 0].sum() > 0); M.add(q); (s.half if half else s.full).add(M); return M
    def tft(s, x, y, w=.055, h=.034, tilt=58, z=0, shell='black', d=.022):
        """flat colour display looking back and up"""
        M = loft([[(q, a * k, c * k) for a, c in rr(h, w, .010, 4)] for q, k in ((-d, .9), (-.003, 1.03), (.001, 1.0))], shell, (1, 1), .1); o = Mesh([(.0022, a, c) for a, c in ((h * .84, -w * .90), (h * .84, w * .90), (-h * .84, w * .90), (-h * .84, -w * .90))], [[0, 1, 2], [0, 2, 3]], 'tint'); o._fix(fnorm(o.V, o.F)[:, 0].sum() < 0); M.add(o)
        for a, b_, c, d_ in ((-.10, .55, -.75, -.20), (-.55, -.35, -.75, .75), (.25, .60, .10, .75), (-.12, .05, .10, .60)): o = Mesh([(.0030, u * h, v * w) for u, v in ((a, c), (a, d_), (b_, d_), (b_, c))], [[0, 1, 2], [0, 2, 3]], 'dash'); o._fix(fnorm(o.V, o.F)[:, 0].sum() < 0); M.add(o)
        s.full.add(M.rot('z', tilt).move((x, y, z)))
    def cowl(s, R, mat='paint', crease=(), step=.022, full=True, fair=1.0):
        """fairing shell from rings of points (bottom to top), each running from the middle of the nose round the right side. Returns the half to cut into; hand it to addboth when done"""
        M = net(R, crease, step, mat=mat, sym=False, fair=fair)[0]; c = M.V[M.F].mean(1); m = A(R).reshape(-1, 3); o = c - A([m[:, 0].max(), m[:, 1].mean(), 0]); M._fix((fnorm(M.V, M.F) * o).sum() < 0); return M
    def addboth(s, M): s.full.add(both(M))
    def inner(s, M, t=.005, mat='black', x0=.56):
        """dark inside of a thin shell, seen from the saddle"""
        k = (M.V[M.F].mean(1)[:, 0] > x0) & np.isin(M.M, ['paint', 'paint2', 'gloss']); s.full.add(both(Mesh(M.V - vnorm(M.V, M.F) * t, M.F[k][:, ::-1].copy(), mat)))
    def pod(s, z, *a, stampf=None, half=True, **k):
        """a sil body standing off to the side, z from the middle; stampf(M) may cut lamps and lines into it"""
        M = sil(*a, **k)
        if stampf: stampf(M)
        (s.half if half else s.full).add(M.move((0, 0, z)))
    # ---------- small groups ----------
    def rider(s, *a, **k):
        """the kit's rider with leather gloves and boots instead of lacquered ones"""
        n, m = len(s.half.M), len(s.full.M); Bike.rider(s, *a, **k)
        for M, i in ((s.half, n), (s.full, m)): q = M.M[i:]; q[q == 'gloss'] = 'leather'; M.M[i:] = q
    def carbs(s, I, l=.10, r=.030, mat='metal', cap='dark', tower=.075, bowl=.055, boot=.055):
        for x, y, z in I:
            s.full.add(tube([(x, y, z), (x + .02, y + .003, z), (x + l, y + .008, z)], [r * .9, r, r], mat, 18, .05)); s.full.add(tube([(x + l, y + .008, z), (x + l + boot, y + .010, z)], r * 1.2, 'rubber', 16, .1)); c = x + l * .55
            if tower: s.full.add(tube([(c, y - bowl, z), (c, y + tower * .8, z)], r * .74, mat, 16, .1)); s.full.add(tube([(c, y + tower * .78, z), (c, y + tower, z)], [r * .82, r * .68], cap, 16, .1)); s.full.add(tube([(c, y - bowl - .010, z), (c, y - bowl + .012, z)], r * .62, cap, 12, .1))
    def tailamp(s, x, y, w=.046, h=.028, r=.024, tilt=-4, shell='chrome', l=.056, rnd=False, stem=None, lens='red', glow=None):
        P = circ(h, 24) if rnd else rr(h, w, r, 5); L = Mesh().add(loft([[(q, a * k, c * k) for a, c in P] for q, k in ((.0, .72), (l * .5, 1), (l, 1), (l * 1.2, .90))], lens, (1, 1), .02)); P2 = P * (1 + .003 / A([h, h if rnd else w])); L.add(loft([[(q, a * k, c * k) for a, c in P2] for q, k in ((-l * .8, .7), (-l * .35, .95), (l * .55, 1))], shell, (1, 0), .02))
        if glow: L.add(glow.move((l * 1.2, 0, 0)))
        s.full.add(L.rot('z', tilt).move((x, y, 0)))
        if stem is not None: s.full.add(loft([[(p[0], p[1] - p[3], p[2]), (p[0], p[1] + p[3], p[2]), (p[0], p[1] + p[3], -p[2]), (p[0], p[1] - p[3], -p[2])] for p in stem], shell if shell != 'chrome' else 'black', (1, 1), .03))
    def cooler(s, x, y, w, h, d=.030, tilt=0, frame='black', side=True, mat='grille'):
        M = box((0, 0, 0), (d, h, 2 * w), mat, .003); 
        for q in (-1, 1): M.add(box((0, q * (h / 2 + .006), 0), (d + .006, .014, 2 * w + .024), frame, .003)); M.add(box((0, 0, q * (w + .007)), (d + .006, h, .014), frame, .003))
        s.full.add(M.rot('z', tilt).move((x, y, 0)))
    def fstay(s, x1, y1, z1, x2, y2, z2, r=.0055, mat='chrome'): s.half.add(tube([(x1, y1, z1), (x2, y2, z2)], r, mat, 8, .1))
    def hoses(s, foot=(.44, .40)):
        """front brake hose and clutch cable, from the levers past the lamp"""
        l = s.lev; t = s.ax_top; s.full.add(tube([l, (l[0] - .07, l[1] + .01, l[2] * .75), (t[0] - .05, t[1] - .02, .09), (t[0] - .02, t[1] - .20, .05)], .0038, 'rubber', 7, .03)); s.full.add(tube([l * A([1, 1, -1]), (l[0] - .07, l[1] + .01, -l[2] * .75), (t[0] - .04, t[1] - .02, -.08), (t[0] + .07, t[1] - .16, -.05), (t[0] + .15, t[1] - .40, -.09)], .0035, 'rubber', 7, .03))

def sector(r0, r1, a0, a1, n=14): """piece of a ring, degrees counter-clockwise from the right, as (z, y)"""; q = np.radians(np.linspace(a0, a1, n)); return [(r1 * np.cos(a), r1 * np.sin(a)) for a in q] + [(r0 * np.cos(a), r0 * np.sin(a)) for a in q[::-1]]
def face(P, x, t, mat, bevel=.0008): """flat piece facing forwards, outline (z, y), front at x, t thick"""; return plate([(-a, b) for a, b in P], x, x + t, mat, bevel).rot('y', 90)
# ---------- what glows in a lamp, lying on its rear face at x = 0 ----------
def strips(h, w, n=5, gap=.0016, p=2.0, mat='ledr', y=0, z=0, t=.0016):
    """prism bars in front of a bulb: n bars inside an oval (p 2) or near rectangle (p 6) of half height h, half width w"""
    M = Mesh(); d = 2 * h / n
    for i in range(n): c = -h + d * (i + .5); M.add(box((.0004, y + c, z), (t, d - gap, 2 * w * max(.12, 1 - (abs(c) / h) ** p) ** (1 / p)), mat, .0004))
    return M
def dots(P, r=.006, mat='ledr', n=14, t=.0022):
    """single LEDs at (y, z)"""
    M = Mesh()
    for y, z in P: M.add(lathe([(.0004, t), (r * .6, t * .8), (r, .0002), (r, -.001)], n, mat, 'x').move((0, y, z)))
    return M
def ringg(P, r=.0022, mat='ledr', x=.0004): """lit line along an outline (y, z)"""; return tube([(x, a, c) for a, c in P], r, mat, 6, .012, closed=True)
def oval(s, c, e, u, a, b, l=.022, wall=.0035, mat='dark', deep=.06, half=True):
    """oval outlet tube: c middle of its mouth, e the way out, u up, a half height, b half width; adds itself to the outlets"""
    c, e, u = (A(q, float) for q in (c, e, u)); e /= np.linalg.norm(e); u = u - e * (u @ e); u /= np.linalg.norm(u); w = np.cross(e, u); q = circ(1, 20); S = lambda k, d: [tuple(c + e * d + u * (a - k) * i + w * (b - k) * j) for i, j in q]
    M = loft([S(0, -l), S(0, -l * .5), S(0, -.0008), S(wall * .4, .0008), S(wall, 0), S(wall, -.003)], mat, (0, 0), .1, crease=(2, 4)); s.bore(M, S(wall, -.002), e, deep); (s.half if half else s.full).add(M)
    for z in ((1, -1) if half else (1,)): s.meta['exh'] = s.meta.get('exh', []) + [[round(float(c[0]), 4), round(float(c[1]), 4), round(float(c[2]) * z, 4), round(2 * float(np.sqrt((a - wall) * (b - wall))), 4)]]; s.meta['exhd'] = s.meta.get('exhd', []) + [[round(float(e[0]), 3), round(float(e[1]), 3), round(float(e[2]) * z, 3)]]
    s.meta['exdir'] = [round(float(e[0]), 3), round(float(e[1]), 3), 0 if half else round(float(e[2]), 3)]

def endcap(s, c, e, u, P, holes, t=.003, mat='black', shear=0, half=True):
    """closing plate of a silencer with real holes: outline P and holes (u, w, half height, half width) in the plane across e"""
    c, e, u = (A(q, float) for q in (c, e, u)); e /= np.linalg.norm(e); u = u - e * (u @ e); u /= np.linalg.norm(u); w = np.cross(e, u); g = circ(1, 20)
    M = plate([(-q, p) for p, q in P], -t, 0, mat, 0, [[(-(hw + b * j), hu + a_ * i) for i, j in g] for hu, hw, a_, b in holes]); y = M.V[:, 1].copy(); M.V = M.V @ np.array([-w, u, e]) + c + e * (shear * y)[:, None]; (s.half if half else s.full).add(M)
Cr.oval = oval; Cr.endcap = endcap

def dish(x0, x1, flat, d, w, M):
    """rider's hollow in a seat: the top surface between x0 and x1 goes down by flat, and by d more in the middle (half width w)"""
    V = M.V; b = np.linspace(V[:, 0].min(), V[:, 0].max(), 40); i = np.clip(np.digitize(V[:, 0], b), 1, 39); top = np.array([V[(abs(V[:, 0] - q) < .03) & (abs(V[:, 2]) < .13), 1].max(initial=-9) for q in b]); top = np.where(top < -8, np.nan, top); ok = ~np.isnan(top); T = np.interp(V[:, 0], b[ok], top[ok])
    sm = lambda q: (lambda k: k * k * (3 - 2 * k))(np.clip(q, 0, 1)); f = sm(np.minimum(V[:, 0] - x0, x1 - V[:, 0]) / .07) * sm((V[:, 1] - T + .075) / .055); M.V = V.copy(); M.V[:, 1] -= f * (flat + d * np.clip(1 - (V[:, 2] / w) ** 2, 0, 1) ** 2); return M

def wwall(W, size, u=.42, w=.012, mat='white'):
    """thin light ring on both tyre walls at the share u between rim and tread"""
    t, r, R = tyre_r(size); h = t / 2; s = R - r; a = np.linspace(-1, 1, 41); P = A([(r + s * .3, h * .86)] + [(R - (1 - np.sqrt(np.maximum(0, 1 - (abs(x) * .93) ** 2))) * s * .95, x * h) for x in a[::-1] if x > .3]); i = np.argsort(P[:, 0]); P = P[i]; q = r + s * u; rr_ = np.linspace(q - w / 2, q + w / 2, 4); z = np.interp(rr_, P[:, 0], P[:, 1]) + .0014; o = lathe([(q - w / 2, z[0] - .003)] + list(zip(rr_, z)) + [(q + w / 2, z[-1] - .003)], 72, mat); o._fix(fnorm(o.V, o.F)[:, 2].sum() < 0); W.add(o); W.add(o.mirror())
def slots(W, r, n, l, w, z, mat='gap', turn=0, both_=True, rnd=.45):
    """n long holes on a circle of radius r in a wheel's face (z), l long, w wide"""
    for i in range(n):
        q = np.linspace(-l / 2 / r, l / 2 / r, 3 if l > r * .12 else 2); P = [(np.cos(a) * (r + w / 2 * k), np.sin(a) * (r + w / 2 * k)) for k, L in ((1, q), (-1, q[::-1])) for a in L]; o = plate(rounded(P, min(l, w) * rnd), 0, .0012, mat).rot('z', i * 360 / n + turn).move((0, 0, z)); W.add(o); W.add(o.mirror()) if both_ else 0

def prune4(M, rays=48):
    """like kit.prune, but looks at four points of every face, so faces that are only partly covered stay"""
    import trimesh, kit
    o = kit._opaque(M) if hasattr(kit, '_opaque') else M; T = trimesh.Trimesh(o.V, o.F, process=False); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; see = np.zeros(len(M.F), bool); i = np.arange(rays) + .5; ph = i * 2.399963; y = 1 - 2 * i / rays; s = np.sqrt(1 - y * y); tr = M.V[M.F]
    for w in ((1 / 3, 1 / 3, 1 / 3), (.84, .08, .08), (.08, .84, .08), (.08, .08, .84)):
        c = (tr * A(w)[None, :, None]).sum(1)
        for d in np.c_[s * np.cos(ph), y, s * np.sin(ph)]:
            q = ~see & (n @ d > .02)
            if q.any(): h = T.ray.intersects_any(c[q] + n[q] * .0012, np.repeat(d[None], q.sum(), 0)); see[np.where(q)[0][~h]] = True
    M.F = M.F[see]; M.M = M.M[see]; return M
import bikelib as _b; _b.prune = prune4

def lay(M, P):
    """bends a flat piece (its height in y) onto a tank's top line P"""
    c = A(curve(P, .01)); M.V = M.V.copy(); M.V[:, 1] += np.interp(M.V[:, 0], c[:, 0], c[:, 1]); return M
def flat(P, h0, h1, mat, r=.001, holes=None):
    """plate seen from above: outline in (x, z), from height h0 to h1"""
    M = plate([(p[0], -p[1]) for p in P], h0, h1, mat, r, [[(q[0], -q[1]) for q in H] for H in holes]) if holes else plate([(p[0], -p[1]) for p in P], h0, h1, mat, r); return M.rot('x', -90)
def strap(P, x0, x1, w0, w1, t, mat, n=0, dip=.004):
    """band along a tank's top line from x0 to x1, half width w0 to w1, with n grooves along it"""
    c = A(curve(P, .02)); X = np.linspace(x0, x1, 15); Y = np.interp(X, c[:, 0], c[:, 1]); S = []; g = np.linspace(-.72, .72, n) if n else []
    for i, (x, y) in enumerate(zip(X, Y)):
        w = w0 + (w1 - w0) * i / 14; k = .25 if i in (0, 14) else 1; q = [(-w, -dip), (-w, t * .6), (-w * .94, t)]
        for u in g: q += [((u - .10) * w, t), ((u - .045) * w, t * .25), ((u + .045) * w, t * .25), ((u + .10) * w, t)]
        S.append([(x, y + h * (k if h > 0 else 1), z) for z, h in q + [(w * .94, t), (w, t * .6), (w, -dip)]])
    return loft(S, mat, (1, 1), .02)
def dial(s, x, y, z, r, tilt, face, hub, ink='black', n=24):
    """coloured face for a round clock: ring and inner disc with dark marks, laid over b.gauge(...)"""
    M = lathe([(r * .56, .0012), (r * .895, .0012)], 40, face, 'x'); M._fix(fnorm(M.V, M.F)[:, 0].sum() < 0); H = lathe([(.0005, .0005), (r * .56, .0005)], 40, hub, 'x'); H._fix(fnorm(H.V, H.F)[:, 0].sum() < 0); M.add(H)
    for i in range(n + 1):
        a = np.radians(-135 + 270 * i / n); l = .16 if i % 3 == 0 else .09; w = r * (.022 if i % 3 == 0 else .013); e, t = A([0, np.cos(a), np.sin(a)]), A([0, -np.sin(a), np.cos(a)]); q = Mesh([A([.0016, 0, 0]) + e * r * u + t * w * v for u, v in ((.86, -1), (.86, 1), (.86 - l, 1), (.86 - l, -1))], [[0, 1, 2], [0, 2, 3]], ink); q._fix(fnorm(q.V, q.F)[:, 0].sum() < 0); M.add(q)
    s.full.add(M.rot('z', tilt).move((x, y, z)))
Cr.dial = dial
def resamp(P, n):
    c = A(list(P) + [P[0]], float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; t = np.linspace(0, d[-1], n + 1)[:-1]; return np.c_[np.interp(t, d, c[:, 0]), np.interp(t, d, c[:, 1])]
