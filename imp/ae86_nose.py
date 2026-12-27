"""The front end of the AE86 Trueno from the nose to x = .36, built to photographs (front-3q-1, side-1, front, video frames 2 and 3)"""
from x_imp import *
END = .362
Y0X, Y0Y = [.07, .10, .15, .20, .25, .30, .36, .42], [.690, .709, .732, .750, .765, .780, .793, .807]
yb = lambda x, z: np.interp(x, Y0X, Y0Y) - .052 * np.abs(z) ** 2
BODY = [(.100, 0), (.101, .15), (.104, .30), (.109, .42), (.119, .52), (.134, .578), (.160, .622), (.200, .648), (.25, .660), (.30, .667), (END, .675)]
BUMP = [(.003, 0), (.006, .20), (.014, .38), (.030, .54), (.045, .605), (.078, .653), (.126, .684), (.20, .701), (.30, .7095), (END, .711)]
def path(P, at=(), n=70):
    """points along the outline with normals; at = |z| (front part) or ('x', value) where a double sample makes a sharp step"""
    P = np.array(P, float); Pm = np.vstack([P[:0:-1] * [1, -1], P]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Pm, axis=0), axis=1))]; s -= s[len(P) - 1]; f = spline(s, Pm); t = np.linspace(0, s[-1], 2000); Q = f(t); u = list(np.linspace(0, s[-1], n))
    for a in at:
        k = np.argmax(Q[:, 0] >= a[1]) if isinstance(a, tuple) else np.argmax(Q[:, 1] >= a); u += [t[k] - 1e-4, t[k] + 1e-4]
    u = np.array(sorted(u)); C = f(u); T = f(u + 1e-4) - f(u - 1e-4); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.c_[-T[:, 1], T[:, 0]]; N[0] = (-1, 0); C[0, 1] = 0; return C, N
def skin(S, mats, want):
    """S[level, u] -> mesh with a material per cell, seen from the side of `want`"""
    g = grid(np.array(S), 'x'); n, m = np.array(S).shape[:2]; f = fnorm(g.V, g.F)
    if (f * (want(cen(g)))).sum() < 0: g.F = g.F[:, ::-1]
    return g
def paintby(g, rule): g.M = np.array([rule(p) for p in cen(g)], dtype=object); return g
def build(body):
    H = Mesh(); T_ = trimesh.Trimesh(body.V, body.F, process=False); ss = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))
    zz = np.linspace(0, .640, 65); l, i, _ = T_.ray.intersects_location(np.c_[np.full(65, .3615), np.full(65, 3.), zz], np.tile([0, -1., 0], (65, 1)), multiple_hits=False); o = np.argsort(i); dy = np.interp(zz, zz[i[o]], l[o][:, 1] - yb(np.full(len(o), .3615), zz[i[o]]))
    yy = np.linspace(.27, .775, 90); l, i, _ = T_.ray.intersects_location(np.c_[np.full(90, .3615), yy, np.full(90, 3.)], np.tile([0, 0, -1.], (90, 1)), multiple_hits=False); o = np.argsort(i); ys, zs = yy[i[o]], l[o][:, 2]; side = lambda y: np.interp(y, ys, zs)
    Y = lambda x, z: yb(x, z) + np.interp(np.abs(z), zz, dy) * ss((x - .16) / .19)
    def fit(R, y0=.0):
        for L in R:                                                            # the last stretch of every line runs onto the wing behind it
            e = L[-1]; d = side(e[1]) - e[2]
            if abs(d) < .06: L[:, 2] += d * ss((L[:, 0] - .24) / .115)
        return R
    # upper shell: bonnet edge, corner and wing
    C, N = path(BODY, (.385, ('x', .285))); w = np.clip((C[:, 0] - .125) / .10, 0, 1); w = w * w * (3 - 2 * w); lv = []
    F_ = [(-.060, 0, None), (-.022, .002, None), (-.008, .007, None), (-.001, .016, None), (0, .030, None), (.004, None, .652), (.010, None, .630), (.016, None, .604)]; S_ = [(-.062, 0, None), (-.045, .008, None), (-.030, .020, None), (-.015, .045, None), (0, .075, None), (.012, None, .668), (.022, None, .640), (.028, None, .604)]
    for (o1, d1, y1), (o2, d2, y2) in zip(F_, S_):
        o = o1 * (1 - w) + o2 * w; P = C + N * o[:, None]; P[-1, 0] = END; P[0, 1] = 0; y = Y(P[:, 0], P[:, 1]) - (d1 * (1 - w) + d2 * w) if d1 is not None else y1 * (1 - w) + y2 * w; lv.append(np.c_[P[:, 0], y, P[:, 1]])
    lv = np.array(lv); lv = np.concatenate([lv[:1], fit(lv[1:])])
    # the dark covers and the louvres between them
    top = lv[:5]; low = lv[4:]; a = skin(top, None, lambda c: c - [.5, .55, 0]); a.M[:] = 'paint'; H.add(a)
    inn = (C[:, 1] > .385) & (C[:, 0] <= .2852); L = low[:, inn]; b = skin(L, None, lambda c: c - [.5, .55, 0]); b.M[:] = 'screen'; H.add(b); s = low[:, C[:, 0] >= .2848]; b = skin(s, None, lambda c: c - [.5, .55, 0]); b.M[:] = 'paint'; H.add(b)
    g = low[:, C[:, 1] < .3853]; back = g.copy(); back[:, :, 0] += .035; b = skin(back, None, lambda c: c - [.5, .55, 0]); b.M[:] = 'well'; H.add(b)
    for y in (.612, .632, .652): H.add(plate([(.092, y - .0035), (.094, y + .0025), (.135, y + .0045), (.135, y + .0010)], 0, .383, 'black', .001))
    H.add(grid(np.array([[(.097, .604, .3853), (.140, .604, .3853)], [(.103, .668, .3853), (.140, .668, .3853)]]), 'black')); H.add(grid(np.array([[(.097, .604, .3853), (.140, .604, .3853)], [(.103, .668, .3853), (.140, .668, .3853)]])[:, ::-1], 'black'))
    # the bonnet
    r = lv[0]; q = np.linspace(0, 1, 9)[:, None]; t = np.stack([r[:, 0] + (END - r[:, 0]) * q, 0 * r[:, 0] + 0 * q, 0 * q + r[:, 2]], 2); t[:, :, 1] = Y(t[:, :, 0], t[:, :, 2]); t = t[:, :-1]; b = skin(t, None, lambda c: np.tile([0, 1., 0], (len(c), 1))); b.M[:] = 'paint'; H.add(b)
    # bumper: shelf, white strip, lamp row with the slot, black lower part
    Zs = (.385, .400, .528, .540, ('x', .185), .165, .008); C, N = path(BUMP, Zs + (.17,), 80); z = C[:, 1]; x = C[:, 0]; lamp = ((z > .3999) & (z < .5281)) | ((z > .5399) & (x < .1852)); slot = z < .3851; low_ = (z > .0079) & (z < .1651)
    lv = [(.606, -.085), (.600, -.040), (.594, -.014), (.584, -.003), (.572, 0), (.557, -.001), (.5555, -.004), (.553, -.004), (.5525, None), (.4705, None), (.470, -.004), (.466, 0), (.440, -.003), (.408, -.015), (.4075, 'i'), (.3705, 'i'), (.370, -.036), (.330, -.052), (.300, -.058), (.262, -.056), (.240, -.054)]; R = []
    for y, o in lv: o = np.where(slot, -.055, np.where(lamp, -.0075, -.004)) if o is None else np.where(low_, -.075, np.interp(y, [.370, .408], [-.036, -.015])) if o == 'i' else np.full(len(C), o * 1.) * np.where(y < .46, np.clip((END + .02 - x) / .20, .25, 1), 1); P = C + N * o[:, None]; P[-1, 0] = END; P[0, 1] = 0; R.append(np.c_[P[:, 0], np.full(len(P), y), P[:, 1]])
    fit(R); b = skin(R, None, lambda c: c - [.5, .45, 0]); c = cen(b); a = np.abs(c[:, 2]); row = (c[:, 1] > .4706) & (c[:, 1] < .5524); m = np.full(len(b.F), 'paint2', dtype=object); m[c[:, 1] > .5562] = 'paint'; m[row & (a < .385) & (c[:, 0] > .04)] = 'well'; m[row & (a > .4001) & (a < .528)] = 'amber'; m[row & (a > .5401) & (c[:, 0] < .185)] = 'clear'; m[(c[:, 1] > .371) & (c[:, 1] < .407) & (a > .0081) & (a < .165) & (c[:, 0] > .060)] = 'well'; b.M = m; H.add(b); H.add(tube([(.040, .389, k) for k in (.01, .09, .163)], .003, 'black', 8, .08))
    # the slot: two long bars, uprights, the name plate (left blank)
    X = lambda zz: float(np.interp(zz, [0, .2, .38], [.003, .006, .014])) + .010
    for y in (.4975, .5255): H.add(tube([(X(k) + .004, y, k) for k in np.linspace(0, .384, 9)], .0032, 'black', 8, .08))
    for k in (.085, .160, .235, .310): H.add(box((X(k) + .010, .5115, k), (.020, .080, .0045), 'black', .001))
    H.add(box((X(0) - .003, .5115, .043), (.008, .036, .086), 'gloss', .0015)); U = Mesh(); H.add(box((X(0) - .0078, .5115, .043), (.0016, .026, .078), 'chrome', .0006))        # plain plate where the real car has its name
    # lower intake, two parts, and the lip with its raised middle
    LIP = [(.052, 0), (.053, .12), (.055, .235), (.056, .255), (.064, .42), (.082, .54), (.115, .600), (.17, .632), (.26, .650), (END, .660)]; C, N = path(LIP, (), 60); z = C[:, 1]; k = np.clip((z - .205) / .035, 0, 1); k = k * k * (3 - 2 * k); bot = .226 - .034 * k; out = .004 + .020 * k; e = np.clip((END - C[:, 0]) / .10, 0, 1); R = []
    for o, y in ((-.022 + 0 * z, .262 + 0 * z), (-.004 + 0 * z, .250 + 0 * z), (out * .55, bot + .020), (out, bot + .010), (out, bot + .002), (out - .006, bot - .001), (out - .07, bot + .003)): P = C + N * (o * (.3 + .7 * e))[:, None]; P[-1, 0] = END; P[0, 1] = 0; R.append(np.c_[P[:, 0], y, P[:, 1]])
    fit(R); b = skin(R, None, lambda c: c - [.5, .30, 0]); b.M[:] = 'black'; H.add(b)
    H.add(plate([(.10, .232), (.42, .232), (.42, .240), (.10, .240)], 0, .600, 'black', .001))                        # tray under the engine, closes the nose from below
    return H, U
