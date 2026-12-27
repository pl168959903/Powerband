"""clk.py : round instruments of the motorcycles that have them -> clk.json {id: [[x,y,z, r, tilt, kind, max, a0, a1, lift, ri, wide], ...]}  page coordinates (x ahead)
tilt = degrees the face is turned up from looking straight back; kind v = speed, n = engine speed; a0..a1 = sweep in degrees from the top, clockwise; ri = inner radius of a ring-shaped face; wide = width / height"""
import re, json, sys, os, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); KMH = dict(cb13=180, cb4=180, nine=220, cb350=180, fat=200, gold=180, guz=200, i1=180, int650=200, scout=200, t120=200, v2=200, w8=180, busa=280, c125=140, vespa=160, forza=160) # what the small window shows: 0 none, 1 gear, 2 distance, 3 speed
LCD = {k: v for k, v in dict(cb350=[1], fat=[1], guz=[1, 0], int650=[2, 0], scout=[1], t120=[2, 1], v2=[1], vmax=[3], w8=[2, 0], i1=[2, 0], cb13=[2, 0], cb4=[2, 0], nine=[2, 1], gold=[0, 0], vfr=[0]).items()}
src = open(HERE + '/func.py').read().split('\ntot=0')[0]; __file__ = HERE + '/func.py'; sys.argv = ['x']; exec(src); O = {}
def needles(i):
    m, P = load(i); L = []
    for n, k, V, F in P:
        if k == 'needle' and n == 'full': L += [((a + b) / 2) for a, b, c in comps(V, F, .003)]
    return m, L
for i in 'cb13 cb4 nine cb350 fat gold guz i1 int650 scout t120 v2 vfr vmax w8 zx6 n400 z25 h2'.split():
    m, L = needles(i); t = open(f'{HERE}/bikes/{i}.py').read(); Q = []
    for k in re.finditer(r'(for z in (\([^)]*\)): )?b\.(gauge|clock)\(([^;]*)', t):
        a = k[4]; zs = eval(k[2]) if k[2] else None; N = r'(-?[\d.]+)'
        if k[3] == 'clock': g = re.match(rf'\({N}, {N}\), {N}, {N}, (z|{N})', a); x, y, r, ti, z = g[1], g[2], g[3], g[4], g[5]
        else: g = re.match(rf'{N}, {N}, (z|{N}), {N}, {N}', a); x, y, z, r, ti = g[1], g[2], g[3], g[5], g[6]
        for zz in (zs if z == 'z' else [float(z)]): Q.append([float(x), float(y), zz, float(r), float(ti), k[3]])
    if i == 'gold': Q = [q for q in Q if q[5] == 'gauge']
    Q.sort(key=lambda q: q[2]); O[i] = []
    for n, (x, y, z, r, ti, f) in enumerate(Q):
        kind = 'n' if i in ('vfr', 'vmax', 'zx6', 'n400', 'z25', 'h2') or (len(Q) == 2 and n == 1) else 'v'; X = m['nose'] - x; d = min(np.linalg.norm(np.array([X, y, z]) - q) for q in L); assert d < r * .6, (i, X, y, z, L)
        O[i].append([round(X, 4), y, z, round(r * (.90 if f == 'gauge' else .92), 4), ti, kind, KMH.get(i, 0) if kind == 'v' else 0, -135, 135, .0060 if f == 'clock' else .0040, 0, 1, int(LCD.get(i, '00')[n])])
# Hayabusa: engine speed left, road speed right, in one housing
m, L = needles('busa'); c, s = np.cos(np.radians(38)), np.sin(np.radians(38)); O['busa'] = [[round(m['nose'] - (.513 - .002 * s), 4), round(.957 + .002 * c, 4), z, .036, 38, k, v, -130, 130, .0042, 0, 1] for z, k, v in ((-.075, 'n', 0), (.075, 'v', 280))]
for q in O['busa']: q[0] = float(q[0]); q[1] = float(q[1]); q.append(0)
R = lambda p, d: np.array([np.cos(np.radians(d)) * p[0] - np.sin(np.radians(d)) * p[1], np.sin(np.radians(d)) * p[0] + np.cos(np.radians(d)) * p[1], p[2]])   # kit rot('z')
Ry = lambda p, d: np.array([np.sin(np.radians(d)) * p[2] + np.cos(np.radians(d)) * p[0], p[1], np.cos(np.radians(d)) * p[2] - np.sin(np.radians(d)) * p[0]])     # kit rot('y')
def one(i, q, tilt, *rest):
    """centre from the one needle whose place in the instrument is known (q, after its turns)"""
    m, L = needles(i); C = L[0] * [-1, 1, 1] - q; O[i] = [[round(float(-C[0]), 4), round(float(C[1]), 4), round(float(C[2]), 4), *rest[:1], tilt, *rest[1:]]]
one('c125', R(Ry(np.array([-.040, .0066, 0]), 118), -20), 70, .0490, 'v', 140, -120, 120, .0086, .62, 1, 0)
one('vespa', R(Ry(np.array([-.012, .0016, .018]), 40), -19), 71, .037, 'v', 160, -78, 78, .0040, 0, 1.8, 2)
m, L = needles('forza'); L.sort(key=lambda q: q[2]); O['forza'] = []
for q, k, v in zip(L, "vn", (160, 0)):
    a = np.radians(76); up, out = np.array([-np.cos(a), np.sin(a)]), np.array([np.sin(a), np.cos(a)]); C = np.array([-q[0], q[1]]) + up * .0102 - out * .0056; O['forza'].append([round(float(-C[0]), 4), round(float(C[1]), 4), round(float(q[2] + .0102), 4), .0365, 14, k, v, -135, 135, .0080, 0, 1, 0])
for q in O['nine']: q[12] = 0; q.append(dict(h='#dfe3e6'))
O['nine'].append([round(O['nine'][0][0] - .002, 4), 1.0185, 0, .0275, 36, 'l', 0, 0, 0, .0085, 0, .80, 0, dict(f='#77805f', i='#15180f')])
O['scout'][0].append(dict(f='#e6cf9c', i='#2a1a12', m='#8e1219', h='#ff5a36'))
json.dump(O, open(HERE + '/clk.json', 'w')); [print(k, v) for k, v in O.items()]
