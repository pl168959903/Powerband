import x_rider; x_rider.install()
import p2_face
from x_nk import *
from x_imp import *
M = load('p2', 0, .32239, '-x'); M.V += [1.048, .507, -.061]; c = cen(M); g = groups(weld_keep(M))
b = NB('p2', 2.085, 1.400, .300, '120/70R17', '180/55R17'); F, R = b.fa, b.ra
rf = np.hypot(c[:, 0] - F, c[:, 1] - b.RF); rr = np.hypot(c[:, 0] - R, c[:, 1] - b.RR); az = np.abs(c[:, 2]); n = M.M.astype(str)
drop = (n == 'Material.004') | (n == 'Material.009') | (n == 'Material.003') | ((n == 'metal_blue') & ((rf < .27) | (rr < .27))) | (np.isin(n, ('Exhaust', 'Metal_Black')) & (rr < .16) & (az < .115)) | ((n == 'Matte_Black') & (rf < .12) & (az < .09)) | ((n == 'Metal_Silver') & (c[:, 0] < .8) & (rf < .2))
drop |= (n == 'Exhaust') & (c[:, 0] > 1.31) & (c[:, 1] < .50) & (az > .09)                                                    # silencer: newly built from the side photo
lo_, hi_ = M.V[M.F].min(1), M.V[M.F].max(1); front = (c[:, 0] < .600) & (c[:, 1] > .715) & (az < .160) & (n != 'metal_blue') & ~((az > .078) & (n == 'Metal_Silver')); g_ = np.asarray(groups(weld_keep(M)))
for k_ in np.unique(g_[front]):                                            # whole pieces of the later front end: mask, lamps, brackets
    s_ = g_ == k_; w_ = c[s_]
    if w_[:, 0].max() < .70 and w_[:, 1].min() > .70 and np.abs(w_[:, 2]).max() < .165: drop |= s_
M = keep(M, ~drop); c = cen(M); n = M.M.astype(str)
# handlebar, grips and switches stood 8 cm too far forward: on the photo the bar ends are at x .815, y 1.045
i = np.unique(M.F[(c[:, 0] < .78) & (c[:, 1] > .982) & (n != 'metal_blue') & ~((np.abs(c[:, 2]) < .070) & (c[:, 0] < .565))]); M.V[i] += [.072, -.032, 0]; c = cen(M)
# soften the big low-polygon panels
def soften(M, mats, lim=30):
    out = keep(M, ~np.isin(M.M.astype(str), mats))
    for m in mats:
        q = weld(keep(M, M.M == m), 2e-4); g = groups(q)
        for k in np.unique(g):
            w = keep(q, g == k)
            if len(w.F) > lim:
                for _ in range(2 if len(w.F) < 700 else 1): V, F_ = trimesh.remesh.subdivide_loop(w.V, w.F, iterations=1); w = Mesh(V, F_, m)
            out.add(w)
    return out
M = soften(M, ('metal_blue', 'Material.001', 'Metal_Black', 'Exhaust', 'Metal_Grey'))
low = lambda p, a: np.where((p[:, 0] > .62) & (p[:, 0] < 1.13) & (p[:, 1] < .60) & (np.abs(p[:, 2]) < .20) & (p[:, 1] > .20), a, 'black')
T = {'metal_blue': lambda p: np.where((p[:, 0] < 1.15) & (p[:, 1] < .775 + .10 * np.clip((p[:, 0] - .62) / .3, -.4, 1)) & (p[:, 0] < .93), 'paint2', np.where(p[:, 0] < 1.42, 'paint', np.where(p[:, 0] < 1.655 - .25 * (p[:, 1] - .80), 'paint3', 'paint2'))), 'Matte_Black': lambda p: low(p, 'case'), 'Metal_Black': lambda p: np.where((np.abs(p[:, 2]) > .24) & (p[:, 1] > .9), 'rubber', np.where((p[:, 0] > 1.14) & (p[:, 1] < .62) & (np.abs(p[:, 2]) < .05), 'spring', 'paint2')),
 'Metal_Silver': lambda p: np.where((p[:, 0] < .56) & (np.abs(p[:, 2]) > .06) & (p[:, 1] > .5) & (p[:, 1] < .75), 'chrome', 'metal'), 'Exhaust': lambda p: np.where(p[:, 1] > .9, 'black', np.where(np.abs(p[:, 2]) < .05, 'dark', 'metal')), 'Metal_Grey': lambda p: np.where(p[:, 1] > .9, 'dark', 'titan'), 'Material.001': 'seat', 'Material.005': 'dark', 'Material.006': 'dark', 'Material': 'black', 'Light_front': lambda p: np.where(np.abs(p[:, 2]) < .032, 'bulb', 'led'), 'Rear_Light': 'ledr'}
M = rename(M, T, 'black'); print('named', stats(M)); M = seen(M); print('seen', stats(M))
W = dict(n=10, kind='single', w=.020, mat='rim', lip=.012); b.wheels2(W, dict(W, w=.022), .141, .1225, dz=.060, cal='caliper', calL=.12); wf, wr = b.wf, b.wr
nz_ = lambda v: v / np.linalg.norm(v)
def extra(b):
    p2_face.build(b)
    b.wf, b.wr = wf, wr
    b.arm2([(1.08, .515), (1.18, .525), (1.40, .475), (1.62, .375), (1.76, .350), (1.77, .285), (1.66, .275), (1.45, .355), (1.25, .420), (1.08, .43)], [(1.08, .47, .105), (1.77, .31, .128)], 'frame', .032, .008, holes=[[(1.26, .485), (1.36, .463), (1.40, .405), (1.27, .435)]], piv=(1.115, .47)); b.chain2((1.03, .455)); b.shock2((1.02, .60), (1.27, .53), 0, .032, 'spring', 6)
    b.dashbox((.612, 1.030, 0), .150, .075, 38); b.platehold([(1.800, .860), (1.880, .800), (1.935, .720)]); b.signals((.52, .795, .110), (1.870, .815, .018), l=.080)
    # underslung silencer of the side photo: slim cone out of the collector, bronze shield with two screws, brushed end ring at the front edge of the rear tyre, short dark mouth
    ax_ = nz_(A([.946, .324, .035])); up_ = nz_(np.cross(np.cross(ax_, A([0, 1., 0])), ax_)); sd_ = np.cross(ax_, up_); O_ = A([1.165, .203, .150]); at_ = lambda t: O_ + ax_ * t
    def sec(t, h, w, e=2.6, n_=36): q = np.linspace(0, 2 * np.pi, n_, endpoint=False); return at_(t) + np.outer(np.sign(np.sin(q)) * np.abs(np.sin(q)) ** (2 / e) * h, up_) + np.outer(np.sign(np.cos(q)) * np.abs(np.cos(q)) ** (2 / e) * w, sd_)
    b.full.add(loft([sec(t, h, w) for t, h, w in ((-.03, .026, .030), (.03, .034, .036), (.09, .046, .044), (.16, .056, .050), (.23, .061, .053), (.262, .0615, .0535))], 'titan', (1, 1), .3))
    S_ = loft([sec(t, h, w) for t, h, w in ((.045, .0385, .0400), (.09, .0485, .0465), (.16, .0585, .0525), (.23, .0635, .0555), (.256, .0640, .0560))], 'gold', (0, 0), .3); S_ = keep(S_, (cen(S_) - at_(.1)) @ sd_ * np.sign(sd_[2]) > -.030); b.full.add(S_)
    b.full.add(loft([sec(t, h, w) for t, h, w in ((.252, .0655, .0575), (.258, .0675, .0595), (.284, .0665, .0585), (.291, .0630, .0550), (.288, .0400, .0350), (.270, .0370, .0320))], 'alu', (0, 0), .3)); b.full.add(loft([sec(t, .0372, .0322) for t in (.268, .272)], 'exh', (1, 1), .3))
    for t, u_ in ((.10, -.012), (.205, .020)): p_ = at_(t) + up_ * u_ + sd_ * np.sign(sd_[2]) * (.0480 if t < .15 else .0545); b.full.add(cyl(tuple(p_), 'z', .0085, .007, 'metal', 12))
    # footrests: bracket under the heel plate, peg level with the rear axle, feeler pin, brake pedal and gear lever (none on the original model)
    P_ = [(1.360, .452), (1.300, .372), (1.280, .306), (1.262, .296), (1.232, .298), (1.202, .330), (1.198, .368), (1.226, .412), (1.262, .470), (1.320, .480)]; b.half.add(plate(rounded(P_, .010), .110, .121, 'black', .002, holes=[rounded([(1.285, .420), (1.268, .372), (1.248, .378), (1.262, .425)], .006)]))
    for x_, y_, r_ in ((1.232, .386, .0115), (1.209, .342, .0095), (1.330, .440, .0085)): b.half.add(cyl((x_, y_, .130), 'z', r_, .008, 'metal', 14)); b.half.add(cyl((x_, y_, .1345), 'z', r_ * .5, .002, 'dark', 6))
    X, Y = 1.256, .315; b.half.add(box((X, Y, .140), (.034, .030, .026), 'dark', .005)); b.half.add(tube([(X, Y, .150), (X, Y + .001, .222)], .0118, 'dark', 14, .5)); b.half.add(box((X, Y + .0085, .188), (.027, .012, .066), 'rubber', .004)); b.half.add(tube([(X, Y - .008, .214), (X - .002, Y - .044, .216)], [.0045, .0050], 'metal', 10, .02))
    for k_ in range(6): b.half.add(box((X, Y + .0152, .163 + k_ * .010), (.025, .0026, .004), 'rubber', .001))
    b.full.add(tube([(1.262, .296, .128), (1.200, .286, .136), (1.140, .278, .146), (1.120, .280, .150)], [.0085, .0075, .0070, .0070], 'black', 10, .03)); b.full.add(box((1.118, .286, .168), (.032, .009, .040), 'black', .003)); b.full.add(cyl((1.128, .279, .152), 'z', .0065, .012, 'metal', 12))
    b.full.add(tube([(1.258, .300, -.128), (1.190, .296, -.140), (1.126, .306, -.150)], [.0080, .0065, .0060], 'black', 10, .03)); b.full.add(tube([(1.124, .307, -.148), (1.124, .307, -.194)], .0085, 'rubber', 12, .1)); b.full.add(tube([(1.196, .297, -.139), (1.160, .392, -.128)], .0040, 'metal', 8, .1))
    # round boss on the side cover of the tank (plain, no emblem)
    T_ = trimesh.Trimesh(M.V, M.F, process=False); q_ = lambda x, y: float(T_.ray.intersects_location([(x, y, .6)], [(0, 0, -1.)], multiple_hits=False)[0][0][2]); z0 = q_(.828, .838); a1, a2 = q_(.808, .838), q_(.848, .838); b1, b2 = q_(.828, .818), q_(.828, .858)
    B_ = tube([(.0235 * np.cos(t), .0235 * np.sin(t), .0015) for t in np.linspace(0, 2 * np.pi, 37)], .0020, 'metal', 6, .5); B_.add(cyl((0, 0, .0010), 'z', .0225, .0022, 'dark', 32))
    B_.V[:, 2] += z0 + (B_.V[:, 0]) * (a2 - a1) / .04 + (B_.V[:, 1]) * (b2 - b1) / .04; B_.V[:, :2] += [.828, .838]; b.half.add(B_)
    # mirrors: stalk from the clamp, leaf-shaped head
    st = tube([(.728, 1.055, .240), (.722, 1.125, .258), (.732, 1.180, .290)], [.007, .0055, .005], 'black', 10, .02); hd = plate(rounded([(-.070, -.018), (-.02, -.040), (.080, -.030), (.095, .012), (.060, .040), (-.055, .034)], .02), -.012, .010, 'black', .006); hd.add(plate(rounded([(-.062, -.014), (-.018, -.033), (.074, -.024), (.087, .011), (.055, .034), (-.049, .029)], .016), .010, .0115, 'mirror', .0004)); b.half.add(st); b.half.add(hd.rot('y', 90).rot('y', -8).rot('z', -6).move((.732, 1.205, .315)))
if __name__ == '__main__': bike(b, M, [], [], {'case': .55, 'metal': .22, 'black': .8, 'paint': .8, 'seat': .5, 'paint2': .6, 'dark': .5, 'spring': .3, '*': .8}, name='p2n', exh=[(1.440, .297, .160, .065)], exdir=(.946, .324, .035), hand=(.782, 1.043, .315), gdir=(.42, .10, .90), top=(.560, .965), foot=(1.272, .334, .186), rider=(((1.255, .895), (1.110, 1.375), (1.045, 1.600)), dict(face=4)), extra=extra)
