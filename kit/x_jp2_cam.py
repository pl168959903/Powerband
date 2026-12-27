# Camera of a reference photo, solved from the wheels (known size and place) and from pairs of points that mirror each other. Car axes as while modelling.
import numpy as np, json, sys, os
from scipy.optimize import least_squares
from PIL import Image
A = np.asarray
class Cam:
    """photo with the car's right side (z > 0) towards the camera; flip=True if it shows the left side (picks stay in the photo's own pixels)"""
    def __init__(s, photo, flip=False):
        s.photo = photo; s.W, s.H = Image.open(photo).size; s.flip = flip; s.P = []; s.C = []; s.S = []; s.Z = []
    def uv(s, p): p = A(p, float).copy(); p[..., 0] = s.W - p[..., 0] if s.flip else p[..., 0]; return p
    def pt(s, uv, xyz, w=1): s.P.append((s.uv(uv), A(xyz, float), w))
    def circle(s, uvs, c, r, w=1): [s.C.append((s.uv(q), A(c, float), r, w)) for q in uvs]
    def pair(s, name, near, far, guess, w=1, know=(0, 0, 0)): s.S.append((name, s.uv(near), s.uv(far), A(guess, float), w, A(know, float) + 1))   # know = how sure the guess is, pixels per metre
    def mid(s, uv, x=None, y=None, guess=None, name='', w=1): s.Z.append((name, s.uv(uv), x, y, guess, w))   # on the centre plane with x or y known
    @staticmethod
    def basis(yaw, pit, roll):
        f = np.array([np.cos(pit) * np.cos(yaw), np.sin(pit), np.cos(pit) * np.sin(yaw)]); r = np.cross([0, 1., 0], f); r /= np.linalg.norm(r); u = np.cross(f, r); c, n = np.cos(roll), np.sin(roll); return r * c + u * n, u * c - r * n, f
    def proj(s, X, q=None):
        q = s.q if q is None else q; r, u, f = s.basis(*q[3:6]); d = A(X, float) - q[:3]; z = np.maximum(d @ f, .3); k = q[6] * s.W; return np.stack([s.W / 2 + k * (d @ r) / z, s.H / 2 - k * (d @ u) / z], -1)
    def solve(s, pos, target=(2, .5, 0), f=2.0, fs=None, verbose=True):
        """pos = rough camera place in car axes (x back, y up, z right)"""
        X0 = [X for _, X, w in s.P] + [A(p[3]) for p in s.S] + [A(p[3]) * [1, 1, -1] for p in s.S]; U0 = [u for u, X, w in s.P] + [p[1] for p in s.S] + [p[2] for p in s.S]; W0 = [1.] * len(s.P) + [.4] * 2 * len(s.S)
        for c in {tuple(q[1]) for q in s.C}: X0.append(A(c)); U0.append(np.mean([q[0] for q in s.C if tuple(q[1]) == c], 0)); W0.append(2.)
        X0, U0, W0 = A(X0), A(U0), A(W0)[:, None]; best = None; pos, target = A(pos, float), A(target, float)
        for ff in (.8, 1.2, 1.8, 2.8):
            for az in (-20, 0, 20):
                e = pos - target; ca, sa = np.cos(np.radians(az)), np.sin(np.radians(az)); e = np.array([e[0] * ca - e[2] * sa, e[1], e[0] * sa + e[2] * ca]); pp = target + e; d = -e; q1 = [*pp, np.arctan2(d[2], d[0]), np.arcsin(d[1] / np.linalg.norm(d)), 0, np.log(ff)]
                r = least_squares(lambda q: np.r_[np.clip(((s.proj(X0, np.r_[q[:6], np.exp(q[6])]) - U0) * W0).ravel(), -3e3, 3e3), q[5] * 60], q1, bounds=([-20, .2, .4, -9, -.6, -.3, -.6], [25, 5, 25, 9, .4, .3, 1.7]), x_scale=[1, 1, 1, .1, .1, .1, .3], loss='soft_l1', f_scale=20, max_nfev=200)
                if best is None or r.cost < best[0]: best = (r.cost, np.r_[r.x[:6], np.exp(r.x[6])])
        q0 = best[1]; f = q0[6]; n = 7; th0 = []
        q0 = A(q0, float)
        for uv, c, r, w in s.C: t = np.linspace(0, 2 * np.pi, 73); X = c + r * np.c_[np.cos(t), np.sin(t), 0 * t]; p = s.proj(X, q0); b = np.linalg.norm(p - p.mean(0) - (uv - np.mean([a[0] for a in s.C if (a[1] == c).all()], 0)), axis=1); th0.append(t[np.argmin(b)])
        g0 = [v for p in s.S for v in p[3]]; m0 = [p[4] for p in s.Z]; v0 = np.r_[q0, th0, g0, m0]; nc, ns = len(th0), len(s.S)
        def res(v):
            q = v[:7]; o = []
            for uv, X, w in s.P: o += list((s.proj(X, q) - uv) * w)
            for (uv, c, r, w), t in zip(s.C, v[7:7 + nc]): o += list((s.proj(c + r * np.array([np.cos(t), np.sin(t), 0]), q) - uv) * w)
            for (nm, a, b, g, w, kn), X in zip(s.S, v[7 + nc:7 + nc + 3 * ns].reshape(-1, 3)): o += list((s.proj(X, q) - a) * w) + list((s.proj(X * [1, 1, -1], q) - b) * w) + list((X - g) * kn)
            for (nm, a, x, y, g, w), m in zip(s.Z, v[7 + nc + 3 * ns:]): X = [x if x is not None else m, y if y is not None else m, 0]; o += list((s.proj(X, q) - a) * w)
            o += [(q[5]) * 20, (q[6] - f) * (0 if fs is None else fs)]; return A(o)
        R = least_squares(res, v0, x_scale=np.r_[[1, 1, 1, .1, .1, .1, .3], np.ones(nc) * .3, np.ones(3 * ns) * .1, np.ones(len(m0)) * .1], loss='soft_l1', f_scale=3, max_nfev=600); s.q = R.x[:7]; s.sym = {p[0]: X for p, X in zip(s.S, R.x[7 + nc:7 + nc + 3 * ns].reshape(-1, 3))}
        if verbose:
            print('cam', os.path.basename(s.photo), 'pos', s.q[:3].round(2), 'yaw pitch roll', np.degrees(s.q[3:6]).round(1), 'f', s.q[6].round(2), 'rms px', np.sqrt(np.mean(res(R.x) ** 2)).round(2))
            for k, X in s.sym.items(): print('  ', k, X.round(3))
            for (nm, a, x, y, g, w), m in zip(s.Z, R.x[7 + nc + 3 * ns:]): print('  mid', nm, 'x' if x is None else 'y', m.round(3))
            for uv, X, w in s.P: print('   pt', X.round(2), 'err', (s.proj(X) - uv).round(1))
        return s
    def ray(s, uv): uv = s.uv(uv); r, u, f = s.basis(*s.q[3:6]); k = s.q[6] * s.W; d = f + r * (uv[..., :1] - s.W / 2) / k - u * (uv[..., 1:2] - s.H / 2) / k; return s.q[:3], d
    def at(s, uv, x=None, y=None, z=None):
        """where the sight line through a pixel meets the plane x=, y= or z="""
        o, d = s.ray(A(uv, float)); i, v = (0, x) if x is not None else (1, y) if y is not None else (2, z); t = (v - o[i]) / d[..., i]; return o + d * t[..., None]
    def on(s, M, uv, view=None):
        """points of the photo dropped on a surface: 3D, or as an outline for stamp/line in that view. Works on the near (z > 0) side and across the middle"""
        import trimesh; uv = A(uv, float); o, d = s.ray(uv); F = np.vstack([M.F, M.F[:, ::-1] + len(M.V)]); V = np.vstack([M.V, M.V * [1, 1, -1]]); T = trimesh.Trimesh(V, F, process=False); l, r, f = T.ray.intersects_location(np.repeat(o[None], len(uv), 0), d, multiple_hits=False); P = np.full((len(uv), 3), np.nan); P[r] = l
        if np.isnan(P).any(): print('missed the surface:', np.where(np.isnan(P[:, 0]))[0]); 
        P = P[~np.isnan(P[:, 0])]
        return P if view is None else P[:, {'side': [0, 1], 'front': [2, 1], 'rear': [2, 1], 'top': [0, 2]}[view]]
    def save(s, path): json.dump(dict(photo=os.path.abspath(s.photo), flip=s.flip, W=s.W, H=s.H, q=list(s.q)), open(path, 'w'))
def cam(name):
    d = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'x_jp2_cams', name + '.json'))); s = Cam.__new__(Cam); s.photo, s.flip, s.W, s.H, s.q = d['photo'], d['flip'], d['W'], d['H'], A(d['q']); return s
