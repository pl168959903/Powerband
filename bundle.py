# bundle.py [ids…]: puts the finished models with their colours into the site
import gzip,struct,json,sys,glob,os,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def outward(h,r,o):
    """closed pieces built inside out (steering wheels, splitters, hub tubes): turn their faces and normals round"""
    r=bytearray(r);cnt=0
    for p in h['parts']:
        v,f=p['v'],p['f'];t=np.int32 if p['big'] else np.int16;u=np.uint32 if p['big'] else np.uint16;V=np.frombuffer(r,np.uint16,v*3,o).reshape(3,v).T*np.array(p['sc'])+np.array(p['lo']);nb=np.frombuffer(r,np.uint8,v*4,o+v*6).reshape(4,v).copy();oi=o+v*10
        F=np.cumsum(np.frombuffer(r,t,f*3,oi).astype(np.int64)).astype(u).astype(np.int64).reshape(-1,3);_,w=np.unique(np.round(V/.0004),axis=0,return_inverse=True);w=w.ravel();G=w[F];ok=(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2]);H=G[ok];N=w.max()+1;W=np.zeros((N,3));W[w]=V;bad=np.zeros(N,bool)
        if p['m'] not in('mirror','plate','glass','screen','inside','well') and len(H):
            C=connected_components(coo_matrix((np.ones(len(H)*2),(np.r_[H[:,0],H[:,1]],np.r_[H[:,1],H[:,2]])),(N,N)),False)[1];c=C[H[:,0]];k=np.argsort(c,kind='stable');cs=c[k];b=np.r_[0,np.flatnonzero(np.diff(cs))+1,len(cs)]
            for a,z in zip(b,b[1:]):
                T=H[k[a:z]]
                if len(T)<12:continue
                X=W[np.unique(T)];s=X.max(0)-X.min(0)
                if s.max()<.03:continue
                e=np.sort(np.r_[T[:,:2],T[:,1:],T[:,[2,0]]],1);op=(np.unique(e,axis=0,return_counts=True)[1]==1).mean();A,B,D_=(W[T[:,j]]-X.mean(0) for j in range(3));vol=(A*np.cross(B,D_)).sum()/6;ar=.5*np.linalg.norm(np.cross(B-A,D_-A),axis=1).sum()
                if op<.004 and ar>.0015 and vol<-.01*ar*s.min():bad[C==cs[a]]=True
        if bad.any():
            vb=bad[w];m=vb[F[:,0]];F[m]=F[m][:,[0,2,1]];cnt+=1
            if h.get('nf'):
                l=nb[2].astype(int);x=((nb[0].astype(int)<<4)|(l>>4))/2047.5-1;y=((nb[1].astype(int)<<4)|(l&15))/2047.5-1;z=1-abs(x)-abs(y);xx=np.where(z<0,(1-abs(y))*np.where(x<0,-1,1),x);yy=np.where(z<0,(1-abs(x))*np.where(y<0,-1,1),y);n=-np.stack([xx,yy,z],1);n/=abs(n).sum(1)[:,None];x,y,z=n.T
                q=z<0;a=np.where(q,(1-abs(y))*np.where(x<0,-1,1),x);b=np.where(q,(1-abs(x))*np.where(y<0,-1,1),y);a,b=(np.clip(np.round((g*.5+.5)*4095),0,4095).astype(np.int64) for g in(a,b));new=np.array([a>>4,b>>4,(a&15)<<4|b&15]).astype(np.uint8)
            else:new=(-np.clip(nb[:3].view(np.int8).astype(int),-127,127)).astype(np.int8).view(np.uint8)
            nb[:3,vb]=new[:,vb];nb[3,vb]=np.maximum(nb[3,vb],76)      # their shadow was measured from the inside: at least .6 open
            r[o+v*6:oi]=nb.tobytes();r[oi:oi+f*3*(4 if p['big'] else 2)]=np.diff(F.ravel(),prepend=0).astype(t).tobytes()
        o=oi+f*3*(4 if p['big'] else 2)
    return bytes(r),cnt
D=os.environ.get('SRC','./');O=os.environ.get('OUT','./site/m/');os.makedirs(O,exist_ok=True);T=0
PL=json.load(open('./plates.json'));SC='cyg drg jet krv nmax xmax forza tmax vespa c125'.split()
EY=dict(avent=.970,v8f=1.005,a80=1.060);ids=sys.argv[1:] or sorted(PL);CK=json.load(open('./clk.json'))
for i in ids:
    r=gzip.decompress(open(D+f'web/m/{i}.bin','rb').read());n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);p=D+f'looks/{i}.json';h['look']=json.load(open(p)) if os.path.exists(p) else {}
    r,fx=outward(h,r,4+n);FX=fx and i
    if FX:print(i,fx,end=' ')
    if i in CK: h['meta']['clk']=CK[i]
    if i in EY: h['meta']['eye'][1]=EY[i]
    if i in PL and i not in SC: h['look']['plate']=PL[i]
    j=json.dumps(h,separators=(',',':')).encode();j+=b' '*(-len(j)%4);b=gzip.compress(struct.pack('<I',len(j))+j+r[4+n:],9,mtime=0);open(O+i+'.bin','wb').write(b);T+=len(b)
print(len(ids),'models',round(T/1e6,1),'MB')
