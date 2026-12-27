"""python3 tests/tweak_t.py : small changes by name move what they should and nothing else (JET, about 15 s)"""
import json, os, subprocess as sp, sys, tempfile
H = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(H); T = tempfile.mkdtemp(); src = open('bikes/jet.py').read().replace('web/m/jet.bin', T + '/@@.bin'); E = dict(os.environ, PYTHONPATH=H + '/kit', OMP_NUM_THREADS='1')
LN = 'L%d' % next(n for n, l in enumerate(src.split('\n'), 1) if l.startswith('mirror('))
C = dict(none=[], big=[dict(part='後照鏡', scale=1.1, out=.02)], one=[dict(part='後照鏡', side='左', up=.03)], foot=[dict(part='後照鏡', scale=1.1, out=.02, at='接點')], off=[dict(part='後照鏡', up=.06)], gone=[dict(part='騎士', hide=True)], pipe=[dict(part='消音器', up=.05)], paint=[dict(part='前叉', paint='gold')], line=[dict(part=LN, up=.01)], bad=[dict(part='沒有這個')])
P = {}
for n, o in C.items():
    os.makedirs(f'{T}/{n}/bikes'); f = f'{T}/{n}/bikes/jet.py'; open(f, 'w').write(src.replace('@@', n)); json.dump(o, open(f'{T}/{n}.json', 'w')); P[n] = sp.Popen([sys.executable, '-W', 'ignore', 'kit/x_parts.py', f], env=dict(E, TWEAK=f'{T}/{n}.json', PARTS=f'{T}/{n}.p'), stdout=sp.PIPE, stderr=sp.STDOUT, text=True)
    if len([p for p in P.values() if p.poll() is None]) > 3: [p.wait() for p in P.values()]
O = {n: p.communicate()[0] for n, p in P.items()}; R = {n: json.load(open(f'{T}/{n}.p')) for n in C if n != 'bad'}; a = R['none']; bad = 0
def ok(n, c):
    global bad; bad += not c; print('通過' if c else '失敗', n)
def others(n, *skip): return all(a[k]['lo'] == R[n].get(k, {}).get('lo') and a[k]['hi'] == R[n].get(k, {}).get('hi') for k in a if k not in skip)
import gzip, struct
def meta(n): r = gzip.decompress(open(f'{T}/{n}.bin', 'rb').read()); return json.loads(r[4:4 + struct.unpack('<I', r[:4])[0]])['meta']
m, b, s = a['後照鏡'], R['big']['後照鏡'], R['one']['後照鏡']; w = lambda e, k: e['hi'][k] - e['lo'][k]
ok('放大 1.1 倍', all(abs(w(b, k) / w(m, k) - 1.1) < .005 for k in range(3))); ok('往外 2 公分', abs(b['hi'][2] + b['lo'][2] - m['hi'][2] - m['lo'][2] - .04) < .001); ok('其他零件沒動', others('big', '後照鏡'))
ok('只抬左邊', abs(s['hi'][1] - m['hi'][1] - .03) < .001 and abs(s['lo'][1] - m['lo'][1]) < .001 and abs(s['lo'][2] + m['hi'][2]) < .001); ok('接點固定不分離', '接點：貼合（改前貼合）' in O['foot'] and '注意' not in O['foot']); ok('遠端中心剛好移 2 公分', '往前 0.0、往上 0.0、往外 2.0 公分' in O['foot'] or '往前 -0.0、往上 0.0、往外 2.0 公分' in O['foot']); ok('分離會警告', '注意' in O['off']); ok('隱藏騎士', '騎士' not in R['gone'] and '騎士' in a)
ok('噴火點跟著消音器', abs(meta('pipe')['exh'][0][1] - meta('none')['exh'][0][1] - .05) < .001); ok('換材質', R['paint']['前叉']['mats'] == ['gold']); ok('用行號指定', f'改 {LN}' in O['line']); ok('名稱打錯會列出清單', P['bad'].returncode != 0 and '後照鏡' in O['bad'])
sys.exit(bad > 0)
