# Several photos of one car solved together: cameras and shared points in car axes (x back from the nose, y up, z right; z < 0 = the car's left)
import numpy as np, json, os
from scipy.optimize import least_squares
from PIL import Image
from x_jp2_cam import Cam
A = np.asarray; PD = './material/dl_photos/x/'
class Rig:
    def __init__(s, id, wb, tf, tr, RF, RR, rim, fa=.9):
        s.id, s.wb, s.tf, s.tr, s.RF, s.RR, s.rim, s.fa = id, wb, tf, tr, RF, RR, rim, fa; s.ph, s.pts, s.pri = {}, {}, []
    def photo(s, name, file, pos, picks, rims=(), f=2., target=(2.2, .6, 0), w=1., fs=0):
        """picks: {'name+' or 'name-' or 'name0' : (u, v)}; + = right side, - = left, 0 = centre plane. rims: ('F' or 'R', side, [(u,v)..]) points on the outer edge of the metal rim. pos = rough camera place"""
        P = f'{PD}{s.id}/photos/{file}'; s.ph[name] = dict(P=P, wh=Image.open(P).size, picks=picks, rims=list(rims), pos=pos, f=f, target=target, w=w, fs=fs)
    def know(s, name, x=None, y=None, z=None, w=300): s.pri.append((name, (x, y, z), w))
    def proj(s, q, X, W, H): r, u, f = Cam.basis(*q[3:6]); d = A(X, float) - q[:3]; z = np.maximum(d @ f, .3); k = q[6] * W; return np.stack([W / 2 + k * (d @ r) / z, H / 2 - k * (d @ u) / z], -1)
    def solve(s, guess=None, verbose=True, rounds=2):
        """guess: {name: (x, y, z)} start values (z >= 0)"""
        names = sorted({k[:-1] for p in s.ph.values() for k in p['picks']} - {'hubF', 'hubR'}); g = {n: (guess or {}).get(n, (2.2, .8, .6)) for n in names}; keys = list(s.ph); ang = [(p, i) for p in keys for i, r in enumerate(s.ph[p]['rims']) for _ in r[2]]
        def fixed(n, v): fa = v[0]; return np.array([fa, s.RF, s.tf / 2 + s.offF]) if n == 'hubF' else np.array([fa + s.wb, s.RR, s.tr / 2 + s.offR])
        s.offF = getattr(s, 'offF', .075); s.offR = getattr(s, 'offR', .075)
        def split(v): q = {k: v[1 + 7 * i:8 + 7 * i] for i, k in enumerate(keys)}; o = 1 + 7 * len(keys); X = {n: v[o + 3 * i:o + 3 * i + 3] for i, n in enumerate(names)}; return q, X, v[o + 3 * len(names):]
        cam0 = []
        for k in keys:
            p = s.ph[k]; d = A(p['target'], float) - A(p['pos'], float); cam0 += [*p['pos'], np.arctan2(d[2], d[0]), np.arcsin(d[1] / np.linalg.norm(d)), 0, p['f']]
        def rays(q, uv, W, H): r, u, f = Cam.basis(*q[3:6]); k = q[6] * W; return f + r * (uv[0] - W / 2) / k - u * (uv[1] - H / 2) / k
        ni = {n: i for i, n in enumerate(names)}; K = []   # per photo: which fixed or free point each pick is, its side, its pixels
        for k in keys:
            p = s.ph[k]; pk = list(p['picks'].items()); K.append(dict(sc=1200 / p['wh'][0] * p['w'], idx=A([-1 if n[:-1] == 'hubF' else -2 if n[:-1] == 'hubR' else ni[n[:-1]] for n, _ in pk], int), sg=A([{'+': 1, '-': -1, '0': 0}[n[-1]] for n, _ in pk], float), uv=A([u for _, u in pk], float).reshape(-1, 2)))
        nk, nn, o0 = len(keys), len(names), 1 + 7 * len(keys); G0 = A([g[n] for n in names], float)
        def res(v):
            o = []; own = []; P3 = v[o0:].reshape(-1, 3)
            for i, k in enumerate(keys):
                p, c = s.ph[k], K[i]; W, H = p['wh']; q = v[1 + 7 * i:8 + 7 * i]; r, u, f = Cam.basis(*q[3:6]); kf = q[6] * W
                if len(c['idx']):
                    X = P3[np.maximum(c['idx'], 0)].copy()
                    for h, nm in ((-1, 'hubF'), (-2, 'hubR')): X[c['idx'] == h] = fixed(nm, v)
                    X[:, 2] *= c['sg']; o.append(((s.proj(q, X, W, H) - c['uv']) * c['sc']).ravel()); own.append(np.c_[np.full(2 * len(X), i), np.repeat(c['idx'], 2)])
                for ax, sd, uvs in p['rims']:           # distance of the pick's sight line from the rim circle, turned into pixels
                    cc = np.array([v[0] + (0 if ax == 'F' else s.wb), s.RF if ax == 'F' else s.RR, (s.tf if ax == 'F' else s.tr) / 2 + getattr(s, 'rimoff', .10)]) * [1, 1, 1 if sd == '+' else -1]
                    U = A(uvs, float); D = f + r * (U[:, :1] - W / 2) / kf - u * (U[:, 1:] - H / 2) / kf; t = (cc[2] - q[2]) / D[:, 2]; Z = q[:3] + D * t[:, None]; rr = np.hypot(Z[:, 0] - cc[0], Z[:, 1] - cc[1]) - s.rim
                    o.append(np.clip(rr * kf / np.maximum(np.abs(t), .3) * c['sc'], -300, 300)); own.append(np.c_[np.full(len(U), i), np.full(len(U), -9)])
                o.append([q[5] * 40, (q[6] - p['f']) * p['fs']]); own.append(np.array([[i, -9]] * 2))
            for n, xyz, w in s.pri:
                for j, a in enumerate(xyz):
                    if a is not None: o.append([(P3[ni[n], j] - a) * w]); own.append(np.array([[-9, ni[n]]]))
            o.append(((P3 - G0) * .3).ravel()); own.append(np.c_[np.full(3 * nn, -9), np.repeat(np.arange(nn), 3)]); s._own = np.vstack(own); return np.concatenate([A(a, float).ravel() for a in o])
        def jac(v):          # every residual belongs to one photo and one point, so 11 evaluations give the whole matrix
            r0 = res(v); ow = s._own; J = np.zeros((len(r0), len(v))); R = np.arange(len(r0)); h = 1e-6; w = v.copy(); w[0] += h; J[:, 0] = (res(w) - r0) / h
            for j in range(7): w = v.copy(); w[1 + j:o0:7] += h; d = (res(w) - r0) / h; m = ow[:, 0] >= 0; J[R[m], 1 + 7 * ow[m, 0] + j] = d[m]
            for j in range(3): w = v.copy(); w[o0 + j::3] += h; d = (res(w) - r0) / h; m = ow[:, 1] >= 0; J[R[m], o0 + 3 * ow[m, 1] + j] = d[m]
            return J
        v = np.r_[s.fa, cam0, *[A(g[n], float) for n in names]]; xs = np.r_[.1, np.tile([1, .5, 1, .1, .1, .05, .5], len(keys)), np.full(3 * len(names), .1)]
        lo = np.r_[s.fa - .3, np.tile([-40, .05, -40, -9, -.8, -.2, .5], len(keys)), np.full(3 * len(names), -1.)]; hi = np.r_[s.fa + .3, np.tile([40, 6, 40, 9, .5, .2, 12], len(keys)), np.full(3 * len(names), 6.)]
        for sc in (60, 8, 2.5)[:max(rounds, 1) + 1]: r = least_squares(res, np.clip(v, lo + 1e-5, hi - 1e-5), jac=jac, x_scale=xs, loss='soft_l1', f_scale=sc, max_nfev=150, bounds=(lo, hi)); v = r.x
        q, X, _ = split(v); s.fa = v[0]; s.q = {k: a.copy() for k, a in q.items()}; s.X = {n: a.copy() for n, a in X.items()}
        if verbose:
            print('fa %.3f' % s.fa)
            for k in keys:
                p = s.ph[k]; W, H = p['wh']; e = {n: np.linalg.norm(s.proj(q[k], (fixed(n[:-1], v) if n[:-1] in ('hubF', 'hubR') else X[n[:-1]]) * [1, 1, 1 if n[-1] == '+' else -1 if n[-1] == '-' else 0], W, H) - A(uv, float)) for n, uv in p['picks'].items()}; bad = sorted(e.items(), key=lambda a: -a[1])[:5]
                print(k, 'pos', q[k][:3].round(2), 'f %.2f roll %.1f' % (q[k][6], np.degrees(q[k][5])), 'median err px %.1f' % np.median(list(e.values()) or [0]), 'worst', [(n, round(float(a), 1)) for n, a in bad])
            for n in names: print('  %-10s' % n, X[n].round(3), sum(n == k[:-1] for p in s.ph.values() for k in p['picks']))
        return s
    def cam(s, k): c = Cam.__new__(Cam); p = s.ph[k]; c.photo, c.flip, (c.W, c.H), c.q = p['P'], False, p['wh'], s.q[k]; return c
    def save(s, prefix): [s.cam(k).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'x_jp2_cams', f'{prefix}_{k}.json')) for k in s.ph]
def curve3(ca, Pa, cb, Pb, ma=1, mb=1, n=14, lo=1., hi=40., tol=30):
    """the same edge drawn in two photos, back in space: walks along the edge in photo a and finds where each sight line crosses the edge in photo b. ma, mb = -1 mirrors that photo's side"""
    Pa, Pb = A(Pa, float), A(Pb, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Pa, axis=0), axis=1))]; t = np.linspace(0, d[-1], n); U = np.c_[np.interp(t, d, Pa[:, 0]), np.interp(t, d, Pa[:, 1])]; o, D = ca.ray(U); out = []
    db = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Pb, axis=0), axis=1))]; tb = np.linspace(0, db[-1], 600); Q = np.c_[np.interp(tb, db, Pb[:, 0]), np.interp(tb, db, Pb[:, 1])]; s = np.linspace(lo, hi, 6000)
    for u, k in zip(U, D):
        X = o + k * s[:, None]; Y = X * [1, 1, ma * mb]; q = cb.proj(Y); q = cb.uv(q); ok = (X[:, 0] > -.6) & (X[:, 0] < 5.4) & (np.abs(X[:, 2]) < 1.3) & (X[:, 1] > -.05) & (X[:, 1] < 1.6)
        if not ok.any(): out.append([np.nan] * 3); continue
        e = np.where(ok)[0]; w = np.linalg.norm(q[e][:, None] - Q[None, ::4], axis=2).min(1); j = np.argmin(w); out.append(X[e[j]] if w[j] < tol else [np.nan] * 3)
    return A(out)
