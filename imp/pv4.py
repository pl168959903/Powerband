import x_rider; x_rider.install()
import sys; sys.path.insert(0, 'kit')
from x_sb2 import *
from x_imp import *
S = .9368; M = load('pv4', 0, S, '-z'); M.V += [1.100, .610, 0]
g = groups(weld_keep(M)); hf, hr = (.302, .294), (1.771, .333); c = cen(M)
def piece(mat, lo, hi): return (M.M == mat) & (c > np.array(lo)).all(1) & (c < np.array(hi)).all(1)
sf = spinning(M, hf, .30); sr = np.hypot(c[:, 0] - hr[0], c[:, 1] - hr[1]) < .118; rimr = (M.M == 'Material_black_plastic') & (np.hypot(c[:, 0] - hr[0], c[:, 1] - hr[1]) < .24) & (c[:, 2] < -.045) & (c[:, 0] > 1.55)
k = .226 / .1985
wf = [wheelpart(M, sf & (M.M == 'Material_black_plastic'), hf, k, 0, .5, 'rim'), wheelpart(M, sf & (M.M == 'polish_matle'), hf, 1.06, None, .10, 'disc'), wheelpart(M, sf & (M.M == 'hard_plastic_black'), hf, 1.06, None, .22, 'dark')]
wr = [wheelpart(M, rimr, hr, .226 / .212, 0, .5, 'rim'), wheelpart(M, piece('polish_matle', (1.6, .2, -.12), (1.95, .5, -.05)), hr, 1.10, -.062, .18, 'disc'), wheelpart(M, piece('heavy_mattle', (1.6, .2, .030), (1.95, .5, .045)), hr, 1, -.128, .3, 'dark'), wheelpart(M, piece('Material.038', (1.6, .2, -.2), (1.95, .5, .012)) & sr & (np.hypot(c[:, 0] - hr[0], c[:, 1] - hr[1]) < .075), hr, 1, 0, .22, 'metal')]
drop = sf | rimr | (M.M == 'rubber_tyre') | (sr & (c[:, 2] > -.119) & np.isin(M.M.astype(str), ('polish_matle', 'heavy_mattle', 'Material.038')))
drop |= (M.M == 'Material.030') & (c[:, 2] > .060) & (np.hypot(c[:, 0] - 1.049, c[:, 1] - .383) < .094)                   # clutch cover: newly made
M = keep(M, ~drop); c = cen(M)
T = {'body_red_paint': 'paint', 'body_red_paint.005': 'paint', 'body_red_paint.004': 'black', 'body_red_paint.002': 'black', 'body_red_paint.001': 'dark', 'body_black_paint': lambda p: np.where((p[:, 0] < .56) & (p[:, 1] < .63), 'paint', 'gloss'), 'Material_black_plastic': 'black', 'hard_plastic_black': lambda p: np.where((p[:, 0] > 1.15) & (p[:, 1] > .72), 'seat', np.where((np.abs(p[:, 2]) > .19) & (p[:, 1] > .8), 'rubber', 'grey')),
 'heavy_mattle': 'alu', 'Material.038': 'dark', 'Material.035': 'case', 'Material.030': lambda p: np.where((p[:, 0] > 1.145) | (p[:, 1] > .48), 'burnt', 'paint3'), 'Material.031': 'metal', 'Material.028': lambda p: np.where(p[:, 1] < .5, 'chrome', 'gold'), 'Material.026': 'gold', 'Material.029': 'amber', 'Material.034': 'ledr', 'Material.033': 'black', 'Material.032': 'red', 'glass.004': 'amber',
 'glass.005': lambda p: np.where(p[:, 1] < .80, 'clear', 'screen'), 'Material.027': 'led', 'Material.037': 'reflector', 'mirror.001': 'mirror', 'polish_matle': 'metal', 'polish_matle.001': 'dark'}
print('led', (M.M == 'Material.027').sum()); M = seen(rename(M, T, 'black'), solid=())
L_ = M.V[np.unique(M.F[M.M == 'clear'])]; L_ = L_[(L_[:, 2] > .015) & (L_[:, 0] < .6)]
from x_nk import cyl
def extra(b):
    P = []
    for a, e in zip(np.linspace(.030, .150, 9)[:-1], np.linspace(.030, .150, 9)[1:]):
        q = L_[(L_[:, 2] >= a) & (L_[:, 2] < e)]
        if len(q): P.append(q[np.argmax(q[:, 1])] + [-.004, -.004, 0])
    print('led line', np.round(P, 3).tolist()); b.half.add(tube(P, .0058, 'led', 8, .015))
    # mouths of the two pipes: dark inside, a step behind the rim
    R_ = np.array([(1.3475,.179,.1316),(1.3745,.1815,.1239),(1.3973,.1996,.1168),(1.4148,.2186,.111),(1.4190,.2405,.1093),(1.3824,.2396,.1218),(1.362,.2194,.1274),(1.3493,.2046,.1302),(1.345,.190,.132)]); C_ = R_.mean(0); n_ = np.array([.29, 0, .957]); I_ = C_ + (R_ - C_) * .84 - n_ * .010; m_ = Mesh(np.vstack([I_, I_.mean(0)]), [[k, (k + 1) % 9, 9] for k in range(9)], 'exh')
    if (fnorm(m_.V, m_.F).sum(0) @ n_) < 0: m_.F = m_.F[:, ::-1]
    b.half.add(m_)
    # bronze clutch cover: domed plate with a raised rim, a ring round the middle and four oil slots
    K = lathe([(.0004, .1395), (.030, .1392), (.0465, .1380), (.0485, .1412), (.0545, .1412), (.0565, .1372), (.0745, .1360), (.0775, .1425), (.0865, .1425), (.0905, .1390), (.0915, .1300), (.0915, .0900)], 64, 'paint3', 'z'); K.F = K.F if (fnorm(K.V, K.F)[:, 2] * (np.hypot(K.V[K.F][:, :, 0].mean(1), K.V[K.F][:, :, 1].mean(1)) < .08)).sum() > 0 else K.F[:, ::-1]
    for a0 in (28, 118, 208, 298): K.add(tube([(.0655 * np.cos(np.radians(t)), .0655 * np.sin(np.radians(t)), .1367) for t in np.linspace(a0, a0 + 34, 9)], .0028, 'dark', 6, .02))
    for t in range(0, 360, 60): K.add(cyl((.0820 * np.cos(np.radians(t + 15)), .0820 * np.sin(np.radians(t + 15)), .1432), 'z', .0032, .0022, 'metal', 8))
    b.full.add(K.move((1.049, .383, 0)))
    # two lamp units a side deep under the eyebrow
    for y, z, x, r in ((.700, .064, .252, .0085), (.703, .092, .276, .0085)):
        for prof, mt in (([(.0004, -.004), (r * .6, -.003), (r, .001)], 'bulb'), ([(r * 1.02, -.001), (r * 1.25, -.003), (r * 1.3, .006)], 'chrome')):
            o = lathe(prof, 22, mt, 'x'); o.F = o.F if fnorm(o.V, o.F)[:, 0].sum() < 0 else o.F[:, ::-1]; b.half.add(o.move((x, y, z)))
    # footpegs: knurled aluminium tube with an end stop, coaxial with the pedal pivot at the foot of the heel guard; toe piece of the pedal
    X, Y = 1.342, .374; b.half.add(tube([(X, Y, .138), (X, Y, .150)], .0145, 'dark', 16, .5)); b.half.add(tube([(X, Y, .148), (X, Y, .232)], .0105, 'alu', 16, .5)); b.half.add(tube([(X, Y, .230), (X, Y, .236)], .0135, 'alu', 16, .5))
    for i in range(9): b.half.add(cyl((X, Y, .154 + i * .0082), 'z', .0122, .0042, 'alu', 12))
    b.half.add(tube([(1.224, .316, .150), (1.224, .316, .186)], .0068, 'alu', 10, .05))
    b.full.add(box((0, 0, 0), (.012, .15, .20), 'plate', .002).rot('z', -22).move((2.045, .725, 0)))
    tft(b, (.500, .955, 0), .066, .044, -40)
    smsa_wheel_nut(b, 1, .062)
b = Bike('pv4', 2.108, 1.469, .302, '120/70R17', '200/60R17')
b.meta['exhd'] = [[.80, -.02, .60], [.80, -.02, -.60]]
if __name__ == '__main__': bike(b, M, wf, wr, {'paint': .5, 'case': .12, 'black': .20, 'dark': .07, 'grey': .2, 'alu': .13, 'gloss': .15, 'burnt': .2, 'gold': .3, 'paint3': .25, 'metal': .2, 'seat': .8, 'rubber': .15, 'led': .3, 'ledr': .3, 'amber': .2, '*': .7}, name='pv4n', exh=[(1.381, .211, .1215, .05), (1.381, .211, -.1215, .05)], exdir=(.80, -.02, .60), top=(.560, .905), hand=(.588, .882, .270), gdir=(.30, -.24, .92), foot=(1.396, .390, .190), rider=(((1.300, .935), (.965, 1.265), (.745, 1.390)), dict(face=10)), extra=extra)
