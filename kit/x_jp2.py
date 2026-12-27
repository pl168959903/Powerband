# Helpers for the jp2 batch: ring tables, lamps with depth behind a clear cover, small parts laid on the surface
import os
from carlib import *
def rings(txt):
    """three lines (x, y, z in mm) for each ring; a leading letter is only a label"""
    L = []
    for l in txt.strip().splitlines():
        q = l.split('#')[0].split()
        if not q: continue
        L.append([float(v) / 1000 for v in (q[1:] if q[0].isalpha() else q)])
    n = {len(l) for l in L}; assert len(n) == 1 and len(L) % 3 == 0, [(i, len(l)) for i, l in enumerate(L)]
    return [list(zip(*L[i:i + 3])) for i in range(0, len(L), 3)]
def sub(M, q): o = Mesh(); o.V, o.F, o.M = M.V, M.F[q], M.M[q]; return o
def unit(v): v = A(v, float); return v / max(1e-12, np.linalg.norm(v))
def aim(M, n, at):
    """a part modelled round the z axis, turned so that z points along n, and put in place"""
    n = unit(n); u = np.array([0, 1., 0]) if abs(n[1]) < .95 else np.array([1., 0, 0]); x = unit(np.cross(u, n)); y = np.cross(n, x); M.V = M.V[:, :1] * x + M.V[:, 1:2] * y + M.V[:, 2:] * n + A(at, float); return M
def spot(M, view, p):
    """place and outward direction of the surface at one point of a view"""
    H, N = cast(M, view, A([p], float)); assert not np.isnan(H).any(), ('off the surface', view, p); return H[0], N[0]
def faces_out(M, d): M._fix((fnorm(M.V, M.F) @ A(d, float)).sum() < 0); return M
def bowl(r, d, mat='reflector', n=28):
    """reflector dish round z, open towards +z, rim at z = 0"""
    return faces_out(lathe([(r, 0), (r * .93, -d * .35), (r * .75, -d * .7), (r * .45, -d * .93), (.0005, -d)], n, mat), (0, 0, 1))
def projector(r, ring='chrome', lensm='clear'):
    M = faces_out(lathe([(r * 1.32, -.012), (r * 1.30, 0), (r * 1.22, .004), (r * 1.03, 0), (r * .98, -.012)], 32, ring), (0, 0, 1)); g = faces_out(lathe([(r, -.010), (r * .93, -.002), (r * .72, .006), (r * .4, .010), (.0005, .0115)], 32, lensm), (0, 0, 1)); return M.add(g)
def dome(r, h, mat, r0=0, n=32, sq=2):
    """round cap (or, with r0, a ring) standing h above z = 0"""
    p = [(r0 + (r - r0) * t, h * (1 - t ** sq) if not r0 else h * (1 - abs(2 * t - 1) ** 2.5)) for t in np.linspace(0, 1, 5 if not r0 else 7)]; p[0] = (max(p[0][0], .0005), p[0][1]); return faces_out(lathe(p, n, mat), (0, 0, 1))
class JCar(Car):
    def save(s, path, rays=40):
        """JP2_TRY=1 builds under the name <id>t; the real file is replaced in one step, never half written"""
        if os.environ.get('JP2_TRY'): path = path.replace('.bin', 't.bin')
        tmp = path + '.tmp'; r = Car.save(s, tmp, rays); os.replace(tmp, path); return r
    def lamp(s, M, view, P, depth=.03, inner='lens', cover='screen', r=.006, where=None, wall='black', lim=-1, bevel=0, full=False, fine=.03):
        """recess with its floor behind a clear cover that keeps the body's own surface"""
        if fine: refine(M, view, rounded(A(P, float), r) if isinstance(view, str) else P, fine, where, max(lim, .05))
        q = M.copy(); stamp(q, view, P, '~', 0, r, where=where, lim=lim); q = sub(q, q.M == '~').mat(cover)
        ids, inv = np.unique(q.F, return_inverse=True); q = Mesh(q.V[ids], inv.reshape(-1, 3), cover); (s.full if full else s.half).add(q); return stamp(M, view, P, inner, depth, r, wall, where=where, bevel=bevel, lim=lim)
    def on(s, M, view, p, part, lift=0, n=None, full=False):
        H, N = spot(M, view, p); d = unit(N if n is None else n); (s.full if full else s.half).add(aim(part, d, H + d * lift))
    def handle(s, M, x, y, L=.20, h=.028, mat='paint', cup='black', cw=.13, ch=.05, out=.022, slope=0):
        """pull handle over a finger cup"""
        a = np.arange(20) / 20 * 2 * np.pi
        if cup: stamp(M, 'side', np.c_[x + np.cos(a) * cw / 2, y - .002 + np.sin(a) * ch / 2], cup, .02, bevel=.018)
        H, N = cast(M, 'side', A([(x + t * L / 2, y + slope * t * L / 2) for t in (-1, 1)])); S = []
        for t in np.linspace(-1, 1, 9): c = H[0] * (1 - t) / 2 + H[1] * (1 + t) / 2; o = out * (1 - abs(t) ** 3.5) + .003; k = h / 2 * (1 - .25 * abs(t) ** 3); S.append([(c[0], c[1] + a, c[2] + b) for a, b in [(-k, o - .012), (-k * .9, o - .002), (-k * .4, o + .003), (k * .4, o + .003), (k * .9, o - .002), (k, o - .012)]])
        s.half.add(loft(S, mat, (1, 1), .03))
    def wiper(s, R, piv, arm, blade, r=.0055):
        """piv, arm = top-view points (x, z) of pivot and blade middle; blade = its two ends"""
        def at(p, h): q, n = spot(R, 'top', (p[0], abs(p[1]))); q = q + n * h; q[2] *= 1 if p[1] >= 0 else -1; return q
        a, b = at(piv, .012), at(arm, .02); s.full.add(tube([a, a * .5 + b * .5 + [0, .012, 0], b], r, 'black', 6, .12)); e0, e1 = at(blade[0], .008), at(blade[1], .008); m = at(((blade[0][0] + blade[1][0]) / 2, (blade[0][1] + blade[1][1]) / 2), .010); s.full.add(tube([e0, m, e1], .005, 'black', 5, .12)); s.full.add(ball(a, .014, 'black', 8))
    def plate(s, x, y, w=.33, h=.165, tilt=0, back=True, z=0):
        b = box((0, 0, 0), (.006, h, w), 'plate', .002)
        if back: b.add(box((.004 if x < 1 else -.004, 0, 0), (.006, h + .012, w + .012), 'black', .002))
        s.full.add(b.rot('z', tilt).move((x, y, z)))
def liner(G, cut, crease={2: .6}, off=.006, mat='inside', step=.09):
    """the inside of roof and pillars, seen from the driver's seat"""
    global _FLAT; R, _ = net(G, crease, step); _FLAT = True
    try: cut(R)
    finally: _FLAT = False
    N = vnorm(R.V, R.F); o = sub(R, R.M.astype(str) != 'glass'); V = R.V - N * off; V[:, 2] = np.maximum(V[:, 2], 0); return Mesh(V, o.F[:, ::-1], mat)
from x_jp2_cam import cam
def crop(x0, y0, k): return lambda *p: [(x0 + a / k, y0 + b / k) for a, b in p]
def ring_line(c, M, view, P, w, mat, lift=.0015, smoothed=False): c.half.add(line(M, view, P, w, mat, lift, smoothed=smoothed, closed=True))
def hood_scoop(M, xs, w, h, mat='paint', mouth=.045, flat=5, n=14, front='black', lean=.0):
    """air scoop standing on the bonnet: xs = stations from the mouth back, w = half width and h = height at each; open to the front (or to the rear if xs runs forwards)"""
    k = max(2, int(abs(xs[-1] - xs[0]) / .05)); f = curve(np.c_[xs, w, h], abs(xs[-1] - xs[0]) / 14); u = 1 - (1 - np.linspace(0, 1, n)) ** 1.8; X = np.repeat(f[:, :1], n, 1); Z = f[:, 1:2] * u; H, _ = cast(M, 'top', np.c_[X.ravel(), np.maximum(Z.ravel(), .002)]); Y0 = H[:, 1].reshape(X.shape); Yt = Y0 + f[:, 2:3] * (1 - u[None] ** flat); X2 = X + lean * f[:, 2:3] * (1 - u[None] ** flat); X2[1:] = X[1:]; G = np.stack([X2, Yt, Z], -1); d = np.sign(xs[-1] - xs[0])
    out = faces_out(grid(G, mat), (0, 1, 0)); e = G[0]; b = e.copy(); b[:, 1] = Y0[0] - .002; t = .007; e2 = e.copy(); e2[:, 1] = np.maximum(e[:, 1] - t, b[:, 1]); e2[:, 2] = np.maximum(0, e[:, 2] - t); e3 = e2 + [d * mouth, 0, 0]; b3 = b + [d * mouth, 0, 0]
    out.add(faces_out(grid(np.stack([e, e2]), mat), (-d, 0, 0))); out.add(faces_out(grid(np.stack([e2, e3]), front), (0, -1, 0))); out.add(faces_out(grid(np.stack([e3, b3]), 'grille' if front == 'black' else front), (-d, 0, 0))); return out
_stamp, _line, _net = stamp, line, net; _FLAT = False
def net(R, *a, **k):
    """the kit's net without the small spikes at both ends of its innermost ring (smoothing moves the ring but not its end points)"""
    M, S = _net(R, *a, **k); n, m = S.shape[:2]
    if np.abs(S[-1, :, 2]).max() < .01: M.V[(n - 1) * m] = M.V[(n - 1) * m + 1] * [1, 1, 0]; M.V[n * m - 1] = M.V[n * m - 2] * [1, 1, 0]; M.V[(n - 1) * m:, 2] = 0
    i = np.arange(n) * m; q = np.r_[i, i + m - 1]; q = q[np.abs(M.V[q, 2]) < .003]; M.V[q, 2] = 0; return M, S
_bump, _crest = bump, crest
def _mid(f):
    def g(M, *a, **k): q = np.abs(M.V[:, 2]) < 1e-6; f(M, *a, **k); M.V[q, 2] = 0; return M          # the middle line stays in the middle plane
    return g
bump, crest = _mid(_bump), _mid(_crest)
def refine(M, view, P, h=.02, where=None, lim=.05, times=3):
    """shorter triangles along an outline before it is cut, so that curves stay round; new points follow the surface's curvature"""
    if not isinstance(view, str): T = _frame(view); ax = [2, 1]; Pq = (A(P, float) @ T.T)[:, ax]; X = lambda V: (V @ T.T)[:, ax]; d = unit(view)
    else: xy, d = VIEW[view]; xy = list(xy); d = A(d, float); Pq = A(P, float); X = lambda V: V[:, xy]
    for _ in range(times):
        V, F = M.V, M.F; n = fnorm(V, F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; on = n @ d > lim
        if where is not None: on &= where(V[F].mean(1))
        E = np.stack([F, np.roll(F, -1, 1)], 2); L = np.linalg.norm(V[E[..., 0]] - V[E[..., 1]], axis=2); near = np.zeros(len(F), bool); i = np.where(on)[0]; f = np.abs(psd(X(V[F[i]].reshape(-1, 3)), Pq)).reshape(-1, 3).min(1); near[i] = f < np.minimum(L[i].max(1), .05) * .6
        q = near[:, None] & (L > h)
        if not q.any(): break
        key = np.sort(E.reshape(-1, 2), 1); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel().reshape(-1, 3); mk = np.zeros(len(u), bool); mk[inv[q]] = True; mid = -np.ones(len(u), int); mid[mk] = len(V) + np.arange(mk.sum()); N = vnorm(V, F); a, b = u[mk].T; D = V[b] - V[a]; o = ((D * N[b]).sum(1)[:, None] * N[b] - (D * N[a]).sum(1)[:, None] * N[a]) / 8; o[(np.linalg.norm(o, axis=1) > .06 * np.linalg.norm(D, axis=1)) | ((N[a] * N[b]).sum(1) < .8)] = 0
        m = mid[inv]; k = (m >= 0).sum(1); keep = k == 0; NF, NM = [F[keep]], [M.M[keep]]
        for j in range(3):                                # one or two cut edges, turned so that the cases look alike
            f0 = np.roll(F, -j, 1); m0 = np.roll(m, -j, 1)
            r = (k == 1) & (m0[:, 0] >= 0); NF += [np.stack([f0[r, 0], m0[r, 0], f0[r, 2]], 1), np.stack([m0[r, 0], f0[r, 1], f0[r, 2]], 1)]; NM += [M.M[r]] * 2
            r = (k == 2) & (m0[:, 2] < 0); NF += [np.stack([m0[r, 0], f0[r, 1], m0[r, 1]], 1), np.stack([f0[r, 0], m0[r, 0], m0[r, 1]], 1), np.stack([f0[r, 0], m0[r, 1], f0[r, 2]], 1)]; NM += [M.M[r]] * 3
        r = k == 3; NF += [np.stack([F[r, 0], m[r, 0], m[r, 2]], 1), np.stack([m[r, 0], F[r, 1], m[r, 1]], 1), np.stack([m[r, 2], m[r, 1], F[r, 2]], 1), m[r]]; NM += [M.M[r]] * 4
        M.V = np.vstack([V, (V[a] + V[b]) / 2 + o]); M.F = np.vstack(NF); M.M = np.concatenate(NM)
    return M
def _frame(d):
    n = unit(d); u = np.array([0, 1., 0]) if abs(n[1]) < .97 else np.array([1., 0, 0]); y = unit(u - (u @ n) * n); return np.stack([-n, y, np.cross(-n, y)])
def flat(P, d):
    """3D points as an outline seen along any direction d"""
    return (A(P, float) @ _frame(d).T)[:, [2, 1]]
def stamp(M, view, P, *a, **k):
    """the kit's stamp without the wall it would build along the car's middle; view may also be any direction (x, y, z), the outline then being 3D points"""
    fine = k.pop('fine', None)
    if _FLAT:                                             # lining of the cabin: outlines only, no recess walls that would hang in the air
        a = a[:1] + (0,) + a[2:] if len(a) > 1 else a; k = {**k, 'depth': 0} if len(a) < 2 else k; k.pop('bevel', None); return _stamp(M, view, P, *a, **k)
    if fine: refine(M, view, rounded(A(P, float), k.get('r', 0)) if isinstance(view, str) else P, fine, k.get('where'), k.get('lim', .05))
    if not isinstance(view, str):
        T = _frame(view); w = k.get('where'); k = {**k, 'where': (lambda c: w(c @ T)) if w else None}; M.V = M.V @ T.T; _stamp(M, 'front', (A(P, float) @ T.T)[:, [2, 1]], *a, **k); M.V = M.V @ T; return M
    n0 = len(M.F); _stamp(M, view, P, *a, **k); n = fnorm(M.V, M.F); q = (np.abs(M.V[M.F][:, :, 2]) < 2e-4).all(1) & (np.abs(n[:, 2]) > .98 * np.linalg.norm(n, axis=1)); M.F = M.F[~q]; M.M = M.M[~q]; return M
def line(M, view, P, *a, **k):
    k.setdefault('step', .02); k.setdefault('lift', .0017) if len(a) < 3 else None      # short steps: longer ones dip under a rounded surface
    if isinstance(view, str) and view != 'side': P = A(P, float).copy(); j = 1 if view == 'top' else 0; P[np.abs(P[:, j]) < 5e-4, j] = 6e-4      # rays exactly on the middle line would miss
    if isinstance(view, str): return _line(M, view, P, *a, **k)
    T = _frame(view); Q = M.copy(); Q.V = Q.V @ T.T; o = _line(Q, 'front', (A(P, float) @ T.T)[:, [2, 1]], *a, **k); o.V = o.V @ T; return o
def on3(M, view, P):
    """outline points of a view put on the surface, as 3D points"""
    H, _ = cast(M, view, A(P, float)); return H[~np.isnan(H[:, 0])]
def bench(x, y=.52, w=.60, top=.98):
    """rear seat, both sides in one"""
    a = [(x - .46, y), (x - .45, y + .10), (x - .08, y + .07), (x + .06, y + .30), (x + .16, top), (x + .24, top - .02), (x + .22, y)]
    return loft([[(p, q - (.03 if e else 0), z) for p, q in a] for z, e in ((0, 0), (w * .5, 0), (w - .06, 0), (w, 1))], 'seat', (0, 1), .08)
def windows(R, frame, panes, r=.012, depth=.006, lim=.05):
    """side glass: the whole opening in black, the panes a little deeper in it"""
    stamp(R, 'side', frame, 'gloss', .003, r, 'gloss', lim=lim)
    for p in panes: stamp(R, 'side', p, 'glass', depth, r * .8, 'rubber', lim=lim)
def slats(c, x0, x1, ys, z, mat='black', t=.008, half=True, z0=0, d=.03):
    """grille bars: x0 on the middle line, x1 at z"""
    for y in ys: (c.half if half else c.full).add(loft([[(p[0], y - t / 2, p[1]), (p[0] + d, y - t / 2, p[1]), (p[0] + d, y + t / 2, p[1]), (p[0], y + t / 2, p[1])] for p in ((x0, z0), ((x0 * 3 + x1) / 4, z0 + (z - z0) * .55), (x1, z))], mat, (0, 1), .12))
def inlamp(c, F, M, px, part, lift=.006, n=(-1, .05, .12), back=0):
    """put a lamp part where a pixel of the photo meets the lamp's floor"""
    p = F.on(M, [px])[0]; c.half.add(aim(part, n, p + unit(n) * lift + [back, 0, 0]))
def _arches(s, M, f, r, *a, **k):
    Car.arches(s, M, f, r, *a, **k); c = M.V[M.F].mean(1); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; bad = np.zeros(len(M.F), bool)
    for q in (f, r): bad |= (np.hypot(c[:, 0] - q[0], c[:, 1] - q[1]) < q[2] - .03) & (c[:, 2] > .3) & ((np.abs(n[:, 2]) < .5) | (c[:, 2] > .62)) & np.isin(M.M.astype(str), ('paint', 'paint2', 'well'))
    M.F = M.F[~bad]; M.M = M.M[~bad]
    for x, y, R in (f, r):                                # closed wheel house behind the body's edge
        a0 = np.arcsin(np.clip((.13 - y) / (R + .016), -1, 1)); t = np.linspace(a0, np.pi - a0, 40); e = np.c_[x + (R + .016) * np.cos(t), y + (R + .016) * np.sin(t)]
        b = grid(np.stack([np.c_[e, np.full(40, .72)], np.c_[e, np.full(40, .42)]]), 'well'); s.half.add(b); s.half.add(Mesh(np.vstack([np.c_[e, np.full(40, .42)], [[x, .13, .42]]]), [[i, i + 1, 40] for i in range(39)], 'well'))
        for K in (M, s.half):                             # every face of the wheel house looks at the wheel
            q = np.where((K.M.astype(str) == 'well') & (np.hypot(K.V[K.F].mean(1)[:, 0] - x, K.V[K.F].mean(1)[:, 1] - y) < R + .06) & (K.V[K.F].mean(1)[:, 1] > .135))[0]; g = K.V[K.F[q]].mean(1); m = fnorm(K.V, K.F[q]); fl = (m * (A([x, y, 1.6]) - g) * [1, 1, .25]).sum(1) < 0; K.F[q[fl]] = K.F[q[fl]][:, ::-1]
    return M
JCar.arches = _arches
def diffuser(c, xs, ys, zs, mat='black', t=.006):
    """upright fins under the bumper: outline xs, ys at each z"""
    for z in zs: c.half.add(plate(list(zip(xs, ys)), -t, t, mat, .002).move((0, 0, z)))
def circ(x, y, r, n=36, ry=None): q = np.arange(n) / n * 2 * np.pi; return np.c_[x + r * np.cos(q), y + (ry or r) * np.sin(q)]
def round_tail(c, M, z, y, r, mid='red', bezel='gloss', depth=.02, ring=(.62, .80), midr=.42, nrm=None):
    """round lamp let into the tail: dark tube, red lens, lit ring, middle lens"""
    P, N = spot(M, 'rear', (z, y)); n = N if nrm is None else unit(nrm)
    if nrm is None: stamp(M, 'rear', circ(z, y, r), 'gloss', depth, wall=bezel, fine=.018, where=lambda p: p[:, 0] > c.L - .6); at = P - [depth, 0, 0]
    else: u = unit(np.cross([0, 1, 0], n)); v = np.cross(n, u); a = np.arange(36) / 36 * 2 * np.pi; stamp(M, n, P + r * (np.outer(np.cos(a), u) + np.outer(np.sin(a), v)), 'gloss', depth + .018, wall=bezel, fine=.018, where=lambda p: p[:, 0] > c.L - .6); at = P - n * depth      # recess and lens share one axis
    for m, l in ((faces_out(lathe([(r * 1.0, .0), (r * .985, depth + .003), (r * .93, depth + .002), (r * .92, depth * .5)], 40, bezel), n), 0), (dome(r * .925, .010, 'red', n=36), depth * .45), (dome(r * ring[1], .0035, 'ledr', r * ring[0], n=36), depth * .45 + .006), (dome(r * midr, .004, mid, n=32), depth * .45 + .0085)): c.half.add(aim(m, n, at + n * l))
    return M
def upright(P, z, w=.022, mat='paint', lean=0, taper=1.0):
    """wing stand: side outline P (x, y), w thick, slightly rounded; lean moves the top outwards"""
    M = plate(P, -w / 2, w / 2, mat, w * .3); y = M.V[:, 1]; k = (y - y.min()) / (np.ptp(y)); M.V[:, 2] = M.V[:, 2] * (1 - k * (1 - taper)) + k * lean + z; return M
import carlib as _cl
if not hasattr(_cl, '_wheel0'):
    _cl._wheel0 = _cl.wheel
    def _wheel(size, W, disc=.17, moto=False, seg=64, side=1):
        """the kit's wheel with the rim turned the right way out (its own test is misled by the rear flange)"""
        M, i = _cl._wheel0(size, W, disc, moto, seg, side); n0 = len(_cl.tyre(size, moto, seg)[0].F); q = np.arange(n0, n0 + 20 * seg); z = M.V[M.F[q]][:, :, 2].mean(1); n = fnorm(M.V, M.F[q])[:, 2]
        if n[z > z.max() - .012].sum() < 0: M.F[q] = M.F[q][:, ::-1]
        return M, i
    _cl.wheel = _wheel
if not hasattr(_cl, '_finish0'):
    _cl._finish0 = _cl.finish
    def _finish(M, *a, **k):
        """normals on the middle line lie in the middle plane, so the two halves meet without a visible seam"""
        o = list(_cl._finish0(M, *a, **k)); P, N = o[0], o[1]; q = (np.abs(P[:, 2]) < 2e-4) & (np.abs(N[:, 2]) < .5); N[q, 2] = 0; N[q] /= np.maximum(1e-9, np.linalg.norm(N[q], axis=1))[:, None]; return tuple(o)
    _cl.finish = _finish

def doortop(c, M, P, w=.09):
    """soft trim on top of the doors, inside the glass, rolled over into the door card so that no daylight shows below it; P = top-view line"""
    P = curve(A(P, float), .08); H, _ = cast(M, 'top', P); x, y, z = H[:, 0], H[:, 1], P[:, 1]; h = w / 2; pr = [(h, .004), (h * .5, .008), (0, .009), (-h * .7, .006), (-h, -.004), (-h - .006, -.030), (-h - .004, -.140)]
    c.half.add(faces_out(grid(np.stack([np.c_[x, y + b, z + a] for a, b in pr]), 'inside'), (0, 1, -.6)))

def _cabin(s, M, base, *a, dash=None, **k): Car.cabin(s, M, base, *a, dash=dash and (dash[0] - .07, dash[1] - .03), **k)
JCar.cabin = _cabin
def interior(c, base, y0, dash, left=True, zs=.36):
    """dashboard from the foot of the windscreen to its rear edge, with an instrument hood in front of the driver; base = the outline given to cabin(), y0 = height at the screen's foot"""
    P = curve(A(base, float)[:5], .06); P = P[P[:, 0] < dash[0] - .12]; zm = P[:, 1].max(); S = []; X, Y = dash
    for z in np.linspace(0, 1, 9) * (zm + .015): x = np.interp(z, P[:, 1], P[:, 0]); x1 = max(x + .03, X - .06); S.append([(x - .03, y0 - .012, z), ((x + x1) / 2, (y0 + Y) / 2 + .010, z), (x1, Y + .004, z), (x1 + .045, Y - .02, z), (x1 + .045, Y - .10, z), (x1 + .01, Y - .13, z), (x1 - .02, Y - .36, z), (x1 - .06, Y - .36, z), (x1 - .06, Y - .10, z), (x - .03, y0 - .08, z)])
    c.half.add(loft(S, 'inside', (0, 1), .08)); s = -zs if left else zs; x, y = X - .035, Y
    c.full.add(loft([[(x - .16, y - .01, s + z), (x - .05, y + h, s + z), (x + .035, y + h - .004, s + z), (x + .02, y - .05, s + z), (x - .16, y - .05, s + z)] for z, h in ((-.18, .005), (-.14, .045), (0, .060), (.14, .045), (.18, .005))], 'inside', (1, 1), .03))
    for dz in (-.065, .065): c.full.add(aim(lathe([(.001, .001), (.050, .001)], 24, 'gloss'), (1, .15, 0), (x + .036, y + .004, s + dz))); c.full.add(aim(lathe([(.040, .002), (.043, .002)], 24, 'dash'), (1, .15, 0), (x + .037, y + .004, s + dz)))

def rail(P, w, h, mat='alu', up=None, sec=None, cap=True, gap=.02):
    """bar with a lens-shaped or given section along 3D points; w (across, along `up`) and h (forward height) may vary per point; faces always look outwards"""
    P = A(P, float); k = len(P); w = np.broadcast_to(A(w, float), k); h = np.broadcast_to(A(h, float), k); Q = curve(np.c_[P, w, h], gap); C, W, H = Q[:, :3], Q[:, 3], Q[:, 4]; T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; F = A(up if up is not None else (-1, 0, 0), float); sec = A(sec if sec is not None else [(-1, -.6), (-.9, .5), (0, 1), (.9, .5), (1, -.6)], float); S = []
    for c, t, a, b in zip(C, T, W, H): f = unit(F - (F @ t) * t); s = np.cross(t, f); S.append(c + np.outer(sec[:, 0] * a / 2, s) + np.outer(sec[:, 1] * b, f))
    M = loft(S, mat, (1, 1) if cap else (0, 0), gap); return M

if not hasattr(_cl, '_shade0'):
    _cl._shade0 = _cl.shade
    def _shade(P, N, *a, **k):
        """points that lie just under another panel are dark and would drag that darkness over the visible part of their triangle: they take their open neighbours' value"""
        from scipy.spatial import cKDTree
        o = _cl._shade0(P, N, *a, **k); low = np.where(o < .38)[0]; hi = np.where(o > .62)[0]
        if not len(low) or not len(hi): return o
        d, j = cKDTree(P[hi]).query(P[low], k=8, distance_upper_bound=.055)
        for c in range(8):
            q = np.isfinite(d[:, c]); i, h = low[q], hi[j[q, c]]; e = P[h] - P[i]; ok = ((N[i] * N[h]).sum(1) > .85) & (np.abs((e * N[i]).sum(1)) < .012); o[i[ok]] = np.maximum(o[i[ok]], .8 * o[h[ok]])
        return o
    _cl.shade = _shade
def _floor(s, y=.13, w=.80, x0=.25, x1=None):
    """flat underside, its corners cut so that it stays inside the bumpers"""
    x1 = x1 or s.L - .25; P = [(x0, 0), (x0, w * .60), (x0 + .12, w * .80), (s.fa - .34, w * .93), (s.fa + .3, w), (s.ra - .3, w), (s.ra + .36, w * .93), (x1 - .12, w * .80), (x1, w * .62), (x1, 0)]; P = A(P, float); n = len(P); s.half.add(Mesh(np.c_[P[:, 0], np.full(n, y), P[:, 1]], [[0, i, i + 1] for i in range(1, n - 1)], 'well'))
JCar.floor = _floor

if not hasattr(_cl, '_prune0'):
    _cl._prune0 = _cl.prune
    def _prune(M, rays=90):
        """the kit's prune looks at the middle of each triangle only and so drops ones that are half hidden, which leaves teeth along joints: keep every triangle that touches a visible one"""
        F, Mt = M.F.copy(), M.M.copy(); _cl._prune0(M, rays); key = lambda f: (f[:, 0].astype(np.int64) << 42) + (f[:, 1].astype(np.int64) << 21) + f[:, 2]; kept = np.isin(key(F), key(M.F))
        v = np.zeros(len(M.V), bool); v[F[kept]] = True; ins = Mt.astype(str) == 'inside'; kept |= v[F].any(1) & ~ins & (Mt.astype(str) != 'seat'); kept |= ins & (M.V[F].mean(1)[:, 1] > .80) & (M.V[F].mean(1)[:, 2] > .30); M.F, M.M = F[kept], Mt[kept]; return M
    _cl.prune = _prune

# ---------- round two: bodies written down as upright sections, one after another along the car
def cols(txt):
    """one line per station, x y z triples in mm from the sill up to the middle line, '|' between them; gives the ring table net() wants. A lone number at the start is the station's x for triples that leave it out (y z)"""
    C = []
    for l in txt.strip().splitlines():
        l = l.split('#')[0].strip()
        if not l: continue
        x0 = None; q = l.split('|')
        if len(q[0].split()) == 1: x0 = float(q[0]); q = q[1:]
        C.append([[float(v) / 1000 for v in t.split()] if len(t.split()) == 3 else [x0 / 1000, *[float(v) / 1000 for v in t.split()]] for t in q])
    n = {len(r) for r in C}; assert len(n) == 1, [(i, len(r)) for i, r in enumerate(C)]
    return [[tuple(c[k]) for c in C] for k in range(n.pop())]
def blade(P, chord, ang, thick=.022, mat='paint', camber=.0, n=12):
    """wing blade: P = leading edge points (x, y, z), ang = degrees by which the trailing edge stands higher"""
    P = A(P, float); C = np.broadcast_to(A(chord, float), len(P)); G = np.broadcast_to(A(ang, float), len(P)); t = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; th = thick * 2.6 * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); S = []
    for p, c, g in zip(P, C, np.radians(G)): up, dn = np.c_[t * c, th - camber * 4 * t * (1 - t)], np.c_[t * c, -th - camber * 4 * t * (1 - t)]; q = np.vstack([up, dn[::-1][1:-1]]); S.append(np.c_[p[0] + q[:, 0] * np.cos(g) - q[:, 1] * np.sin(g), p[1] + q[:, 0] * np.sin(g) + q[:, 1] * np.cos(g), np.full(len(q), p[2])])
    return loft(S, mat, (1, 1), .06)
def strip(P, sec, mat='paint', step=.05, caps=(1, 1)):
    """bar along 3D points with an upright section sec = (outwards, up): lips, skirts, splitters. Outwards = away from the car, square to the path in the top view; P runs from the front to the back along the right side, or from the middle outwards at the nose"""
    Q = curve(A(P, float), step); T = np.gradient(Q, axis=0); T[:, 1] = 0; T /= np.linalg.norm(T, axis=1)[:, None]; N = np.c_[T[:, 2], np.zeros(len(T)), -T[:, 0]]; N *= -1; c = Q.mean(0); 
    if (N * (Q - [2.2, 0, 0])).sum() < 0: N = -N
    return loft([[p + n * a + [0, b, 0] for a, b in sec] for p, n in zip(Q, N)], mat, caps, step)
def clip(part, view, P, m=.002):
    """keep only what lies inside a lamp's outline as seen along the view, so that round reflectors end at the lamp's edge"""
    d = {'front': (-1, 0, 0), 'rear': (1, 0, 0), 'side': (0, 0, 1)}.get(view, view) if isinstance(view, str) else view; T = _frame(d); q = (A(P, float) @ T.T)[:, [2, 1]]; c = (part.V[part.F].mean(1) @ T.T)[:, [2, 1]]; k = psd(c, q) > m; part.F, part.M = part.F[k], part.M[k]; return part
def hoop(st, mat='paint', n=10, step=.05):
    """wing whose ends bend down into feet: stations (x front, x rear, y, z, thickness, rise of the rear edge) from the middle outwards; the blade turns with the path"""
    P = A(st, float); T = np.gradient(P[:, [3, 2]], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; t = (1 - np.cos(np.linspace(0, np.pi, n))) / 2; S = []
    for (x0, x1, y, z, h, rise), (tz, ty) in zip(P, T): nz, ny = -ty, tz; th = 2.6 * h * (.2969 * np.sqrt(t) - .126 * t - .3516 * t ** 2 + .2843 * t ** 3 - .1036 * t ** 4); q = np.vstack([np.c_[t, th], np.c_[t, -th][::-1][1:-1]]); d = q[:, 1] + rise * q[:, 0]; S.append(np.c_[x0 + (x1 - x0) * q[:, 0], y + ny * d, z + nz * d])
    return loft(S, mat, (1, 1), step)
import kit as _kit
if not hasattr(_kit, '_cast0'):
    _kit._cast0 = _kit.cast
    def _cast(M, view, P2, far=6):
        """rays that slip through exactly on an edge are tried again a tenth of a millimetre beside it, so that lines do not break"""
        P2 = A(P2, float); H, N = _kit._cast0(M, view, P2, far)
        for d in ((1.3e-4, .7e-4), (-1.1e-4, 1.7e-4), (.9e-4, -1.9e-4)):
            q = np.isnan(H[:, 0])
            if not q.any(): break
            h, n = _kit._cast0(M, view, P2[q] + d, far); H[q], N[q] = h, n
        return H, N
    _kit.cast = _cast
cast = _kit.cast
def flap(c, M, P, r=.022, w=.0045, both=False, left=False):
    """fuel flap: a rounded polygon through the corners P of the side view (or a circle: (x, y, radius)), laid on the surface as a clean closed line"""
    P = circ(*P, 40) if np.ndim(P) == 1 else rounded(A(P, float), r); P = np.vstack([P, P[:1]]); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; n = max(24, int(d[-1] / .0065)); s = np.linspace(0, d[-1], n + 1)[:-1]; Q = np.c_[np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1])]
    T = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); X = np.c_[-T[:, 1], T[:, 0]]; X /= np.linalg.norm(X, axis=1)[:, None]; S = []
    for e in (-w / 2, w / 2): H, N = cast(M, 'side', Q + X * e); assert not np.isnan(H).any(), 'flap leaves the body'; S.append(H + unit(N) * .0022)
    S = np.stack(S); S = np.concatenate([S, S[:, :1]], 1)
    m = faces_out(grid(S, 'gap'), (0, 0, 1)); m = m.mirror() if left else m; (c.half if both else c.full).add(m); return m
def seen(name, dx, M, uv, view=None):
    """places on the surface under pixels of a solved photo (cam name, model moved by dx), folded to the right half; with view the 2D outline for stamp/line"""
    F = cam(name); F.q = F.q.copy(); F.q[0] += dx; P = F.on(M, uv); P[:, 2] = np.abs(P[:, 2]); return P if view is None else P[:, {'side': [0, 1], 'front': [2, 1], 'rear': [2, 1], 'top': [0, 2]}[view]]
def iron(M, x, z=0, r=.10, where=lambda p: p[:, 1] > .6):
    """smooth a small dent of a bonnet or roof: the height there is taken from a gentle surface through its surroundings"""
    V = M.V; d = np.hypot(V[:, 0] - x, V[:, 2] - z); on = where(V) & (d < 2 * r); f = lambda P: np.c_[np.ones(len(P)), P[:, 0] - x, (P[:, 0] - x) ** 2, P[:, 2] ** 2, (P[:, 0] - x) * P[:, 2] ** 2, (P[:, 0] - x) ** 3]
    ring = on & (d > r); k, *_ = np.linalg.lstsq(f(V[ring]), V[ring, 1], rcond=None); s = np.clip((1.6 * r - d) / (.6 * r), 0, 1); s = s * s * (3 - 2 * s) * on; V[:, 1] += (f(V) @ k - V[:, 1]) * s; return M
from kit import split, psd, vnorm
def ledge(M, view, L, prof, fade=.08, where=None, lim=.12, smoothed=True):
    """body line as real geometry: the mesh is cut along lines beside L (traced from the nose to the tail, or from the middle outwards) and moved out along its normals by a cross-section prof = [(distance above the line, height out)…]. fade = length at each end over which it dies away (0 = none)"""
    if isinstance(view, str): ax, d = VIEW[view]; ax = list(ax); d = A(d); X = lambda V: V[:, ax]; DN = lambda P: d
    else:                                                # view = ('nose' | 'tail', x of the turning centre): around the end of the car in one piece; L = 3D points from the middle outwards
        k0 = -1. if view[0] == 'nose' else 1.; X = lambda V: np.c_[np.arctan2(V[:, 2], k0 * (V[:, 0] - view[1])) * .8, V[:, 1]]; L = X(A(L, float))
        def DN(P): o = np.c_[P[:, 0] - view[1], np.zeros(len(P)), P[:, 2]]; return o / np.maximum(1e-9, np.linalg.norm(o, axis=1))[:, None]
    Q = curve(L, .025) if smoothed else A(L, float); s0 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; prof = sorted(prof); ds, hs = A(prof).T; pad = .02
    if (Q[-1] - Q[0])[0] < 0: Q = Q[::-1]
    def meas(p):
        best = np.full(len(p), 1e9); sg = np.zeros(len(p)); al = np.zeros(len(p)); n = len(Q) - 1
        for i in range(n):
            e = Q[i + 1] - Q[i]; l = np.linalg.norm(e); w = p - Q[i]; t = (w @ e) / l; tc = np.clip(t, 0 if i else -9, l if i < n - 1 else 9); q = w - tc[:, None] * e / l; dd = np.sqrt((q * q).sum(1)); u = dd < best; best[u] = dd[u]; sg[u] = np.sign(e[0] * w[u, 1] - e[1] * w[u, 0]); al[u] = s0[i] + t[u]
        return best * sg, al
    def on():
        n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; k = (n * DN(M.V[M.F].mean(1))).sum(1) > lim * .5
        if where is not None: k &= where(M.V)[M.F].all(1)
        return k
    for v in ds:
        f, al = meas(X(M.V)); near = (np.abs(f - v) < .12) & (al > -.01) & (al < s0[-1] + .01); split(M, f - v, on() & near[M.F].all(1))
    f, al = meas(X(M.V)); N = vnorm(M.V, M.F); w = np.clip(((N * DN(M.V)).sum(1) - lim) / .15, 0, 1); a, b = fade if np.ndim(fade) else (fade, fade); g = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    w *= g(al / a) if a else (al > -.012); w *= g((s0[-1] - al) / b) if b else (al < s0[-1] + .012)
    if where is not None: w *= where(M.V)
    M.V = M.V + N * (np.interp(f, ds, hs, 0, 0) * w)[:, None]; return M
def honey(c, X, HW, y0, y1, pitch=.02, cell=.05, flat=.3, t=.004, mat='gloss', d=.012, half=True):
    """grille mesh as real bars: rows bent up and down in turn. X(z, y) = place of the mesh, HW(y) = half width there; flat = 0 gives diamonds, .3 hexagons, .41 long low cells"""
    a = pitch / 2 - t * .30; g = [flat, .5 - flat]
    for i, y in enumerate(np.arange(y0, y1 + 1e-6, pitch)):
        w = HW(y); P = []; z = 0.; k = 0
        if w < .01: continue
        while z < w: P.append((z, y + (a if (k // 2 + i) % 2 else -a))); z += cell * g[k % 2] + 1e-5; k += 1
        q = P[-1][1]; P.append((w, q)); P = [p for j, p in enumerate(P) if not j or p[0] - P[j - 1][0] > 5e-4]
        c.half.add(loft([[(X(z, u), u - t / 2, z), (X(z, u), u + t / 2, z), (X(z, u) + d, u + t / 2, z), (X(z, u) + d, u - t / 2, z)] for z, u in P], mat, (0, 1), 9))
def core(c, X, HW, y0, y1, pitch=.011, t=.004, mat='alu', d=.012):
    """radiator or intercooler behind a mouth: thin level tubes"""
    for y in np.arange(y0, y1, pitch): w = HW(y); c.half.add(loft([[(X(z, y), y - t / 2, z), (X(z, y), y + t / 2, z), (X(z, y) + d, y + t / 2, z), (X(z, y) + d, y - t / 2, z)] for z in (0, w * .5, w)], mat, (0, 1), .12))
def deep_tail(c, M, z, y, r, n, depth=.040, ring=(.74, .93), mid='clear', midr=.44, bezel='red', lit='ledr', rise=.6, hub='chrome', midlit=None):
    """round lamp as a deep tube: lit ring at the mouth, red cone running in, a lens standing up from the floor"""
    P, N = spot(M, 'rear', (z, y)); n = unit(n); u = unit(np.cross([0, 1, 0], n)); v = np.cross(n, u); a = np.arange(40) / 40 * 2 * np.pi; W = lambda p: p[:, 0] > c.L - .6
    stamp(M, n, P + r * (np.outer(np.cos(a), u) + np.outer(np.sin(a), v)), 'red', depth, wall='gloss', fine=.018, where=W); at = P - n * depth
    for m in (faces_out(lathe([(r, .0), (r * .985, depth + .004), (r * .955, depth + .0045), (r * .935, depth + .001), (r * .93, depth * .8)], 44, 'gloss'), n), faces_out(lathe([(r * .935, depth * .80), (r * ring[1], depth * .93), (r * (ring[0] * .5 + ring[1] * .5), depth * .99), (r * ring[0], depth * .90)], 44, lit), (0, 0, 1)), faces_out(lathe([(r * ring[0], depth * .90), (r * .62, depth * .40), (r * .50, depth * .12), (r * midr * 1.12, depth * .10)], 44, bezel), (0, 0, 1)), faces_out(lathe([(r * midr * 1.14, .0), (r * midr * 1.10, depth * rise), (r * midr, depth * rise + .001)], 32, hub), (0, 0, 1)), dome(r * midr, .008, mid, n=30).move((0, 0, depth * rise))):
        c.half.add(aim(m, n, at))
    if midlit: c.half.add(aim(faces_out(lathe([(r * midr * .62, depth * rise + .0085), (r * midr * .30, depth * rise + .0100)], 26, midlit), (0, 0, 1)), n, at))
    return M
def ribbon(P, Q, d, h0, h1, mat, step=.012):
    """light guide of any bent shape between two 3D edge lines P and Q (same direction): standing from h0 to h1 along d (negative = below the lamp's cover)"""
    def rs(L, n): L = A(L, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; t = np.linspace(0, s[-1], n); return np.stack([np.interp(t, s, L[:, k]) for k in range(3)], 1)
    n = max(4, int(max(np.linalg.norm(np.diff(A(L, float), axis=0), axis=1).sum() for L in (P, Q)) / step)); a, b = rs(P, n), rs(Q, n); d = unit(d); o = faces_out(grid(np.stack([a + d * h1, (a + b) / 2 + d * (h1 + .001), b + d * h1]), mat), d); c = (a + b) / 2
    for e in (a, b): o.add(faces_out(grid(np.stack([e + d * h1, e + d * h0]), mat), (e - c).mean(0) + 1e-9))
    return o
def lip(c, M, P, w=.018, r=.02, prof=((1, -.0010), (.72, -.0008), (.42, .0012), (.18, .0060), (.03, .0135), (0, .024), (0, .050)), mat='paint', cut='black', depth=.10, half=.55, where=None, fine=0):
    """opening in the nose with a softly rounded painted edge: P = its inner outline (z, y) around the middle line. The hole is cut inside the rolled edge, which lies on the body"""
    from shapely.geometry import Polygon as Pg
    M0 = M.copy(); q = Pg(rounded(A(P, float), r)); o = A(q.exterior.coords)[:-1]; k = np.where(o[:, 0] < 0)[0]
    s = A(q.exterior.coords); s = np.vstack([s[:-1], s[:-1], s[:1]]); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s, axis=0), axis=1))]; n = int(L[-1] / .003); u = np.linspace(0, L[-1], n); d = np.stack([np.interp(u, L, s[:, i]) for i in (0, 1)], 1); g = d[:, 0] >= 0; e = np.where(np.diff(g.astype(int)) == 1)[0]; a = e[0] + 1; b = a + int(np.argmin(g[a:])) ; d = d[a:b]; d = d[::3] if len(d) % 3 == 1 else np.vstack([d[::3], d[-1:]]); d[0, 0] = d[-1, 0] = 0
    t = np.gradient(d, axis=0); t[0] = t[-1] = [1, 0]; t[-1] *= np.sign(d[-1, 0] - d[-2, 0]) or 1; t[0] *= np.sign(d[1, 0] - d[0, 0]); m = np.stack([t[:, 1], -t[:, 0]], 1); m /= np.linalg.norm(m, axis=1)[:, None]
    if (m * (d - d.mean(0) * [0, 1])).sum() < 0: m = -m
    R = []
    for f, h in prof: p = d + m * w * f; p[0, 0] = p[-1, 0] = 0; H, _ = cast(M0, 'front', np.c_[np.maximum(p[:, 0], .001), p[:, 1]]); x = np.convolve(np.pad(H[:, 0], 2, 'edge'), np.ones(5) / 5, 'valid') if f < 1 else H[:, 0]; R.append(np.c_[x + h, p[:, 1], p[:, 0]])
    stamp(M, 'front', A(q.buffer(w * half).exterior.coords)[:-1], cut, depth, wall=cut, fine=fine, where=where); c.half.add(faces_out(grid(np.stack(R), mat), (-1, 0, 0))); return M
def crease(M, L3, h, up=.05, down=.03, view='side', fine=.013, ends=.12, where=None, pw=.85):
    """body line along points in space, also round a corner: the skin rises towards it from above within up and falls back within down below it (up and down swap the soft and the sharp side)"""
    L = curve(A(L3, float), .02); W = where or (lambda p: np.ones(len(p), bool)); z = np.array([0, .005, 0]); band = lambda p: W(p) & (np.abs(p[:, 1] - np.interp(p[:, 0], *(L[np.argsort(L[:, 0])][:, [0, 1]].T))) < up + .06) & (p[:, 0] > L[:, 0].min() - .05) & (p[:, 0] < L[:, 0].max() + .08)
    d = unit(view) if not isinstance(view, str) else np.array([0, 0, 1.])
    for o in (.5 * up, .012, -down * .4, -down * .8, -down * 1.2): refine(M, tuple(d), np.vstack([L + z + [0, o, 0], (L - z + [0, o, 0])[::-1]]), fine, band, .02)
    V = M.V; N = vnorm(V, M.F); best = np.full(len(V), 1e9); hy = np.zeros(len(V)); en = np.zeros(len(V)); T3 = _frame(tuple(d)) * [[0], [1], [1]]; V2, L2 = V @ T3.T, L @ T3.T; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L2, axis=0), axis=1))]      # distances as seen along the view
    for i in range(len(L) - 1):
        e = L2[i + 1] - L2[i]; w = V2 - L2[i]; t = np.clip((w @ e) / (e @ e), 0, 1); q = w - t[:, None] * e; r = np.linalg.norm(q, axis=1); u = r < best; best[u] = r[u]; hy[u] = q[u, 1]; en[u] = s[i] + t[u] * (s[i + 1] - s[i])
    f = np.clip(np.minimum(en, s[-1] - en) / ends, 0, 1); k = np.clip(best / np.where(hy > 0, up, down), 0, 1); on = W(V) & (N @ d > .02); M.V = V + N * (h * (.5 + .5 * np.cos(np.pi * k ** pw)) * f * f * (3 - 2 * f) * on)[:, None]; return M
