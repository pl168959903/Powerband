"""20-inch wheel of the Huracan as in the video still: five arms, each widening into a six-sided window with sloping walls, narrow slots between the arms, five deep nut pockets. Drawn in the wheel's plane (x, y), face towards +z"""
import numpy as np, shapely
from shapely.geometry import Polygon
from x_nk import cast, rounded, fnorm, Mesh, lathe, A
def ringwall(a, b, za, zb, mat):
    """sloping wall from outline a at depth za to outline b at depth zb (same number of points)"""
    n = len(a); V = np.vstack([np.c_[a, za], np.c_[b, zb]]); k = np.arange(n); j = (k + 1) % n; F = np.vstack([np.stack([k, j, j + n], 1), np.stack([k, j + n, k + n], 1)]); M = Mesh(V, F, mat); c = A(a).mean(0); g = V[F].mean(1)[:, :2] - c
    if (fnorm(M.V, M.F)[:, :2] * g).sum() > 0: M.F = M.F[:, ::-1]
    return M
def spokes(r, f, hz=None, mat='rim'):
    """r = radius the arms reach, f = height of the outer lip, hz = height of the hub"""
    hz = f - .040 if hz is None else hz; rot = lambda P, a: A(P) @ A([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]); M = Mesh()
    def Z(P): P = A(P); q = np.hypot(P[:, 0], P[:, 1]) / r; return hz + (f - .006 - hz) * np.interp(q, [0, .20, .34, .55, .80, .97, 1.01], [0, .02, .30, .72, .93, 1, .98])
    # outlines as fractions of r, axis of the arm = +y
    win = A([(-.272, .925), (0, .966), (.272, .925), (.372, .735), (.142, .362), (-.142, .362), (-.372, .735)]); slot = A([(-.094, .925), (0, .934), (.094, .925), (.078, .560), (.052, .410), (0, .335), (-.052, .410), (-.078, .560)]); hole, W = [], []
    t = np.linspace(0, 2 * np.pi, 121)[:-1]; disc = np.c_[np.cos(t), np.sin(t)] * r * 1.004
    for i in range(5):
        a = np.radians(90 + 72 * i); w = rounded(rot(win * r, a - np.pi / 2), .010 * 1.2); w = np.asarray(shapely.segmentize(Polygon(w), .012).exterior.coords)[:-1]; hole.append(w); c = rot([(0, .640 * r)], a - np.pi / 2)[0]; W.append((w, c))
        s = rounded(rot(slot * r, a - np.pi / 2 + np.pi / 5), .007); hole.append(np.asarray(shapely.segmentize(Polygon(s), .014).exterior.coords)[:-1])
    for i in range(5): a = np.radians(90 + 72 * i); k = np.linspace(0, 2 * np.pi, 21)[:-1]; e = np.c_[np.cos(k) * .0145, np.sin(k) * .0205]; e[:, 1] *= np.where(e[:, 1] > 0, 1.35, 1); hole.append(rot(e + [0, .0565], a - np.pi / 2))
    M.add(cast(disc, Z, mat, t=.020, bevel=.0035, holes=hole, step=.024, r=0, back=False))
    for w, c in W:                                                             # sloping walls of the windows, wider towards the hub
        d = np.linalg.norm(w, axis=1) / r; k = np.interp(d, [.35, .60, .93], [.76, .86, .965])[:, None]; z = Z(w); b = c + (w - c) * k; M.add(ringwall(w, b, z - .003, z - .042, mat))
    for h in hole[1:10:2]:                                                     # slots: the arms fall away towards them
        z = Z(h); c = h.mean(0); M.add(ringwall(h, c + (h - c) * .97, z - .003, z - .040, mat))
    for i in range(5):
        a = np.radians(90 + 72 * i); x, y = np.cos(a) * .0565, np.sin(a) * .0565; M.add(lathe([(.0205, .006), (.0170, -.020), (.0004, -.021)], 20, 'black').move((x, y, hz))); M.add(lathe([(.0004, .004), (.0085, .003), (.0100, -.002), (.0100, -.018)], 6, 'metal').move((x, y, hz - .004)))
    M.add(lathe([(.0004, .0065), (.0270, .0050), (.0300, .0030), (.0312, -.004)], 32, 'black').move((0, 0, hz))); M.add(lathe([(.0312, .0035), (.0330, .0035), (.0335, -.003)], 32, 'chrome').move((0, 0, hz))); return M
if __name__ == '__main__':
    M = spokes(.24, .12); print(len(M.F), {m: int((M.M == m).sum()) for m in np.unique(M.M.astype(str))}, M.V.min(0).round(3), M.V.max(0).round(3))
