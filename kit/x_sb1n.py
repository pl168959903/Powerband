# Second round of batch sb1: bodies built from outlines read off the photos (sg.py lays the grid). x back from the nose, y up, z right.
from x_sb1 import *
import x_sb1p as K
from x_sb1p import rcal, rotor, running, fork, clips, mshell, fmirror, sarm, monoarm, can2, outlet, pipes4, radiator, rearset, sidestand, platearm, findic, tft, hose, bolt, spar, engdress, ledcell, taillamp, ridge, star, ysp, vsp, fair, hugger
from x_sb1p import fender as mudguard
from scipy.interpolate import PchipInterpolator as _PC
from scipy.spatial import cKDTree
F1 = lambda *a: [tuple(p) for p in a]
def pl(P): P = A(sorted(P), float); f = _PC(P[:, 0], P[:, 1]); return lambda x: f(np.clip(x, P[0, 0], P[-1, 0]))

def cowl(C, out=None, x0=.62, y=None, step=.022, th=122, mat='paint', sm=1e-3, R=.30, cut=(), th0=None):
    """bodywork that wraps round the front: a smooth skin through scattered points (x, y, z) of its right half and of the middle line. out = side outline, cut = front-view outlines to take away"""
    C = A(C, float); m = C[C[:, 2] > 1e-6] * [1, 1, -1]; Q = np.vstack([C, m]); f = RBFInterpolator(np.c_[np.arctan2(Q[:, 2], x0 - Q[:, 0]) * R, Q[:, 1]], np.hypot(Q[:, 2], x0 - Q[:, 0]), kernel='thin_plate_spline', degree=1, smoothing=sm)
    lo, hi = y or (Q[:, 1].min() - .012, Q[:, 1].max() + .012); t = np.radians(th); T = np.linspace(-t, t, 2 * int(t * R / step) + 1); Y = np.linspace(lo, hi, max(3, int((hi - lo) / step) + 1)); G = np.stack(np.meshgrid(T, Y), -1); r = f(np.c_[G[..., 0].ravel() * R, G[..., 1].ravel()]).reshape(G.shape[:2]); S = np.stack([x0 - r * np.cos(G[..., 0]), G[..., 1], r * np.sin(G[..., 0])], -1)
    M = grid(S, mat); c = M.V[M.F].mean(1) - [x0, 0, 0]; M._fix((fnorm(M.V, M.F) * c * [1, 0, 1]).sum() < 0); M.f = lambda a, yy: float(f([[a * R, yy]])[0])
    if out is not None: keep(M, 'side', out)
    for P in cut: keep(M, 'front', P, True)
    return M

def cowls(b, C, out, fn=None, cut=(), t=.0045, lip=.010, mat='paint', step=.022, th=122, x0=.62, **k):
    """the cowl with its work fn(M), rolled edges and a dark coarse back"""
    M = cowl(C, out, x0, step=step, th=th, mat=mat, cut=cut, **k)
    if fn: fn(M)
    b.full.add(thick(M, t, lip, back=unlid(cowl(C, out, x0, step=.06, th=th, mat='black', cut=cut, **k), M))); return M

def windshield(b, C, P, mat='screen', x0=.62, off=.002, step=.024, edge=True, **k):
    """screen: the part of the cowl's surface inside the front-view outline P (right half, from the middle at the bottom to the middle at the top)"""
    P = [tuple(p) for p in P]; L = P + [(-z, y) for z, y in P[::-1] if z > 1e-6]; M = keep(cowl(C, None, x0, step=step, mat=mat, th=68, **k), 'front', L); n = vnorm(M.V, M.F); M.V = M.V - n * off; b.full.add(M)
    if edge: H, N = cast(cowl(C, None, x0, step=.03, th=68, **k), 'front', curve(A(L + L[:1]), .02, crease=range(len(L)))); H = H[~np.isnan(H[:, 0])]; b.full.add(tube(H, .0017, 'gloss', 5, .03))
    return M

def edge(M, view, P, h=.006, up=.04, down=.02, xm=None):
    """a crisp body line, on both sides"""
    if view == 'front': [ridge(M, 'front', mz(P, s) if s > 0 else mz(P, s), h, up, down, lim=-.1) for s in (1, -1)]
    else: lr(M, lambda M: ridge(M, view, P, h, up, down))
    return M

def tankx(top, low, W, n=10, sh=(.12, .70), wd=.42, kn=(.72, .84), ft=.74, crease=None, step=.019, mat='paint', x0=None):
    """tank from its top line, its lower edge (both read off the side photo) and its half width along x"""
    t, l, w = pl(top), pl(low), pl(W); a, c = max(top[0][0], low[0][0]), min(top[-1][0], low[-1][0]); X = np.linspace(a, c, n); S = []
    for x in X: h = max(.012, float(t(x) - l(x))); y = float(t(x)); k = float(w(x)); S.append((float(x), y, (y - sh[0] * h, sh[1] * k), (y - wd * h, k), (y - kn[0] * h, kn[1] * k), (y - h, ft * k)))
    return tank(S, crease, step, mat)

def tailx(top, low, W, n=8, sh=.30, flat=.62, lw=.62, lo=.82, end=0, crease=None, step=.028, mat='paint', cols=(), xs=None):
    """tail unit from its top line, its lower line and its half width; end = how far the lower edge of the end lies ahead of the top (slanted lamp face)"""
    t, l, w = pl(top), pl(low), pl(W); a, c = max(top[0][0], low[0][0]), top[-1][0]; S = []
    for x in (xs if xs is not None else np.linspace(a, c, n)): q = (x - a) / (c - a); e = end * max(0, (q - .55) / .45) ** 1.5; y = float(t(x)); h = max(.015, y - float(l(x - e))); k = float(w(x)); S.append((float(x), y, k * flat, y - sh * h, k, y - lo * h, k * lw, y - h, e))
    return tail(S, crease or {2: .7, 4: .7}, step, mat, cols=cols)

def pan(b, P, Z, fn=None, mat='paint', step=.028, r=.006, lip=.012, inner='black', t=.005, holes=(), both=True):
    """panel on both sides over a traced outline; Z = Depth field or points"""
    return side(b, P, Z if isinstance(Z, Depth) else Depth(Z), fn, mat, step, r, lip, inner, t=t, holes=[rounded(h, r * .7) for h in holes])

def mirp(b, foot, P, x, d=.046, sweep=.20, mat='black', stalk=.026, glass=True, inn=None, th=1.0):
    """mirror after its front-view outline P = [(z, y)]; x = where the glass stands at the middle, sweep = how much further back per metre outwards"""
    q = rounded(P, .016, 5); c = A(Polygon(q).centroid.coords[0]); L = Polygon(q).exterior; n = 30; q = A([L.interpolate(i / n, normalized=True).coords[0] for i in range(n)]); X = lambda p: x + sweep * (p[:, 0] - c[0]); S = []
    for k, dx in ((.20, -d), (.50, -d * .93), (.74, -d * .77), (.90, -d * .52), (.98, -d * .22), (1, 0), (.99, .006)): p = c + (q - c) * k; S.append(np.c_[X(p) + dx, p[:, 1], p[:, 0]])
    M = loft(S, mat, (1, 0), .02); g = S[-1]; ce = g.mean(0); i1 = ce + (g - ce) * .93 + [-.003, 0, 0]; G = Mesh(np.vstack([g, i1, [ce + [-.003, 0, 0]]]), [[i, (i + 1) % n, n + (i + 1) % n] for i in range(n)] + [[i, n + (i + 1) % n, n + i] for i in range(n)] + [[n + i, n + (i + 1) % n, 2 * n] for i in range(n)], 'black'); G.M[-n:] = 'mirror'; G._fix(fnorm(G.V, G.F)[:, 0].sum() < 0); M.add(G); b.half.add(M)
    f = A(foot, float); e = A(inn, float) if inn is not None else A([x - d * .55, c[1] - .006, q[:, 0].min() + .012]); m = f + (e - f) * .5 + (.0, .010, 0); s = stalk
    z1 = q[:, 0].min(); zi = z1 + (c[0] - z1) * .42; e2 = A([x + sweep * (zi - c[0]) - d * .52, e[1] + (c[1] - e[1]) * .45, zi])      # its end sits inside the shell
    b.half.add(loft([[(p[0] + a * k, p[1] + v * k * th, p[2]) for a, v in [(-s * .55, -.006), (s * .1, -.0085), (s * .5, -.004), (s * .5, .004), (s * .1, .0085), (-s * .55, .005)]] for p, k in ((f - (0, .006, .004), 1.7), (f + (e - f) * .10, 1.25), (m, .95), (e, .85), *(((e2, .72),) if e2[2] > e[2] + .006 else ()))], mat, (1, 1), .03))

def cover(b, x, y, z, r, s=1, mat='case', h=.030, ribs=5, bolts=8, cap='metal', hub=.36):
    """round engine cover with a raised centre, ribs and bolts; z = where it stands out from, s = side"""
    M = lathe([(.001, h * .80), (r * hub * .9, h * .80), (r * hub, h), (r * (hub + .08), h), (r * (hub + .12), h * .72), (r * .78, h * .66), (r * .93, h * .40), (r, 0), (r, -.03)], 40, mat); M.add(lathe([(.001, h * .92), (r * .16, h * .92), (r * .18, h * .8)], 6, cap))
    for k in range(ribs): a = np.radians(200 + k * 24); M.add(box((r * .66, 0, h * .60), (r * .46, .007, .014), mat, .002).rot('z', np.degrees(a)))
    for k in range(bolts): a = 2 * np.pi * (k + .5) / bolts; M.add(lathe([(.001, .007), (.0055, .007), (.0065, .0), (.0065, -.012)], 6, 'metal').move((np.cos(a) * r * 1.04, np.sin(a) * r * 1.04, 0))); M.add(lathe([(.001, -.002), (.012, -.002), (.012, -.03)], 10, mat).move((np.cos(a) * r * 1.03, np.sin(a) * r * 1.03, 0)))
    b.full.add(M.scale((1, 1, s)).move((x, y, s * z)))

def block(b, P, w, mat='case', bevel=.012, r=.010): b.full.add(plate(rounded(P, r), -w, w, mat, bevel))

def engine4(b, x, y, tilt=28, h=.36, w=.165, bore=.076, n=4, mat='case', cov='case', rcov=(.13, .0, .085), lcov=(.0, .0, .080), col=(.98, .19, .03), pipe='titan', pr=.019, front=None, pump=None, sump=.10):
    """transverse engine: crankcase, block, head with its cover, round covers, header pipes. rcov/lcov = (dx, dy, radius) of the right and left round cover"""
    t = np.radians(tilt); up = A([-np.sin(t), np.cos(t)]); fw = A([-np.cos(t), -np.sin(t)]); o = A([x, y]); q = lambda a, c: tuple(o + up * a - fw * c)
    block(b, [(x - .10, y - .02), (x - .08, y + .08), (x + .02, y + .115), (x + .17, y + .115), (x + .255, y + .07), (x + .265, y - .03), (x + .20, y - .10), (x + .06, y - .135), (x - .06, y - .115)], w - .035, mat, .014, .02); block(b, [(x - .05, y - .09), (x + .16, y - .08), (x + .13, y - .08 - sump), (x + .0, y - .09 - sump)], w * .55, 'dark', .010)
    block(b, [q(.06, -.070), q(.06, .075), q(h * .66, .072), q(h * .66, -.068)], w - .030, mat, .006); block(b, [q(h * .64, -.080), q(h * .64, .082), q(h * .84, .092), q(h * .97, .060), q(h, .0), q(h * .97, -.055), q(h * .84, -.088)], w - .022, mat, .010, .014)
    for s in (1, -1): b.full.add(plate(rounded([q(h * .66, -.050), q(h * .66, .055), q(h * .93, .040), q(h * .93, -.038)], .012), s * (w - .024), s * (w - .010), 'dark', .003)); b.full.add(plate(rounded([(x - .075, y - .06), (x - .045, y + .085), (x + .06, y + .10), (x + .20, y + .085), (x + .235, y), (x + .17, y - .085), (x + .02, y - .105)], .03), s * (w - .040), s * (w - .014), mat, .006))
    if rcov: cover(b, x + rcov[0], y + rcov[1], w - .010, rcov[2], 1, cov)
    if lcov: cover(b, x + lcov[0], y + lcov[1], w - .010, lcov[2], -1, cov)
    if pump: b.full.add(lathe([(.001, .034), (.022, .034), (.028, .026), (.040, .022), (.044, 0), (.044, -.02)], 24, 'alu').scale((1, 1, -1)).move((x + pump[0], y + pump[1], -(w - .012))))
    pit = (2 * w - .10) / n; P = [(*q(h * .76, -.075), (i - (n - 1) / 2) * pit) for i in range(n)]; pipes4(b, P, col, pr, pipe, front); b.crank = (x, y); b.ew = w; return P

def base(b, W, WR, top, forkm='gold', disc=.16, rdisc=.11, cal='caliper', calang=28, bars=(.335, None, None, .12, .04), low='black', d=.054, stan='chrome', dash=None, z=.105, **k):
    """wheels, floating discs, radial callipers, fork, clip-ons with levers and reservoir, instruments"""
    running(b, W, WR, disc, rdisc, cal, zf=z, calang=calang); fork(b, top, z, forkm, d, True, low, stan=stan, **k); clips(b, bars[0], bars[1], bars[2], bars[3], bars[4])
    if dash: tacho(b, **dash) if isinstance(dash, dict) else tft(b, *dash)
    if dash and b.meta.get('id', getattr(b, 'id', '')) != 'busa': cockpit(b, *((dash['c'], dash['h']) if isinstance(dash, dict) else (dash[0], dash[2])))

def cockpit(b, c, h=.05, w=.118):
    """what the rider sees between instruments and top yoke: black inner panel, ignition lock, clutch cable"""
    t = b.ax_top; x0, y0 = c[0] + h * .45, c[1] - h * .72; b.full.add(slab([(x0 - .030, y0 + .012, w * .92, .004), (x0 - .016, y0 - .040, w, .004), (x0 - .010, y0 - .100, w * .96, .004), (x0 - .006, y0 - .170, w * .84, .004)], 'black'))
    b.full.add(slab([(c[0] - h * .56 + .012, c[1] + h * .80, w * 1.05, .003), (c[0] - h * .56 - .030, c[1] + h * .62, w * 1.15, .003), (c[0] - h * .56 - .066, c[1] - h * .05, w * 1.10, .003)], 'black'))
    for s in (1, -1): b.full.add(box((c[0] - .030, c[1] - .030, s * .114), (.005, .146, .060), 'black', 0).rot('z', -20, (c[0] - .030, c[1] - .040, 0)))
    for s in (1, -1): b.full.add(tube([(x0 - .012, y0 - .01, s * w * .50), (x0 - .004, y0 - .150, s * w * .34)], .007, 'black', 8, .05))
    rk = getattr(b, 'rk', 24); M = lathe([(.0005, .030), (.012, .030), (.0125, .026), (.0165, .026), (.018, .022), (.0205, -.030)], 22, 'black', 'y'); M.add(lathe([(.0005, .0312), (.0085, .0312), (.0095, .0300)], 16, 'metal', 'y')); M.add(box((0, .0318, 0), (.0125, .0012, .0022), 'black', 0)); b.full.add(M.rot("z", rk).move((t[0] - .046, t[1] - .025, 0)))

def tacho(b, c, tilt=34, w=.085, h=.048, r=.044, u=.030, v=.002, lcd=(-.045, -.004, .029, .019), sweep=(-180, 60), ring='alu', P=None):
    """instruments with a round rev counter (u to the left, v up) and a screen beside it. The page draws face and moving needle from meta['clk']"""
    P = P or [(-1, -.75), (-.80, -1), (.60, -1), (.95, -.62), (1, .45), (.72, 1), (-.62, .86), (-1, .50)]
    M = plate(rounded([(x * w, y * h) for x, y in P], .012), -.030, 0, 'black', .004); M.add(lathe([(r * 1.10, -.006), (r * 1.10, .0055), (r * 1.05, .0085), (r * 1.0, .0070), (r * .99, .0010)], 44, ring).move((u, v, 0))); M.add(lathe([(.0005, .0010), (r, .0010)], 40, 'black').move((u, v, 0)))
    a0, a1 = sweep; n = 15
    for i in range(n + 1): a = np.radians(90 + a0 + (a1 - a0) * i / n); M.add(box((r * .86, 0, .0014), (r * .15, r * .030, .0006), 'white', 0).rot('z', np.degrees(a)).move((u, v, 0)))
    M.add(box((r * .32, 0, .0024), (r * .84, r * .05, .0008), 'needle', 0).rot('z', 90 + a0 + (a1 - a0) * .12).move((u, v, 0))); M.add(lathe([(.0005, .0034), (r * .11, .0034), (r * .12, .001)], 16, 'black').move((u, v, 0)))
    p, q, hw, hh = lcd; M.add(plate(rounded([(p - hw * 1.12, q - hh * 1.16), (p + hw * 1.12, q - hh * 1.16), (p + hw * 1.12, q + hh * 1.16), (p - hw * 1.12, q + hh * 1.16)], .004), 0, .0016, 'tint')); M.add(box((p, q, .0022), (hw * 2, hh * 2, .0010), 'dash', 0))
    for i in range(4): M.add(ball((0, 0, 0), (.0030, .0030, .0012), ('amber', 'dark', 'dark', 'dark')[i], 8).move((p + (i - 1.5) * .0125, q + hh + .0105, .0006)))
    b.full.add(M.rot('y', 90).rot('z', tilt).move(c)); T = np.radians(tilt); xm = (b.fa + b.ra) / 2; x, y = c[0] - v * np.sin(T), c[1] + v * np.cos(T)
    b.meta['clk'] = b.meta.get('clk', []) + [[round(float(xm - x), 4), round(float(y), 4), round(float(c[2] - u), 4), round(r * .97, 4), tilt, 'n', 0, a0, a1, .0042, 0, 1, 0]]

def stripe_rim(b, mat='paint3', w=.004):
    """thin coloured line round both rims"""
    for W, t in ((b.wf, b.tyF), (b.wr, b.tyR)): wd, r0 = tyre_r(t)[:2]; [W.add(lathe([(r0 - .013, s * (wd / 2 * .86 + .0075)), (r0 - .003, s * (wd / 2 * .86 + .0090))][::s], 72, mat)) for s in (1, -1)]

# --- shading: thin triangles left over from cutting take the direction of their neighbour across the longest edge, so that cut edges do not sparkle
SOFT = ('paint', 'paint2', 'paint3', 'paint4')
def _soften(N, P, w, C, u, ar, r=.026, cos=.93):
    """painted skins: the direction at a corner is the mean over the faces within r that look much the same way, so that cut lines do not ripple in the reflections"""
    i = np.where(w)[0]
    if not len(i) or not len(C): return
    _, a, inv = np.unique(np.c_[np.round(P[i] / 2e-4), np.round(N[i] * 40)].astype(np.int64), axis=0, return_index=True, return_inverse=True); p, n = P[i[a]], N[i[a]]; inv = inv.ravel(); T = cKDTree(C)
    for r in (r, r):
        L = T.query_ball_point(p, r * 1.5); k = np.repeat(np.arange(len(p)), [len(x) for x in L]); j = np.concatenate([np.asarray(x, int) for x in L]); d2 = ((C[j] - p[k]) ** 2).sum(1); g = (u[j] * n[k]).sum(1); q = ar[j] * np.exp(-d2 / (2 * (r * .55) ** 2)) * np.clip((g - cos) / (1 - cos), 0, 1); m = np.zeros_like(n); np.add.at(m, k, u[j] * q[:, None]); m += n * 1e-7; n = m / np.maximum(1e-15, np.linalg.norm(m, axis=1))[:, None]
    N[i] = n[inv]
def _fin(M, angle=34, weld=2e-4, q=70):
    g = np.linalg.norm(fnorm(M.V, M.F), axis=1) > 1e-11; F, Mt = M.F[g], M.M[g]; _, inv = np.unique(np.round(M.V / weld).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); W = inv[F]; n = fnorm(M.V, F); ar = np.linalg.norm(n, axis=1); u = n / ar[:, None]; nf = len(F)
    P = M.V[F]; ln = np.stack([np.linalg.norm(P[:, (k + 1) % 3] - P[:, k], axis=1) for k in range(3)], 1); L = ln.max(1); hgt = ar / np.maximum(L, 1e-9); bad = (hgt < 1.2e-3) & (hgt < L * .12)
    if bad.any():
        E = np.sort(np.vstack([W[:, [0, 1]], W[:, [1, 2]], W[:, [2, 0]]]), 1); key = E[:, 0].astype(np.int64) * (inv.max() + 1) + E[:, 1]; own = np.tile(np.arange(nf), 3); o = np.argsort(key, kind='stable'); ks, os_ = key[o], own[o]
        good = ~bad; k = ln.argmax(1)
        for _ in range(4):
            idx = np.where(~good)[0]
            if not len(idx): break
            got = []
            for f in idx:
                best = None
                for e in np.argsort(-ln[f]):
                    kk = key[f + e * nf]; a = np.searchsorted(ks, kk); 
                    while a < len(ks) and ks[a] == kk:
                        j = os_[a]; a += 1
                        if j != f and good[j] and (u[j] @ u[f] > .2 or hgt[f] < 2e-4) and (best is None or ar[j] > best[0]): best = (ar[j], j)
                    if best: break
                if best: got.append((f, best[1]))
            if not got: break
            for f, j in got: u[f] = u[j]; n[f] = u[j] * ar[f]; good[f] = True
    cv = W.ravel(); cf = np.repeat(np.arange(nf), 3); o = np.argsort(cv, kind='stable'); sv = cv[o]; s0 = np.flatnonzero(np.r_[True, sv[1:] != sv[:-1]]); lnn = np.diff(np.r_[s0, len(sv)]); grp = np.repeat(np.arange(len(s0)), lnn); N = np.zeros((nf * 3, 3)); c = np.cos(np.radians(angle))
    e0 = np.stack([P[:, 1] - P[:, 0], P[:, 2] - P[:, 1], P[:, 0] - P[:, 2]], 1); un = e0 / np.maximum(1e-12, np.linalg.norm(e0, axis=2))[..., None]; an = np.arccos(np.clip(-(un * np.roll(un, 1, 1)).sum(2), -1, 1)); wt = (an * np.sqrt(ar)[:, None]).ravel()      # corner angle and size
    for k in range(int(min(lnn.max(), 48))):
        t = s0[grp] + (np.arange(len(sv)) - s0[grp] + k) % lnn[grp]; ok = k < lnn[grp]; a, b = cf[o], cf[o[t]]; m = ok & ((u[a] * u[b]).sum(1) > c); N[o[m]] += u[b[m]] * wt[o[t][m]][:, None]
    N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; _soften(N, M.V[F.ravel()], np.repeat(np.isin(Mt.astype(str), SOFT), 3), P.mean(1)[(q0 := np.isin(Mt.astype(str), SOFT + ('gloss', 'gap')))], u[q0], ar[q0])
    PP = M.V[F.ravel()]; mats = sorted(set(Mt)); mi = {m: i for i, m in enumerate(mats)}; mm = np.repeat([mi[m] for m in Mt], 3)
    key = np.c_[np.round(PP / 1e-4), np.round(N * q), mm].astype(np.int64); _, first, inv2 = np.unique(key, axis=0, return_index=True, return_inverse=True); FF = inv2.ravel().reshape(-1, 3); w = (FF[:, 0] != FF[:, 1]) & (FF[:, 1] != FF[:, 2]) & (FF[:, 0] != FF[:, 2]); return PP[first], N[first], mm[first], FF[w], mats
_o = bikelib.finish
if hasattr(_o, 'plain'): _o.__globals__['_finish'] = _fin
else: bikelib.finish = _fin

def lampface(b, M, P, cells=(), where=None, rim='gloss', d=.004, s=(1, -1), face='clear', k=.95, r=0):
    """a lamp behind clear glass: dark rim, bright lens, lit cells [(z, y, half w, half h)] sunk into it"""
    w = where or (lambda p: p[:, 0] < .60)
    for q in s:
        o = A(mz(P, q)); c = o.mean(0); st(M, 'front', o, rim, d, r=r, wall=rim, lim=-.25, where=w); st(M, 'front', c + (o - c) * k, face, .003, r=r, wall=rim, lim=-.25, where=w)
        for z, y, hw, hh in cells: st(M, 'front', rounded([(z * q - hw, y - hh), (z * q + hw, y - hh), (z * q + hw, y + hh), (z * q - hw, y + hh)], min(hw, hh) * .5), 'lens', .010, wall='chrome', lim=-.3, where=w, taper=.25); st(M, 'front', rounded([(z * q - hw * .6, y - hh * .6), (z * q + hw * .6, y - hh * .6), (z * q + hw * .6, y + hh * .6), (z * q - hw * .6, y + hh * .6)], min(hw, hh) * .5), 'bulb', lim=-.3, where=w)

def ductf(b, P, H, xf, mat='paint2', t=.012, r=.006):
    """front frame of a duct, outline P and opening H as (z, y) of the right side; xf(y) = where it stands"""
    M = plate(rounded(P, r), 0, t, mat, .002, holes=[rounded(H, r)] if H else []); V = M.V.copy(); M.V = np.c_[[xf(v[1]) - v[2] for v in V], V[:, 1], V[:, 0]]; b.half.add(M)

SH = [(-.84,-1),(.55,-1),(.86,-.90),(1,-.62),(1,.20),(.92,.72),(.68,.94),(.30,1),(-.70,1),(-.95,.84),(-1,.4),(-1,-.80)]
def cov(b, S, mat='alu', step=.022, half=False):
    """heat shield or box along a pipe: S = [(x, y, z, half width, half height[, turn in degrees])], its section square to the run, rounded on the outside"""
    P = A([q[:3] for q in S], float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; R = []
    for q, e in zip(S, T):
        sd = A([0, 0, 1.]) - e * e[2]; sd /= np.linalg.norm(sd); up = np.cross(sd, e); up = up if up[1] > 0 else -up; t = np.radians(q[5] if len(q) > 5 else 0); sd, up = sd * np.cos(t) + up * np.sin(t), up * np.cos(t) - sd * np.sin(t); R.append([A(q[:3]) + sd * u * q[3] + up * v * q[4] for u, v in SH])
    M = loft(R, mat, (1, 1), step); (b.half if half else b.full).add(M); return M

def fin(b, P, a, c, h=.010, mat='paint', half=True):
    """thin blade along P = [(x, y, z)], from a ahead to c behind the line, h thick, thinner towards the front edge"""
    P = A(P, float); M = loft([[(x - a * k, y - h * .20, z), (x, y - h * .5 * k, z), (x + c, y - h * .5, z), (x + c, y + h * .5, z), (x, y + h * .5 * k, z), (x - a * k, y + h * .15, z)] for (x, y, z), k in zip(P, [.55] + [1] * (len(P) - 2) + [.5])], mat, (1, 1), .012); (b.half if half else b.full).add(M); return M

def leaf(b, P, t=.004, mat='black', half=True):
    """flat blade from its corner points in space"""
    P = A(P, float); n = np.cross(P[1] - P[0], P[-1] - P[0]); n /= np.linalg.norm(n); k = len(P); V = np.vstack([P + n * t / 2, P - n * t / 2]); F = [[0, i, i + 1] for i in range(1, k - 1)] + [[k, k + i + 1, k + i] for i in range(1, k - 1)] + [f for i in range(k) for j in [(i + 1) % k] for f in ([i, k + i, j], [j, k + i, k + j])]; M = Mesh(V, F, mat); (b.half if half else b.full).add(M); return M

def scut(SCR, yc):
    """front-view outline that frees the screen: along its edge up to yc (top of the cowl's ears), above that the whole width goes"""
    P = [tuple(SCR[0])]
    for a, c in zip(SCR, SCR[1:]):
        if c[1] <= yc: P.append(tuple(c)); continue
        k = (yc - a[1]) / max(1e-9, c[1] - a[1]); P.append((a[0] + (c[0] - a[0]) * max(0, k), yc)); break
    P += [(.34, yc), (.34, 1.32)]; return P + [(-z, y) for z, y in P[:0:-1]]

def bowl(M, view, c, w, h, mat='bulb', ring='chrome', where=None, n=18, k=.62, d=.006, lim=-.4):
    """round lamp insert: ring, sunk glass or lit bulb in the middle. c = (z, y), w and h half sizes; mat = bulb (burns) or lens (dark)"""
    E = lambda q: [(c[0] + np.cos(t) * w * q, c[1] + np.sin(t) * h * q) for t in np.arange(n) / n * 2 * np.pi]
    st(M, view, E(1), ring, lim=lim, where=where); st(M, view, E(.86), 'lens' if mat != 'lens' else 'gloss', d, wall=ring, lim=lim, where=where); st(M, view, E(k), mat, lim=lim, where=where)

def _chain(b, front, z=-.075, r=(.042, .100)):
    """drive chain link by link on the left, from the gearbox sprocket to a toothed ring on the rear wheel"""
    from shapely.geometry import Point; from shapely.ops import unary_union
    L = unary_union([Point(front[0], front[1]).buffer(r[0], 24), Point(b.ra, b.RR).buffer(r[1], 32)]).convex_hull.exterior; n = 2 * round(L.length / .01588 / 2); P = A([L.interpolate(i / n, normalized=True).coords[0] for i in range(n)]); C = Mesh()
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]; d = q - p; o = i % 2; C.add(box((0, 0, 0), (np.linalg.norm(d) * (1.12 if o else .92), .0118 if o else .0100, .0180 if o else .0125), 'metal' if o else 'dark', 0).rot('z', np.degrees(np.arctan2(d[1], d[0]))).move((*(p + q) / 2, z)))
    b.full.add(C); b.full.add(lathe([(.001, .006), (r[0] - .004, .006), (r[0] - .004, -.006), (.001, -.006)], 24, 'dark').move((front[0], front[1], z)))
    nt = 42; a = np.arange(nt * 4) / (nt * 4) * 2 * np.pi; R = np.tile([r[1] - .005, r[1] + .003, r[1] + .003, r[1] - .005], nt); b.wr.add(plate(np.c_[R * np.cos(a), R * np.sin(a)], z - .0028, z + .0028, 'metal', 0, holes=[[(.070 * np.cos(t), .070 * np.sin(t)) for t in np.arange(20) / 20 * 2 * np.pi]]))
SB.chain = _chain

import x_sb1 as _S1
_pad0 = _S1.pad
def pad(S, mat='seat', step=.022, crease=None):
    """seat cushion with the piping where its top meets the sides"""
    M = _pad0(S, mat, step, crease); w = .90
    for s in (1, -1): M.add(tube([(x, y - .0142, s * h * w) for x, y, h, lo in S], .0017, 'black', 6, .03))
    return M

def polycan(b, S, O, mat='metal', cap='metal', H=None, skew=0, r=.20, capd=.030, k=.90, deep=.06, step=.03):
    """silencer of any section: S = [(x, y, z, half width, half height, turn)] front to back, O = section in units (across, up), H = its opening in the end (units of the last section)"""
    P = A([q[:3] for q in S], float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; U = rounded(O, r, 5); U = U if Polygon(U).exterior.is_ccw else U[::-1]; h = rounded(H or [(u * .62, v * .62) for u, v in O], r * .7, 5); h = h if Polygon(h).exterior.is_ccw else h[::-1]
    def fr(i): e = T[i]; t = np.radians(S[i][5]) if len(S[i]) > 5 else 0; sd = A([0, 0, 1.]) - e * e[2]; sd /= np.linalg.norm(sd); up = np.cross(sd, e); up = up if up[1] > 0 else -up; return sd * np.cos(t) + up * np.sin(t), up * np.cos(t) - sd * np.sin(t), e
    def ring(q, i, f=1., off=0.): sd, up, e = fr(i); w, g = S[i][3:5]; z = skew if i in (-1, len(S) - 1) else 0; q = A(q) * f; return P[i] + e * off + q[:, :1] * w * sd + q[:, 1:2] * g * up - z * (q[:, 1:2] * g) * e
    M = loft([ring(U, i) for i in range(len(S))], mat, (1, 0), step); sd, up, e = fr(-1); C = loft([ring(U, -1, 1.015, -.004), ring(U, -1, 1.015, .010), ring(U, -1, k, .010 + capd)], cap, (0, 0), .02, crease=(1,)); m = C.V[C.F].mean(1) - P[-1]; C._fix((fnorm(C.V, C.F) * (m - (m @ e)[:, None] * e)).sum() < 0); M.add(C)
    sd, up, e = fr(-1); w, g = S[-1][3:5]; o = .010 + capd; E = plate(A(U) * [w * k, g * k], -.003, 0, cap, 0, holes=[A(h) * [w, g]]); V = E.V.copy(); Q = lambda V: P[-1] + e * o + V[:, :1] * sd + V[:, 1:2] * up + (V[:, 2:3] - skew * V[:, 1:2]) * e; E.V = Q(V); E._fix(np.cross(sd, up) @ e < 0); M.add(E)
    I = loft([ring(h, -1, 1.0, o + .001), ring(h, -1, .97, o - .004), ring(h, -1, .97, o - deep)], 'exh', (0, 1), .05); c = ring(h, -1, 1., o).mean(0); N = fnorm(I.V, I.F); m = I.V[I.F].mean(1) - c; rad = m - (m @ e)[:, None] * e; I._fix((N * rad).sum() > 0); M.add(I); lip = ring(h, -1, 1.0, o + .001); M.add(tube([*lip, lip[0]], .0022, cap, 6, .010))
    b.full.add(M); a = Polygon(A(h) * [w, g]).area; c = c + e * .002; b.meta['exh'] = b.meta.get('exh', []) + [[round(float(v), 4) for v in c] + [round(float(2 * np.sqrt(a / np.pi) * .97), 4)]]; b.meta['exdir'] = [round(float(v), 3) for v in e]; return M

# the shared rider imports every kit module, some of which put their own pruning and shading in place: take ours back while saving
def _save(s, path, rays=40, _s=SB.save):
    import sys, os; r = sys.modules.get('x_rider'); path = path.replace('.bin', '_.bin') if os.environ.get('NR') == '1' else path; old = bikelib.prune, bikelib.finish; bikelib.prune = prune2
    if r: r._finish = _fin; bikelib.finish = r.finish
    else: bikelib.finish = _fin
    try: return _s(s, path, rays)
    finally: bikelib.prune, bikelib.finish = old
SB.save = _save
