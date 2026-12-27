"""vcmp.py id "src|x,y,z|az,el,dist|fov" [more…] : pairs of a real picture (left) and the model from the same camera (right) -> out/v_<id>.jpg
src   f03 = video frame-03, c1@0.4 = clip-1 at 40 %, p:detail-engine-1 = supplied photo; a crop may follow in per cent: f03[20,10,80,90] (left, top, right, bottom)
x,y,z point the camera looks at, in YOUR FILE'S metres (x back from the nose / front tyre, y up, z to the vehicle's right)
az    0 = from straight ahead, 90 = from the vehicle's right, 180 = from behind, -90 = from its left; el = degrees above the horizon; dist in metres; fov in degrees (vertical)"""
import sys,os,json,math,glob,re,gzip,struct,subprocess
from PIL import Image,ImageDraw
D=os.path.dirname(os.path.abspath(__file__)); X='./material/'; id=sys.argv[1]; W,H=760,400
base=id if os.path.isdir(X+'dl_vid/x/'+id) else id[:-1]
r=gzip.decompress(open(f'{D}/web/m/{id}.bin','rb').read()); n=struct.unpack('<I',r[:4])[0]; xm=json.loads(r[4:4+n])['meta']['nose']; cam={}; pic=[]
for k,a in enumerate(sys.argv[2:]):
    s,t,p,fov=a.split('|'); crop=re.search(r'\[(.+)\]',s); s=re.sub(r'\[.*\]','',s); V=X+f'dl_vid/x/{base}/video/'
    if s[0]=='f': im=Image.open(V+f'frame-{int(s[1:]):02d}.jpg')
    elif s[0]=='c': c,f=s[1:].split('@'); im=Image.open(V+f'clip-{c}.gif'); im.seek(min(im.n_frames-1,int(float(f)*im.n_frames)))
    else: im=Image.open([q for q in sorted(glob.glob(X+f'dl_photos/x/{base}/photos/*')) if os.path.basename(q).startswith(s[2:])][0])
    im=im.convert('RGB')
    if crop: l,u,rr,b=[float(v)/100 for v in crop.group(1).split(',')]; im=im.crop((int(l*im.width),int(u*im.height),int(rr*im.width),int(b*im.height)))
    z=min((W-4)/im.width,(H-4)/im.height); im=im.resize((int(im.width*z),int(im.height*z)),Image.LANCZOS); pic.append((a.split('|')[0],im))
    t=[float(v) for v in t.split(',')]; az,el,di=[float(v) for v in p.split(',')]; az,el=math.radians(az),math.radians(el); T=[xm-t[0],t[1],t[2]]; cam[f'v{k}']=dict(p=[T[0]+di*math.cos(el)*math.cos(az),T[1]+di*math.sin(el),T[2]+di*math.cos(el)*math.sin(az)],t=T,fov=float(fov))
o=f'{D}/out/_v_{id}.jpg'; q=subprocess.run(['node',D+'/shotc.js',id,','.join(cam),o,'nophoto'],capture_output=True,text=True,timeout=110,cwd=D,env={**os.environ,'CAM':json.dumps(cam)})
if not os.path.exists(o): sys.exit(q.stdout+q.stderr[-400:])
m=Image.open(o); S=Image.new('RGB',(W*2,H*len(pic)),'#777'); d=ImageDraw.Draw(S)
for k,(a,im) in enumerate(pic): S.paste(im,(2,k*H+2)); S.paste(m.crop(((k%2)*W,(k//2)*H,(k%2)*W+W,(k//2)*H+H)),(W,k*H)); d.text((6,k*H+6),a,fill='#ff0',stroke_width=2,stroke_fill='#000')
S.save(f'{D}/out/v_{id}.jpg',quality=88); os.remove(o); print(f'{D}/out/v_{id}.jpg')
