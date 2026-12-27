"""idmap.py: which supplied material is where. idmap(M, out, views)"""
from x_imp import *
from PIL import Image, ImageDraw
import colorsys
def idmap(M, out, views=('right', 'left', 'front', 'back', 'top'), w=1000, names=None):
    T = trimesh.Trimesh(M.V, M.F, process=False); u, c = np.unique(M.M.astype(str), return_inverse=True); n = fnorm(M.V, M.F); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; lo, hi = M.V.min(0), M.V.max(0); ims = []
    pal = np.array([[int(255 * v) for v in colorsys.hsv_to_rgb((i * .618) % 1, .75 if i % 2 else .45, 1)] for i in range(len(u))]); s = 1.03 * (hi[0] - lo[0]) / w
    for v in views:
        ax, ay, d = {'right': (-1, 1, (2, 9)), 'left': (1, 1, (2, -9)), 'front': (-3, 1, (0, -9)), 'back': (3, 1, (0, 9)), 'top': (-1, 3, (1, 9))}[v]; a, b = abs(ax) - 1, abs(ay) - 1 if ay != 1 else 1
        if v == 'top': b = 2
        ca, cb = (lo[a] + hi[a]) / 2, (lo[b] + hi[b]) / 2; W = int((hi[a] - lo[a]) * 1.03 / s); H = int((hi[b] - lo[b]) * 1.05 / s); X, Y = np.meshgrid((np.arange(W) - W / 2) * s, (H / 2 - np.arange(H)) * s); O = np.zeros((W * H, 3)); O[:, a] = ca + (X.ravel() * (-1 if ax < 0 else 1)); O[:, b] = cb + Y.ravel(); O[:, d[0]] = d[1]; D = np.zeros(3); D[d[0]] = -np.sign(d[1])
        i = T.ray.intersects_first(O, np.repeat(D[None], len(O), 0)); im = np.full((W * H, 3), 40, np.uint8); k = i >= 0; sh = .45 + .55 * np.abs(n[i[k]] @ D); im[k] = (pal[c[i[k]]] * sh[:, None]).astype(np.uint8); I = Image.fromarray(im.reshape(H, W, 3)); q = ImageDraw.Draw(I); ids = np.where(k, c[i], -1).reshape(H, W)
        from scipy import ndimage as nd
        for m in range(len(u)):
            lab, nn = nd.label(ids == m); 
            if not nn: continue
            z = nd.sum(ids == m, lab, range(1, nn + 1))
            for j in np.argsort(-z)[:5]:
                if z[j] < 60: break
                yy, xx = np.nonzero(lab == j + 1); t = np.argmin((yy - yy.mean()) ** 2 + (xx - xx.mean()) ** 2); q.text((xx[t] - 8, yy[t] - 5), (names or {}).get(u[m], u[m])[-12:], fill='#fff', stroke_width=2, stroke_fill='#000')
        ims.append(I)
    H = sum(i.height for i in ims[:2]); W2 = max(i.width for i in ims[:2]) + max([i.width for i in ims[2:]] + [0]); S = Image.new('RGB', (W2, max(H, sum(i.height for i in ims[2:])))); y = 0
    for i in ims[:2]: S.paste(i, (0, y)); y += i.height
    y = 0; x = max(i.width for i in ims[:2])
    for i in ims[2:]: S.paste(i, (x, y)); y += i.height
    S.save(out, quality=88); print(out, S.size)
if __name__ == '__main__':
    id, front = sys.argv[1:3]; idmap(load(id, 0, float(sys.argv[3]), front), 'out/z.jpg')
