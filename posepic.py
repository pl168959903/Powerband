"""posepic.py id… : riding position of finished bikes, out/pose_<id>.jpg
left = the model from its right side with the rider triangle (red: grip, seat, peg) and the joints (cyan) that kit/x_pose.py solved; right = the bike's own side photo and a real rider of the same class"""
import sys, os, json, math, glob, gzip, struct, subprocess
import numpy as np
from PIL import Image, ImageDraw
D = os.path.dirname(os.path.abspath(__file__)); X = './material/'; REF = dict(ss='supersport/side-1', sport='retro/cafe-side-3', naked='naked/upright-side-2', adv='adventure/seated-side-3', retro='retro/retro-side-3', tour='touring/touring-side-1', cruiser='cruiser/feet-forward-5', scooter='scooter/scooter-side-4', cub='scooter/scooter-side-5'); W, H = 760, 400; TH, SH, UA, FA = .435, .430, .305, .270
def mid(a, b, l1, l2, side):
    e = b - a; L = np.linalg.norm(e); e = e / L; L = min(L, (l1 + l2) * .999); q = (l1 * l1 - l2 * l2 + L * L) / (2 * L); f = np.array([e[1], -e[0]]); f = f if f @ np.array(side) > 0 else -f; return a + e * q + f * math.sqrt(max(0, l1 * l1 - q * q))
def one(id):
    r = gzip.decompress(open(f'{D}/web/m/{id}.bin', 'rb').read()); n = struct.unpack('<I', r[:4])[0]; m = json.loads(r[4:4 + n])['meta']; P = json.load(open(f'{D}/pose/{id}.json')); xm = m['nose']; o = f'{D}/out/_p_{id}.jpg'; d = 11; fov = 9.9
    cam = dict(p0=dict(p=[0, .93, d], t=[0, .93, 0], fov=fov), p1=dict(p=[2.6, 1.35, 3.6], t=[.05, .82, 0], fov=24)); q = subprocess.run(['node', D + '/shotc.js', id, 'p0,p1', o, 'nophoto'], capture_output=True, text=True, timeout=110, cwd=D, env={**os.environ, 'CAM': json.dumps(cam)})
    if not os.path.exists(o): print(id, q.stdout[-200:], q.stderr[-300:]); return
    I = Image.open(o).convert('RGB'); os.remove(o); k = H / 2 / (d * math.tan(math.radians(fov / 2))); px = lambda p: (W / 2 + (xm - p[0]) * k, H / 2 - (p[1] - .93) * k); G = ImageDraw.Draw(I); hip, sh, hd, hand, foot = [np.array(P[c][:2]) for c in ('hip', 'shoulder', 'head', 'hand', 'foot')]; seat = np.array(P['sit']); wr = hand + [.066, .026]; ank = foot + [.045, .092]
    line = lambda *p, c='#0ff', w=2: G.line([px(v) for v in p], fill=c, width=w); line(hand, seat, foot, hand, c='#f22', w=3); line(hd, sh, hip, mid(hip, ank, TH, SH, (-1, .4)), ank); line(sh, mid(sh, wr, UA, FA, (.4, -1)), wr)
    for p in (hand, seat, foot): x, y = px(p); G.ellipse((x - 5, y - 5, x + 5, y + 5), fill='#f22')
    G.rectangle((0, 0, W, 32), fill='#000'); G.text((6, 3), f"{id} {P['cls']}  lean {P['lean']}  knee {P['knee']}  hip {P['hipangle']}  elbow {P['elbow']}  seat {P['seat']}/{P['spec']}", fill='#fff'); G.text((6, 17), '; '.join(P['bad']) or 'fits', fill='#f66' if P['bad'] else '#6f6'); S = Image.new('RGB', (W * 2, H * 2), '#222'); S.paste(I.crop((0, 0, W, H)), (0, 0)); S.paste(I.crop((W, 0, 2 * W, H)), (0, H))
    ph = sorted(glob.glob(X + f'dl_photos/x/{id}/photos/side*')) + sorted(glob.glob(X + f'dl_photos/x/{id}/photos/*3q*'))
    for j, f in enumerate([ph[0] if ph else None, X + 'dl_pose/x/riding-posture/' + REF[P['cls']] + '.jpg']):
        if f: im = Image.open(f).convert('RGB'); im.thumbnail((W, H)); S.paste(im, (W + (W - im.width) // 2, j * H + (H - im.height) // 2))
    S.save(f'{D}/out/pose_{id}.jpg', quality=88); print(f'{D}/out/pose_{id}.jpg')
for i in sys.argv[1:]: one(i)
