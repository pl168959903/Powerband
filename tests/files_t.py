"""python3 tests/files_t.py : a vehicle's folder: what comes back from a modelling program is read right, and mistakes are named (JET, about 10 s)"""
import json, os, re, shutil, struct, subprocess as sp, sys, tempfile, numpy as np
H = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(H); sys.path.insert(0, 'kit'); import x_files as X; T = tempfile.mkdtemp(); bad = 0; MIR = '後照鏡.glb'
def ok(n, c, why=''):
    global bad; bad += not c; print('通過' if c else f'失敗 {why}', n)
def copy(n): shutil.copytree('vehicles/jet', f'{T}/{n}'); return f'{T}/{n}'
def run(D): return sp.Popen([sys.executable, '-W', 'ignore', 'kit/x_parts.py', 'bikes/jet.py'], env=dict(os.environ, PYTHONPATH=H + '/kit', OMP_NUM_THREADS='1', NOTWEAK='1', VEH=D, BIN=D + '/x.bin', PARTS=D + '/x.json'), stdout=sp.PIPE, stderr=sp.STDOUT, text=True)
def edit(p, f):
    """change the .glb's description, not its numbers"""
    r = open(p, 'rb').read(); n = struct.unpack('<I', r[12:16])[0]; G = json.loads(r[20:20 + n]); f(G); j = json.dumps(G).encode(); j += b' ' * (-len(j) % 4); open(p, 'wb').write(r[:8] + struct.pack('<II', 12 + 8 + len(j) + len(r) - 20 - n, len(j)) + b'JSON' + j + r[20 + n:])
def stop(p):
    try: X.read(p); return ''
    except SystemExit as e: return str(e)
P = lambda D, f=MIR: f'{D}/parts/{f}'; vol = lambda V, F: (V[F[:, 0]] * np.cross(V[F[:, 1]], V[F[:, 2]])).sum() / 6; V0, F0, M0 = X.read(P('vehicles/jet'))
# one file
D = copy('a'); C0 = open(D + '/car.json').read(); X.put(D, MIR, X.get(D, MIR)); V, F, M = X.read(P(D)); ok('讀出再寫回，形狀不變', len(F) == len(F0) and abs(V.min(0) - V0.min(0)).max() < 2e-6 and abs(V.max(0) - V0.max(0)).max() < 2e-6 and open(D + '/car.json').read() == C0)
def moved(G):
    n = G['nodes'][0]; t = n.pop('translation'); G['nodes'] += [dict(name='空物件', children=[0], translation=[t[0], t[1], 0], scale=[1, 1, -1]), dict(name='外層', children=[1], rotation=[0, 0, 0, 1])]; n['translation'] = [0, 0, t[2]]; n['name'] += '.001'; G['scenes'][0]['nodes'] = [2]
    for m in G['materials']: m['name'] += '.001'
edit(P(D), moved); V, F, M = X.read(P(D)); ok('群組、位移、鏡射、.001 都讀對', abs(V.min(0) - [*V0.min(0)[:2], -V0[:, 2].max()]).max() < 2e-6 and abs(vol(V, F) / vol(V0, F0) - 1) < 1e-3 and set(M) == set(M0))
D = copy('b'); edit(P(D), lambda G: G['materials'][0].update(name='Material')); s = stop(P(D)); ok('不認得的材質會列出來', 'Material' in s and '後照鏡' in s, s)
D = copy('c'); edit(P(D), lambda G: G.update(extensionsRequired=['KHR_draco_mesh_compression'])); s = stop(P(D)); ok('壓縮檔會說明怎麼重存', 'Compression' in s, s)
# whole vehicles, side by side
J = {}; D = copy('same'); J['same'] = run(D)
D = copy('gone'); os.remove(P(D)); J['gone'] = run(D)
D = copy('sides'); m = X.get(D, MIR); os.remove(P(D)); C = X.load(D); C['parts'] = [e for e in C['parts'] if e['file'] != MIR]; X.dump(D, C); X.put(D, '後照鏡.右', m, '中間'); l = m.mirror(); l.V[:, 1] += .05; X.put(D, '後照鏡.左', l, '中間'); C = X.load(D); C['parts'] = [e for e in C['parts'] if e['name'] != '後照鏡']; X.dump(D, C); J['sides'] = run(D)
O = {n: p.communicate()[0] for n, p in J.items()}; R = lambda n: json.load(open(f'{T}/{n}/x.json')); a = R('same'); s = R('sides')
ok('少了檔案會停下來', J['gone'].returncode != 0 and MIR in O['gone']); ok('新檔案自動登記，左右可以不同', '新登記 後照鏡.左.glb（中間）' in O['sides'] and abs(s['後照鏡']['hi'][1] - a['後照鏡']['hi'][1] - .05) < .001 and abs(s['後照鏡']['lo'][2] + a['後照鏡']['hi'][2]) < .001, O['sides'][-300:]); ok('其他零件沒動', all(a[k]['lo'] == s[k]['lo'] and a[k]['hi'] == s[k]['hi'] for k in a if k != '後照鏡'))
shutil.rmtree(T); sys.exit(bad > 0)
