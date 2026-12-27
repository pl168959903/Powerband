"""Rider with a human build, for every bike. Same call as Bike.rider(hip, shoulder, head, foot, ...).
   outfit = 'sport' (one-piece leathers) or 'road' (jacket, trousers, ankle boots); None = chosen from the lean of the back.
   Swap in without touching any bike file:  python3 -W ignore kit/x_rider.py bikes/<id>.py   (or import x_rider; x_rider.install() before the bike's own imports)"""
import sys, os, glob, importlib, runpy, inspect
import numpy as np
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes
import fast_simplification
from kit import *
from kit import A
import bikelib, kit

_finish = getattr(kit.finish, 'plain', kit.finish)
def finish(M, angle=34, weld=2e-4):
    """kit.finish, but the rider's cloth (vertex ranges listed in M.soft) is shaded smoothly over its folds; also saves a third of its vertices"""
    soft = getattr(M, 'soft', None)
    if not soft: return _finish(M, angle, weld)
    k = np.zeros(len(M.F)); v = M.F[:, 0]; P, N, mt, F, n, L = [], [], [], [], 0, []
    for a, b, q in soft: k[(v >= a) & (v < b)] = q
    for q in sorted(set(k)):
        w = k == q; o = Mesh(M.V, M.F[w]); o.M = M.M[w]
        if not q: L.append(_finish(o, angle, weld)); continue
        g = int((np.linalg.norm(fnorm(o.V, o.F), axis=1) > 1e-11).sum()); p, nn, mm, f, ms = _finish(o.add(o.mirror()), q, weld); f = f[:g]; u, i = np.unique(f, return_inverse=True); L.append((p[u], nn[u], mm[u], i.reshape(-1, 3), ms))     # shaded together with its mirror image: no line down the middle
    mats = sorted(set(m for o in L for m in o[4]))
    for p, nn, mm, f, ms in L: P.append(p); N.append(nn); mt.append(A([mats.index(m) for m in ms])[mm]); F.append(f + n); n += len(p)
    return np.vstack(P), np.vstack(N), np.concatenate(mt), np.vstack(F), mats
finish.plain = _finish; kit.finish = bikelib.finish = finish

nz = lambda v: A(v, float) / max(1e-9, np.linalg.norm(v))
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)
def ell(p, c, r): r = A(r, float); q = (p - A(c, float)) / r; return (np.linalg.norm(q, axis=1) - 1) * r.min()
def tab(T, Y): f = PchipInterpolator(T, Y); x = np.linspace(T[0], T[-1], 160); y = f(x); return lambda t: np.interp(t, x, y)
def rod(p, a, b, R):
    """distance to a limb whose radius runs through the list R; also returns the share along it and the unit vector away from its axis"""
    a, b = A(a, float), A(b, float); e = b - a; h = np.clip(((p - a) @ e) / (e @ e), 0, 1); q = p - a - h[:, None] * e; d = np.linalg.norm(q, axis=1); return d - np.interp(h, np.linspace(0, 1, len(R)), R), h, q / np.maximum(d, 1e-6)[:, None]
def crease(s, c, wd, f, ph=0): return np.exp(-((s - c) / wd) ** 2) * (.62 * np.sin(f * s + ph) + .38 * np.sin(1.83 * f * s + 1.3 + ph))
def grad(f, P, e=1e-3): return np.stack([(f(P + np.eye(3)[k] * e) - f(P - np.eye(3)[k] * e)) / (2 * e) for k in range(3)], 1)

def iso(f, lo, hi, h, n, mat):
    """skin of a distance field at grid h, thinned out to about n triangles. A border on z = lo[2] stays in that plane"""
    lo, hi = A(lo, float), A(hi, float); N = [int(np.ceil((u - l) / h / 3)) * 3 + 1 for l, u in zip(lo, hi)]; ax = [l + np.arange(k) * h for l, k in zip(lo, N)]; X = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    C = f(X[::3, ::3, ::3].reshape(-1, 3)).reshape([len(a[::3]) for a in ax]); near = np.abs(C) < h * 5.5; D = np.repeat(np.repeat(np.repeat(C, 3, 0), 3, 1), 3, 2)[1:-1, 1:-1, 1:-1]; K = np.repeat(np.repeat(np.repeat(near, 3, 0), 3, 1), 3, 2)[1:-1, 1:-1, 1:-1]; D[K] = f(X[K])
    V, F, _, _ = marching_cubes(D, 0.); V = V * h + lo; W = V[F]; F = F[np.linalg.norm(np.cross(W[:, 1] - W[:, 0], W[:, 2] - W[:, 0]), axis=1) > 1e-10]
    if len(F) > n: V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_count=int(n), agg=4); V = V.astype(float)
    E = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, c = np.unique(E, axis=0, return_counts=True); rim = np.unique(u[c == 1]); rim = rim[np.abs(V[rim, 2] - lo[2]) < h * 1.2]
    if len(rim): V[rim, 2] = lo[2]; g = grad(f, V[rim]); g[:, 2] = 0; V[rim] -= g * (f(V[rim]) / np.maximum(.2, (g * g).sum(1)))[:, None].clip(-h, h)
    M = Mesh(V, F, mat); M._fix(f(V + vnorm(V, F) * .002).mean() < f(V).mean()); return M

def shoot(f, O, D, far=.26, n=90):
    """from inside a field along D to its skin; returns points and normals"""
    O, D = np.broadcast_arrays(A(O, float), A(D, float)); D = D / np.linalg.norm(D, axis=1)[:, None]; t = np.linspace(0, far, n); v = f((O[:, None] + D[:, None] * t[None, :, None]).reshape(-1, 3)).reshape(len(O), n); out = v > 0; k = np.where(out.any(1), out.argmax(1), n - 1); k = np.maximum(k, 1); i = np.arange(len(O)); a, b = v[i, k - 1], v[i, k]; w = np.clip(-a / np.where(np.abs(b - a) < 1e-9, 1, b - a), 0, 1); P = O + D * (t[k - 1] + w * (t[1] - t[0]))[:, None]; N = grad(f, P, 2e-3); return P, N / np.maximum(1e-9, np.linalg.norm(N, axis=1))[:, None]

def facing(M, N):
    """turn the faces of an open skin along the given vertex normals"""
    M._fix((fnorm(M.V, M.F) * N[M.F].mean(1)).sum() < 0); return M

def pad(f, O, n, t1, size, lift=(.010, .007), mat='black', rim=None, sq=2.6, m=18, cyl=False, rings=(0, .5, .86), edge=.006, far=.26, taper=0):
    """hard cup or sewn-on pad following the skin: rays from O around n, t1 = its long way, size = half length and half width there (metres), lift = height in the middle and at the edge"""
    n, t1 = nz(n), A(t1, float); t1 = nz(t1 - n * (t1 @ n)); t2 = np.cross(n, t1); a = np.arange(m) / m * 2 * np.pi; c, s = np.cos(a), np.sin(a); c, s = np.sign(c) * abs(c) ** (2 / sq), np.sign(s) * abs(s) ** (2 / sq); s = s * (1 + taper * c); O = A(O, float); r0 = shoot(f, O[None], n[None], far)[0][0]; r0 = max(.02, np.linalg.norm(r0 - O)); P, L = [], []
    for k, h in [(k, lift[0] + (lift[1] - lift[0]) * k * k) for k in rings] + [(1, lift[1] * .72), (1.03, -edge)]:
        U, W = c * size[0] * k, s * size[1] * k; o = O + (U[:, None] * t1 if cyl else 0); d = n + W[:, None] / r0 * t2 + (0 if cyl else U[:, None] / r0 * t1); P.append((np.broadcast_to(o, d.shape), d)); L.append(np.full(m, h))
    Q, N = shoot(f, np.vstack([p[0] for p in P]), np.vstack([p[1] for p in P]), far); V = Q + N * np.concatenate(L)[:, None]; R = len(P); S = V.reshape(R, m, 3); M = grid(np.concatenate([S, S[:, :1]], 1), mat); M.F = np.where(np.isin(M.F, []), M.F, M.F)
    NN = N.reshape(R, m, 3); NN = np.concatenate([NN, NN[:, :1]], 1).reshape(-1, 3); facing(M, NN)
    if rim: i = np.repeat(np.arange(R - 1), m); j = np.r_[i, i]; j = j[:len(M.F)] if len(j) >= len(M.F) else np.r_[j, np.full(len(M.F) - len(j), R)]; q = M.V[M.F].mean(1); d = np.linalg.norm(q[:, None] - S[R - 2][None], axis=2).min(1); M.M[d < min(size) * .16] = rim
    return M

def ring(f, C, e, x, prof, mat, n=24, arc=(0, 360), far=.26, close=False):
    """band round a limb or the trunk: C = middle, e = direction of the limb, x = where the angle starts; prof = [(shift along e, lift)]"""
    e = nz(e); x = nz(A(x, float) - e * (A(x, float) @ e)); y = np.cross(e, x); full = arc[1] - arc[0] >= 360; a = np.radians(np.linspace(*arc, n + 1)); a = a[:-1] if full else a; D = np.cos(a)[:, None] * x + np.sin(a)[:, None] * y; S, NN = [], []
    for ds, lift in prof: P, N = shoot(f, np.repeat((A(C, float) + e * ds)[None], len(a), 0), D, far); S.append(P + D * lift); NN.append(D)
    S = A(S); NN = A(NN)
    if full: S = np.concatenate([S, S[:, :1]], 1); NN = np.concatenate([NN, NN[:, :1]], 1)
    M = grid(S, mat); w = max(1, len(prof) // 2); q = NN.reshape(-1, 3); k = (fnorm(M.V, M.F) * q[M.F].mean(1)).sum(); M._fix(k < 0); return M

def strip(R, O, D, w=.0035, mat='gap', lift=.0022, gap=.06, far=.2):
    """seam: a fine line on the finished skin R = Rays(mesh) where rays from O along D come out"""
    O, D = A(O, float), A(D, float); H, N = R.hit(O, D); N = np.where(((N * D).sum(1) < 0)[:, None], -N, N); ok = ~np.isnan(H[:, 0]); ok[ok] = np.linalg.norm(H[ok] - O[ok], axis=1) < far; out = Mesh(); i = 0
    while i < len(H):
        if not ok[i]: i += 1; continue
        j = i
        while j + 1 < len(H) and ok[j + 1] and np.linalg.norm(H[j + 1] - H[j]) < gap: j += 1
        if j > i:
            h, n = H[i:j + 1], N[i:j + 1].copy(); n[1:-1] = n[1:-1] + n[:-2] + n[2:]; n /= np.linalg.norm(n, axis=1)[:, None]; T = np.gradient(h, axis=0); X = np.cross(T, n); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1))[:, None]; W = np.broadcast_to(A(w, float), (len(H),))[i:j + 1, None]; m = grid(np.stack([h - X * W / 2 + n * lift, h + X * W / 2 + n * lift]), mat); out.add(facing(m, np.vstack([n, n])))
        i = j + 1
    return out

def grip(s, hand):
    """direction of the handlebar grip, outwards"""
    g = getattr(s, 'gdir', None); g = getattr(s, 'gd', None) if g is None else g
    if g is None:
        q = s.half.V[np.unique(s.half.F[s.half.M == 'rubber'])] if (s.half.M == 'rubber').any() else np.zeros((0, 3)); q = q[np.linalg.norm(q - hand, axis=1) < .080]
        g = np.linalg.svd(q - q.mean(0), full_matrices=False)[2][0] if len(q) > 12 else (.1, -.05, .99)
    g = nz(g); return g if g[2] > 0 else -g

def knees(s, H, a, l1, l2, pref, sport):
    """knee joint: as far in as tank and fairing allow"""
    v = a - H; D = np.linalg.norm(v); e = v / D; D = min(D, (l1 + l2) * .992); k = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(1e-6, l1 * l1 - k * k)); f = A([-1, .35, 0.]); f = nz(f - e * (f @ e)); g = np.cross(e, f); g = g if g[2] > 0 else -g; P = []
    for M in (s.half, s.full):
        if len(M.F): c = M.V[M.F]; P += [M.V, c.mean(1), (c[:, 0] + c[:, 1]) / 2, (c[:, 1] + c[:, 2]) / 2]
    P = np.vstack(P) if P else np.zeros((0, 3)); P = P[(P[:, 2] > .02) & (P[:, 1] > a[1] + .12) & (np.abs(P[:, 0] - H[0] + .25) < .42)]; best = None
    for q in np.radians(np.arange(-6, 46, 3)):
        K = H + e * k + (f * np.cos(q) + g * np.sin(q)) * h; pen = 0
        for A_, B_, R in ((H + (K - H) * .55, K, [.076, .068, .062]), (K, K + (a - K) * .5, [.062, .060, .058])):
            if len(P): d = -rod(P, A_, B_, R)[0]; pen = max(pen, d.max())
        c = max(0, pen - (.032 if sport else .012)) * 6 + abs(q - pref) * .10
        if best is None or c < best[0]: best = (c, K)
    return best[1]

def rider(s, hip, shoulder, head, foot=None, knee=None, hand=None, elbow=.10, suit='skin', trim='skin2', helmet='paint4', wide=1.0, face=0, jet=False, lean=0, outfit=None, legs='cloth', boots=None, gloves=None, hump=None, visor=None, detail=1.0, pose=None, sit=None, back=None, raw=False, **_):
    """hip, shoulder = (x, y) of the joints, head = (x, y) of the helmet's centre, foot = (x, y, z) of the middle of the sole; hands go to the grips; face = how far the head looks down, degrees"""
    # pose = class of riding position ('ss', 'sport', 'naked', 'adv', 'retro', 'tour', 'cruiser', 'scooter'; None = by the bike's id), sit = x of the hip joint, back = lean of the trunk in degrees, both only when a photograph shows them; raw = keep the given joints
    H_, F_ = s.half, s.full; hip, sh = A(hip, float), A(shoulder, float); hand = A(hand if hand is not None else s.hand, float); foot = A(foot if foot is not None else s.foot, float)
    if not raw:
        import x_pose; hip, sh, head, P_ = x_pose.solve(s, hip, hand, foot, pose, sit, back, wide); x_pose.note(s, P_)
        if os.environ.get('POSE'): sys.stdout.flush(); os._exit(0)          # only the angles wanted
        outfit = outfit or ('sport' if P_['cls'] in ('ss', 'sport') and P_['lean'] > 27 else 'road'); hump = P_['lean'] > 35 if hump is None else hump
    d = sh - hip; L = np.linalg.norm(d); u = d / L; nr = A([u[1], -u[0]]); tilt = np.degrees(np.arctan2(-d[0], d[1]))
    sport = outfit == 'sport' if outfit else (tilt > 35.5 and hump in (None, 1, True)); boots = boots or ('black' if sport else 'leather'); gloves = gloves or ('black' if sport else 'leather'); U3, N3 = A([*u, 0.]), A([*nr, 0.]); X3 = A([-1., 0, 0]); Z3 = A([0, 0, 1.]); on2 = lambda t, b=0: A([*(hip + u * L * t + nr * b), 0.])
    n0 = len(H_.V); H_.soft = getattr(H_, 'soft', [])
    # ---------- joints ----------
    hj = A([hip[0], hip[1] - .008, .092 * wide]); pit = np.radians(9 if sport else 2); yaw = np.radians(5); cp, sp, cy, sy = np.cos(pit), np.sin(pit), np.cos(yaw), np.sin(yaw); fx = A([cp * cy, sp, -sp * 0 - sy * cp]); fx = nz(fx); fy = nz(A([-sp, cp, 0]) - fx * (A([-sp, cp, 0]) @ fx)); fz = np.cross(fx, fy); FT = lambda p: foot + p[0] * fx + p[1] * fy + p[2] * fz; Fi = lambda p: np.stack([(p - foot) @ fx, (p - foot) @ fy, (p - foot) @ fz], 1)     # foot frame: x to the heel
    ank = FT((.048, .092, 0)); kn = A(knee, float) if knee is not None else knees(s, hj, ank, .435, .430, np.radians(14 if sport else 12), sport); ax = grip(s, hand); sj = A([sh[0] + .004, sh[1] - .012, .168 * wide]); fw = nz(.45 * nz(hand - sj) + .55 * A([-1, -.18, 0])); fw = nz(fw - ax * (fw @ ax)); up = np.cross(ax, fw); up = up if up[1] > 0 else -up; wr = hand - fw * .074 + up * .020 - ax * .004
    gap = np.linalg.norm(wr - sj) - .985 * .575
    if gap > 0: sj = sj + nz(wr - sj) * min(gap, .05)
    v = wr - sj; D = np.linalg.norm(v); e = v / D; l1, l2 = .305 * max(1, D / .57), .270 * max(1, D / .57); k = (l1 * l1 - l2 * l2 + D * D) / (2 * D); q = A([.45, -.72, .30 + 3.2 * elbow]) if sport else A([.35, -.80, .22 + 2.8 * elbow]); q = nz(q - e * (q @ e)); el = sj + e * k + q * np.sqrt(max(0, l1 * l1 - k * k)); ei = nz((sj + wr) / 2 - el); ki = nz((hj + ank) / 2 - kn); eo, ko = -ei, -ki; uA, uF, uT, uS = nz(el - sj), nz(wr - el), nz(kn - hj), nz(ank - kn)
    # ---------- body field ----------
    T = [-.24, -.15, -.05, .06, .20, .34, .50, .66, .80, .92, 1.02, 1.10, 1.18]
    w_ = tab(T, A([.055, .120, .160, .170, .158, .146, .152, .166, .172, .158, .112, .074, .060]) * wide); f_ = tab(T, A([.030, .070, .104, .116, .110, .104, .110, .118, .114, .098, .078, .062, .052]) * (.5 + .5 * wide)); b_ = tab(T, A([.040, .095, .132, .134, .112, .096, .102, .112, .110, .100, .084, .066, .054]) * (.5 + .5 * wide)); arch = .034 if sport else .012 + max(0, tilt - 14) * .0006; c_ = tab(T, [0, 0, 0, .002, arch * .45, arch * .8, arch, arch * .95, arch * .6, arch * .2, -.004, -.014, -.022])
    slack = .003 if sport else .010; sm = lambda x: x * x * (3 - 2 * x)
    def trunk(p, g=0):
        t = ((p[:, :2] - hip) @ u) / L; tc = np.clip(t, T[0], T[-1]); n = (p[:, :2] - hip) @ nr - c_(tc); w = w_(tc) + g; dd = np.where(n > 0, b_(tc), f_(tc)) + g; q = (np.abs(p[:, 2] / w) ** 2.45 + np.abs(n / dd) ** 2.45) ** (1 / 2.45); return np.maximum((q - 1) * np.minimum(w, dd) * .92, (np.abs(t - (T[0] + T[-1]) / 2) - (T[-1] - T[0]) / 2) * L), t, n
    def arms(p, g):
        a, k, o = rod(p, sj, el, A([.056, .060, .055, .049, .047]) + g * .8); c = np.clip(o @ ei, 0, 1); s_ = (k - 1) * l1; amp = 1. if sport else 1.5
        a = a - amp * (.0040 * crease(s_ + .012 * (o @ Z3), 0, .055, 150) * (.2 + .8 * c) + .0024 * crease(k * l1 + .03 * (o @ X3), .10, .075, 118, 1.) * (.35 + .65 * np.clip(-o @ X3, 0, 1)))
        a = a - (.0010 if sport else .0026) * np.sin(k * 11 + 2.2 * (o @ Z3)) * np.clip((k - .15) * 5, 0, 1)
        b, k2, o2 = rod(p, el, wr, A([.048, .051, .046, .040, .034 if sport else .037]) + g * .8); c2 = np.clip(o2 @ ei, 0, 1); s2 = k2 * l2
        b = b - amp * (.0040 * crease(s2 - .012 * (o2 @ Z3), 0, .055, 150, 2.2) * (.2 + .8 * c2) + (.0018 if sport else .0030) * crease(s2, l2 * .88, .055, 170, .6))
        return smin(a, b, .016)
    clav = lambda p: rod(p, on2(1.02, -.004) + Z3 * .030, sj - uA * .004, [.050, .050, .054])[0]
    def top(p):
        g = slack; b, t, n = trunk(p, g * .7); m = (.55 + .45 * np.clip(-n / .06, 0, 1)); y = t * L; b = b - (1 if sport else 1.6) * .0036 * crease(y + .10 * p[:, 2] * np.sign(n), .10 if sport else .085, .075, 128) * m - .0022 * crease(y + .35 * np.abs(p[:, 2]), .74 * L, .07, 96, .8) * np.clip(n / .05, 0, 1)
        b = b - (0 if sport else .0030) * np.sin((y * .9 + np.abs(p[:, 2]) * 1.1) * 74 + .5) * np.clip(n / .06, 0, 1) * np.clip((.62 - t) * 5, 0, 1) * np.clip(t * 6, 0, 1); b = smin(b, clav(p) - g * .6, .045); b = smin(b, arms(p, g), .038)
        if sport:                                                  # speed hump between the shoulder blades
            h = rod(p * [1, 1, .72], on2(.58, .094 + arch * .7), on2(1.00, .100 + arch * .2), [.010, .032, .048, .056, .054, .038])[0]; b = smin(b, h, .020)
        return b
    def low(p):
        b, t, n = trunk(p); b = np.maximum(b, (t - .24) * L); g = .0 if sport else .005; a, k, o = rod(p, hj, kn, A([.094, .096, .088, .076, .066, .063]) + g); amp = 1. if sport else 1.45; c = np.clip(o @ ki, 0, 1); s_ = (k - 1) * .435
        a = a - amp * (.0046 * crease(s_ + .010 * (o @ Z3), 0, .060, 140) * (.12 + .88 * c) + .0034 * crease(k * .435 - .05 * (o @ Z3), .075, .070, 112, .4) * np.clip(o @ nz(U3 - uT * (U3 @ uT)), 0, 1))
        R = [.062, .061, .057, .049, .045] if sport else [.066, .066, .064, .061, .060]; b2, k2, o2 = rod(p, kn, ank + uS * (0 if sport else -.030), R); c2 = np.clip(o2 @ ki, 0, 1); s2 = k2 * .43; b2 = b2 - amp * (.0046 * crease(s2 - .010 * (o2 @ Z3), 0, .055, 150, 2.) * (.12 + .88 * c2) + (0 if sport else .0036) * crease(s2 + .012 * (o2 @ Z3), .350, .062, 140, 1.))
        calf = ell2(p, kn + uS * .135 + ki * .020, uS, .115, .052 if sport else .054); b2 = smin(b2, calf, .03); cap = ell2(p, kn + ko * .012, nz(uT + uS), .062, .056 if sport else .058); r = smin(smin(a, b2, .022), cap, .025); r = smin(b, r, .042)
        return r
    def ell2(p, c, e, a, b): q = p - c; h = q @ e; r = np.sqrt(np.maximum(0, (q * q).sum(1) - h * h)); return (np.sqrt((h / a) ** 2 + (r / b) ** 2) - 1) * min(a, b)
    hem = lambda p: ((p[:, :2] - hip) @ u) + .40 * np.clip((p[:, :2] - hip) @ nr, -.16, .16) - .020; cuffw = lambda p: (wr + uF * .002 - p) @ uF + 9 * (np.linalg.norm(p - wr, axis=1) > .10); ankw = lambda p: (ank - uS * .028 - p) @ uS
    lap_ = lambda p: .150 - (p - hj) @ uT + .25 * np.clip(p[:, 2] - .09, -.09, .09); hemW = lambda p: np.minimum(hem(p), lap_(p))     # on a high knee the jacket ends on the lap
    coat = lambda p: np.minimum(top(p), smin(-low(p) + .008, lap_(p), .010) * -1); body = (lambda p: smin(top(p), low(p), .012)) if sport else (lambda p: np.where(hem(p) > 0, np.minimum(coat(p), low(p)), low(p)))
    J = np.vstack([hj, kn, ank, sj, el, wr, on2(-.2), on2(1.18), on2(1.0, .15)]); lo, hi = J.min(0) - .115, J.max(0) + .115; lo[2] = 0; lo[1] = ank[1] - .05; every = lambda M: np.ones(len(M.F), bool)
    def drop(M, f): ins = split(M, f(M.V), every(M)); M.F = M.F[ins]; M.M = M.M[ins]; return M
    if sport: B = iso(lambda p: np.maximum(np.maximum(body(p), (p - ank) @ uS), -cuffw(p)), lo, hi, .0092, 2150 * detail, suit)
    else:
        l1_ = lo.copy(); l1_[1] = min(el[1], wr[1], hip[1]) - .16; B = drop(drop(iso(lambda p: np.maximum(np.maximum(coat(p), -hem(p) - .022), -cuffw(p) - .018), l1_, hi, .0092, 1500 * detail, suit), hem), cuffw)
        h1_ = hi.copy(); h1_[1] = hip[1] + .20; W_ = drop(iso(lambda p: np.maximum(np.maximum(low(p), -ankw(p) - .018), hemW(p) - .030), lo, h1_, .0092, 1150 * detail, legs), ankw); B.add(W_)
    RB = Rays(B)
    # ---------- colour panels ----------
    def paint(M, m, *fs, only=None):
        ok = lambda c, k=None: np.minimum.reduce([g(c) for i, g in enumerate(fs) if i != k] + [np.full(len(c), 1.)]); is_ = lambda: np.ones(len(M.F), bool) if only is None else np.isin(M.M.astype(str), only)
        for i, g in enumerate(fs): split(M, g(M.V), is_() & (ok(M.V[M.F].mean(1), i) > -.05))
        M.M[(ok(M.V[M.F].mean(1)) > 0) & is_()] = m
    tt = lambda p: ((p[:, :2] - hip) @ u) / L; bk = lambda p: (p[:, :2] - hip) @ nr; kA = lambda p: ((p - sj) @ uA) / l1; kF = lambda p: ((p - el) @ uF) / l2; kT = lambda p: ((p - hj) @ uT) / .435; kS = lambda p: ((p - kn) @ uS) / .43; dA = lambda p: .125 - np.linalg.norm(p - sj - uA * np.clip((p - sj) @ uA, 0, l1)[:, None], axis=1); dF = lambda p: .085 - np.linalg.norm(p - el - uF * np.clip((p - el) @ uF, 0, l2)[:, None], axis=1); dT = lambda p: .125 - np.linalg.norm(p - hj - uT * np.clip((p - hj) @ uT, 0, .435)[:, None], axis=1); offT = lambda p: (p - hj - uT * np.clip((p - hj) @ uT, 0, .435)[:, None])
    if sport:
        paint(B, trim, lambda p: (tt(p) - .52 - 1.9 * np.maximum(0, .120 - p[:, 2])) * L, lambda p: (1.02 - tt(p)) * L, lambda p: .178 * wide - p[:, 2] + .02)       # yoke across back and chest
        paint(B, trim, lambda p: (kA(p) - .42) * l1, lambda p: (.80 - kA(p)) * l1, dA, lambda p: .02 + (p - sj) @ nz(Z3 * .8 - X3 * .1 + eo * .5), lambda p: p[:, 2] - .13)      # sleeve
        paint(B, trim, lambda p: (kT(p) - .16) * .435, lambda p: (.80 - kT(p)) * .435, lambda p: offT(p) @ Z3 - .030 - .05 * np.abs(kT(p) - .35), lambda p: dT(p) + .01)              # outer thigh
        paint(B, 'black', lambda p: .058 - np.abs((p - kn) @ nz(uT + uS)), lambda p: (p - kn) @ ki - .006, only=[suit])                        # stretch panels behind knee and in the elbow
    else:
        paint(B, trim, lambda p: (tt(p) - .74) * L, lambda p: (.36 - kA(p)) * l1, only=[suit]); paint(B, trim, lambda p: (kF(p) - .52) * l2, lambda p: (.62 - kF(p)) * l2, dF, only=[suit])
    soft(H_, B, 72)
    # ---------- armour, bands, seams ----------
    h_ = A([head[0] + .018, head[1] - .07, 0.]); side = nz(np.cross(uT, U3)); side = side if side[2] > 0 else -side
    if sport:
        H_.add(pad(body, sj, nz(Z3 * .80 + A([0, .62, 0]) + N3 * .30), uA, (.058, .048), (.010, .007), 'black', None, m=16))
        H_.add(pad(body, el + eo * .004, eo, uF, (.058, .036), (.011, .007), 'black', None, m=16, taper=-.2)); H_.add(pad(body, kn, nz(ko * .95 + Z3 * .12), uS, (.066, .048), (.012, .008), trim, 'black', m=16, taper=-.15)); H_.add(pad(body, kn - uT * .01, nz(Z3 * .95 + ko * .42), uS, (.044, .032), (.016, .013), 'black', None, sq=3, m=14))
        ce = nz(nz(h_ - on2(1.02, -.004)) + U3 * .5); cr = lambda p: rod(p, on2(1.00, -.004), on2(1.00, -.004) + ce * .12, [.084, .072, .065])[0]; H_.add(ring(cr, on2(1.00, -.004) + ce * .058, ce, -N3, [(-.030, -.002), (.014, .002), (.018, -.001), (.010, -.010)], 'black', 13, (0, 180)))
    else:
        H_.add(ring(coat, on2(0) + U3 * .020, nz(U3 + N3 * .40), -N3, [(-.004, -.012), (-.005, .005), (.030, .005), (.035, .0005)], suit, 18, (0, 180)))                                              # waist hem
        ce = nz(U3 * .90 - N3 * .30); C1 = on2(1.02, -.004) + ce * .044; cr = lambda p: rod(p, on2(1.02, -.004), on2(1.02, -.004) + ce * .10, [.078, .070, .066])[0]; H_.add(ring(cr, C1, ce, -N3, [(-.058, -.002), (.028, .001), (.033, -.003), (.0, -.011)], suit, 13, (0, 180)))                             # stand-up collar
        H_.add(ring(lambda p: arms(p, slack), wr - uF * .012, uF, eo, [(-.030, .0005), (-.027, .0045), (.006, .0045), (.004, -.012)], suit, 14))
        q = np.linspace(.15, 1.05, 14); P, N = shoot(top, A([on2(t) for t in q]) + Z3 * 1e-4, np.repeat(-N3[None], len(q), 0)); P[:, 2] = 0; S = np.stack([P + N * l + Z3 * w for w, l in ((0, .0036), (.0034, .0034), (.0036, .0022), (.011, .0020), (.013, -.001))]); M = facing(grid(S, suit), np.vstack([N] * 5)); c = M.V[M.F].mean(1)[:, 2]; M.M[c < .0034] = 'grey'; H_.add(M)     # front zip on its placket
    hits = lambda O, D, **k: H_.add(strip(RB, O, D, **k)); lin = lambda a, b, n: a + (b - a) * np.linspace(0, 1, n)[:, None]; dark = 'gap'
    turn = lambda e, x, a: np.cos(a)[:, None] * nz(x - e * (x @ e)) + np.sin(a)[:, None] * np.cross(e, nz(x - e * (x @ e))); lap = lambda C, e, x, a0, a1, n=16: (np.repeat(C[None], n, 0), turn(nz(e), A(x, float), np.radians(np.linspace(a0, a1, n))))
    hits(*lap(sj + uA * .030, nz(uA + Z3 * .5), A([0, 1., 0]), -120, 120, 13), w=.0032, mat=dark)                                                    # armhole
    hits(lin(sj + uA * .05, el, 9), np.repeat(nz(ei * .4 + np.cross(uA, ei))[None], 9, 0), w=.0032, mat=dark); hits(lin(el, wr, 9), np.repeat(nz(ei * .2 + np.cross(uF, ei))[None], 9, 0), w=.0032, mat=dark)
    hits(lin(hj + uT * .06, kn, 11), np.repeat(nz(side)[None], 11, 0), w=.0035, mat=dark); hits(lin(kn + uS * .03, ank - uS * (.12 if sport else .035), 14), np.repeat(Z3[None], 14, 0), w=.0035, mat=dark)                                       # outer leg seam
    hits(A([on2(t) for t in np.linspace(.17, .66, 9)]), np.repeat(nz(Z3 + N3 * .15)[None], 9, 0), w=.0032, mat=dark)                                                                          # flank
    if sport:
        for k_ in (.70, .745, .79): hits(*lap(hj + uT * .435 * k_, uT, ko, -60, 60, 9), w=.0042, mat=dark, far=.10)                             # stretch ribs above the knee
        for t in (.16, .21, .26): hits(*lap(on2(t), U3, N3, 2, 58, 8), w=.0042, mat=dark)
    else:
        hits(*lap(on2(.735), U3, N3, 1, 86, 14), w=.0035, mat=dark)
        for a, b in (((.30, .062), (.12, .112)),):                                                            # slanting pocket zip
            q = np.linspace(0, 1, 8); O = A([on2(a[0] + (b[0] - a[0]) * t) for t in q]); z = a[1] + (b[1] - a[1]) * q; hits(O + Z3 * z[:, None], np.repeat(-N3[None], 8, 0), w=.007, mat='grey', lift=.0016)
        hits(*lap(hj + uT * .10, nz(uT * .75 - Z3 * .5), U3, -35, 75, 12), w=.0035, mat=dark)                                                    # trouser pocket
    # ---------- neck ----------
    h = A([head[0], head[1], 0.]); a, b = on2(1.02, -.004), h + A([.018, -.070, 0]); ne = nz(b - a); nl = np.linalg.norm(b - a); H_.add(ring(lambda p: rod(p, a, b, [.064, .058, .056])[0], a, ne, -N3, [(nl * k, 0) for k in (.05, .35, .65, .95)], 'black' if sport else 'flesh', 11, (0, 180), far=.12))
    # ---------- gloves closed round the grips ----------
    off = A([-.0325, -.0110, .0105, .0305]); th = np.radians([38, 84, 130, 176, 222]); rad = .0285; at = lambda i, k: hand + ax * off[i] + (up * np.cos(th[k]) + fw * np.sin(th[k])) * (rad + (.002 if k == 0 else 0))
    def glove(p):
        o = np.full(len(p), 9.)
        for i in range(4):
            r = A([.0128, .0116, .0112, .0106, .0098]) * (1 if i in (1, 2) else .95); f = np.min([rod(p, at(i, k), at(i, k + 1), r[k:k + 2])[0] for k in range(4)], axis=0); m = rod(p, wr + ax * off[i] * .55 + up * .004, at(i, 0), [.0190, .0165, .0135])[0]; o = smin(o, smin(f, m, .008), .0022)
        pl = np.minimum(rod(p, wr - up * .006 + ax * .012, hand - fw * .030 + ax * .024, [.022, .015])[0], rod(p, wr - up * .006 - ax * .012, hand - fw * .030 - ax * .022, [.022, .017])[0]); o = smin(o, pl, .012)
        tm = np.minimum(rod(p, wr - ax * .018 - up * .002, hand - ax * .043 - fw * .022 - up * .006, [.0175, .0155])[0], np.minimum(rod(p, hand - ax * .043 - fw * .022 - up * .006, hand - ax * .040 + fw * .006 - up * .031, [.0150, .0125])[0], rod(p, hand - ax * .040 + fw * .006 - up * .031, hand - ax * .026 + fw * .026 - up * .026, [.0125, .0100])[0])); o = smin(o, tm, .008)
        cf = rod(p, wr - uF * (.085 if sport else .035), wr + uF * .006, [.052, .047, .038] if sport else [.036, .035])[0]; return smin(o, cf, .012)
    c = (hand + wr) / 2; G = iso(glove, np.minimum(hand, wr) - (.085 + (.05 if sport else 0)), np.maximum(hand, wr) + (.085 + (.05 if sport else 0)), .0056, 760 * detail, gloves); soft(H_, G, 48)
    kc = A([at(i, 0) for i in range(4)]).mean(0) - up * .012
    if sport: H_.add(pad(lambda p: rod(p, at(0, 0), at(3, 0), [.0150, .0155, .0150])[0], (at(0, 0) + at(3, 0)) / 2, nz(up * .85 - fw * .15), ax, (.037, .013), (.0045, .0030), 'black', None, m=14, far=.08, rings=(0, .7), cyl=True, edge=.004)); H_.add(ring(glove, wr - uF * .040, uF, eo, [(-.045, -.003), (-.047, .004), (-.036, .0055), (-.030, .002)], trim, 18, far=.12)); H_.add(ring(glove, wr - uF * .004, uF, eo, [(-.011, .001), (-.009, .004), (.009, .004), (.011, .001)], trim, 16, far=.12))
    else: RG = Rays(G); H_.add(strip(RG, *lap(wr + uF * .004, uF, eo, -100, 100, 10), w=.010, mat=gloves, lift=.0028))
    # ---------- boots ----------
    def boot(p):
        q = Fi(p); r = lambda a, b, R: rod(q, a, b, R)[0]; f = r((.060, .046, .002), (-.135, .036, -.004), [.041, .038, .038, .042, .037]); f = smin(f, ell(q, (-.108, .038, -.002), (.080, .034, .046)), .015); f = smin(f, r((.046, .100, 0), (-.060, .050, 0), [.047, .043, .038]), .030); f = smin(f, ell(q, (.072, .050, 0), (.034, .046, .034)), .015)
        a, k, o = rod(p, ank - uS * (.225 if sport else .070), ank + uS * .012, [.069, .066, .061, .053, .050] if sport else [.050, .050, .051])
        if not sport: a = a - .0016 * np.sin(k * .08 * 210)
        return np.maximum(smin(f, a, .026), .010 - q[:, 1])
    J = np.vstack([FT((.10, 0, 0)), FT((-.19, 0, 0)), ank - uS * (.225 if sport else .07), foot]); Bt = iso(boot, J.min(0) - .085, J.max(0) + .085, .0086, (600 if sport else 420) * detail, boots); soft(H_, Bt, 64); out = [(.101, 0), (.090, .028), (.045, .036), (-.02, .034), (-.085, .044), (-.140, .038), (-.176, .020), (-.186, -.004), (-.176, -.026), (-.140, -.040), (-.085, -.041), (-.02, -.033), (.045, -.034), (.092, -.027)]; ft = lambda M: Mesh(foot + M.V[:, :1] * fx + M.V[:, 1:2] * fy + M.V[:, 2:] * fz, M.F, 'rubber')
    so = plate(curve(out, .036, closed=True), -.016, -.003, 'rubber', .002).rot('x', 90); so.V[:, 1] += -.001 * 0; k = np.ptp(so.V[:, 1]); so.V[:, 1] = so.V[:, 1] - so.V[:, 1].min() + .0005; H_.add(ft(so)); hl = plate(curve([(.104, 0), (.092, .029), (.045, .035), (.030, .030), (.030, -.030), (.045, -.034), (.092, -.028)], .02, closed=True), 0, .012, 'rubber', .002).rot('x', 90); hl.V[:, 1] = hl.V[:, 1] - hl.V[:, 1].min() - .0105; H_.add(ft(hl))
    if sport:
        sf = nz(ko - uS * (ko @ uS)); H_.add(pad(boot, ank - uS * .150, sf, uS, (.060, .034), (.010, .008), trim, None, cyl=True, sq=3.4, m=16, far=.14, taper=.12)); H_.add(pad(boot, ank + uS * .006, nz(Z3 * .96 + fx * .2), uS, (.028, .026), (.009, .006), 'black', None, m=12, far=.12, rings=(0, .7))); H_.add(pad(boot, FT((-.125, .040, 0)), nz(fz * .82 - fx * .30 + fy * .15), fx, (.034, .013), (.008, .006), 'black', None, m=12, far=.10, rings=(0, .7))); H_.add(ring(boot, ank - uS * .222, uS, sf, [(.012, .001), (.010, .005), (-.003, .005), (-.004, -.010)], 'rubber', 20, far=.14))
        RT = Rays(Bt); H_.add(strip(RT, lin(ank - uS * .20, ank - uS * .02, 9), np.repeat(nz(Z3 - sf * .25)[None], 9, 0), w=.010, mat='grey', lift=.0016)); H_.add(strip(RT, lin(FT((-.075, .030, 0)), FT((-.135, .030, 0)), 2) * 0 + FT((-.085, .030, 0)), turn(fx, fy, np.radians([-60, 60])), mat=dark))
    else:
        RT = Rays(Bt); H_.add(strip(RT, np.repeat(FT((-.110, .030, 0))[None], 12, 0), turn(-fx, fy, np.radians(np.linspace(-75, 75, 12))), w=.0035, mat=dark)); H_.add(strip(RT, lin(FT((.02, .02, 0)), FT((-.06, .02, 0)), 7), np.repeat(nz(fy)[None], 7, 0), w=.020, mat='black', lift=.0022))
    # ---------- helmet ----------
    def shell(p):
        a = smin(ell(p, (.010, .014, 0), (.152, .128, .1225)), ell(p, (-.062, -.066, 0), (.106, .056, .088)), .045); a = smin(a, ell(p, (.045, -.050, 0), (.104, .082, .102)), .040); return smin(a, ell(p, (.112, .058, 0), (.056, .019, .070)), .016) if sport else smin(a, ell(p, (.075, .040, 0), (.080, .070, .085)), .04)
    c0 = A([.004, .002, 0]); far = .30; dirs = lambda az, el_: np.stack([-np.cos(el_) * np.cos(az), np.sin(el_), np.cos(el_) * np.sin(az)], -1); cut = lambda p: p[:, 1] + .112 + (.02 if sport else .05) * p[:, 0]; nr_ = 18; az = np.radians(np.linspace(0, 180, 21)); na = len(az); E = np.radians(np.linspace(-10, -80, 36)); g = shoot(shell, np.repeat(c0[None], na * 36, 0), dirs(np.repeat(az, 36), np.tile(E, na)), far, 60)[0]; cv = cut(g).reshape(na, 36); ib = np.maximum(1, (cv < 0).argmax(1)); i = np.arange(na); wv = cv[i, ib - 1] / (cv[i, ib - 1] - cv[i, ib]); eb = E[ib - 1] + (E[ib] - E[ib - 1]) * wv
    v = np.linspace(0, 1, nr_); EL = np.pi / 2 + (eb[None] - np.pi / 2) * v[:, None]; EL[0] -= .004; P, N = shoot(shell, np.repeat(c0[None], na * nr_, 0), dirs(np.tile(az, nr_), EL.ravel()), far); S = P.reshape(nr_, na, 3); K = facing(grid(S, helmet), N); RK = Rays(K.copy()); rim = S[-1]; nn = N.reshape(nr_, na, 3)[-1]; inn = rim * [.82, 1, .76] + [.004, .004, 0]; I = facing(grid(np.stack([S[-2] * .25 + rim * .75 + nn * .0008, rim * .97 + S[-2] * .03 + nn * .0040 + [0, .002, 0], rim + [0, -.0045, 0], rim - nn * .008]), 'rubber'), np.vstack([nn, nn, nn * .3 - [0, 1, 0], nn * 0 - [0, 1, 0]])); K.add(I); I = grid(np.stack([rim - nn * .008, inn, inn * [.86, 1, .9] + [.004, .05, 0]]), 'inside'); I._fix(fnorm(I.V, I.F)[:, 1].sum() > 0); K.add(I)
    def lid(half, lo_, hi_, lift, mat, nx=12, ny=4):
        """right half of the visor or of its seal: lo_, hi_ = edges (elevation) as functions of the azimuth share"""
        x = np.linspace(0, 1, nx + 1); x = 1 - (1 - x) ** 1.2; y = np.linspace(0, 1, ny + 1); m = (lo_(x) + hi_(x)) / 2; r = (hi_(x) - lo_(x)) / 2 * np.maximum(.30, 1 - np.abs(x) ** 9); El = m[None] + (y[:, None] * 2 - 1) * r[None]; Az = np.repeat((x * half)[None], ny + 1, 0); P, N = shoot(shell, np.repeat(c0[None], Az.size, 0), dirs(np.radians(Az).ravel(), np.radians(El).ravel()), far); V = (P + N * lift).reshape(ny + 1, nx + 1, 3); M = facing(grid(V, mat), N); d = np.arange(V.shape[0] * V.shape[1]).reshape(V.shape[:2]); e = np.r_[d[0], d[1:, -1], d[-1, ::-1][1:]]; B0 = (P - N * .0005)[e]; w = grid(np.stack([V.reshape(-1, 3)[e], B0]), mat); return M.add(facing(w, np.vstack([V.reshape(-1, 3)[e] - V[ny // 2, nx // 2]] * 2)))
    fl = lambda a, b, p=2.: (lambda x: a + (b - a) * np.abs(x) ** p)
    def seal():
        S, L = [], []
        for half, lo_, hi_, l in ((103.5, fl(-17.8, -12.5), fl(30.5, 18.5), -.0005), (103, fl(-17.3, -12), fl(30, 18), .0022), (98, fl(-14, -8.5), fl(26.5, 14.5), .0022)):
            x = np.linspace(0, 1, 13); x = 1 - (1 - x) ** 1.2; m = (lo_(x) + hi_(x)) / 2; r = (hi_(x) - lo_(x)) / 2 * np.maximum(.30, 1 - np.abs(x) ** 9); Az, El = np.r_[x, x[::-1]] * half, np.r_[m - r, (m + r)[::-1]]; P, N = shoot(shell, np.repeat(c0[None], len(Az), 0), dirs(np.radians(Az), np.radians(El)), far); S.append(P + N * l); L.append(N)
        return facing(grid(np.stack(S), 'rubber'), np.vstack(L))
    vm = visor or ('screen' if jet else 'tint'); K.add(seal()); K.add(lid(99, fl(-15, -9.5), fl(27.5, 15.5), .0042, vm))
    K.add(pad(shell, c0, dirs(np.radians(95.), np.radians(3.)), (1, 0, 0), (.017, .017), (.0085, .007), 'black', None, m=12, sq=2, rings=(0, .7), far=far)); K.add(pad(shell, c0, dirs(np.radians(24.), np.radians(62.)), (1, 0, 0), (.026, .0095), (.0058, .0045), 'black', None, m=12, far=far, rings=(0, .7), taper=.2))
    K.add(pad(shell, c0, dirs(np.radians(13.), np.radians(-35.)), (.15, 0, 1), (.020, .0085), (.0030, .0030), 'black', None, m=12, far=far, rings=(0, .7)))                                                                   # chin vents
    for a0, a1, e0, e1, e2, w in ((38, 166, 38, -4, -14, .015), (30, 148, -30, 6, 0, .009)):                                              # two tapering stripes
        q = np.linspace(0, 1, 13); K.add(strip(RK, np.repeat(c0[None], 13, 0), dirs(np.radians(a0 + (a1 - a0) * q), np.radians(e0 + e1 * q + e2 * q * q)), w=.003 + w * np.sin(np.pi * np.clip(q, .02, .98)), mat='gloss' if helmet in ('white', 'paint') else trim, lift=.0012))
    soft(H_, K.rot('z', face).move(h), 52); H_.soft.insert(0, (n0, len(H_.V), 38)); s.meta['eye'] = [float(h[0] - .10), float(h[1] + .005), 0.]; s.joints = dict(kn=kn, el=el, wr=wr, sport=sport, reach=float(D / .575))

def soft(M, o, angle):
    if not hasattr(M, 'soft'): M.soft = []
    M.soft.append((len(M.V), len(M.V) + len(o.V), angle)); M.add(o)

def install():
    """put this rider in place of every other one: Bike, its descendants in kit/x_*.py, and the free function in x_sb2"""
    for f in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'x_*.py'))):
        n = os.path.basename(f)[:-3]
        if n != 'x_rider' and 'rider' in open(f).read():
            try: importlib.import_module(n)
            except Exception as e: print('x_rider: skipped', n, e)
    def every(c): return [c] + [q for d in c.__subclasses__() for q in every(d)]
    for c in every(bikelib.Bike):
        if 'rider' in c.__dict__ or c is bikelib.Bike: c.rider = rider
    for m in list(sys.modules.values()):
        if getattr(m, 'finish', None) is _finish: m.finish = finish
    m = sys.modules.get('x_sb2')
    if m is not None: m.rider = rider

if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(sys.argv[1]))); import x_rider; x_rider.install(); sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name='__main__')
