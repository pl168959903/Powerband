# Points marked in several photos -> cameras and 3D points (label coordinates: x forward from mid-wheelbase, y up, z right).
import numpy as np, json, os
from scipy.optimize import least_squares
A = np.asarray; PH = './material/dl_photos/x/%s/photos/%s.jpg'
def rot(a, e, r):
    ca, sa, ce, se, cr, sr = np.cos(a), np.sin(a), np.cos(e), np.sin(e), np.cos(r), np.sin(r); fw = A([-ca * ce, -se, -sa * ce]); rt = A([sa, 0, -ca]); up = np.cross(rt, fw); return np.stack([rt * cr + up * sr, up * cr - rt * sr, fw])
def proj(c, P, wh):
    """c = azimuth (0 = seen from ahead, 90 = from the right), height angle, roll, log distance, target x y z, log focal length (image widths), shift"""
    R = rot(*c[:3]); d = np.exp(c[3]); T = c[4:7]; Q = (A(P) - T) @ R.T; z = Q[:, 2] + d; f = np.exp(c[7]) * wh[0]; return np.stack([wh[0] / 2 + c[8] * wh[0] + f * Q[:, 0] / z, wh[1] / 2 + c[9] * wh[0] - f * Q[:, 1] / z], 1)
class Cams:
    def __init__(s, id, start, known, obs, free_shift=(), hor={}, tol=6):
        """start = {photo: (azimuth deg, elevation deg, distance m)}; known = {name: (x, y, z)}, None where unknown; obs = {photo: {name: (px, py)}}; a name ending in ' (minus: 'a-') is the mirrored left-hand point"""
        from PIL import Image
        s.id = id; s.im = list(start); s.wh = {k: Image.open(PH % (id, k)).size for k in s.im}; nm = []
        for o in obs.values():
            for n in o:
                n = n.rstrip('-')
                if n not in nm: nm.append(n)
        s.nm = nm; K = np.full((len(nm), 3), np.nan)
        for n, v in known.items():
            if n in nm: K[nm.index(n)] = [np.nan if q is None else q for q in v]
        s.fr = np.isnan(K); g = np.where(s.fr, A([0, .6, .12]), K)
        for i, n in enumerate(nm):
            if n[0] == '0' : s.fr[i, 2] = False; g[i, 2] = 0
        c0 = []
        for k in s.im:
            a, e, d = start[k][:3]; P = A(list(obs[k].values()), float); sp = max(np.ptp(P[:, 0]), np.ptp(P[:, 1]) * 1.3) / s.wh[k][0]; f = start[k][3] if len(start[k]) > 3 else sp * d / (1.6 if abs(np.sin(np.radians(a))) > .4 else 1.0); c0.append([np.radians(a), np.radians(e), 0, np.log(d), 0, .55, 0, np.log(f), 0, 0])
        nc = 10 * len(s.im); x0 = np.r_[A(c0).ravel(), g[s.fr]]; L = [(j, nm.index(n.rstrip('-')), -1 if n.endswith('-') else 1, A(p, float)) for j, k in enumerate(s.im) for n, p in obs[k].items()]
        def res(x):
            C = x[:nc].reshape(-1, 10); P = g.copy(); P[s.fr] = x[nc:]; r = []
            for j, k in enumerate(s.im):
                q = [l for l in L if l[0] == j]; p = proj(C[j], A([P[l[1]] * (1, 1, l[2]) for l in q]), s.wh[k]); r.append(((p - A([l[3] for l in q])) / s.wh[k][0] * 1000).ravel())
            r.append((C[:, 8:] * (1 if free_shift else 400)).ravel()); r.append(C[:, 2] * 12); r.append((C[:, 4:7] - [0, .55, 0]).ravel() * .5); r.append((C[:, 3] - A(c0)[:, 3]) * 8); hc = C[:, 5] + np.exp(C[:, 3]) * np.sin(C[:, 1]); r.append(np.maximum(0, -.6 - hc) * 100); r.append([(s.wh[k][1] / 2 - np.exp(C[j, 7]) * s.wh[k][0] * np.tan(C[j, 1]) - hor[k]) / s.wh[k][0] * 1000 / tol for j, k in enumerate(s.im) if k in hor] + [0.]); r.append((P - A([0, .6, .12]))[s.fr] * .3); return np.concatenate(r)
        w = least_squares(res, x0, loss='soft_l1', f_scale=4, max_nfev=400); s.C = w.x[:nc].reshape(-1, 10); s.P = g.copy(); s.P[s.fr] = w.x[nc:]; r = res(w.x); i = 0; s.bad = []
        for j, k in enumerate(s.im):
            q = [l for l in L if l[0] == j]; e = np.linalg.norm(r[i:i + 2 * len(q)].reshape(-1, 2), axis=1); i += 2 * len(q); c = s.C[j]; print('%-12s az %6.1f el %5.1f h %.2f dist %.2f f %.2f  mean err %.1f /1000 ; worst %s' % (k, np.degrees(c[0]), np.degrees(c[1]), c[5] + np.exp(c[3]) * np.sin(c[1]), np.exp(c[3]), np.exp(c[7]), e.mean(), ', '.join('%s %.0f' % (nm[q[m][1]] + ('-' if q[m][2] < 0 else ''), e[m]) for m in np.argsort(-e)[:5])))
        n = {a: sum(a == o.rstrip('-') for q in obs.values() for o in q) for a in nm}; print('\n'.join('  '.join(t) for t in _cols(['%-6s %6.3f %6.3f %6.3f%s' % (a, *p, ' ' if n[a] > 1 or not s.fr[i].any() else '?') for i, (a, p) in enumerate(zip(nm, s.P))])))
        json.dump(dict(im=s.im, C=s.C.tolist(), wh=s.wh, P={a: p.tolist() for a, p in zip(nm, s.P)}), open('./out/_cam_%s.json' % id, 'w'))
def _cols(L, k=4): return [L[i:i + k] for i in range(0, len(L), k)]
def load(id): J = json.load(open('./out/_cam_%s.json' % id)); return J, {k: A(c) for k, c in zip(J['im'], J['C'])}
def at(id, im, px, x=None, y=None, z=None):
    """where the line of sight through a pixel meets the plane x=, y= or z="""
    J, C = load(id); c = C[im]; w, h = J['wh'][im]; R = rot(*c[:3]); d = np.exp(c[3]); f = np.exp(c[7]) * w; r = A([(px[0] - w / 2 - c[8] * w) / f, -(px[1] - h / 2 - c[9] * w) / f, 1.]) @ R; o = A(c[4:7]) - R[2] * d
    i, v = next((i, v) for i, v in enumerate((x, y, z)) if v is not None); return o + r * (v - o[i]) / r[i]
def over(id, im, out, V, F, M, x0=0, y0=0, x1=None, y1=None, scale=1., ang=28):
    """the model's creases and material edges drawn over the photo"""
    from PIL import Image, ImageDraw
    J, C = load(id); I = Image.open(PH % (id, im)).convert('RGB'); w, h = I.size; p = proj(C[im], V, (w, h)); a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; N = np.cross(b - a, c - a); N /= np.maximum(1e-12, np.linalg.norm(N, axis=1))[:, None]; R = rot(*C[im][:3]); eye_ = A(C[im][4:7]) - R[2] * np.exp(C[im][3]); fr = ((eye_ - a) * N).sum(1) > 0
    k = np.round(V, 4); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.ravel(); E = {}
    for i in np.nonzero(fr)[0]:
        t = F[i]
        for u, v in ((0, 1), (1, 2), (2, 0)): g = (inv[t[u]], inv[t[v]]); E.setdefault((min(g), max(g)), []).append((i, t[u], t[v]))
    D = ImageDraw.Draw(I)
    for e in E.values():
        i, u, v = e[0]
        if len(e) == 1: col = (255, 60, 40)
        elif M[e[0][0]] != M[e[1][0]]: col = (255, 230, 0)
        elif N[e[0][0]] @ N[e[1][0]] < np.cos(np.radians(ang)): col = (60, 230, 255)
        else: continue
        D.line([tuple(p[u]), tuple(p[v])], fill=col, width=max(1, int(w / 900)))
    I = I.crop((x0, y0, x1 or w, y1 or h)); I.resize((int(I.width * scale), int(I.height * scale))).save(out, quality=88)
