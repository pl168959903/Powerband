"""front of the MT-07 of 2018-20: one wide six-sided lamp with a faceted bowl, bulb in the middle, position-light bar beneath, silver blades at the chin, small screen above. Outlines (z, y) from the video, depth from the side photograph"""
from x_nk import *
f = lambda z, y: .392 + 4.0 * np.asarray(z) ** 2 + 5.0 * (np.asarray(y) - .805) ** 2
LENS = [(0, .876), (.050, .886), (.083, .891), (.106, .893), (.1175, .886), (.1245, .872), (.126, .847), (.116, .818), (.091, .788), (.0706, .7685), (.0515, .7605), (0, .7565)]
HOUSE = [(0, .926), (.070, .926), (.114, .917), (.134, .893), (.141, .855), (.131, .806), (.103, .764), (.082, .740), (.060, .721), (0, .715)]
def outline(P, n=48):
    """closed curve, n points a side, corners kept, same angle spacing for every outline (seen from the middle)"""
    P = A(P, float); Q = np.vstack([P, (P * [-1, 1])[-2:0:-1]]); C = A([0, .822]); a = np.unwrap(np.arctan2(*(Q - C).T)); s = np.linspace(0, 2 * np.pi, 2 * n, endpoint=False); R = []
    for t in s:
        d = A([np.sin(t), np.cos(t)]); best = 1.
        for k in range(len(Q)):
            p, q = Q[k] - C, Q[(k + 1) % len(Q)] - C; m = np.stack([d, p - q], 1); D = np.linalg.det(m)
            if abs(D) < 1e-12: continue
            r, u = np.linalg.solve(m, p)
            if r > 0 and -1e-9 <= u <= 1 + 1e-9: best = r; break
        R.append(C + d * best)
    return A(R)
def rings(L, mat, face=-1, close=True):
    """surface through rings of equal length, L = [(n, 3) ...]"""
    n = len(L[0]); V = np.vstack(L + ([L[-1].mean(0)[None]] if close else [])); F = []
    for i in range(len(L) - 1):
        for k in range(n): a, b = i * n + k, i * n + (k + 1) % n; F += [[a, b, b + n], [a, b + n, a + n]]
    if close: F += [[(len(L) - 1) * n + k, (len(L) - 1) * n + (k + 1) % n, len(V) - 1] for k in range(n)]
    M = Mesh(V, F, mat); nx = fnorm(M.V, M.F)[:, 0]
    if face == 'out': c_ = M.V[M.F].mean(1) - [0, .822, 0]; w_ = (fnorm(M.V, M.F)[:, 1:] * c_[:, 1:]).sum()
    else: w_ = nx.sum() * face
    if w_ < 0: M.F = M.F[:, ::-1]
    return M
def build(b):
    O, H = outline(LENS), outline(HOUSE); C = A([0, .822]); G = b.full
    at = lambda P, d=0.: np.c_[f(P[:, 0], P[:, 1]) + d, P[:, 1], P[:, 0]]; sc = lambda P, s: C + (P - C) * s
    G.add(rings([at(sc(O, s), .003 - .006 * (1 - s * s)) for s in (1, .92, .75, .5, .25)], 'screen'))
    # bowl: deep in the middle, upright steps left and right, a level edge across the lower third
    bowl = []
    for s in np.linspace(1, .10, 13):
        P = sc(O, s); z, y = P[:, 0], P[:, 1]; d = .050 * (1 - s ** 2.4) ** .85; st = (np.abs(z) / .0165) % 1; e = np.clip((1 - s) * 6, 0, 1); d = d + e * (.0050 * st + .006 * (y < .795) - .004 * (np.abs(z) < .024)); bowl.append(at(P, .004 + d))
    G.add(rings(bowl, 'reflector'))
    # bulb with its cap, in the middle
    y0 = .838; x0 = float(f(0, y0)); 
    for prof, m in (([(.0215, .034), (.0215, .010), (.0195, .007), (.0180, .010)], 'chrome'), ([(.0004, .0085), (.0110, .0095), (.0182, .0125)], 'bulb')):
        o = lathe([(r, x) for r, x in prof], 28, m, 'x'); o.F = o.F if (fnorm(o.V, o.F)[:, 0]).sum() < 0 else o.F[:, ::-1]; G.add(o.move((x0, y0, 0)))
    # frame of the glass and housing
    G.add(rings([at(sc(O, s), d) for s, d in ((.985, .006), (1.0, .000), (1.022, -.002), (1.040, .006))], 'gloss', close=False))
    G.add(rings([at(sc(O, 1.03), .007), at(sc(H, .985), .004), at(sc(H, 1.0), .010), at(sc(H, .985), .040), np.c_[np.full(len(H), .505), sc(H, .90)[:, 1], sc(H, .90)[:, 0]], np.c_[np.full(len(H), .555), sc(H, .70)[:, 1] + .010, sc(H, .70)[:, 0]]], 'paint2', 'out'))
    # position light: clear bar under the lamp with its light line
    z = np.linspace(-.066, .066, 23); top = np.interp(np.abs(z), [0, .045, .066], [.7515, .7545, .7615]); bot = np.interp(np.abs(z), [0, .045, .066], [.7360, .7385, .7540])
    def band(t, u, d, m): S = np.stack([np.c_[f(z, y) + d, y, z] for y in (t, (t + u) / 2, u)]); g = grid(S, m); g.F = g.F if fnorm(g.V, g.F)[:, 0].sum() < 0 else g.F[:, ::-1]; G.add(g)
    band(top, bot, -.0005, 'dark'); q = (top + bot) / 2; band(q + (top - bot) * .24, q - (top - bot) * .24, -.0022, 'led'); band(top - .0005, bot + .0005, -.0045, 'screen')
    # silver blades at the chin
    for sg in (1, -1):
        L = []
        for (zz, yy), w in (((.127, .788), .003), (.110, .762) and ((.110, .762), .012), ((.085, .731), .015), ((.064, .711), .012), ((.052, .703), .004)):
            n = A([.80, -.60]) * w / 2; xx = float(f(zz, yy)) + .012; L.append([(xx - .002, yy - n[1], sg * (zz - n[0])), (xx - .007, yy, sg * zz), (xx + .002, yy + n[1], sg * (zz + n[0])), (xx + .012, yy, sg * zz)])
        G.add(loft(L, 'paint3', (1, 1), .2, crease=()))
    # small screen between lamp and instrument, yokes, bar risers, lamp brackets
    S = []
    for x, y, w, h in ((.436, .908, .078, .010), (.462, .938, .080, .012), (.505, .962, .074, .012), (.548, .974, .062, .010), (.572, .976, .050, .006)): S.append([(x, y - h, -w * .96), (x, y - .002, -w), (x - .002, y + .004, -w * .6), (x - .003, y + .006, 0), (x - .002, y + .004, w * .6), (x, y - .002, w), (x, y - h, w * .96), (x + .004, y - h, 0)])
    G.add(loft(S, 'gloss', (1, 1), .05, crease=()))
    for (x, y), t, d in (((.606, .948), .022, .060), ((.532, .800), .030, .056)): G.add(box((x, y, 0), (d, t, .250), 'black', .009).rot('z', -25, (x, y, 0)))
    b.half.add(tube([(.622, .955, .046), (.636, .990, .046)], .0145, 'black', 14, .3)); b.half.add(box((.640, 1.004, .046), (.040, .034, .034), 'black', .007)); b.half.add(tube([(.505, .850, .108), (.560, .855, .108)], .008, 'black', 10, .1))
