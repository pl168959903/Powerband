from x_imp import *
for id, front, tyre, wb in (('pv4', '-z', 'rubber_tyre', 1.469), ('p2', '-x', 'Material.004', 1.400)):
    M = load(id, 0, 1, front); t = tyres(M, tyre); s = wb / (t[1][0] - t[0][0]); print(id, 'scale', s, [np.round(np.array(k) * s, 3).tolist() for k in t], 'bounds', np.round(M.V.min(0) * s, 3), np.round(M.V.max(0) * s, 3))
