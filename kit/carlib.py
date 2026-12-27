# Building blocks for cars (and wheels for everything). See SPEC.md for how a car file uses them.
from kit import *

def tyre_r(s): w, r = s.upper().replace('ZR', 'R').split('/'); a, d = r.replace('-', 'R').split('R')[:2]; return float(w) / 1e3, float(d) * .0254 / 2, float(d) * .0254 / 2 + float(w) / 1e3 * float(a) / 100
def tyre(size, moto=False, n=64, letters=False):
    w, r, R = tyre_r(size); h = w / 2; s = R - r
    if moto:      # round crown
        a = np.linspace(-1, 1, 15); pr = [(r + .004, -h * .62), (r + s * .3, -h * .86)] + [(R - (1 - np.sqrt(np.maximum(0, 1 - (abs(x) * .93) ** 2))) * s * .95, x * h) for x in a] + [(r + s * .3, h * .86), (r + .004, h * .62)]
    else:
        c = min(.02, s * .28); pr = [(r + .002, -h * .86), (r + s * .22, -h * .985), (r + s * .55, -h * 1.0), (R - c * 1.3, -h * .965), (R - c * .35, -h * .9), (R - .002, -h * .8), (R, -h * .55)]
        for g in (-.32, 0, .32): pr += [(R, h * g * 1.0 - .006), (R - .007, h * g - .005), (R - .007, h * g + .005), (R, h * g + .006)]
        pr += [(R, h * .55), (R - .002, h * .8), (R - c * .35, h * .9), (R - c * 1.3, h * .965), (r + s * .55, h * 1.0), (r + s * .22, h * .985), (r + .002, h * .86)]
    M = lathe(pr, n, 'tyre'); c = M.V[M.F].mean(1); M._fix((fnorm(M.V, M.F)[:, :2] * c[:, :2]).sum() < 0); return M, w, r, R          # faces outwards

def arm(path, mat, thick=.02, n=None):
    """one spoke: path = [(radius, angle in degrees, width, z of the face, depth)] ; bevelled front edges"""
    S = []
    for q in path:
        r, a, w, z = q[:4]; t = q[4] if len(q) > 4 else thick; b = min(.3 * w, .006); a = np.radians(a); er, et = np.array([np.cos(a), np.sin(a), 0]), np.array([-np.sin(a), np.cos(a), 0]); c = er * r
        S.append([c + et * x + np.array([0, 0, y]) for x, y in [(-w / 2, z - b), (-w / 2 + b, z), (w / 2 - b, z), (w / 2, z - b), (w / 2 * .8, z - t), (-w / 2 * .8, z - t)]])
    return loft(S, mat, (0, 0), .03)

def wheel(size, W, disc=.17, moto=False, seg=64, side=1):
    """W: dict(n spokes, kind or arms, mat, w spoke width, hub radius, dish = how far the centre sits behind the lip, lip, nuts, cap). side: which way a swept design turns"""
    M, w, r, R = tyre(size, moto, seg); mat = W.get('mat', 'rim'); lipm = W.get('lipmat', mat); f = w / 2 * .86; lip = W.get('lip', .012); dish = W.get('dish', .035); hub = W.get('hub', .075); hz = f - dish; er = r - .004
    B = lathe([(r + .012, f + .004), (r + .014, f - .004), (r + .004, f + .008), (r - .004, f + .006), (r - lip, f - .004), (r - lip - .006, f - .02), (r - lip - .012, f - .05), (r - .03, 0), (r - .03, -f * .6), (r - .004, -f), (r + .012, -f)], seg, lipm); B._fix(fnorm(B.V, B.F)[B.V[B.F][:, :, 2].mean(1) > f * .6, 2].sum() < 0); M.add(B)
    n = W.get('n', 5); k = W.get('kind', 'single'); sw = W.get('w', .045); zt = f - W.get('tip', .014); step = 360 / n; e2 = er - lip; mid = hub * .85; arms = W.get('arms')
    if arms is None:
        if k == 'single': arms = [[(mid, 0, sw * 1.15, hz, .034), ((mid + e2) / 2, 0, sw * .92, (hz + zt) / 2 + .004, .03), (e2 - .03, 0, sw, zt - .001, .024), (e2 + .008, 0, sw * 1.25, zt - .006, .022)]]
        elif k == 'twin': g = W.get('gap', step * .2); arms = [[(mid, q * g * .62, sw * .72, hz, .034), ((mid + e2) / 2, q * g * .72, sw * .58, (hz + zt) / 2 + .003, .03), (e2 + .008, q * g, sw * .72, zt - .004, .024)] for q in (-1, 1)]
        elif k == 'Y': g = W.get('gap', step * .25); y = W.get('fork', .5) * (e2 - mid) + mid; zy = hz + (zt - hz) * W.get('fork', .5) + .003; arms = [[(mid, 0, sw * 1.1, hz, .034), (y, 0, sw * .95, zy, .032)]] + [[(y - .012, q * g * .12, sw * .62, zy, .03), ((y + e2) / 2, q * g * .62, sw * .5, (zy + zt) / 2 + .002, .026), (e2 + .008, q * g, sw * .55, zt - .004, .022)] for q in (-1, 1)]
        elif k == 'mesh': g = W.get('gap', step * .5); arms = [[(mid, 0, sw * .7, hz, .03), ((mid + e2) / 2, q * g * .5, sw * .45, (hz + zt) / 2 + .002, .024), (e2 + .006, q * g, sw * .5, zt - .003, .02)] for q in (-1, 1)]
        elif k == 'swept': g = W.get('sweep', 22) * side; arms = [[(mid, 0, sw * 1.1, hz, .034), ((mid + e2) / 2, g * .42, sw * .85, (hz + zt) / 2 + .003, .03), (e2 + .008, g, sw * .95, zt - .004, .024)]]
        elif k == 'wire': arms = []
        elif k == 'full': arms = []
    else: arms = [[(mid + (e2 + .008 - mid) * q[0], q[1] * side, q[2], hz + (zt - hz) * q[3], *(q[4:] or [.028])) for q in a] for a in arms]
    for i in range(n):
        for a in arms: M.add(arm([(q[0], q[1] + i * step + 90, *q[2:]) for q in a], mat))
    if k == 'wire':
        for i in range(n): a = i * step; b = a + (40 if i % 4 < 2 else -40); z = (1 if i % 2 else -1) * f * .55; p = lambda r, a, z: (r * np.cos(np.radians(a)), r * np.sin(np.radians(a)), z); M.add(tube([p(hub * .8, a, z), p(e2 + .01, b * .25 + a * .75 if 0 else a + (14 if i % 4 < 2 else -14), z * .15)], .0019, 'chrome', 5, .2, (0, 0)))
    if k == 'full': M.add(lathe([(.001, hz + .012), (hub, hz + .01), (hub * 1.3, hz), (e2 * .8, (hz + zt) / 2), (e2 + .006, zt)], seg, mat))
    M.add(lathe([(.0005, hz + .001), (hub * .42, hz + .002), (hub * .5, hz - .004), (hub * .92, hz - .002), (hub, hz - .008), (hub, hz - .045)], 40, mat)); M.add(lathe([(.0005, hz + .008), (hub * .3, hz + .007), (hub * .38, hz + .002), (hub * .38, hz - .003)], 28, W.get('cap', 'gloss')))
    for i in range(W.get('nuts', 5)): a = np.radians(i * 360 / max(1, W.get('nuts', 5)) + 36 + 90); M.add(lathe([(.0004, .011), (.009, .010), (.0105, .004), (.0105, -.004)], 6, 'metal').move((np.cos(a) * hub * .7, np.sin(a) * hub * .7, hz)))
    if disc and not moto: M.add(lathe([(hub * .9, hz - .06), (disc * .52, hz - .06), (disc * .54, -.012), (disc * .55, .0), (disc, .0), (disc, -.028), (disc * .55, -.028)], 56, 'disc'))
    return M, dict(w=w, r=r, R=R, hz=hz)

def caliper(x, y, z, R, ang, mat='caliper', L=.17, wd=.09, h=.055):
    """a brake caliper gripping the disc of radius R; ang = where on the wheel (0 = towards the nose, 90 = top)"""
    a = np.linspace(-L / 2 / R, L / 2 / R, 9); S = []
    for t in a: k = 1 - .25 * (abs(t) / a[-1]) ** 3; ro, ri = R + .018, R - h * k; S.append([(np.cos(t) * r, np.sin(t) * r, zz) for r, zz in [(ri, wd / 2 * .8), (ro - .006, wd / 2), (ro, wd / 2 - .008), (ro, -wd / 2 + .008), (ro - .006, -wd / 2), (ri, -wd / 2 * .8)]])
    return loft(S, mat, (1, 1), .02).rot('z', 180 - ang).move((x, y, z - .014))

def tail_pipe(x, y, z, d, L=.12, shape='round', mat='chrome', w=None, t=.004, cut=0, lipr=.003, down=0, out=0):
    """end of an exhaust seen from behind; x = where its rim is. shape round / oval / trap / box / hex; w = width if it is not round; cut = slant"""
    a = np.arange(32) / 32 * 2 * np.pi; w = w or d
    if shape == 'round' or shape == 'oval': P = np.c_[np.cos(a) * w / 2, np.sin(a) * d / 2]
    elif shape == 'box': P = curve(rounded([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], min(w, d) * .2), .01, closed=True)
    elif shape == 'trap': P = rounded([(-w * .5, -d / 2), (w * .5, -d / 2), (w * .42, d / 2), (-w * .42, d / 2)], d * .18)
    else: P = rounded([(-w * .36, -d / 2), (w * .36, -d / 2), (w / 2, 0), (w * .36, d / 2), (-w * .36, d / 2), (-w / 2, 0)], d * .06)
    n = len(P); u = P / np.maximum(1e-9, np.linalg.norm(P, axis=1))[:, None]
    def sec(k, dx): Q = P + u * k; return np.c_[np.full(n, dx) - cut * Q[:, 1], Q[:, 1], Q[:, 0]]
    S = np.array([sec(0, -L), sec(0, -.006), sec(-lipr * .3, 0), sec(-t * .7, 0), sec(-t, -.004), sec(-t, -L * .9)]); W = np.concatenate([S, S[:, :1]], 1); M = grid(W[:4], mat); I = grid(W[3:], 'exh'); M.add(I); c = S[-1]; M.add(Mesh(np.vstack([c, c.mean(0)]), [[i, (i + 1) % n, n] for i in range(n)], 'exh')); f = M.F
    o = Mesh(M.V, f, 'x'); o.M = M.M; v = (fnorm(o.V, o.F)[:2 * n] * np.r_[np.c_[np.zeros(n), u[:, 1], u[:, 0]], np.c_[np.zeros(n), u[:, 1], u[:, 0]]]).sum(); o._fix(v < 0); return o.rot('z', -down).rot('y', out).move((x, y, z))

def foil(P, chord, thick=.018, camber=.012, mat='paint', n=14):
    """wing blade through the points P (x of its leading edge, y, z), sections along the way of travel; chord may be a list"""
    P = A(P, float); C = np.full(len(P), chord) if np.isscalar(chord) else A(chord, float); t = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; S = []
    for p, c in zip(P, C):
        th = thick * 2.6 * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4) * 1.0; cb = camber * 4 * t * (1 - t); up = np.c_[t * c, -cb * 0 + th - cb + t * camber * 2.2, np.zeros(n)]; dn = np.c_[t * c, -th - cb + t * camber * 2.2, np.zeros(n)]; S.append(np.vstack([up, dn[::-1][1:-1]]) + p)
    return loft(S, mat, (1, 1), .05)

def mirror_shell(x, y, z, l=.13, h=.11, w=.17, mat='paint', foot=None, arm=.05, lean=0, glassw=.86):
    """door mirror: a rounded shell with its glass facing back, on a foot. (x, y, z) = middle of the shell"""
    S = []
    for k, (t, q) in enumerate([(-1, .28), (-.86, .62), (-.55, .88), (0, 1), (.7, 1.02), (1, 1.0)]): a = np.arange(24) / 24 * 2 * np.pi; c = np.sign(np.cos(a)) * abs(np.cos(a)) ** .72; s = np.sign(np.sin(a)) * abs(np.sin(a)) ** .72; S.append(np.c_[np.full(24, t * l / 2), s * h / 2 * q, c * w / 2 * q])
    M = loft(S, mat, (1, 0), .02); g = A(S[-1]); M.add(orient(Mesh(np.vstack([g * [1, .98, .98], g * [.9, glassw, glassw], [[l / 2 * .9, 0, 0]]]), [[i, (i + 1) % 24, 24 + (i + 1) % 24] for i in range(24)] + [[i, 24 + (i + 1) % 24, 24 + i] for i in range(24)] + [[24 + i, 24 + (i + 1) % 24, 48] for i in range(24)], 'black')))
    n = len(M.F); M.M[n - 24:] = 'mirror'; M._fix(False); F = M.F[-72:]; q = fnorm(M.V, F)[:, 0].sum(); M.F[-72:] = F if q > 0 else F[:, ::-1]
    if lean: M.rot('x', lean)
    M.move((x, y, z))
    if foot is not None: f = A(foot, float); e = np.array([x + .01, y - h * .32, z - w * .28]); M.add(loft([[(p[0] + a, p[1] + b, p[2]) for a, b in [(-arm * k, -.008), (arm * k, -.008), (arm * k * .8, .010), (-arm * k * .8, .010)]] for p, k in [(f, 1.1), ((f + e) / 2, .8), (e, .7)]], 'gloss', (0, 0), .02))
    return M

class Car:
    """collects the parts of one vehicle. half = mirrored later; full = built whole"""
    def __init__(s, id, L, wb, fa, tf, tr, tyreF, tyreR):
        s.id, s.L, s.wb, s.fa, s.ra, s.tf, s.tr = id, L, wb, fa, fa + wb, tf, tr; s.half, s.full = Mesh(), Mesh(); s.tyF, s.tyR = tyreF, tyreR; s.meta = {}; s.RF, s.RR = tyre_r(tyreF)[2], tyre_r(tyreR)[2]
    def arches(s, M, f, r, where=None, lip='gloss', depth=.30, lipw=.012):
        """open the wheel arches: f and r = (x, y, radius) or an outline of points; adds the inner edge and the dark well behind it"""
        out = Mesh()
        for q, ax in ((f, s.fa), (r, s.ra)):
            if q is None: continue
            P = A(q, float); P = np.array([(q[0] + q[2] * np.cos(a), q[1] + q[2] * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 73)[:-1]]) if P.ndim == 1 else curve(P, .03)
            n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; c = M.V[M.F].mean(1); on = (c[:, 2] > .45) & ((n[:, 2] > -.2) | (c[:, 1] < .3)) & (np.abs(c[:, 0] - ax) < .7); ins = split(M, psd(M.V[:, :2], P), on); I = M.F[ins]; E = np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); key = np.sort(E, 1); u, inv, cn = np.unique(key, axis=0, return_inverse=True, return_counts=True); rim = E[cn[inv.ravel()] == 1]; M.F = M.F[~ins]; M.M = M.M[~ins]
            V = M.V; a, b = rim[:, 0], rim[:, 1]; k = V[a][:, 1] > .1; a, b = a[k & (V[b][:, 1] > .1)], b[k & (V[b][:, 1] > .1)]; W = np.vstack([V[a], V[b]]); m = len(a); W1 = W - [0, 0, .022]; ctr = np.array([ax, P[:, 1].max() - .33, 0]); d = W1 - ctr; d[:, 2] = 0; W2 = W1 + d / np.maximum(1e-6, np.linalg.norm(d, axis=1))[:, None] * .02; W3 = W2.copy(); W3[:, 2] = np.maximum(.3, W2[:, 2] - depth); i = np.arange(m)
            for X, Y, mt in ((W, W1, 'same'), (W1, W2, 'well'), (W2, W3, 'well')): q2 = Mesh(np.vstack([X, Y]), np.vstack([np.stack([i, i + m, i + 2 * m], 1), np.stack([i + m, i + 3 * m, i + 2 * m], 1)]), 'paint' if mt == 'same' else 'well'); q2._fix((fnorm(q2.V, q2.F) * (ctr - q2.V[q2.F].mean(1))[:, :] * [1, 1, 0]).sum() < 0); out.add(q2)
            e = P[P[:, 1] > .1]; fl = e[np.argsort(np.arctan2(e[:, 1] - ctr[1], e[:, 0] - ctr[0]))]; zi = max(.3, V[a][:, 2].mean() - depth - .02) if m else .4; v = np.vstack([np.c_[fl * 1.0, np.full(len(fl), zi)], [[ax, .12, zi]]]); q3 = Mesh(v, [[j, j + 1, len(fl)] for j in range(len(fl) - 1)], 'well'); q3._fix(fnorm(q3.V, q3.F)[:, 2].sum() < 0); out.add(q3)
        M.add(out); return M
    def wheels(s, WF, WR=None, disc=(.18, .17), cal=('caliper', 'caliper'), inset=0):
        WR = WR or WF; a, ia = wheel(s.tyF, WF, disc[0]); b, ib = wheel(s.tyR, WR, disc[1]); s.wf, s.wr = a, b; s.zf, s.zr = s.tf / 2, s.tr / 2
        if cal[0]: s.half.add(caliper(s.fa, s.RF, s.zf - .0, disc[0], 170, cal[0]))
        if cal[1]: s.half.add(caliper(s.ra, s.RR, s.zr - .0, disc[1], 10, cal[1], .13, .08, .05))
        for x, y, z in ((s.fa, s.RF, s.zf), (s.ra, s.RR, s.zr)): s.half.add(tube([(x, y, 0), (x, y, z - .05)], .035, 'black', 8, .3))
    def cabin(s, M, base, floor=.42, seats=((0, .36),), sx=2.5, dash=None, wheel=None, roofy=1.0, rear=None, left=True):
        """empty the body under the glass and furnish it. base = outline of the glass foot in the top view (x, z>=0, from centre front to centre rear); sx = seat back's x at hip height; dash = (x, y) of the dashboard's rear edge; wheel = (x, y) of the steering wheel's centre"""
        P = A(base, float); top = P.copy(); stamp(M, 'top', np.vstack([top, [[top[-1][0], -.02], [top[0][0], -.02]]]), 'inside', 0, lim=.02, where=lambda p: p[:, 1] > floor); q = M.M == 'inside'; ids = np.unique(M.F[q]); rim = np.unique(M.F[~q]); ins = np.setdiff1d(ids, rim); M.V[ins, 1] = np.minimum(M.V[ins, 1], floor)
        dash = dash or (P[0][0] + .75, .80); zs = seats[0][1]; wz = P[:, 1].max()
        s.half.add(loft([[(P[0][0] + .12, dash[1] - .05, z), (dash[0] - .10, dash[1], z), (dash[0], dash[1] - .06, z), (dash[0] - .06, dash[1] - .32, z), (P[0][0] + .12, dash[1] - .32, z)] for z in (0, wz * .45, wz * .86)], 'inside', (0, 1), .06))
        for bx in [sx] + ([rear] if rear else []):
            hy = floor + .10; a = [(bx - .48, hy), (bx - .46, hy + .10), (bx - .10, hy + .08), (bx + .10, hy + .34), (bx + .19, roofy - .22), (bx + .24, roofy - .10), (bx + .30, roofy - .11), (bx + .32, hy + .3), (bx + .16, hy)]
            s.half.add(loft([[(x, y - (.03 if e else 0), zs + z) for x, y in a] for z, e in ((-.25, 1), (-.20, 0), (0, 1), (.20, 0), (.25, 1))], 'seat', (1, 1), .06))
        if wheel: R = .182; w = lathe([(R + .015 * np.cos(t), .015 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 9)], 28, 'black', 'x'); w.add(box((0, 0, 0), (.03, .10, .13), 'black')); w.add(box((0, 0, 0), (.015, .03, 2 * R), 'black')); s.full.add(w.rot('z', 20).move((wheel[0], wheel[1], -zs if left else zs))); s.meta['wheel'] = [wheel[0], wheel[1], -zs if left else zs]
    def floor(s, y=.13, w=.80, x0=.25, x1=None): x1 = x1 or s.L - .25; s.half.add(Mesh([[x0, y, 0], [x1, y, 0], [x1, y, w], [x0, y, w]], [[0, 1, 2], [0, 2, 3]], 'well'))
    def exhaust(s, pts, **k):
        """pts = [(x, y, z, d)] as seen; z not 0 is built once for every point given, so list both sides. Also tells the page where flames come out"""
        for x, y, z, d in pts: s.full.add(tail_pipe(x, y, z, d, **k))
        s.meta['exh'] = s.meta.get('exh', []) + [[round(v, 4) for v in p] for p in pts]
    def save(s, path, rays=40):
        xm = s.fa + s.wb / 2; prune(s.half); occ = s.half.copy().add(s.half.mirror()).add(s.full)
        def place(M, x, y, z, flip=False): o = M.copy(); o = o.mirror() if flip else o; return o.move((x, y, z))
        wh = Mesh()
        for x, y, z, W in ((s.fa, s.RF, s.zf, s.wf), (s.ra, s.RR, s.zr, s.wr)): wh.add(place(W, x, y, z)); wh.add(place(W, x, y, -z, True))
        allm = occ.copy().add(wh); parts = {}
        for name, M in (('half', s.half), ('full', s.full)):
            if not len(M.F): continue
            P, N, mt, F, mats = finish(M); ao = shade(P, N, allm, rays); parts[name] = (P * [-1, 1, 1] + [xm, 0, 0], N * [-1, 1, 1], mt, F[:, ::-1], mats, ao)
        for name, W, y, z in (('wf', s.wf, s.RF, s.zf), ('wr', s.wr, s.RR, s.zr)):
            P, N, mt, F, mats = finish(W); g = W.copy(); ao = shade(P, N, g, 24, floor=False); arch = lathe([(tyre_r(s.tyF)[2] + .05, -.2), (tyre_r(s.tyF)[2] + .05, .1)], 24, 'x'); parts[name] = (P * [-1, 1, 1], N * [-1, 1, 1], mt, F[:, ::-1], mats, ao)
        m = s.meta; m.update(id=s.id, L=s.L, ax=[round(s.wb / 2, 4), round(-s.wb / 2, 4)], z=[s.zf, s.zr], R=[round(s.RF, 4), round(s.RR, 4)], exh=[[round(xm - p[0], 4), p[1], p[2], p[3]] for p in m.get('exh', [])], nose=round(xm, 3), tail=round(xm - s.L, 3))
        for k in ('eye', 'dash', 'lampF', 'lampR', 'wheel'):
            if k in m: m[k] = [round(xm - m[k][0], 4), *m[k][1:]]
        return pack(parts, m, path)
