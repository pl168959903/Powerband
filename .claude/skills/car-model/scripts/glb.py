"""讀 .glb：每個零件換成實車的公釐，x 往前、y 往上、z 往右，地面是 0。只讀，不改檔案。其他程式用"""
import json,struct,io,sys,re,numpy as np
from pathlib import Path
from PIL import Image
CARS=Path(__file__).resolve().parents[5]/'powerband-cars'/'cars'
def spec(car):
    f=CARS/car/'car.json'
    if not f.exists(): sys.exit(f'沒有這台車的資料：{f}。先在 powerband 執行 ./car.sh {car}；新車要先寫 car.json 的 size 和 tyres')
    c=json.loads(f.read_text()); s={k:v*1000 for k,v in c['size'].items()}; s['bike']=c['kind']!='car'; s['name']=c['name']
    s['tyre']=[(int(a)*int(b)/50+float(r)*25.4,int(a)) for a,b,r in (re.match(r'(\d+)/(\d+)\D+([\d.]+)',t).groups() for t in c['tyres'])]; return s
def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
class Model:
    def __init__(s,f,length=None,front='+z'):
        d=open(f,'rb').read(); s.size=len(d)
        if d[:4]!=b'glTF': sys.exit('不是 .glb 檔')
        n=struct.unpack('<I',d[12:16])[0]; s.J=J=json.loads(d[20:20+n]); s.B=d[28+n:]; bad=[e for e in J.get('extensionsRequired',[]) if re.search('draco|meshopt',e)]
        if bad: sys.exit('檔案有壓縮，讀不到：'+'、'.join(bad)+'。請重新輸出，不要勾選壓縮')
        s.parts=[]; [s.walk(i,np.eye(4)) for i in J['scenes'][J.get('scene',0)]['nodes']]
        a=dict(x=0,z=2)[front[1]]; f_=np.zeros(3); f_[a]=1 if front[0]=='+' else -1; u=np.array([0,1.,0]); R=np.array([f_,u,np.cross(f_,u)])
        for p in s.parts: p['P']=p['P']@R.T
        lo=np.min([p['P'].min(0) for p in s.parts],0); hi=np.max([p['P'].max(0) for p in s.parts],0); s.long=int(np.argmax((hi-lo)*[1,0,1])); s.k=length/(hi-lo)[0] if length else 1000.; m=np.array([(lo[0]+hi[0])/2,lo[1],0])
        for p in s.parts: p['P']=(p['P']-m)*s.k
        s.box=(hi-lo)*s.k
    def acc(s,i):
        a=s.J['accessors'][i]; v=s.J['bufferViews'][a['bufferView']]; t={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}[a['componentType']]; k=dict(SCALAR=1,VEC2=2,VEC3=3,VEC4=4)[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); w=k*t().itemsize; st=v.get('byteStride') or w
        r=np.ndarray((a['count'],k),t,s.B,o,(st,t().itemsize)); return r/np.iinfo(t).max if a.get('normalized') else r
    def walk(s,i,M):
        n=s.J['nodes'][i]; L=np.eye(4)
        if 'matrix' in n: L=np.array(n['matrix'],float).reshape(4,4).T
        else: L[:3,:3]=quat(n.get('rotation',[0,0,0,1]))*np.array(n.get('scale',[1,1,1])); L[:3,3]=n.get('translation',[0,0,0])
        M=M@L
        if 'mesh' in n:
            P=[];F=[];U=[];m=[];o=0
            for q in s.J['meshes'][n['mesh']]['primitives']:
                if q.get('mode',4)!=4: continue
                p=s.acc(q['attributes']['POSITION']).astype(float); f=s.acc(q['indices']).reshape(-1,3).astype(np.int64) if 'indices' in q else np.arange(len(p)).reshape(-1,3); P.append(p@M[:3,:3].T+M[:3,3]); F.append(f+o); o+=len(p); U.append(s.acc(q['attributes']['TEXCOORD_0']) if 'TEXCOORD_0' in q['attributes'] else np.zeros((len(p),2))); m+=[q.get('material',-1)]*len(f)
            if P: s.parts.append(dict(i=len(s.parts),name=n.get('name') or s.J['meshes'][n['mesh']].get('name',''),P=np.concatenate(P),F=np.concatenate(F),U=np.concatenate(U),m=np.array(m)))
        for c in n.get('children',[]): s.walk(c,M)
    def colours(s,p):
        """每個面的底色 0–255"""
        C=np.full((len(p['F']),3),200.)
        for m in set(p['m'].tolist())-{-1}:
            k=p['m']==m; b=s.J['materials'][m].get('pbrMetallicRoughness',{}); f=np.array(b.get('baseColorFactor',[1,1,1,1])[:3])**(1/2.2); t=b.get('baseColorTexture')
            if t: v=s.J['bufferViews'][s.J['images'][s.J['textures'][t['index']]['source']]['bufferView']]; o=v.get('byteOffset',0); im=Image.open(io.BytesIO(s.B[o:o+v['byteLength']])).convert('RGB'); im.thumbnail((1024,1024)); im=np.asarray(im); uv=p['U'][p['F'][k]].mean(1)%1; C[k]=im[(uv[:,1]*(im.shape[0]-1)).astype(int),(uv[:,0]*(im.shape[1]-1)).astype(int)]*f
            else: C[k]=255*f
        return C
def tri(p): T=p['P'][p['F']]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(c,axis=1); return T,c/(a[:,None]+1e-20),a/2
def sample(T,a,k,rng):
    i=rng.choice(len(T),k,p=a/a.sum()); s=rng.random((k,2)); q=s.sum(1)>1; s[q]=1-s[q]; return T[i,0]+s[:,:1]*(T[i,1]-T[i,0])+s[:,1:]*(T[i,2]-T[i,0]),i
def args(doc,n):
    o={a.split('=')[0]:a.split('=',1)[1] for a in sys.argv[1:] if '=' in a and not Path(a).exists()}; a=[x for x in sys.argv[1:] if '=' not in x or Path(x).exists()]
    if len(a)<n: sys.exit(doc)
    return a,o
