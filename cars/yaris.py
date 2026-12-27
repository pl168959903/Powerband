from x_eu1 import *
c = Car('yaris', 3.995, 2.56, .830, 1.535, 1.565, '225/40R18', '225/40R18')
base = [(.02,0),(.03,.25),(.055,.45),(.12,.62),(.25,.76),(.45,.86),(.83,.900),(1.3,.862),(1.7,.828),(2.1,.815),(2.5,.825),(2.9,.862),(3.39,.905),(3.70,.885),(3.90,.79),(3.985,.63),(4.012,.42),(4.018,.22),(4.018,0)]
S = Shell(base, [
 ({0:.182,4:.190,6:.188,8:.200,12:.205,14:.25,16:.258,18:.262}, {0:.0,5:.0,8:.03,12:.01,14:.02,18:.05}),
 ({0:.30,5:.30,8:.30,12:.32,14:.34,18:.34}, {0:.030,3:.030,5:.012,8:.012,12:.0,14:.005,18:.010}),
 ({0:.45,5:.45,8:.45,12:.46,14:.45,18:.45}, {0:.010,5:.0,8:.0,12:.0,14:.0,18:.0}),
 ({0:.585,5:.57,8:.58,12:.58,14:.57,18:.57}, {0:.020,5:.004,8:.0,12:.0,14:.0,18:.002}),
 ({0:.68,3:.68,4:.68,5:.675,6:.665,8:.70,10:.71,12:.70,14:.695,18:.695}, {0:.045,3:.050,5:.022,6:.010,8:.004,10:.004,12:.008,14:.045,16:.055,18:.055}),
 ({0:.755,3:.755,4:.76,5:.775,6:.785,7:.79,8:.81,10:.82,11:.80,12:.80,14:.80,18:.805}, {0:.088,2:.095,3:.110,4:.085,5:.085,6:.095,7:.040,8:.012,10:.014,11:.035,12:.050,13:.090,14:.110,15:.130,16:.135,18:.135}),
 ({0:.80,3:.80,4:.82,5:.855,6:.885,7:.89,8:.90,10:.915,11:.90,12:.865,13:.86,14:.87,18:.87}, {0:.135,2:.145,3:.165,4:.130,5:.140,6:.145,7:.070,8:.026,10:.030,11:.075,12:.145,13:.165,14:.135,15:.120,16:.110,18:.110}),
 ({0:.835,3:.835,4:.86,5:.905,6:.950,7:.965,8:.965,9:.978,10:1.0,11:1.030,12:1.050,13:1.040,14:1.020,15:1.020,16:1.025,18:1.030}, {0:.172,3:.210,4:.170,5:.190,6:.175,7:.115,8:.055,9:.042,10:.062,11:.115,12:.183,13:.187,14:.155,15:.120,16:.095,18:.088})],
 {0:(1.055,.992,0),3:(1.085,.990,.40),6:(1.18,.985,.655),7:(1.35,.985,.728),8:(1.65,.988,.756),9:(2.0,1.004,.760),10:(2.45,1.035,.748),11:(2.85,1.065,.728),12:(3.15,1.090,.695),13:(3.42,1.100,.650),14:(3.62,1.085,.600),15:(3.71,1.068,.50),16:(3.79,1.058,.33),18:(3.815,1.052,0)},
 {0:(1.76,1.372,0),3:(1.765,1.367,.35),6:(1.80,1.352,.545),7:(1.90,1.368,.575),8:(2.1,1.388,.592),9:(2.35,1.396,.598),10:(2.6,1.386,.594),11:(2.85,1.358,.585),12:(3.08,1.322,.570),13:(3.24,1.290,.545),14:(3.32,1.280,.48),16:(3.345,1.298,.25),18:(3.35,1.305,0)},
 [(1.76,1.372),(1.91,1.412),(2.10,1.436),(2.26,1.445),(2.42,1.446),(2.58,1.438),(2.74,1.423),(2.90,1.404),(3.06,1.380),(3.21,1.350),(3.35,1.305)],
 {0:{0:.8,5:.8,8:.4,12:.3,18:.4}, 4:{0:.2,8:0,12:.2,14:.5,18:.5}, 6:{0:.1,6:.3,8:.1,11:.3,12:.6,13:.7,14:.4,18:.3}, 7:{0:.2,4:.3,8:.3,12:.2,14:.7,18:.8}, 'foot':{0:.8,8:.9,11:.7,12:.5,14:.6,18:.8}, 'edge':{0:.6,8:.6,11:.5,13:.6,14:.8,18:.9}},
 hood=({0:.085,3:.080,4:.070,5:.045,6:.018,7:.006,8:0,18:0},{0:.070,3:.065,4:.060,5:.045,6:.022,7:.008,8:0}), glass={0:.024,8:.014,13:.012,18:.020}, step=.038)
M = S.M
AF = [(1.199,.201),(1.178,.340),(1.150,.464),(1.095,.566),(1.008,.634),(.900,.674),(.792,.678),(.684,.650),(.591,.588),(.520,.495),(.482,.403),(.467,.279),(.467,.186)]
AR = [(3.715,.255),(3.728,.354),(3.691,.462),(3.620,.561),(3.512,.629),(3.388,.657),(3.280,.648),(3.172,.602),(3.085,.524),(3.036,.432),(3.011,.324),(3.002,.209)]
blister(M, AF, [(.17,.872),(.3,.892),(.5,.896),(.67,.885)], .11); blister(M, AR, [(.2,.868),(.33,.894),(.55,.902),(.66,.897)], .12)
# skin done
fine(.014)
T = traced('yaris'); fr = lambda p: p[:,0] < 1.0; bk = lambda p: p[:,0] > 3.2; F, R, FL = (-1,.05,.02), (1,0,0), (-1,.25,.60); RL = (1,0,.9); S0 = (0,0,1); xy = lambda k: [tuple(p[:2]) for p in T[k]]; sd = lambda p: p[:,2] > .5
ov = lambda P: [tuple(p) for p in P[:-1]] + [(P[-1][0], P[-1][1], 0.), (P[-1][0], P[-1][1], -.25)]
def orient(m, d, p): B = basis(d); m.V = np.c_[-m.V[:,2], m.V[:,1], m.V[:,0]] @ B; m._fix((fnorm(m.V, m.F) @ A(d, float)).sum() < 0); return m.move(tuple(p))
# rear haunch: stands proud of the door along its curved front edge
import shapely
h_ = Polygon([tuple(p[:2]) for p in T['hau']] + [(3.6,.80),(3.6,.40)]); on_ = (M.V[:,2] > .55) & (M.V[:,0] > 2.45) & (M.V[:,0] < 3.6); pt = shapely.points(M.V[on_][:,:2]); d_ = np.where(shapely.contains(h_, pt), 1, -1) * shapely.distance(h_.exterior, pt); u = np.clip((d_ + .035) / .085, 0, 1); M.V[on_, 2] += .030 * u * u * (3 - 2*u) * np.clip((3.22 - M.V[on_, 0]) / .40, 0, 1); u = np.clip(1 - np.abs(d_ + .05) / .07, 0, 1); M.V[on_, 2] -= .008 * u * np.clip((3.1 - M.V[on_, 0]) / .3, 0, 1)
# body lines
fold(M, 'side', T['skl'], .020, .014, .10, where=sd, ends=.25); fold(M, 'side', T['belt'], .004, .02, .12, where=sd, ends=.20)
fold(M, F, ov(T['lipl']), .011, .020, .05, fr, ends=.05); fold(M, R, ov(T['rlip']), .006, .05, .03, bk, ends=.08)
# tailgate hollow round the number
h_ = Polygon([(p[2], p[1]) for p in T['rcr']] + [(-.3,T['rcr'][-1][1]),(-.3,T['rcr'][0][1])]); on_ = (M.V[:,0] > 3.78) & (M.V[:,1] < 1.0); pt = shapely.points(M.V[on_][:,[2,1]]); d_ = np.where(shapely.contains(h_, pt), shapely.distance(h_.exterior, pt), 0); u = np.clip(d_ / .045, 0, 1); M.V[on_, 0] -= .015 * u * u * (3 - 2*u)
# glass, carbon roof with body-coloured rails
ws = [(1.075,.995,-.02),(1.085,.993,.25),(1.105,.990,.42),(1.19,.985,.655),(1.295,1.040,.655),(1.399,1.120,.612),(1.526,1.200,.584),(1.612,1.244,.578),(1.700,1.295,.560),(1.765,1.330,.535),(1.79,1.350,.50),(1.785,1.366,.35),(1.775,1.372,-.02)]
cut(M, (-.75,.65,0), ws, 'glass', .004, lambda p: (p[:,0] < 2.2) & (p[:,1] > .93), r=.02, wall='rubber')
rf = [(1.785,0,-.02),(1.79,0,.35),(1.81,0,.49),(1.90,0,.525),(2.3,0,.548),(2.7,0,.543),(3.1,0,.518),(3.30,0,.492),(3.37,0,.47),(3.37,0,-.02)]; rf = [(x, on(M,'top',(x, max(z,.006)))[0][1], z) for x, _, z in rf]; cut(M, (-.05,1,0), rf, 'carbon', .002, lambda p: p[:,1] > 1.2, r=.02, wall='gap', lim=.3)
dlo = [tuple(p[:2]) for p in sm(T['dlo'][:,:2])]; stamp(M, 'side', dlo, 'gap', .003, r=.006, wall='gap', lim=.05); stamp(M, 'side', A(Polygon(dlo).buffer(-.016).exterior.coords)[:-1], 'glass', .001, r=.008, wall='rubber', lim=.05); stamp(M, 'side', xy('bpil'), 'gap', where=lambda p: M.M[:len(p)] == 'glass')
# rear quarter trim, tailgate glass, black garnish joining the lamps
cut(M, S0, [tuple(p) for p in T['hb']] + [(3.72,.935,.7),(3.86,.93,.6),(3.86,1.05,.5),(3.60,1.20,.5),(3.42,1.32,.4),(3.36,1.33,.4)], 'gloss', .002, lambda p: (p[:,0] > 3.2) & (p[:,2] > .30), r=.004, wall='gap', lim=.05)
rg = [(3.825,1.052,-.02),(3.805,1.055,.33),(3.755,1.062,.52),(3.735,1.068,.560),(3.60,1.15,.540),(3.47,1.225,.510),(3.40,1.265,.47),(3.385,1.285,.30),(3.38,1.292,-.02)]; RG = (.75,.65,0); rk = lambda p: (p[:,0] > 3.3) & (p[:,1] > 1.0)
cut(M, RG, rg, 'glass', .003, rk, r=.02, wall='rubber', lim=-1)
cut(M, R, cl(T['gar']), 'gloss', 0, lambda p: (p[:,0] > 3.5) & (p[:,1] < 1.10), r=.010, wall='gap', lim=-1); fold(M, R, ov(T['gl'][::-1]), .010, .012, .035, lambda p: (p[:,0] > 3.7) & (p[:,1] < 1.05), ends=.08)
k_ = M.V[M.F].mean(1); M.M[(M.M == 'paint') & (k_[:,0] > 3.56) & (k_[:,1] > .955) & (k_[:,1] < 1.12)] = 'black'
# lamps: J-shaped light strip along the lower and outer edge, three reflectors
edgering2(M, FL, T['lamp'], .0035, 'gap', fr); C = lampcut(M, FL, T['lamp'], fr, depth=.085, mat='black', wall='black', r=0); c.half.add(C); backing(c, C, FL, T['lbk'], .034, 'black'); backing(c, C, FL, T['drl'], .005, 'led'); backing(c, C, (-1,.15,.35), T['drf'], .005, 'led'); nl = A(FL) / np.linalg.norm(FL)
for p, w, h, mt in zip(T['lc'], (.092,.088,.080), (.062,.056,.048), ('bulb','bulb','lens')):
    q, n = at(C, FL, p); m = box((0,0,0),(.004,h,w),'black',.002); [m.add(box((-.012,h*.16+h*.10*i,w*(i-1)/3.3),(.016,h*.26,w*.25),mt,.003)) for i in range(3)]; [m.add(box((-.008,-h*.22+h*.08*i,w*(i-1)/3.3),(.010,h*.36,w*.26),'dark',.003)) for i in range(3)]; m.add(box((-.006,0,w*.54),(.016,h*1.0,.004),'chrome',.001))
    e2 = np.cross(-nl, [0,1,0]); e2 *= np.sign(e2[2]); e2 /= np.linalg.norm(e2); e1 = np.cross(e2, -nl); e1 *= np.sign(e1[1]); m.V = m.V @ np.vstack([-nl, e1, e2]); c.half.add(m.move(tuple(q - nl*.030)))
# slim upper grille between the lamps with a plain oval boss
cut(M, F, cl(T['wedge']), 'gloss', .012, fr, r=.004, wall='gap'); [cut(M, F, T[k], 'gap', .025, fr, r=.003, wall='black') for k in ('s1','s2')]
o_ = lambda q, mt: (lambda m: (setattr(m, 'V', m.V * [.078,.052,1]), m)[1])(lathe(q, 32, mt)); bp = T['boss'][0] * [1,1,0] + [-.006,.0,0]; c.full.add(orient(o_([(.0004,.013),(.45,.0115),(.80,.007),(.90,.003)], 'gloss'), (-1,.22,0), bp)); c.full.add(orient(o_([(.88,.002),(.91,.0065),(.96,.0065),(1.0,.002),(1.02,-.018)], 'chrome'), (-1,.22,0), bp))
# mouth: slats on top, holder panel, honeycomb with the cooler behind, square ducts in frames of their own
xs = lambda z: .046 + .205 * z * z
cut(M, F, cl(T['mo']), 'gap', .095, fr, r=.006, wall='gloss'); zz_ = (0,.15,.30,.42,.50)
for y in (.617,.598,.579,.560): c.half.add(loft([[(xs(z)+.030,y-.005,z),(xs(z)+.014,y-.003,z),(xs(z)+.014,y+.004,z),(xs(z)+.034,y+.005,z)] for z in zz_], 'black', (0,1), .06))
c.half.add(loft([[(xs(z)+.030,.490,z),(xs(z)+.004,.492,z),(xs(z)+.002,.545,z),(xs(z)+.030,.548,z)] for z in zz_], 'black', (0,1), .06)); c.half.add(box((.036,.482,0),(.018,.112,.524),'black',.004)); c.half.add(rod(M, F, ov(T['mo'][:8][::-1])[:-1], .006, 'gloss', .0, 6, .05))
hz = [(-.05, y, z) for z, y in list(Polygon([(p[2], p[1]) for p in cl(T['hc'])]).buffer(-.002).exterior.coords)[:-1]]; hexmesh(c, M, F, hz, .036, .019, .032, .003, 'black', .078, y0=.38, where=fr)
c.half.add(box((.108,.345,0),(.02,.092,.60),'dark',.002)); [c.half.add(box((.094,.306+.013*i,0),(.010,.004,.58),'grey',.001)) for i in range(7)]
df = T['dfr']; c.half.add(rod(M, F, [tuple(p) for p in df] + [tuple(df[0])], .0085, 'gloss', .004, 7, .05)); q = df.mean(0); c.half.add(loft([[(q[0]+.03+.06*k, y_-.03, q[2]-.035+.07*k), (q[0]+.02+.06*k, y_, q[2]-.035+.07*k), (q[0]+.05+.06*k, y_+.004, q[2]-.035+.07*k)] for k in (0,1)], 'black', (1,1), .1)) if (y_ := q[1] + .075) else 0
# corner blades with the round fog lamp
D2 = (-1,0,.95); cut(M, D2, sm(T['sv'], 40), 'black', .030, fr, r=.003, wall='gloss'); c.half.add(rod(M, D2, [tuple(p) for p in T['sv'][:5]], .006, 'gloss', .002, 7, .04)); n2 = A(D2) / np.linalg.norm(D2)
fp = (T['fog'][0] + T['fogf'][0]) / 2; bowl(c, fp - n2*.016, (-1,.04,.45), .048, .048, .030, 'dark', 'gloss'); c.half.add(orient(lathe([(.0004,.010),(.016,.008),(.028,.002),(.031,-.006)], 20, 'clear'), (-1,.04,.45), fp - n2*.030)); c.half.add(orient(lathe([(.030,-.004),(.033,.003),(.036,-.004)], 20, 'chrome'), (-1,.04,.45), fp - n2*.030))
q, n = at(M, F, T['sen'][0]); [c.half.add(orient(lathe([(.0004,h),(r_,h),(r_+.0012,-.002)], 14, mt), n, q)) for r_, h, mt in ((.0112,.0008,'gap'),(.0095,.0020,'paint'))]
cut(M, F, cl(T['chin']) + [(.10,.10,.62),(.02,.10,-.02)], 'black', -.004, fr, r=.002, wall='black')
# tail lamps: red wedge running round from the wing, two C-shaped light guides, clear reversing lamp
cut(M, RL, sm(T['wdg'], 30), 'gloss', .001, bk, r=.004, wall='gap', lim=-1); cut(M, RL, sm(T['tlr'], 30), 'red', -.002, bk, r=.003, wall='gap', lim=-1)
for k, w in (('tb1',.017),('tb2',.014)): band(c, M, (1,0,.5), T[k], w, 'ledr', 0, bk)
C2 = lampcut(M, RL, T['tcl'], bk, depth=.035, mat='dark', wall='black', r=0); c.half.add(C2); q = A(T['tcl']); m_ = q.mean(0); rl = A(RL) / np.linalg.norm(RL); backing(c, C2, RL, (q - m_)*.88 + m_, .018, 'grey'); ribs(c, C2, RL, (q - m_)*.88 + m_, 5, 'reflector', .012, .55, .004)
# tailgate: hollow for the number
number(c, M, .800, .33, .165)
# black lower bumper, exhaust hollows, rear fog, fins
cut(M, R, [tuple(p) if i else (p[0],p[1],-.02) for i, p in enumerate(T['dif'][:10])] + [(3.80,.10,.86),(4.0,.10,-.02)], 'black', -.004, bk, r=.004, wall='black', lim=-1); cut(M, S0, [(3.690,.322,.87),(3.90,.322,.8),(3.90,.10,.8),(3.690,.10,.87)], 'black', -.003, lambda p: (p[:,0] > 3.6) & (p[:,2] > .60), r=.002, wall='black', lim=-1)
cut(M, R, [(4.0,.262+.076*np.sin(t),.470+.076*np.cos(t)) for t in np.radians(np.linspace(4,176,24))], 'gap', .075, bk, r=0, wall='black', lim=-1); c.half.add(rod(M, R, [(4.0,.262+.080*np.sin(t),.470+.080*np.cos(t)) for t in np.radians(np.linspace(-20,200,14))], .007, 'gloss', .001, 6, .03))
cut(M, R, cl(T['nch']), 'gap', .030, bk, r=.004, wall='black', lim=-1); c.half.add(box((3.990,.356,0),(.012,.030,.19),'clear',.003)); c.full.add(box((3.984,.356,.0),(.012,.028,.055),'red',.004))
for z in (.21,.345): c.half.add(fin([(3.94,.225),(4.018,.262),(4.026,.330),(3.99,.335)], z, .010, 'black'))
c.half.add(tube([(3.74,.225,0),(3.74,.225,.27),(3.75,.225,.30)], .062, 'metal', 14, .05)); c.half.add(tube([(3.75,.230,.25),(3.84,.240,.42),(3.95,.262,.470)], .026, 'metal', 10, .04))
cut(M, R, T['ref'], 'red', .006, bk, r=.004, wall='gap', lim=-1)
for v in T['rsen']: q, n = at(M, R, v); [c.half.add(orient(lathe([(.0004,h),(r_,h),(r_+.0012,-.002)], 14, mt), n, q)) for r_, h, mt in ((.0112,.0008,'gap'),(.0095,.0020,'paint'))]
# roof spoiler: gloss black, sides running down to the quarter trim, long brake lamp in its edge
W = []
for z, x0, y0, x1, y1, th in ((0,3.335,1.316,3.652,1.302,.026),(.20,3.335,1.312,3.648,1.300,.026),(.36,3.332,1.300,3.632,1.292,.025),(.44,3.330,1.288,3.605,1.278,.024),(.485,3.335,1.272,3.560,1.246,.022),(.515,3.350,1.245,3.520,1.205,.020),(.535,3.40,1.205,3.500,1.170,.016)): W.append([(x0,y0,z),((x0+x1)/2,(y0+y1)/2+.008,z),(x1-.006,y1+.002,z),(x1,y1-.006,z),(x1-.006,y1-th,z),((x0+x1)/2+.02,(y0+y1)/2-th*1.5,z),(x0+.06,y0-th*1.6,z)])
c.half.add(loft(W, 'gloss', (0,1), .05)); c.half.add(box((3.648,1.286,0),(.012,.015,.235),'stop',.002))
# gaps
lines(c, M, [('side', xy('d1')), ('side', xy('dbot')), ('side', xy('rqs')), ('side', xy('bgf')), ('side', [(T['fuel'][0][0]+.087*np.cos(t), T['fuel'][0][1]+.087*np.sin(t)) for t in np.arange(33)/32*2*np.pi]), ('side', xy('sk2')), (F, mid(T['hoodf'])), ('top', [(p[0], p[2]) for p in T['hoods']]), (R, mid(T['lids'])), (R, T['tgap'])], .005)
a, b = T['h'][0], T['h'][1]; q = T['hcup'][0]; stamp(M, 'side', [(q[0]+.062*np.cos(t), q[1]-.012+.050*np.sin(t)) for t in np.arange(24)/24*2*np.pi], 'paint', .016, wall='paint'); c.half.add(handle(M, a[0], a[1]+.002, b[0]-a[0], .030, 'paint', b[1]-a[1], .034, cup=False))
c.half.add(wiper(M, 'top', (1.125,.04), (1.235,.59), (1.085,.33))); c.half.add(line(M, 'top', [(1.055,.0006),(1.068,.28),(1.12,.52),(1.175,.64)], .05, 'black', .005)); c.half.add(shark(3.02,1.357,'gloss',.17,.064,.05))
liner(c, M, S); arch(c, M, AF, AR); c.half.add(clean(specks(M)))
interior(c, S, 0, 7, 12, .34, dash=(1.66,.95), seats=(2.14,.36), top=1.24, rear=2.84, rtop=1.12, wheel=(1.70,.95), sm='seat')
c.half.add(mirror(1.475,1.045,.905, .150,.128,.230, .76, 'gloss', 10, (1.46,.985,.775), (.040,.018), 'gloss', .42, low='black'))
wh = dict(prof=[(0,.024),(.24,.026),(.32,.034),(.55,.024),(.80,.012),(1.0,.004)], hub=.33, n=10, spokes=[[(.25,0,.046),(.42,0,.034),(.62,0,.022),(.85,0,.014),(1.0,0,.011)]], slots=[], fil=.007, t=.040, bev=.005, lip=.010, cap='gloss', nuts=5, pcd=.0572, nutm='dark', lipmat='rim')
wheels(c, wh, disc=(.178,.149), cal=(None, None)); c.half.add(caliper(c.fa, c.RF, c.zf, .178, 12, 'caliper', .21, .09, .058)); c.half.add(caliper(c.ra, c.RR, c.zr, .149, 152, 'caliper', .16, .08, .050))
c.exhaust([(4.004,.262,z,.090) for z in (-.470,.470)], mat='metal'); c.half.add(torus((4.005,.262,.470), (1,0,0), .0365, .0042, 'chrome', n=28))
c.floor(.14,.76,.40,3.70)
c.meta.update(eye=[2.10,1.20,-.36])
if __name__ == '__main__': print(done(c, {'inside':.75}))
