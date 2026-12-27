"""grid.py id photo fx fy rx ry [--x0 px --x1 px --y0 px --y1 px] [--view side|front|rear] [--clean] [--w 1600]
   Lays a grid in the AUTHORING metres of cars/<id>.py or bikes/<id>.py over a photo, and the outline of the present model (red = edge of the shape, yellow = edge between materials).
   side: (fx,fy) and (rx,ry) = the FRONT and the REAR wheel's hub in the photo's pixels (full size).  front/rear: the same two arguments are two points at the same height with a known distance: give --span metres and --mid 'the x pixel of the centre line' --base 'the y pixel of the ground'.
   --x0.. crop the picture (enlarges the rest). photo = file name inside the vehicle's photo folder. Writes out/grid_<id>.jpg"""
import sys,os,argparse,gzip,struct,json,numpy as np
from PIL import Image,ImageDraw
D=os.path.dirname(os.path.abspath(__file__)); P='./material/dl_photos/x/'
a=argparse.ArgumentParser(); a.add_argument('id'); a.add_argument('photo')
for k in ('fx','fy','rx','ry'): a.add_argument(k,type=float)
for k in ('x0','x1','y0','y1'): a.add_argument('--'+k,type=float)
a.add_argument('--view',default='side'); a.add_argument('--clean',action='store_true'); a.add_argument('--w',type=int,default=1600); a.add_argument('--span',type=float); a.add_argument('--mid',type=float); a.add_argument('--base',type=float); a.add_argument('--out'); a.add_argument('--rider',action='store_true'); o=a.parse_args()
def model(id):
    r=gzip.decompress(open(f'{D}/web/m/{id}.bin','rb').read()); n=struct.unpack('<I',r[:4])[0]; h=json.loads(r[4:4+n]); p=4+n; V=[];F=[];M=[];k=0; m=h['meta']
    for q in h['parts']:
        v,f=q['v'],q['f']; X=np.frombuffer(r,np.uint16,v*3,p).reshape(3,v).T*np.array(q['sc'])+np.array(q['lo']); p+=v*6+v*4; t=np.int32 if q['big'] else np.int16; I=np.cumsum(np.frombuffer(r,t,f*3,p).astype(np.int64)).reshape(-1,3); p+=f*3*(4 if q['big'] else 2)
        if not o.rider and any(s in q['m'] for s in ('skin','cloth','flesh','helmet')): continue
        L=[(X,I)]
        if q['n']=='half': L.append((X*[1,1,-1],I[:,::-1]))
        elif q['n'] in ('wf','wr'):
            i=0 if q['n']=='wf' else 1; R=m['R'][i] if len(m['R'])>1 else m['R'][0]
            if m.get('z'): L=[(X+[m['ax'][i],R,m['z'][i]],I),(X*[1,1,-1]+[m['ax'][i],R,-m['z'][i]],I[:,::-1])]
            else: L=[(X+[m['ax'][i],R,0],I)]
        for x,i in L: V.append(x);F.append(i+k);k+=len(x);M+=[q['m']]*len(i)
    return np.vstack(V),np.vstack(F),np.array(M),m
V,F,M,m=model(o.id); car=not m.get('bike'); im=Image.open(f'{P}{o.id if os.path.isdir(P+o.id) else o.id[:-1]}/photos/{o.photo}').convert('RGB'); W,H=im.size
ax=m['ax']; R=m['R']
if o.view=='side':
    s=(ax[0]-ax[1])/np.hypot(o.fx-o.rx,o.fy-o.ry); sg=1 if o.fx>o.rx else -1; X=lambda px,py:(ax[0]+(px-o.fx)*s*sg); gy=(o.fy+o.ry)/2+((R[0]+R[-1])/2)/s; Y=lambda px,py:(gy-py)*s; iX=lambda x:o.fx+(x-ax[0])/s*sg; iY=lambda y:gy-y/s; ori=np.array([0,0,9. if sg>0 else -9.]); di=np.array([0,0,-1. if sg>0 else 1.]); lab=(lambda x:m['nose']-x) if car else (lambda x:x); axis=0
else:
    s=o.span/abs(o.fx-o.rx); sg=1 if o.view=='rear' else -1; X=lambda px,py:(px-o.mid)*s*sg; Y=lambda px,py:(o.base-py)*s; iX=lambda z:o.mid+z/s*sg; iY=lambda y:o.base-y/s; di=np.array([-1. if o.view=='front' else 1.,0,0]); lab=lambda z:z; axis=2
x0,x1,y0,y1=(o.x0 or 0),(o.x1 or W),(o.y0 or 0),(o.y1 or H); im=im.crop((x0,y0,x1,y1)); k=o.w/(x1-x0); im=im.resize((o.w,int((y1-y0)*k)),Image.LANCZOS); w,h=im.size
if not o.clean:
    import trimesh; st=2; gx,gy2=np.meshgrid(np.arange(0,w,st),np.arange(0,h,st)); PX,PY=x0+gx/k,y0+gy2/k; A=X(PX,PY); B=Y(PX,PY); O=np.zeros((A.size,3)); O[:,axis]=A.ravel(); O[:,1]=B.ravel(); O[:,2 if axis==0 else 0]=-di[2 if axis==0 else 0]*9
    T=trimesh.Trimesh(V,F,process=False); i=T.ray.intersects_first(O,np.repeat(di[None],len(O),0)); u,c=np.unique(M,return_inverse=True); id2=np.where(i>=0,c[i],-1).reshape(A.shape); e=np.zeros(A.shape,bool); s2=e.copy(); e[:,1:]|=id2[:,1:]!=id2[:,:-1]; e[1:]|=id2[1:]!=id2[:-1]; b=id2<0; s2[:,1:]|=b[:,1:]!=b[:,:-1]; s2[1:]|=b[1:]!=b[:-1]; px=np.asarray(im).copy()
    for mask,col in ((e&~s2,(255,220,0)),(s2,(255,0,0))):
        yy,xx=np.nonzero(mask)
        for dx in range(st if col[1] else st+1):
            for dy in range(st if col[1] else st+1): px[np.minimum(yy*st+dy,h-1),np.minimum(xx*st+dx,w-1)]=col
    im=Image.fromarray(px)
d=ImageDraw.Draw(im,'RGBA'); step=.1 if (x1-x0)*s>1.2 else .05
lo,hi=sorted((lab(X(x0,0)),lab(X(x1,0)))); inv=(lambda q:m['nose']-q) if (car and o.view=='side') else (lambda q:q)
for q in np.arange(np.ceil(lo/step)*step,hi,step):
    x=(iX(inv(q))-x0)*k; big=abs(q/(5*step)-round(q/(5*step)))<1e-6; d.line((x,0,x,h),fill=(0,255,255,150 if big else 70),width=1); d.text((x+2,2),f'{q:.2f}',fill=(0,255,255,255),stroke_width=2,stroke_fill=(0,0,0,255))
for q in np.arange(np.ceil(Y(0,y1)/step)*step,Y(0,y0),step):
    y=(iY(q)-y0)*k; big=abs(q/(5*step)-round(q/(5*step)))<1e-6; d.line((0,y,w,y),fill=(0,255,255,150 if big else 70),width=1); d.text((2,y+1),f'{q:.2f}',fill=(0,255,255,255),stroke_width=2,stroke_fill=(0,0,0,255))
f=o.out or f'{D}/out/grid_{o.id}.jpg'; im.save(f,quality=88); print(f,im.size,'photo',(W,H),'m per photo pixel %.5f'%s)
