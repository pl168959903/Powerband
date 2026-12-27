from x_imp import *
from kit import split
from scipy.spatial import cKDTree
import carlib
M = load('ae86__toyota_sprinter_trueno_ae86_low_poly', 7.97, .2496); M.V = (M.V + [0, .485, 0]) * [1, 1, .945]; fa, ra = .850, 3.245
c = own('ae86'); n = M.M.astype(str); cc = cen(M); az = np.abs(cc[:, 2])
drop = np.isin(n, ['Material.002', 'Material.004', 'Material.005', 'Material.006', 'Material.007', 'Material.009', 'Material.010', 'Material.011', 'Material.013', 'Material.015', 'Material.017', 'material_0']) | ((n == 'czarny_matowy') & (cc[:, 0] < 3.0))
M = keep(M, ~drop)
# pop-up lamps shut: everything that stands above the bonnet comes down onto it
hx, hy = [.05, .12, .20, .30, .40, .50], [.700, .722, .750, .780, .802, .822]; V = M.V.copy(); k = (V[:, 0] < .42) & (np.abs(V[:, 2]) < .64); top = np.interp(V[:, 0], hx, hy) - .02 * (np.abs(V[:, 2]) / .6) ** 2; V[k, 1] = np.minimum(V[k, 1], top[k]); M.V = V
def rep(f, on, mat): k = split(M, f, on); M.M = M.M.astype('U20'); M.M[k] = mat; return k
P = lambda: M.M.astype(str) == 'Material'
D = lambda: M.M.astype(str) == 'Material.001'
def ycut(lo, hi, on, mat): rep(np.minimum(M.V[:, 1] - lo, hi - M.V[:, 1]), on, mat)
# rubber round the glass
q = keep(M, M.M.astype(str) == 'Szyby'); dist = rim_dist(q); rep(.030 - dist(M.V), P(), 'rub')
# black panel with the tail lamps
cx = lambda: cen(M)[:, 0]
back = P() & (cx() > 3.90); f = np.minimum(np.minimum(M.V[:, 1] - .575, .842 - M.V[:, 1]), (M.V[:, 0] - 3.985) * 1.); rep(f, back, 'panel')
# two-tone sides
for lo, hi in ((-1, .500), (.545, .600)): ycut(lo, hi, P() & (cx() < 4.02) & (cx() > .10), 'p2')
for ax in (fa, ra): rep(np.minimum(.392 - np.hypot(M.V[:, 0] - ax, M.V[:, 1] - .30), np.abs(M.V[:, 2]) - .60), P(), 'p2')
# bumpers: body colour along the top, black below
ycut(.564, .60, D() & (cx() < .8), 'w'); ycut(.512, .572, D() & (cx() > 3.4) & (cen(M)[:, 1] < .6), 'w')
# lamps
for nm in ('Material.014', 'Material.012'):
    k = M.M.astype(str) == nm; q = keep(M, k); M = keep(M, ~k)
    for _ in range(2): V, F = trimesh.remesh.subdivide(q.V, q.F); q = Mesh(V, F, nm)
    M.add(q)
is14, is12 = (lambda M: M.M.astype(str) == 'Material.014'), (lambda M: (M.M.astype(str) == 'Material.012') & (cen(M)[:, 1] < .57))
planes(M, is14, [('z', .632), ('z', .640), ('z', .486), ('z', .478), ('z', .546), ('z', .554)]); planes(M, is12, [('z', .530), ('z', .538)])
p = cen(M); Z, Y = np.abs(p[:, 2]), p[:, 1]; a, b = is14(M), is12(M); M.M = M.M.astype('U20')
M.M[a & (Z < .632)] = 'red_'; M.M[a & (Z > .554) & (Z < .632)] = 'Material.014'; M.M[a & (Z > .640)] = 'amb'; M.M[a & (Z > .486) & (Z < .546)] = 'rev'; M.M[a & (((Z > .632) & (Z < .640)) | ((Z > .478) & (Z < .486)) | ((Z > .546) & (Z < .554)))] = 'rub'
M.M[b & (Z > .538)] = 'clr'; M.M[b & (Z > .530) & (Z < .538)] = 'rub'
T = {'Material': 'paint', 'w': 'paint', 'p2': 'paint2', 'panel': 'gloss', 'rub': 'black', 'Material.001': lambda p: np.where((p[:, 1] > .75) | ((p[:, 0] > .9) & (p[:, 0] < 3.3)) & (p[:, 1] > .7), 'black', 'paint2'), 'Material.012': 'amber', 'clr': 'alu', 'Material.014': 'ledr', 'red_': 'red', 'tail': 'ledr', 'amb': 'amber', 'rev': 'reflector', 'Szyby': 'glass', 'czarny_matowy': 'black', 'czarny_matowy.001': 'black', 'czarny_matowy.002': 'black'}
M = seen(rename(M, T, 'black'))
import ae86_nose
def cutfront(M, x=.36):
    split(M, M.V[:, 0] - x, np.ones(len(M.F), bool)); c = cen(M); return keep(M, ~((c[:, 0] < x) & (c[:, 1] > .15)))
if __name__ == '__main__':
    M = cutfront(M); NO, NAME = ae86_nose.build(M); M.M = M.M.astype(object); M.add(NO).add(NO.mirror()); q_ = cen(M); M.M[(M.M == 'paint2') & (q_[:, 0] > .30) & (q_[:, 0] < .56) & (q_[:, 1] < .345)] = 'black'; v_ = M.V; k_ = (v_[:, 0] > .365) & (v_[:, 0] < .56) & (v_[:, 1] < .362) & (np.abs(v_[:, 2]) > .60) & (np.abs(v_[:, 2]) < .735); v_[k_, 0] = np.minimum(v_[k_, 0], .405); v_[k_, 2] = np.sign(v_[k_, 2]) * np.minimum(np.abs(v_[k_, 2]), .657); M, POP, WELL, HG = popup(M, (.090, .338), (.392, .612), deg=40, h=.150, ny=-.3, lens=(.004, .004))
S = [seam(M, [(1.365,.905),(1.330,.80),(1.312,.60),(1.312,.45),(1.33,.36)], 'side'), seam(M, [(2.60,.90),(2.655,.80),(2.665,.60),(2.655,.45),(2.60,.36)], 'side'),
     seam(M, [(.345,.612),(.6,.625),(1.0,.645),(1.30,.660)], 'top', only=('paint',)), seam(M, [(3.62,.655),(3.85,.660),(4.0,.665)], 'top', only=('paint',))]
def extra(q):
    for s in S: q.half.add(s)
    q.half.add(WELL); q.full.add(NAME)
c.wheels(dict(n=7, arms=[[(0,0,.074,0,.030),(.35,0,.050,.30,.026),(1,0,.054,1,.020)]], dish=.022, hub=.080, lip=.012, tip=.006, cap='rim', nuts=4), None, (.120, .120), ('metal', 'metal'))
c.meta.update(eye=[2.32, 1.055, .34])
if __name__ == '__main__': car(c, M, (fa, ra), None, slimmer=dict(share=.3, err=.0012), exhaust=([(4.20, .245, -.42, .055)], dict(L=.35)), cabin=(1.25, 3.5, .15, 1.12, .68), plate=(4.10, .70, 3), extra=extra, name='ae86n', moving={'pop': (POP, HG)})
