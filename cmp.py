"""cmp.py id [views] [out]: the real vehicle (left) and the model (right) from the same side, one pair under the other. views: side,front,front-3q,rear-3q,rear"""
import sys,glob,os,subprocess
from PIL import Image,ImageDraw,ImageOps
D=os.path.dirname(os.path.abspath(__file__)); P='./material/dl_photos/x/'
id=sys.argv[1]; views=(sys.argv[2] if len(sys.argv)>2 else 'side,front-3q,front,rear-3q,rear').split(','); out=sys.argv[3] if len(sys.argv)>3 else f'{D}/out/cmp_{id}.jpg'; base=id.rstrip('N') if not os.path.isdir(P+id) else id
if not os.path.isdir(P+base): base=id[:-1]
S={'side':'side','left':'left','front-3q':'front','front':'nose','rear-3q':'rear','rear':'back'}; ph=[]
for v in views:
    f=[p for p in sorted(glob.glob(f'{P}{base}/photos/{v}*')) if os.path.basename(p)[len(v):len(v)+1] in '-.' and (v+'-3q' not in p or '3q' in v)]
    if f: ph.append((v,f[0]))
from os import path
flip={}
W,H=760,420; rows=len(ph); sh=Image.new('RGB',(W*2,H*rows),'#777'); d=ImageDraw.Draw(sh)
r=subprocess.run(['node',D+'/shot.js',id,','.join(S[v] for v,_ in ph),f'{D}/out/_c_{id}.jpg','nophoto'],capture_output=True,text=True,timeout=110,cwd=D); m=Image.open(f'{D}/out/_c_{id}.jpg')
for i,(v,p) in enumerate(ph):
    a=Image.open(p).convert('RGB'); a.thumbnail((W-4,H-4)); sh.paste(a,(2,i*H+2)); b=m.crop(((i%2)*760,(i//2)*400,(i%2)*760+760,(i//2)*400+400)); sh.paste(b,(W,i*H+10)); d.text((6,i*H+6),f'{id} {os.path.basename(p)}',fill='#ff0',stroke_width=2,stroke_fill='#000')
sh.save(out,quality=88); print(out, r.stdout.strip().splitlines()[0] if r.stdout else r.stderr[-300:]); os.remove(f'{D}/out/_c_{id}.jpg')
