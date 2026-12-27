"""x_flr.py id... : height of the foot board in label coordinates, rays from y=.75 downwards at x (rows) and z (columns); and the grip"""
import sys, os, numpy as np, runpy, trimesh, warnings; warnings.simplefilter('ignore'); os.environ['NR'] = '1'
for i in sys.argv[1:]:
    g = runpy.run_path(f'bikes/{i}.py'); b, f = g['b'], g['f']; V, F, n = [], [], 0
    for M in (b.half, b.full): V.append(M.V); F.append(M.F + n); n += len(M.V)
    T = trimesh.Trimesh(np.vstack(V), np.vstack(F), process=False); xs = np.arange(-.05, .43, .05); zs = (.10, .14, .18, .22, .25); print(i, 'hand', np.round(b.hand, 3), 'z', zs)
    for x in xs: O = np.array([[f.X(x), .72, z] for z in zs]); l, r, _ = T.ray.intersects_location(O, np.tile([0, -1., 0], (len(zs), 1)), multiple_hits=False); y = np.full(len(zs), np.nan); y[r] = l[:, 1]; print('  %.2f' % x, y.round(3))
