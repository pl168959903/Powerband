"""Where the rider sits: solved from the three contact points of the motorcycle (grips, seat, foot pegs) for ONE human build, 1.75 m tall.
   The bike's own geometry decides the lean; if an angle falls outside the range of its class, a contact point of the MODEL is in the wrong place."""
import numpy as np, json, os, trimesh
TH, SH, TR, UA, FA = .435, .430, .490, .305, .270            # thigh, shank, hip to shoulder, upper arm, forearm to the wrist
#           lean of the trunk (low, preferred, high)  knee angle (low, high)   what it is; ranges from the posture charts and side photos in dl_pose
CLASS = dict(ss=((36, 46, 58), (52, 82)), sport=((22, 31, 42), (62, 92)), naked=((8, 17, 27), (66, 98)), adv=((2, 8, 16), (76, 108)), retro=((4, 10, 18), (66, 104)), tour=((2, 8, 17), (76, 112)), cruiser=((-6, 4, 14), (84, 165)), scooter=((-2, 5, 14), (78, 135)), cub=((-2, 6, 14), (66, 104)))
ARM = dict(ss=.82, sport=.89, scooter=.90)                   # how far the arms are stretched (1 = straight): tucked riders bend the elbows
KIND = {k: c for c, l in dict(ss='x4 pv4 cbr6 s1k h2 busa gsxr1k gsxr75 gsxr6 cbr1k r6 zx10 zx6 pv2 rsv4 f3', sport='z25 zx4 n400 cbr65 vfr yr3 n650 rs66', naked='p2 i3 sv650 sdr gsxs1k gsx8 mt10 z9 st765 d390 d890 cb4 cb13', adv='gs', retro='i1 w8 scr t120 nine int650 guz cb350', tour='gold k16', cruiser='v2 fat r3 reb vmax sps scout', cub='c125', scooter='cyg drg nmax jet krv vespa xmax forza tmax').items() for k in l.split()}
SEAT = dict(c125=780, cyg=780, drg=795, nmax=765, jet=785, krv=795, vespa=790, xmax=795, forza=780, tmax=800, z25=785, i1=790, p2=805, i3=825, v2=735, x4=855, pv4=830, n400=785, sv650=785, cbr6=820, cbr65=810, s1k=824, h2=825, busa=800, gs=850, sdr=835, gold=745, fat=675, r3=773, gsxr1k=825, gsxs1k=810, gsxr75=810, gsxr6=810, gsx8=810, cbr1k=830, cb4=755, vfr=805, reb=700, cb13=785, r6=850, mt10=835, yr3=780, vmax=775, zx10=835, zx6=830, zx4=800, z9=820, n650=790, w8=790, pv2=840, scr=798, st765=825, t120=790, rsv4=845, rs66=820, d390=830, d890=834, nine=805, k16=810, f3=805, sps=755, scout=649, int650=804, guz=780, cb350=800)
W2 = lambda h: h + np.array([.066, .026, -.004])             # wrist, from the middle of the grip

def surface(s, xs, mats=('seat', 'leather', 'seat2')):
    """height of the seat under the sitting bones along the bike (nan = no seat there)"""
    V, F, ok = [], [], []; n = 0
    for M in (s.half, s.full):
        if len(M.F): V.append(M.V); F.append(M.F + n); ok.append(np.isin(M.M.astype(str), mats)); n += len(M.V)
    V, F, ok = np.vstack(V), np.vstack(F), np.concatenate(ok); F = F[ok] if ok.sum() > 20 else F; T = trimesh.Trimesh(V, F, process=False); out = np.full((3, len(xs)), np.nan)
    for i, z in enumerate((.012, .045, .070)):
        O = np.c_[xs, np.full(len(xs), 1.6), np.full(len(xs), z)]; l, r, _ = T.ray.intersects_location(O, np.tile([0, -1., 0], (len(xs), 1)), multiple_hits=False); out[i, r] = l[:, 1]
    with np.errstate(all='ignore'):
        import warnings; warnings.simplefilter('ignore'); return np.nanmedian(out, 0)

ang = lambda a, b, c: float(np.degrees(np.arccos(np.clip(((a - b) @ (c - b)) / np.linalg.norm(a - b) / np.linalg.norm(c - b), -1, 1))))
def solve(s, hip0, hand, foot, cls=None, sit=None, lean=None, wide=1., move=None):
    """hip, shoulder, head (x, y).  sit = x of the hip joint when the photograph shows it, lean = degrees when the photograph shows it"""
    cls = cls or KIND.get(s.id, 'naked'); easy = cls in ('scooter', 'cruiser', 'tour', 'cub'); move = move or (.14 if easy else .07); (lo, pf, hi), kr = CLASS[cls]; pf = lean if lean is not None else pf; xs = hip0[0] + np.arange(-.30, .301, .01); Y = surface(s, xs); hand = np.array(hand, float); foot = np.array(foot, float); w = W2(hand); best = None
    use = (np.abs(xs - (sit if sit is not None else hip0[0])) < (.006 if sit is not None else move + .001)) & ~np.isnan(Y)
    if not use.any(): Y = np.full(len(xs), hip0[1] - .088); use = np.abs(xs - hip0[0]) < .006
    dip = np.nanmin(Y[use])
    for x, y in zip(xs[use], Y[use]):
        for a in np.arange(-12, 70, 1.):
            S = np.array([x - TR * np.sin(np.radians(a)), y + .088 + TR * np.cos(np.radians(a)) - .012, .168 * wide]); k = np.linalg.norm(w - S) / (UA + FA)
            c = ((a - pf) / 7) ** 2 + ((k - ARM.get(cls, .93)) / .045) ** 2 + (40 if k > .985 else 0) + max(0, .66 - k) * 60 + ((x - hip0[0]) / (.10 if easy else .05)) ** 2 + ((y - dip) / (.04 if easy else .025)) ** 2
            if best is None or c < best[0]: best = (c, x, y, a, k)
    _, x, y, a, k = best; r = np.radians(a); hip = np.array([x, y + .088]); sh = hip + TR * np.array([-np.sin(r), np.cos(r)]); b = np.radians(20 + (a - 14) * (.92 if a > 14 else .6)); head = sh + .232 * np.array([-np.sin(b), np.cos(b)])
    pit = np.radians(9 if cls == 'ss' else 2); ank = foot + [.048 * np.cos(pit) - .092 * np.sin(pit), .048 * np.sin(pit) + .092 * np.cos(pit), 0]; H = np.array([hip[0], hip[1] - .008, .092 * wide]); d = min(np.linalg.norm(ank - H), (TH + SH) * .995); knee = float(np.degrees(np.arccos((TH ** 2 + SH ** 2 - d * d) / (2 * TH * SH)))); el = float(np.degrees(np.arccos(np.clip((UA ** 2 + FA ** 2 - (min(k, .995) * (UA + FA)) ** 2) / (2 * UA * FA), -1, 1))))
    # hip angle: trunk against thigh, knee joint above the line hip-ankle
    e = (ank - H)[:2]; L = np.linalg.norm(e); e = e / L; q = np.clip((TH ** 2 + L * L - SH ** 2) / (2 * TH * L), -1, 1); f = np.array([e[1], -e[0]]); f = f if f[0] < 0 else -f; T_ = e * q + f * np.sqrt(1 - q * q); u = (sh - hip) / TR; hipa = float(np.degrees(np.arccos(np.clip(u @ T_, -1, 1))))
    spec = SEAT.get(s.id); n = xs[~np.isnan(Y)]; sy = float(np.nanmin(Y[np.abs(xs - x) < .08])) if (~np.isnan(Y)).any() else y; bad = []
    if not lo <= a <= hi: bad.append(f'lean {a:.0f} outside {lo}..{hi}: grips too ' + ('near or high' if a < lo else 'far or low'))
    if k > .985: bad.append('arms cannot reach the grips')
    if k < (.68 if cls == 'ss' else .78): bad.append('grips too close: arms folded')
    if not kr[0] <= knee <= kr[1]: bad.append(f'knee {knee:.0f} outside {kr[0]}..{kr[1]}: pegs too ' + ('close to the seat' if knee < kr[0] else 'far from the seat'))
    if d >= (TH + SH) * .99: bad.append('legs cannot reach the pegs')
    if spec and abs(sy * 1000 - spec) > 18: bad.append(f'seat {sy * 1000:.0f} mm, the real one {spec} mm')
    P = dict(cls=cls, lean=round(float(a)), knee=round(knee), hipangle=round(hipa), elbow=round(el), reach=round(float(k), 3), seat=round(sy * 1000), spec=spec, hip=hip.round(4).tolist(), shoulder=sh.round(4).tolist(), head=head.round(4).tolist(), hand=hand.round(4).tolist(), foot=foot.round(4).tolist(), sit=[round(float(x), 3), round(float(y), 4)], bad=bad)
    return hip, sh, head, P
def note(s, P):
    d = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'pose'); os.makedirs(d, exist_ok=True); json.dump(P, open(f'{d}/{s.id}.json', 'w')); print('pose', s.id, P['cls'], 'lean', P['lean'], 'knee', P['knee'], 'hip', P['hipangle'], 'elbow', P['elbow'], 'seat', P['seat'], '/', P['spec'], '|', '; '.join(P['bad']) or 'fits')
