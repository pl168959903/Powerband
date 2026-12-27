# Second round of the naked bikes: helpers for tracing parts off a side view. Coordinates typed in are those of the bike file (x back from the foremost point, y up).
import copy
from x_nk import *
from x_nk import _tri, _polys, _merge
from scipy.interpolate import PchipInterpolator
def pc(P): P = sorted((float(a), float(b)) for a, b in P); f = PchipInterpolator([a for a, _ in P], [b for _, b in P]); lo, hi = P[0][0], P[-1][0]; return lambda x: float(f(min(max(x, lo), hi)))
def shape(T, B, W, sec, xs=None, n=11, mat='paint', crease=(), caps=(1, 1), step=.022, fair=.5, skew=None):
    """half body from its lines: T = top line [(x, y)] in the middle, B = lower edge [(x, y)], W = greatest half width [(x, z)], sec = cross-section [(height 0..1, width 0..1)] from the lower edge round to the middle (last width 0), or [(x, section)…] changing along the bike. skew = [(x, dx)] lets a station lean: dx at the top"""
    t, b, w = pc(T), pc(B), pc(W); x0, x1 = min(a for a, _ in T), max(a for a, _ in T); xs = list(np.linspace(x0, x1, n)) if xs is None else xs; sk = pc(skew) if skew else (lambda x: 0)
    sec = [(x0, sec)] if not isinstance(sec[0][1], (list, tuple)) else sec; ks = [a for a, _ in sec]; Q = A([q for _, q in sec], float); S = []
    for x in xs:
        q = np.stack([[np.interp(x, ks, Q[:, i, j]) for j in (0, 1)] for i in range(Q.shape[1])]); lo, hi = b(x), t(x); S.append((x, [(sk(x) * v, lo + (hi - lo) * v, w(x) * k) for v, k in q]))
    return hull(S, crease, mat, step, fair, caps=caps)
class NC(NB):
    def ph(s, P, Z=0., mat='case', t=.02, bevel=.004, **k): M = cast(P, Z, mat, t, bevel, **k); s.half.add(M); return M
    def pr(s, P, Z=0., mat='case', t=.02, bevel=.004, **k): M = cast(P, Z, mat, t, bevel, **k); s.full.add(M); return M
    def pl(s, P, Z=0., mat='case', t=.02, bevel=.004, **k): M = cast(P, Z, mat, t, bevel, side=-1, **k); s.full.add(M); return M
    def slab(s, P, z, mat='black', bevel=.006, r=.008, holes=(), z0=None): s.full.add(plate(rounded(P, r), -z if z0 is None else z0, z, mat, bevel, holes))
    def bo(s, P, z, side=1, r=.0065, h=.006): s.full.add(bolts(P, z, r, h, side))
    def boH(s, P, z, r=.0065, h=.006): s.half.add(bolts(P, z, r, h))
    def disc(s, x, y, z, R, mat='case', h=.02, side=1, prof=None, n=36):
        """round part facing sideways: prof = [(radius share, height share)] from the middle out"""
        prof = prof or [(.0, 1), (.62, 1), (.72, .90), (.80, .55), (.93, .45), (1, .30), (1, -.6)]; M = orient(lathe([(max(.0004, a * R), b * h) for a, b in prof] + [(.0004, prof[-1][1] * h)], n, mat)); M.move((x, y, z)); s.full.add(M if side > 0 else M.mirror())
    def fork3(s, base, top, foot, z=.103, d=.054, mat='gold', stan='chrome', low='black', clamp='black', split_=.50, over=.035, lowc=.66, off=.030, usd=True, capm='metal', d2=None, zf=.026, tf=.052, topclamp=True, bootw=None, bare=False):
        """fork whose legs run past the axle: base, top = two points (x, y) on the leg's middle line, base at axle height; foot = outline of the axle casting"""
        fa = s.fa; s.fa = base[0]; rf, s.RF = s.RF, base[1]; cp, s.calp = s.calp, []; H0 = len(s.full.F); s.nofoot = bare; s.fork2(top, usd, z, mat, d, stan, low, clamp, over, off, split_, capm, lowc, topclamp); s.fa, s.RF, s.calp = fa, rf, cp; s.fbase = A(base, float)
        s.half.add(cast(foot, z + zf, low, tf, .009, r=.006)); s.half.add(cyl((fa, rf, z + zf + .002), 'z', .016, .010, 'metal', 6)); s.full.add(tube([(fa, rf, -z), (fa, rf, z)], .011, 'metal', 14, .5))
    def onfork(s, t, k=0): return (s.fbase if hasattr(s, 'fbase') else A([s.fa, s.RF])) + s.ax_u * t + s.ff * k
def bezel(b, c, tilt, P, mat='black', t=.022, dx=-.0010, bev=.004):
    """housing of an instrument: outline P = [(z, y)] of the right half, seen by the rider, round the point c, tilted like the instrument"""
    M = rcast(P, dx, mat, t, bev); b.half.add(M.rot("z", tilt).move(c))
from shapely.geometry import LineString as _LS, box as _bx
def chamber(S, C, FX, P, ribs=5, low=0, depth=.020, cover=True, rib='chrome'):
    """one bowl of a headlamp cut into its mask C, whose face is FX [(z, y, x)]: deep reflector, upright facets, clear cover. low = share of the height, from the top, that burns with the low beam (0 = high beam or empty)"""
    stamp(C, 'front', P, 'reflector', depth, lim=-1, r=.004, wall='chrome'); Q = Polygon(P); g = zfun(FX); f = lambda z, y: float(np.ravel(g(A([[z, y]])))[0]); x0, y0, x1, y1 = Q.bounds
    for z in np.linspace(x0, x1, ribs + 2)[1:-1]:
        s = _LS([(z, y0 - 1), (z, y1 + 1)]).intersection(Q.buffer(-.0015))
        if s.is_empty: continue
        a, b = s.bounds[1], s.bounds[3]; S.add(tube([(f(z, y) + depth * (.62 + .30 * np.sin(np.pi * (y - a) / max(1e-6, b - a))), y, z) for y in np.linspace(a, b, 5)], .0017, rib, 6, .1))
    if low:
        q = Q.buffer(-.0035).intersection(_bx(x0 - 1, y1 - (y1 - y0) * low, x1 + 1, y1 + 1))
        for g_ in _polys(q): S.add(fcast(list(g_.exterior.coords)[:-1], [(a, y, x + depth * .62) for a, y, x in FX], 'bulb', .003, .0008))
    if cover and not low: S.add(fcast(list(Q.buffer(.0015).exterior.coords)[:-1], shift(FX, .0025), 'screen', .0015, .0004, step=.016))
def strip(S, P, h, mat='ledr', t=.006, back=.0, up=(0, 1., 0), m=None):
    """flat light band standing along the path P, h high, t thick, facing away from the middle of the bike; back moves it inwards"""
    c = curve(A(P, float), .010); T = np.gradient(c, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; R = []
    for p, d in zip(c, T):
        u = A(up, float); u = u - d * (u @ d); u /= np.linalg.norm(u); n = np.cross(d, u); n = n if n[0] * .8 + n[2] * .6 > 0 else -n; q = p - n * back; R.append([tuple(q + u * a * h / 2 + n * b * t) for a, b in ((-1, -.5), (1, -.5), (1, .35), (.8, .5), (-.8, .5), (-1, .35))])
    M = loft(R, mat, (1, 1), .02); S.add(orient(M)); return M
