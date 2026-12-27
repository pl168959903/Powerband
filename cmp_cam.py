"""cmpj.py out views… : real picture beside the model from the solved camera"""
import sys,os,json,math,gzip,struct,subprocess; sys.path.insert(0,'kit')
import numpy as np, x_cam
from PIL import Image
D=os.getcwd(); out=sys.argv[1]; V=sys.argv[2:]; id=os.environ.get('ID','jet_'); J,C=x_cam.load('jetn'); r=gzip.decompress(open(f'web/m/{id}.bin','rb').read()); n=struct.unpack('<I',r[:4])[0]; nose=json.loads(r[4:4+n])['meta']['nose']; xm=.235+.645; W,H=760,400; cam={}
for k,v in enumerate(V):
    v,*cr=v.split('['); c=C[v]; R=x_cam.rot(*c[:3]); d=np.exp(c[3]); w,h=J['wh'][v]; f=np.exp(c[7])*w; eye=np.array(c[4:7])-R[2]*d
    x0,y0,x1,y1=[float(q) for q in cr[0].rstrip(']').split(',')] if cr else (0,0,w,h); s=max((x1-x0)/W,(y1-y0)/H); cx,cy=(x0+x1)/2,(y0+y1)/2; vw,vh=W*s,H*s
    # aim at the middle of the crop, narrow field: small keystone difference only
    ray=np.array([(cx-w/2-c[8]*w)/f,-(cy-h/2-c[9]*w)/f,1.])@R; L=np.linalg.norm(ray); t=eye+ray/L*d; fov=2*math.degrees(math.atan(vh/2/(f*L))); q=lambda p:[float(p[0]+nose-xm),float(p[1]),float(p[2])]
    cam[f'v{k}']=dict(p=q(eye),t=q(t),fov=fov); im=Image.open(f'material/jetn/{v}.jpg').convert('RGB').crop((int(cx-vw/2),int(cy-vh/2),int(cx+vw/2),int(cy+vh/2))).resize((W,H),Image.LANCZOS); V[k]=im
o=f'{D}/out/_cj.jpg'; q=subprocess.run(['node',D+'/shotc.js',id,','.join(cam),o,'nophoto'],capture_output=True,text=True,timeout=100,env={**os.environ,'CAM':json.dumps(cam)})
if not os.path.exists(o): sys.exit(q.stdout+q.stderr[-500:])
m=Image.open(o); S=Image.new('RGB',(2*W,H*len(V)))
for k,im in enumerate(V): S.paste(im,(0,k*H)); S.paste(m.crop(((k%2)*W,(k//2)*H,(k%2)*W+W,(k//2)*H+H)),(W,k*H))
S.save(out,quality=90); os.remove(o)
