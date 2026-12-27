from x_imp import *
S = 4.459 / 3.071; M = load('hura', 1.4625, S); fa, ra = 1.047, 3.665
c = own('hura'); cc = cen(M); n = M.M.astype(str); az = np.abs(cc[:, 2])
r1, r2 = np.hypot(cc[:, 0] - fa, cc[:, 1] - .335), np.hypot(cc[:, 0] - ra, cc[:, 1] - .345); wheel = ((r1 < .345) | (r2 < .355)) & (az > .52) & np.isin(n, ('dark1', 'dark2', 'metal1', 'metal2', 'brakedisc', 'paint1')) & ~((n == 'paint1') & (az > .895))
drop = wheel | np.isin(n, ('badge', 'plate1', 'plate2', 'brakedisc', 'Material.001')) | ((n == 'metal1') & (cc[:, 0] > 4)); 
X, Y = cc[:, 0], cc[:, 1]; dr = np.isin(n, ('dark1', 'dark2')); me = np.isin(n, ('metal1', 'metal2'))
drop |= (me & (X > 4.2)) | (dr & (X > 4.18) & (X < 4.3) & (Y > .26) & (Y < .38) & (az > .55) & (az < .85)) | (dr & (X < .17) & (az < .04)) | (me & (X > 3.1) & (X < 3.25) & (Y > .32) & (Y < .37) & (az > .9)) | (dr & (X > 2.70) & (X < 3.35) & (Y > 1.00) & (az < .56)) | (dr & (X > 4.3) & (az < .1) & (Y > .28) & (Y < .42))
M.M[me & (X < .8) & (Y > .42) & (az > .88)] = 'amb'; M.M[me & (X > 4.0) & (X < 4.18) & (Y > .44) & (az > .86)] = 'mark'
M = keep(M, ~drop)
M = curved(M, 3, 26)
def dk(p):
    front = (p[:, 0] < .8) & (p[:, 1] < .46); tail = (p[:, 0] > 4.0) & (p[:, 1] > .52) & (p[:, 1] < .80); return np.where(front | tail, 'grille', np.where((p[:, 0] > 3.95) & (p[:, 1] < .5), 'black', 'gap'))
T = {'paint': 'paint', 'paint1': 'paint', 'paint2': 'paint', 'glass': lambda p: np.where((np.abs(p[:, 2]) > .88) & (p[:, 1] < .85), 'mirror', 'glass'), 'lights': 'gloss', 'rear': 'ledr', 'dark1': dk, 'dark2': lambda p: np.where((p[:, 0] > 2.4) & (p[:, 0] < 3.5) & (p[:, 1] > .7), 'black', 'gloss'), 'metal1': 'grey', 'metal2': 'dark', 'amb': 'amber', 'mark': 'red'}
M = seen(rename(M, T, 'black'))
from kit import split
from scipy.ndimage import gaussian_filter1d
from scipy.interpolate import RBFInterpolator
def put(M, f, mats, mat): on = np.isin(M.M.astype(str), mats); k = split(M, f, on); M.M = M.M.astype(object); M.M[k] = mat; return k
# round wheel arches: the supplied outline is a polygon
RF_ = lambda t: np.interp(t, [-10, 5, 20, 50, 90, 125, 140, 155, 170, 190], [.372, .364, .358, .355, .355, .358, .364, .372, .384, .400]); RR_ = lambda t: np.interp(t, [-10, 5, 20, 50, 90, 125, 140, 155, 170, 190], [.386, .380, .376, .374, .374, .377, .383, .388, .396, .402])
def arch(M, ax, ay, R):
    r, t = np.hypot(M.V[:, 0] - ax, M.V[:, 1] - ay), np.degrees(np.arctan2(M.V[:, 1] - ay, ax - M.V[:, 0])); t = np.where(t < -90, t + 360, t); f = R(t) - r; c = cen(M); on = (np.abs(c[:, 2]) > .70) & (np.hypot(c[:, 0] - ax, c[:, 1] - ay) < .50) & (c[:, 1] > .13); k = split(M, f, on); return keep(M, ~k)
# engine cover: dark glass in the middle, five blades a side in an open frame, mesh behind
inner, outer, front, REAR = (lambda x: np.interp(x, [3.0, 3.76], [.235, .300])), (lambda x: np.interp(x, [3.0, 3.76], [.452, .420])), (lambda z: 3.02 + np.clip(z - .235, 0, 1) * .68), 3.74
if __name__ == '__main__':
    M = arch(arch(M, 1.047, .335, RF_), 3.665, .345, RR_)
    R0 = keep(M, (M.M == 'glass') & (cen(M)[:, 0] > 2.9) & (np.abs(cen(M)[:, 2]) < .50) & (cen(M)[:, 1] > .8)); T0 = trimesh.Trimesh(R0.V, R0.F, process=False)
    def H(x, z):
        l, i, _ = T0.ray.intersects_location([[x, 3., z]], [[0, -1., 0]], multiple_hits=False)
        if len(l): return float(l[0][1])
        k = np.argmin(np.hypot(R0.V[:, 0] - x, np.abs(R0.V[:, 2]) - z)); return float(R0.V[k, 1])
    x, z = M.V[:, 0], np.abs(M.V[:, 2]); ce = cen(M); eng = (ce[:, 0] > 2.9) & (np.abs(ce[:, 2]) < .50) & (ce[:, 1] > .8); M.M = M.M.astype(object); M.M[eng & (M.M == 'glass')] = 'cover'
    put(M, M.V[:, 0] - REAR, ('cover',), 'grille')
    x, z = M.V[:, 0], np.abs(M.V[:, 2]); put(M, np.minimum(np.minimum(z - inner(x), outer(x) - z), x - front(z)), ('cover',), 'vent')
    x, z = M.V[:, 0], np.abs(M.V[:, 2]); put(M, np.minimum(np.minimum(inner(x) - .022 - z, x - 3.0), REAR - .03 - x), ('cover',), 'screen')
    M.M[M.M == 'cover'] = 'gloss'; k = M.M == 'vent'; v = keep(M, k); v.V[:, 1] -= .035; v.M[:] = 'well'; M = keep(M, ~k); M.add(v)
def lamp_bed():
    q = keep(M, np.isin(M.M.astype(str), ('gloss', 'led', 'gap')) & (cen(M)[:, 0] < .8) & (cen(M)[:, 2] > 0)); T = trimesh.Trimesh(q.V, q.F, process=False); O = np.array([(-.3, y, z) for y in np.arange(.44, .62, .006) for z in np.arange(.49, .82, .008)]); l = T.ray.intersects_location(O, np.tile([1., 0, 0], (len(O), 1)), multiple_hits=False)[0]
    return RBFInterpolator(l[:, [1, 2]], l[:, 0], neighbors=40, smoothing=2e-5)
BED = []
def on_lamp(P, d=None):
    if not BED: BED.append(lamp_bed())
    return np.array([float(BED[0]([[P[1], P[2]]])[0]), P[1], P[2]])
def extra(q):
    # blades: front edge down on the frame, rear edge up
    for k in range(5):
        S = []
        for w in (0, .5, 1):
            z0 = inner(3.4) + (outer(3.4) - inner(3.4)) * w; x0 = front(z0) + .018 + k * .118; z = inner(x0) + (outer(x0) - inner(x0)) * w; x0 = front(z) + .018 + k * .118; x1 = x0 + .092; y0, y1 = H(x0, z), H(min(x1, REAR), z); S.append([(x0, y0 - .006, z), (x0 + .004, y0 + .002, z), (x1 - .004, y1 + .024, z), (x1, y1 + .021, z), (x1 - .003, y1 + .017, z), (x0 + .010, y0 - .012, z)])
        if S[1][3][0] < REAR + .03: q.half.add(loft(S, 'gloss', (1, 1), .04, crease=()))
    e = [(front(inner(3.0)), inner(3.0))] + [(xx, inner(xx)) for xx in (3.2, 3.4, 3.6, REAR)]; q.half.add(tube([(a_, H(a_, b_) + .004, b_) for a_, b_ in e], .008, 'gloss', 8, .06)); q.half.add(tube([(REAR, H(REAR, zz) + .010, zz) for zz in np.linspace(0, .40, 7)], .012, 'gloss', 8, .06))
    # projectors behind the lamp glass, sensors front and rear
    d = np.array([-.86, .22, .46]); d /= np.linalg.norm(d); A_ = np.array([0, 0, 1.]); u = np.cross(A_, d); u /= np.linalg.norm(u); w_ = np.cross(d, u); Rm = np.stack([u, w_, d], 1)
    # the two "Y" of daytime light, cut clean: a long blade and its short hooked partner, each a raised bar lying on the dark lamp bed (outlines from the photographs)
    def bar(P, W, n=26, up=.0055):
        P, W = np.array(P, float), np.array(W, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = np.linspace(0, s[-1], n); C_ = np.c_[np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])]; w = np.interp(t, s, W); g_ = np.gradient(C_, axis=0); g_ /= np.linalg.norm(g_, axis=1)[:, None]; N_ = np.c_[-g_[:, 1], g_[:, 0]]
        R_ = np.array([[on_lamp((.42, *(C_[k] + N_[k] * w[k] * e / 2)[::-1]), (-1., 0, 0)) for e in (-1, -.33, .33, 1)] for k in range(n)]); R_ = gaussian_filter1d(R_, 1.0, axis=0, mode='nearest')
        S_ = [np.vstack([R_[k][0] - d * .003, R_[k][0] + d * up * .7, R_[k][1] + d * up, R_[k][2] + d * up, R_[k][3] + d * up * .7, R_[k][3] - d * .003]) for k in range(n)]; q.half.add(loft(S_, 'led', (1, 1), .2))
    bar([(.784, .588), (.699, .489)], [.019, .026]); bar([(.655, .528), (.677, .495), (.669, .485), (.646, .481)], [.014, .018, .014, .006])
    bar([(.645, .543), (.586, .469)], [.019, .025]); bar([(.525, .507), (.555, .474), (.549, .466), (.534, .463)], [.014, .018, .013, .006])
    for (px, py, pz), r in (((.470, .545, .712), .026), ((.360, .515, .598), .022)):
        y = on_lamp((px, py, pz), (-1., 0, 0)); print('projector', y.round(3))
        for prof, m in (([(r * 1.16, -.004), (r * 1.16, .005), (r * 1.05, .006), (r * 1.0, .001)], 'chrome'), ([(r * .60, .0065), (r * .80, .0045), (r * 1.02, .000)], 'gloss'), ([(.0005, .009), (r * .35, .0082), (r * .62, .0064)], 'bulb')): o = lathe(prof, 28, m); o.V = o.V @ Rm.T + y; q.half.add(o)
    # wheel houses behind the round edges
    for ax, ay, Rf, zo in ((1.047, .335, RF_, .925), (3.665, .345, RR_, .935)):
        t = np.linspace(-14, 194, 40); L = []
        for z, d_ in ((zo, .003), (zo - .05, .012), (zo - .14, .028), (.56, .030), (.555, -.10), (.555, -.24)): r = Rf(t) + d_; L.append(np.c_[ax - r * np.cos(np.radians(t)), ay + r * np.sin(np.radians(t)), np.full(len(t), z)])
        g = grid(np.array(L), 'well'); f = fnorm(g.V, g.F); w = np.array([ax, ay, 1.2]) - cen(g); g.F = g.F if (f * w).sum() > 0 else g.F[:, ::-1]; q.half.add(g)
    T = trimesh.Trimesh(M.V, M.F, process=False)
    for y, z, fr in ((.405, .73, 1), (.560, .27, 0), (.560, .74, 0)):
        l, i, t = T.ray.intersects_location([[-2. if fr else 8., y, z]], [[1. if fr else -1., 0, 0]], multiple_hits=False); n = fnorm(M.V, M.F)[t[0]]; n /= np.linalg.norm(n); n = n if n[0] * (1 if fr else -1) < 0 else -n; u = np.cross(A_, n); u /= np.linalg.norm(u); w_ = np.cross(n, u); print('sensor on', M.M[t[0]], l[0].round(3))
        if M.M[t[0]] == 'paint':
            for prof, m in (([(.0004, .0016), (.0095, .0012), (.0100, .0002)], 'paint'), ([(.0100, .0006), (.0122, .0006), (.0124, -.001)], 'gap')): o = lathe(prof, 20, m); o.V = o.V @ np.stack([u, w_, n], 1).T + l[0]; q.half.add(o)
import hura_wheel
W_ = dict(n=5, arms=[], dish=.060, hub=.022, lip=.012, tip=.004, cap='black', nuts=0)
c.wheels(W_, None, (.190, .178))
for W__, ty_ in ((c.wf, c.tyF), (c.wr, c.tyR)): w__, r__, _ = carlib.tyre_r(ty_); W__.add(hura_wheel.spokes(r__ - .012, w__ / 2 * .86))
if __name__ == '__main__': car(c, M, (fa, ra), disc=("caliper", "caliper"), thinH={'*': 1}, exhaust=([(4.315, .320, s * z, .098) for s in (-1, 1) for z in (.650, .762)], dict(mat='chrome', L=.14)), cabin=(1.2, 2.74, .15, .97, .70), plate=(4.40, .35, 0), name='huran', y=.0, extra=extra)
