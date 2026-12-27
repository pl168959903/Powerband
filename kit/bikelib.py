# Building blocks for motorcycles and scooters. See SPEC.md.
from carlib import *
from scipy.interpolate import RBFInterpolator

def se(n, w, h, p=2.4, q=None):
    """rounded section: points round a shape 2w wide (z) and h[0]..h[1] high (y); p = squareness (2 = ellipse)"""
    a = np.arange(n) / n * 2 * np.pi; c, s = np.cos(a), np.sin(a); q = q or p; return np.c_[np.sign(s) * abs(s) ** (2 / q), np.sign(c) * abs(c) ** (2 / p) * w], (h[0] + h[1]) / 2, (h[1] - h[0]) / 2

def body(S, mat='paint', n=36, step=.02, caps=(1, 1), crease=()):
    """lofted body along x from sections (x, y low, y high, half width[, squareness, z half width at the top as a share, height of the widest point 0..1])"""
    R = []
    for q in S:
        x, lo, hi, w = q[:4]; p = q[4] if len(q) > 4 and q[4] else 2.5; tp = q[5] if len(q) > 5 and q[5] is not None else 1; k = q[6] if len(q) > 6 else .5
        a = np.arange(n) / n * 2 * np.pi; c, s = np.cos(a), np.sin(a); y = np.sign(s) * abs(s) ** (2 / p); z = np.sign(c) * abs(c) ** (2 / p) * w; z = z * np.where(y > 0, 1 - (1 - tp) * np.maximum(y, 0) ** 1.5, 1); m = lo + (hi - lo) * k; R.append(np.c_[np.full(n, x), np.where(y > 0, m + y * (hi - m), m + y * (m - lo)), z])
    return loft(R, mat, caps, step, crease=crease)

def panel(P, Z, mat='paint', t=.004, step=.022, r=.004, inner='black', smoothed=False, holes=()):
    """fairing panel: outline P traced in the side view; Z = [(x, y, z)] says how far out it stands at a few places (smooth in between). One side, mirrored later"""
    P = curve(P, .015, closed=True) if smoothed else rounded(P, r); Z = A(Z, float); lo, hi = P.min(0) - .02, P.max(0) + .02; nx, ny = [max(4, int((hi[i] - lo[i]) / step) + 1) for i in (0, 1)]; X, Y = np.meshgrid(np.linspace(lo[0], hi[0], nx), np.linspace(lo[1], hi[1], ny)); q = np.c_[X.ravel(), Y.ravel()]
    f = RBFInterpolator(Z[:, :2], Z[:, 2], kernel='thin_plate_spline', degree=1 if len(Z) > 3 else -1, smoothing=1e-6); V = np.c_[q, f(q)].reshape(ny, nx, 3); M = grid(V, mat); M._fix(fnorm(M.V, M.F)[:, 2].sum() < 0); on = np.ones(len(M.F), bool); ins = split(M, psd(M.V[:, :2], P), on); M.F = M.F[ins]; M.M = M.M[ins]
    for h in holes: ins = split(M, psd(M.V[:, :2], rounded(h, r)), np.ones(len(M.F), bool)); M.F = M.F[~ins]; M.M = M.M[~ins]
    F = M.F; E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; N = vnorm(M.V, F); n = len(M.V); V2 = M.V - N * t; a, b = rim[:, 0], rim[:, 1]
    W = np.vstack([np.stack([a, a + n, b], 1), np.stack([b, a + n, b + n], 1)]); return Mesh_(np.vstack([M.V, V2]), [(F, M.M), (F[:, ::-1] + n, np.array([inner] * len(F), dtype=object)), (W, np.array([mat] * len(W), dtype=object))])

def Mesh_(V, L): o = Mesh(); o.V = V; o.F = np.vstack([a for a, _ in L]); o.M = np.concatenate([b for _, b in L]); return o

def guard(cx, cy, R, a0, a1, w, mat='paint', t=.004, side=.35, n=26, crown=.35, taper=0):
    """mudguard over a wheel: from angle a0 to a1 (degrees, 0 = back, 90 = top, 180 = front), half width w, sides reaching down by `side` x w"""
    a = np.radians(np.linspace(a0, a1, n)); u = np.linspace(-1, 1, 13); S = []
    for i, k in enumerate(a):
        ww = w * (1 - taper * abs(2 * i / (n - 1) - 1) ** 2.5); r = R - np.maximum(0, abs(u) - .72) / .28 * side * w - crown * ww * u ** 2 * .5; S.append(np.c_[cx + np.cos(k) * r, cy + np.sin(k) * r, u * ww])
    S = np.array(S); M = grid(S, mat); c = A([cx, cy, 0]); M._fix((fnorm(M.V, M.F) * (M.V[M.F].mean(1) - c)).sum() < 0); N = vnorm(M.V, M.F); B = Mesh(M.V - N * t, M.F[:, ::-1], 'black'); M.add(B); return M

class Bike(Car):
    """one motorcycle; x back from the front tyre's foremost point, z=0 the middle. Everything in .half is mirrored; .full is not"""
    def __init__(s, id, L, wb, fa, tyreF, tyreR): Car.__init__(s, id, L, wb, fa, 0, 0, tyreF, tyreR); s.meta['bike'] = 1
    def wheels(s, WF, WR=None, discF=.16, discR=.11, twin=True, dz=.062, sprocket=.095, spz=-.075, rearside=1, cal='gold', chain=True, wave=False, discmat='disc'):
        """twin: two front discs; rearside: 1 = rear disc on the right"""
        WR = WR or WF; cen = lambda q: dict(dish=tyre_r(q)[0] / 2 * .86 - .013, tip=tyre_r(q)[0] / 2 * .86 - .015); s.wf, i = wheel(s.tyF, {'hub': .05, 'nuts': 0, **WF, **cen(s.tyF)}, 0, True); s.wr, j = wheel(s.tyR, {'hub': .06, 'nuts': 0, **WR, **cen(s.tyR)}, 0, True); w = s.wf
        for W, info in ((s.wf, i), (s.wr, j)):     # the spokes are drawn once on the outside; put them in the middle so that both sides look alike
            hub = lathe([(.0, -info['w'] / 2 * .9), (.028, -info['w'] / 2 * .9), (.034, -info['w'] / 2 * .7), (.030, 0), (.034, info['w'] / 2 * .7), (.028, info['w'] / 2 * .9), (.0, info['w'] / 2 * .9)], 24, WF.get('mat', 'rim')); W.add(hub)
        def disc(R, z, W, inner=.62): t = .0025; W.add(lathe([(R * inner, z - t), (R, z - t), (R, z + t), (R * inner, z + t), (R * inner, z - t)], 56, discmat)); W.add(lathe([(.03, z - t * .8), (R * (inner + .04), z - t * .8), (R * (inner + .04), z + t * .8), (.03, z + t * .8)], 10, 'dark'))
        if discF:
            for z in ((dz, -dz) if twin else (dz * (1 if twin is not None else -1),)): disc(discF, z, s.wf)
        if discR: disc(discR, .06 * rearside, s.wr)
        if chain: s.wr.add(lathe([(.03, spz - .003), (sprocket, spz - .003), (sprocket, spz + .003), (.03, spz + .003)], 40, 'dark'))
        s.zf = s.zr = 0; s.dz = dz; s.twin = twin; s.discF = discF
        if discF and cal:
            for z in ((dz, -dz) if twin else (dz,)): s.full.add(caliper(s.fa, s.RF, z + .012, discF, 25, cal, .12, .075, .05).move((0, 0, 0)))
        if discR and cal: s.full.add(caliper(s.ra, s.RR, .06 * rearside + .01, discR, 20, 'black', .07, .05, .035))
    def fork(s, top, usd=True, z=.105, mat='gold', d=.055, off=.03, stan='chrome', guard=None, low='black'):
        """front fork from the axle to `top` = (x, y) at the upper clamp. Also sets the steering line used by bars"""
        a = A([s.fa, s.RF]); b = A(top, float); u = (b - a) / np.linalg.norm(b - a); L = np.linalg.norm(b - a); f = A([-u[1], u[0]]); f = f if f[0] < 0 else -f; a2 = a - f * off * .0; p = lambda t: (*(a2 + u * t), z); s.ax_u, s.ax_top = u, b
        if usd: s.half.add(tube([p(.03), p(L * .52)], d * .40, stan, 16, .3)); s.half.add(tube([p(L * .50), p(L * .52), p(L)], [d * .48, d * .54, d * .54], mat, 18, .3)); s.half.add(tube([p(L * .49), p(L * .505)], d * .6, mat, 18, .3))
        else: s.half.add(tube([p(L * .42), p(L)], d * .37, stan, 16, .3)); s.half.add(tube([p(.0), p(L * .30), p(L * .46)], [d * .46, d * .54, d * .52], mat, 18, .3))
        s.half.add(box((a[0] + (0 if usd else .012), a[1] + .01, z * .97), (.075, .10, .035), low, .008)); s.full.add(tube([(a[0], a[1], -z - .025), (a[0], a[1], z + .025)], .011, 'metal', 14, .3))
        for t in (L * .70, L - .03): c = a2 + u * t - f * .018; s.full.add(plate(rounded([(-.035, -z - .03), (.03, -z - .03), (.045, -.05), (.045, .05), (.03, z + .03), (-.035, z + .03)], .012), -.013, .013, 'black', .003).rot('x', -90).rot('z', np.degrees(np.arctan2(-u[0], u[1])) * 1).move((c[0], c[1], 0)))
        s.fz = z
    def bars(s, kind='clip', w=.35, y=None, x=None, rise=.04, back=.10, mat='black', grip='rubber', end='metal', mirror=None, mmat='gloss', mz=None, my=.16, mx=-.05, tilt=.05):
        """clip-ons, flat or raised bar. w = half width. mirror: None, 'bar' round or 'arm' on the bar, 'fair' = you place it yourself"""
        b = s.ax_top; x = b[0] + .02 if x is None else x; y = b[1] + (.01 if kind == 'clip' else .05) if y is None else y; z0 = s.fz
        if kind == 'clip': P = [(x, y, z0), (x + .015, y, z0 + .05), (x + back, y - tilt, w)]
        else: P = [(x, y, 0), (x, y, .06), (x + .01, y + rise * .7, .13), (x + .02, y + rise, .19), (x + back, y + rise - .02, w)]
        s.half.add(tube(P, .0125, mat, 10, .03)); e = A(P[-1]); q = A(P[-2]); d = (e - q) / np.linalg.norm(e - q); g0 = e - d * .125; s.half.add(tube([g0, e], .0175, grip, 14, .05)); s.half.add(tube([e, e + d * .022], [.0165, .013], end, 14, .05)); s.half.add(tube([g0 - d * .05, g0 - d * .005], .021, 'black', 12, .03))
        s.half.add(tube([g0 + (-.045, .005, 0), g0 + d * .06 + (-.07, 0, 0), e + (-.055, -.005, .01)], [.007, .0065, .006], 'dark', 8, .03)); s.half.add(tube([g0 - d * .03 + (-.01, 0, 0), g0 + (-.045, .005, 0)], .013, 'black', 8, .03)); s.hand = [float(v) for v in (e - d * .065)]
        if mirror in ('bar', 'arm'):
            zz = mz or w * .92; m = A([x + back + mx, y + rise + my, zz]); s.half.add(tube([g0 - d * .03, (g0 + m) / 2 + (0, .03, 0), m + (0, -.02, 0)], .006, 'black', 8, .04)); s.half.add(mirror_shell(m[0], m[1], m[2], .035, .10 if mirror == 'bar' else .085, .10 if mirror == 'bar' else .16, mmat))
    def lamp(s, x, y, r=.09, z=0, depth=.12, shell='black', lens='clear', half=False, ring='chrome'):
        """round headlamp facing forwards"""
        M = lathe([(.001, depth), (r * .55, depth * .93), (r * .92, depth * .5), (r, .015), (r * 1.03, .0)], 40, shell, 'x'); M.add(lathe([(r * 1.03, 0), (r * 1.03, -.012), (r * .95, -.016), (r * .93, -.008)], 40, ring, 'x')); a = np.linspace(0, .93, 8); M.add(lathe([(r * k + .0004, -.012 - .018 * (1 - k * k)) for k in a], 40, lens, 'x')); M.add(ball((.006, 0, 0), r * .30, 'bulb', 14)); (s.half if half else s.full).add(M.move((x, y, z)))
    def rider(s, hip, shoulder, head, foot, knee=None, hand=None, elbow=.10, suit='skin', trim='skin2', helmet='paint4', wide=1.0, face=0, jet=False, lean=0):
        """rider: (x, y) of hip and shoulder joints and of the helmet's centre; foot = (x, y, z) of the sole's middle; hands go to the grips. face = how far the head looks down, degrees"""
        hip, sh = A(hip, float), A(shoulder, float); hand = A(hand if hand is not None else s.hand, float); foot = A(foot, float); hz, sz = .10 * wide, .185 * wide
        d = sh - hip; L = np.linalg.norm(d); u = d / L; nrm = A([u[1], -u[0]]); S = []                 # back = nrm side
        for t, w, dp, bk, sq in ((-.17, .10, .06, .0, 2.2), (-.10, .165, .125, .02, 2.4), (.05, .17, .13, .025, 2.6), (.30, .150, .115, .03, 2.6), (.55, .170, .125, .045, 2.6), (.80, .192, .125, .05, 2.6), (.97, .175, .10, .035, 2.4), (1.10, .10, .075, .005, 2.2), (1.18, .058, .058, -.01, 2)):
            a = np.arange(28) / 28 * 2 * np.pi; c, q = np.cos(a), np.sin(a); c, q = np.sign(c) * abs(c) ** (2 / sq), np.sign(q) * abs(q) ** (2 / sq); m = hip + u * L * t; S.append(np.c_[m[0] + nrm[0] * (q * dp + bk), m[1] + nrm[1] * (q * dp + bk), c * w * wide])
        s.full.add(loft(S, suit, (1, 1), .03)); H3 = A([hip[0] + .02 * 0, hip[1] - .02, hz]); d2 = foot + [0.02, .09, 0] - H3; D = np.linalg.norm(d2); l1, l2 = .44, .45
        def joint(a, b, l1, l2, bend):
            v = b - a; D = min(np.linalg.norm(v), (l1 + l2) * .995); e = v / np.linalg.norm(v); k = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(0, l1 * l1 - k * k)); w = A(bend, float); w = w - e * (w @ e); return a + e * k + w / np.linalg.norm(w) * h
        ank = foot + [.03, .085, 0]; kn = A(knee, float) if knee is not None else joint(H3, ank, l1, l2, (-1, .35, .35)); limb = lambda P, R, m, n=16: s.half.add(tube(P, R, m, n, .025))
        th = lambda k: H3 + (kn - H3) * k; limb([H3 + (kn - H3) * -.12, th(.15), th(.55), th(.9), kn, kn + (ank - kn) * .12], [.075, .098, .083, .066, .064, .058], suit, 18); sn = lambda k: kn + (ank - kn) * k; limb([sn(.02), sn(.3), sn(.62), sn(1.0)], [.058, .062, .050, .044], suit); s.half.add(ball(kn + (kn - (H3 + ank) / 2) * .10, (.042, .05, .045), trim, 14))
        limb([sn(.55), sn(.8), sn(1.0) + (0, -.02, 0)], [.058, .054, .052], 'gloss'); b = foot; s.half.add(loft([[(b[0] + x, b[1] + y, b[2] + z) for y, z in [(0, -w), (0, w), (h * .6, w * .95), (h, w * .5), (h, -w * .5), (h * .6, -w * .95)]] for x, w, h in ((.09, .030, .06), (.05, .038, .10), (-.03, .042, .085), (-.10, .046, .06), (-.165, .034, .04), (-.18, .018, .03))], 'gloss', (1, 1), .02))
        S3 = A([sh[0] - .0, sh[1] + .01, sz]); wr = hand + [.03, .012, 0]; el = joint(S3, wr, .31, .28, (.55, -.75, .55 + elbow * 3)); limb([S3 + (-.0, .0, -.07), S3, S3 + (el - S3) * .5, el], [.075, .078, .056, .049], suit); limb([el, el + (wr - el) * .35, wr], [.050, .049, .034], suit); s.half.add(ball(el + (el - (S3 + wr) / 2) * .10, .042, trim, 12)); s.half.add(ball(S3 + (.0, .02, .015), (.072, .062, .066), trim, 16))
        s.half.add(tube([wr, wr + (hand - wr) * .6, hand + (-.02, .008, 0)], [.040, .044, .040], 'gloss', 12, .02)); s.half.add(ball(hand + (-.012, .004, 0), (.040, .032, .052), 'gloss', 14))
        h = A([head[0], head[1], 0.]); r = .137; G = Mesh(); a = np.arange(40) / 40 * 2 * np.pi; ys = np.linspace(-1, 1, 25); R = []
        for y in ys: k = np.sqrt(max(0, 1 - abs(y) ** 2.3)); fx = 1.10 if y < .1 else 1.10 - .06 * y; ch = -.16 * np.clip(-(y + .15), 0, 1); R.append(np.c_[np.where(np.cos(a) < 0, np.cos(a) * r * (fx - ch * .55), np.cos(a) * r * 1.10) * max(k, .02 if y > 0 else .55), np.full(40, y * r * (1.0 if y > 0 else .98)), np.sin(a) * r * .90 * max(k, .02 if y > 0 else .55)])
        W = np.array(R); G = grid(np.concatenate([W, W[:, :1]], 1), helmet); orient(G); stamp(G, 'side', [(-.30, -.028), (-.045, -.05), (-.015, .018), (-.05, .072), (-.30, .075)], 'tint' if not jet else 'screen', .003, r=.01, lim=-2, where=lambda p: p[:, 0] < -.01); G.rot('z', face).move(h); s.full.add(G); s.full.add(tube([(hip[0] + u[0] * L * 1.0, hip[1] + u[1] * L * 1.0, 0), ((hip[0] + u[0] * L + h[0]) / 2 + .02, (hip[1] + u[1] * L + h[1]) / 2 - .02, 0), (h[0] + .025, h[1] - r * .45, 0)], [.075, .064, .060], suit, 16, .05)); s.meta['eye'] = [float(h[0] - .10), float(h[1] + .005), 0.]
    # ---- engines: (x, y) = crankshaft
    def inline(s, x, y, n=4, bore=.078, tilt=30, h=.30, wide=None, mat='case', head='case', cover='gloss', fins=False, chainx=1, crank=.115, gear=.15):
        """transverse engine with n cylinders leaning forwards by tilt degrees; returns the exhaust ports"""
        w = wide or (n * bore * 1.16 + .06) / 2; M = Mesh(); a = -tilt; C = lambda P, z0, z1, m, b=.006: plate(P, z0, z1, m, b)
        M.add(C(curve([(-crank, -.02), (-crank * .8, crank * .8), (0, crank * .95), (gear * 1.1, crank * .9), (gear * 1.75, crank * .55), (gear * 1.8, -.03), (gear * 1.2, -crank * .75), (gear * .3, -crank * 1.15), (-crank * .7, -crank * .9)], .02, closed=True), -w - .015, w + .015, mat, .015)); M.add(C(rounded([(-crank * .5, -crank * .8), (gear * 1.1, -crank * .7), (gear * .9, -crank * 1.75), (-crank * .1, -crank * 1.85)], .02), -w * .55, w * .55, 'dark', .01))
        B = C(rounded([(-.072, crank * .5), (.072, crank * .5), (.070, h * .70), (-.070, h * .70)], .006), -w, w, mat, .006)
        if fins:
            for i in range(9): yy = crank * .85 + (h * .72 - crank * .85) * i / 8; B.add(box((0, yy, 0), (.20, .005, 2 * w + .035), mat, .001))
        B.add(C(rounded([(-.078, h * .70), (.078, h * .70), (.088, h * .86), (.055, h), (-.055, h), (-.088, h * .86)], .012), -w - .004, w + .004, head, .008)); B.rot('z', -a); M.add(B)
        for z, sg, R in ((w + .012, 1, crank * .80), (-w - .012, -1, crank * .86)): M.add(lathe([(.001, .030), (R * .55, .030), (R * .8, .024), (R * .98, .010), (R, 0), (R, -.02)], 36, cover).scale((1, 1, sg)).move((gear * .95 if sg > 0 else 0, .0, z))); M.add(lathe([(.001, .036), (R * .36, .035), (R * .4, .026)], 24, 'metal').scale((1, 1, sg)).move((gear * .95 if sg > 0 else 0, 0, z)))
        s.full.add(M.move((x, y, 0))); t = np.radians(tilt); pit = (2 * w - .05) / max(1, n); ports = []
        for i in range(n): z = (i - (n - 1) / 2) * pit; l = h * .82; ports.append((x - np.sin(t) * l - np.cos(t) * .085, y + np.cos(t) * l - np.sin(t) * .085, z))
        s.crank = (x, y); s.ew = w; return ports
    def vtwin(s, x, y, ang=(-22.5, 22.5), bore=.09, h=.34, mat='case', head='alu', cover='chrome', fins=True, crank=.12, w=.10, off=.0, rocker=True):
        """V engine along the bike; ang = lean of each cylinder from upright (minus = forwards). Returns the exhaust ports (front, rear)"""
        M = Mesh(); M.add(plate(curve([(-crank, 0), (-crank * .7, crank * .75), (0, crank), (crank * 1.4, crank * .75), (crank * 2.1, crank * .2), (crank * 1.9, -crank * .7), (0, -crank * 1.05), (-crank * .75, -crank * .75)], .02, closed=True), -w, w, mat, .014)); R = crank * .86
        for sg in (1, -1): M.add(lathe([(.001, .032), (R * .6, .032), (R * .86, .024), (R, .008), (R, -.02)], 40, cover).scale((1, 1, sg)).move((crank * .12 if sg < 0 else crank * .5, 0, sg * w)))
        ports = []
        for k, a in enumerate(ang):
            B = tube([(0, crank * .6, 0), (0, h * .72, 0)], bore * .62, mat, 28, .4)
            if fins:
                for i in range(11): yy = crank * .95 + (h * .90 - crank * .95) * i / 10; r = bore * (1.02 if yy < h * .7 else 1.08); B.add(plate(rounded([(-r, -r * .86), (r, -r * .86), (r, r * .86), (-r, r * .86)], .02), -.0022, .0022, head if yy > h * .68 else mat).rot('x', 90).move((0, yy, 0)))
            B.add(plate(rounded([(-bore * .85, -bore * .8), (bore * .85, -bore * .8), (bore * .85, bore * .8), (-bore * .85, bore * .8)], .025), h * .70, h * .92, head, .008).rot('x', -90))
            if rocker: B.add(plate(rounded([(-bore * .8, -bore * .72), (bore * .8, -bore * .72), (bore * .8, bore * .72), (-bore * .8, bore * .72)], .03), h * .90, h * 1.06, cover, .02).rot('x', -90))
            B.rot('z', -a); z = (off if k else -off); M.add(B.move((0, 0, z))); t = np.radians(a); l = h * .80; sd = -1 if k == 0 else 1; ports.append((x + np.sin(t) * l + sd * np.cos(t) * bore * .75, y + np.cos(t) * l - sd * np.sin(t) * bore * .75, z + w * .35))
        s.full.add(M.move((x, y, 0))); s.crank = (x, y); s.ew = w; return ports
    def pipes(s, ports, to, r=.019, mat='titan', via=None, sweep=.10, drop=None):
        """header pipes from each port down to a collector at `to` = (x, y, z)"""
        to = A(to, float); n = len(ports)
        for i, p in enumerate(ports): p = A(p, float); k = (i - (n - 1) / 2); m = A(via, float) if via is not None else A([p[0] - sweep * .8, p[1] - (p[1] - to[1]) * .55, p[2]]); s.full.add(tube([p + (.02, .01, 0), p + (-sweep * .45, -.03, 0), m, A([to[0] - .14, to[1] + .01, p[2] * .5 + to[2] * .5]), to + (0, 0, k * r * .9)], r, mat, 12, .03))
        s.full.add(tube([to + (-.03, 0, 0), to + (.03, 0, 0)], r * 1.9, mat, 14, .05))
    def can(s, P, r, mat='titan', cap='carbon', tip='dark', sq=0, n=28, d=None, flat=1.0, inlet=None):
        """silencer along P (front to back): the shell, an end cap and the outlet. d = outlet diameter; flat = height against width"""
        P = A(P, float); e = (P[-1] - P[-2]) / np.linalg.norm(P[-1] - P[-2]); M = tube([P[0], P[0] + (P[1] - P[0]) * .06, *P[1:-1], P[-1]], [r * .55, r, *[r] * (len(P) - 2), r], mat, n, .04); M.add(tube([P[-1] - e * .004, P[-1] + e * .02, P[-1] + e * .035], [r * 1.015, r * .98, r * .72], cap, n, .03, (0, 1))); d = d or r * 1.0
        T = lathe([(d / 2, -.03), (d / 2, .012), (d / 2 - .003, .014), (d / 2 - .005, .010), (d / 2 - .005, -.028), (.0005, -.028)], 28, tip, 'x'); T.M[-28 * 4:] = 'exh'; b = np.degrees(np.arctan2(e[1], e[0])); y = -np.degrees(np.arcsin(np.clip(e[2], -1, 1))); T.rot('z', b).rot('y', y).move(P[-1] + e * .036); M.add(T)
        if flat != 1: M.V[:, 1] = P[0][1] + (M.V[:, 1] - np.interp(M.V[:, 0], [P[0][0], P[-1][0]], [P[0][1], P[-1][1]])) * flat + np.interp(M.V[:, 0], [P[0][0], P[-1][0]], [0, P[-1][1] - P[0][1]])
        s.full.add(M); o = P[-1] + e * .05; s.meta['exh'] = s.meta.get('exh', []) + [[round(float(o[0]), 4), round(float(o[1]), 4), round(float(o[2]), 4), round(float(d), 4)]]; s.meta['exdir'] = [round(float(e[0]), 3), round(float(e[1]), 3), round(float(e[2]), 3)]
    def swingarm(s, piv, single=0, mat='alu', h=(.075, .055), z=(.10, .125), t=.03, arch=0):
        """from the pivot (x, y) to the rear axle; single: 0 = both sides, 1 = arm on the right, -1 = on the left"""
        ax = (s.ra, s.RR); m = ((piv[0] + ax[0]) / 2, (piv[1] + ax[1]) / 2 + arch); S = lambda zz, sg: loft([[(p[0], p[1] - hh / 2, q * sg), (p[0], p[1] + hh / 2, q * sg), (p[0], p[1] + hh / 2 * .9, (q - t) * sg), (p[0], p[1] - hh / 2 * .9, (q - t) * sg)] for p, hh, q in ((piv, h[0], z[0]), (m, h[0] * 1.05, (z[0] + z[1]) / 2 + .003), (ax, h[1], z[1]), ((ax[0] + .05, ax[1]), h[1] * .8, z[1]))], mat, (1, 1), .03)
        if single: s.full.add(S(z, single)); s.full.add(lathe([(.001, .05), (.05, .05), (.075, .02), (.078, -.03), (.05, -.05)], 32, mat).scale((1, 1, single)).move((*ax, single * (z[1] - .03))))
        else: s.half.add(S(z, 1)); s.half.add(box((ax[0] + .02, ax[1], z[1] - .012), (.075, .05, .03), 'black', .006)); s.full.add(tube([(ax[0], ax[1], -z[1] - .012), (ax[0], ax[1], z[1] + .012)], .012, 'metal', 14, .3))
        s.full.add(box((piv[0] + .09, piv[1], 0), (.10, .07, 2 * z[0] - .03), mat, .012)); s.full.add(tube([(piv[0], piv[1], -z[0] - .02), (piv[0], piv[1], z[0] + .02)], .016, 'metal', 12, .3))
    def chain(s, front, z=-.075, r=(.040, .095)):
        """drive chain from the output sprocket at `front` (x, y) to the rear wheel"""
        a, b = A(front, float), A([s.ra, s.RR]); t = A([b[0] - a[0], b[1] - a[1]]); t /= np.linalg.norm(t); n = A([-t[1], t[0]]); P = []
        for sg in (1, -1): p, q = a + n * r[0] * sg, b + n * r[1] * sg; s.full.add(box((0, 0, 0), (np.linalg.norm(q - p), .013, .014), 'dark', .002).rot('z', np.degrees(np.arctan2(*(q - p)[::-1]))).move((*(p + q) / 2, z)))
        s.full.add(lathe([(.001, .006), (r[0], .006), (r[0], -.006), (.001, -.006)], 24, 'dark').move((*a, z)))
    def shock(s, a, b, z=0, r=.032, mat='spring', turns=8, both=False):
        """coil spring from a to b (x, y)"""
        a, b = A(a, float), A(b, float); L = np.linalg.norm(b - a); u = (b - a) / L; M = tube([(0, 0, 0), (L, 0, 0)], r * .42, 'chrome', 12, .2); M.add(tube([(0, 0, 0), (L * .45, 0, 0)], r * .62, 'black', 14, .2)); t = np.linspace(0, 1, turns * 12); M.add(tube(np.c_[L * (.12 + .74 * t), np.cos(t * turns * 2 * np.pi) * r * .92, np.sin(t * turns * 2 * np.pi) * r * .92], r * .17, mat, 7, .012)); M.rot('z', np.degrees(np.arctan2(u[1], u[0]))).move((a[0], a[1], z)); (s.half if both else s.full).add(M)
    def pegs(s, x, y, z=.17, mat='metal'): s.half.add(tube([(x, y, z), (x, y, z + .075)], .012, mat, 10, .05)); s.half.add(loft([[(x + a, y + b, z - .01 + c) for a, b in ((-.012, -.02), (.02, -.02), (.05, .10), (.02, .10))] for c in (0, .008)], 'dark', (1, 1), .05)); s.foot = (x + .02, y + .012, z + .05)
    def save(s, path, rays=40):
        xm = s.fa + s.wb / 2; prune(s.half) if len(s.half.F) else 0; prune(s.full); occ = s.half.copy().add(s.half.mirror()).add(s.full); allm = occ.copy()
        for x, y, W in ((s.fa, s.RF, s.wf), (s.ra, s.RR, s.wr)): allm.add(W.copy().move((x, y, 0)))
        parts = {}
        for name, M in (('half', s.half), ('full', s.full)):
            if not len(M.F): continue
            P, N, mt, F, mats = finish(M); parts[name] = (P * [-1, 1, 1] + [xm, 0, 0], N * [-1, 1, 1], mt, F[:, ::-1], mats, shade(P, N, allm, rays))
        for name, W in (('wf', s.wf), ('wr', s.wr)): P, N, mt, F, mats = finish(W); parts[name] = (P * [-1, 1, 1], N * [-1, 1, 1], mt, F[:, ::-1], mats, shade(P, N, W, 24, floor=False))
        m = s.meta; m.update(id=s.id, L=s.L, ax=[round(s.wb / 2, 4), round(-s.wb / 2, 4)], z=None, R=[round(s.RF, 4), round(s.RR, 4)], exh=[[round(xm - p[0], 4), *p[1:]] for p in m.get('exh', [])], nose=round(xm, 3), tail=round(xm - s.L, 3), bars=[round(float(xm - s.ax_top[0]), 4), round(float(s.ax_top[1]), 4), s.hand[2]] if hasattr(s, 'ax_top') else None)
        for k in ('eye',):
            if k in m: m[k] = [round(xm - m[k][0], 4), *m[k][1:]]
        return pack(parts, m, path)
