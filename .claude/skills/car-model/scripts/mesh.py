"""切零件用的底子：整台車併成一個網格、從某個方向看到哪一面、拍帶刻度的圖、把面分到各個零件。給自己寫的切割程式 import，不能直接執行。
座標：公釐，x 往前、y 往上、z 往右。標籤存在 L（每個面一個整數），名稱在 LAB。
  whole('原檔.glb',2085,'whole.npz')   先做一次；W('whole.npz') 讀回來：V 點 F 面 S 原零件編號 C 顏色 X 面中心 N/NS 方向 A 面積
  pic(w,'右',(小,大,小,大),每像素公釐,'圖.png',sel=要看的面)   方向：左右上下前後
  grow 從種子往外長，停在板縫；cut 照每面的成本分類；tidy 併掉碎塊；smooth 把交界的鋸齒排順"""
import numpy as np, sys, os, time, hashlib
from concurrent.futures import ThreadPoolExecutor
MEMO=None      # car.py 給一個資料夾，投影就記在那裡
from PIL import Image, ImageDraw, ImageFont
from scipy import sparse
from scipy.sparse.csgraph import connected_components
VIEW=dict(左=((0,1,2),-1,1),右=((0,1,2),1,1),上=((0,2,1),1,1),下=((0,2,1),-1,1),前=((2,1,0),1,-1),後=((2,1,0),-1,1))   # (橫軸,直軸,深度軸),深度方向
class W:
    def __init__(s,f='whole.npz'):
        d=np.load(f); s.V,s.F,s.S,s.C=[d[k] for k in 'VFSC']; s.part=list(d['part']) if 'part' in d else []; s.geo()
    def geo(s):
        V,F=s.V,s.F; T=V[F]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(c,axis=1); s.A=a/2; s.N=c/(a[:,None]+1e-12); s.X=T.mean(1); m=len(F)
        E=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; k=np.sort(E,1); key=k[:,0]*len(V)+k[:,1]; o=np.argsort(key,kind='stable'); q=key[o]; j=np.nonzero(q[1:]==q[:-1])[0]; f=np.tile(np.arange(m),3); s.a,s.b=f[o[j]],f[o[j+1]]; e=E[o[j]]; s.L=np.linalg.norm(V[e[:,0]]-V[e[:,1]],axis=1); s.e=e
        M=sparse.csr_matrix((np.r_[s.L,s.L],(np.r_[s.a,s.b],np.r_[s.b,s.a])),shape=(m,m)); s.M=M; n=s.N*s.A[:,None]
        D=sparse.diags(1/np.maximum(M.sum(1).A1 if hasattr(M.sum(1),'A1') else np.asarray(M.sum(1)).ravel(),1e-9))@M
        q=s.N.copy()
        for _ in range(2): q=.5*q+.5*(D@q); q/=np.linalg.norm(q,axis=1)[:,None]+1e-12
        s.NS=q; d=np.clip((q[s.a]*q[s.b]).sum(1),-1,1); s.ang=np.degrees(np.arccos(d)); s.cav=((s.X[s.b]-s.X[s.a])*q[s.a]).sum(1)>0
def cast(w,view,box,px,sel=None,n=None):
    """每個像素看到的面。box=(橫軸小,橫軸大,直軸小,直軸大)，px 每像素幾公釐"""
    if MEMO:      # 同一個網格、同樣的面、同樣的框：用上次的
        k=hashlib.sha1(repr((view,[float(x) for x in box],px)).encode()+b''.join(np.ascontiguousarray(x).tobytes() for x in (w.V,w.F,*([] if sel is None else [sel])))).hexdigest(); q=f'{MEMO}/{k}.npz'
        if os.path.exists(q): os.utime(q); z=np.load(q); return z['I'],z['Z']
        t=time.time(); I,Z=_cast(w,view,box,px,sel)
        if time.time()-t>.8: os.makedirs(MEMO,exist_ok=True); np.savez(q[:-4]+f'.{os.getpid()}.npz',I=I,Z=Z); os.replace(q[:-4]+f'.{os.getpid()}.npz',q)
        return I,Z
    return _cast(w,view,box,px,sel)
def _cast(w,view,box,px,sel):
    (h,v,d),sg,_=VIEW[view]; f=np.arange(len(w.F)) if sel is None else np.nonzero(sel)[0]; X=w.X[f]; k=(X[:,h]>box[0]-9)&(X[:,h]<box[1]+9)&(X[:,v]>box[2]-9)&(X[:,v]<box[3]+9); f=f[k]; T=w.V[w.F[f]]
    WW,H=int((box[1]-box[0])/px),int((box[3]-box[2])/px); Z=np.full(H*WW,-1e9); I=np.full(H*WW,-1); g=[]
    ln=np.maximum(np.ptp(T[:,:,h],1),np.ptp(T[:,:,v],1)); lv=np.clip(np.ceil(np.log2(np.maximum(ln/px*1.3,1))),0,6).astype(int)
    for l in range(7):                     # 大的面多取幾點，一批一批算，每個像素留最近的
        q=np.nonzero(lv==l)[0]; m=2**l; b=[(i,j,m-i-j) for i in range(m+1) for j in range(m+1-i)] if m>1 else [(1,1,1),(1,0,0),(0,1,0),(0,0,1)]; b=np.array(b,float); b/=b.sum(1)[:,None]; step=max(1,3000000//len(b))
        for o in range(0,len(q),step):
            u=q[o:o+step]; P=T[u]; x=((P[:,:,h]@b.T-box[0])/px).astype(np.int64); y=((box[3]-P[:,:,v]@b.T)/px).astype(np.int64); z=(P[:,:,d]@b.T)*sg; ok=(x>=0)&(x<WW)&(y>=0)&(y<H); r=(y*WW+x)[ok]; z=z[ok]; i=np.broadcast_to(f[u][:,None],ok.shape)[ok]; k=z>Z[r]; r,z,i=r[k],z[k],i[k]; np.maximum.at(Z,r,z); k=z==Z[r]; I[r[k]]=i[k]
    return I.reshape(H,WW),Z.reshape(H,WW)
FONT=None
def font(z=13):
    import glob
    return ImageFont.truetype(sorted(glob.glob('/usr/share/fonts/**/*.[ot]t[fc]',recursive=True),key=lambda f:(not any(k in f.lower() for k in ('cjk','noto','unifont_jp','wqy')),f))[0],z)
def pic(w,view,box,px,out,lab=None,col=None,sel=None,grid=50,mode='shape',ss=1):
    I,Z=cast(w,view,box,px,sel); H,WW=I.shape; (h,v,d),sg,_=VIEW[view]; m=I>=0; L=np.array([.35,.7,.6]); L/=np.linalg.norm(L); q=[0,0,0]; 
    e=np.zeros(3); e[d]=sg; l=np.zeros(3); l[h]=.35; l[v]=.55; l[d]=.75*sg; l/=np.linalg.norm(l); n=w.NS[I[m]]; sh=.25+.75*np.abs(n@l); A=np.full((H,WW,3),235.)
    if mode=='tex': c=w.C[I[m]].astype(float)*1.25+12
    elif lab is not None: c=col[lab[I[m]]]*sh[:,None]
    else: c=np.full((m.sum(),3),205.)*sh[:,None]
    A[m]=c; im=Image.fromarray(np.clip(A,0,255).astype(np.uint8)); D=ImageDraw.Draw(im); f=font(12); flip=view in('左','前','下')
    if grid:
        for g in range(int(np.ceil(box[0]/grid))*grid,int(box[1])+1,grid): x=(g-box[0])/px; D.line([(x,0),(x,H)],fill=(255,120,0) if g%100==0 else (255,205,150)); 
        for g in range(int(np.ceil(box[2]/grid))*grid,int(box[3])+1,grid): y=(box[3]-g)/px; D.line([(0,y),(WW,y)],fill=(0,110,255) if g%100==0 else (150,195,255))
    if flip and view!='下': im=im.transpose(Image.FLIP_LEFT_RIGHT)
    D=ImageDraw.Draw(im)
    if grid:
        step=100 if grid>=50 or min(box[1]-box[0],box[3]-box[2])>400 else 50 if min(box[1]-box[0],box[3]-box[2])>200 else 20
        for g in range(int(np.ceil(box[0]/step))*step,int(box[1])+1,step): x=(g-box[0])/px; x=WW-x if flip and view!='下' else x; D.text((x+2,1),str(g),fill=(200,60,0),font=f)
        for g in range(int(np.ceil(box[2]/step))*step,int(box[3])+1,step): D.text((1,(box[3]-g)/px+1),str(g),fill=(0,60,200),font=f)
    if out: im.save(out)
    return im,I
def tile(ims,out,cols=2):
    a=max(i.size[0] for i in ims); r=[ims[i:i+cols] for i in range(0,len(ims),cols)]; hs=[max(i.size[1] for i in q) for q in r]; o=Image.new('RGB',(a*cols,sum(hs)),'white'); y=0
    for q,hh in zip(r,hs): [o.paste(i,(k*a,y)) for k,i in enumerate(q)]; y+=hh
    o.save(out); print(out,o.size)
def whole(src,length,out='whole.npz',front='+z'):
    """原檔的全部零件併成一個網格，重複的點合起來"""
    import os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from glb import Model
    M=Model(src,length,front); P=[];F=[];S=[];C=[];o=0
    for p in M.parts: P.append(p['P']); F.append(p['F']+o); o+=len(p['P']); S.append(np.full(len(p['F']),p['i'],np.int16)); C.append(M.colours(p).astype(np.uint8))
    P,F,S,C=map(np.concatenate,(P,F,S,C)); _,i,w=np.unique(np.round(P/1e-2).astype(np.int64),axis=0,return_index=True,return_inverse=True); F=w.ravel()[F]; k=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); np.savez(out,V=P[i],F=F[k],S=S[k],C=C[k],part=np.array([str(p['name']) for p in M.parts]))
from scipy.sparse.csgraph import dijkstra
def turned(w,az,el=0):
    """從斜的方向看：az 0＝車頭、90＝右、180＝車尾、-90＝左，el 往上抬幾度。回傳轉過的車，用「右」去看：橫＝畫面右、直＝畫面上"""
    a,e=np.radians(az),np.radians(el); d=np.array([np.cos(a)*np.cos(e),np.sin(e),np.sin(a)*np.cos(e)]); r=np.cross([0,1.,0],d); r/=np.linalg.norm(r); R=np.stack([r,np.cross(d,r),d],1); q=object.__new__(W); q.V,q.X,q.N,q.NS=w.V@R,w.X@R,w.N@R,w.NS@R; q.F,q.S,q.C,q.part=w.F,w.S,w.C,w.part; return q
def spline(P,closed=True,step=1.,corner=35):
    """經過這些點的線，每 step 公釐一點；轉角超過 corner 度的點保持尖角"""
    P=np.array(P,float); n=len(P); D=np.roll(P,-1,0)-P; l=np.linalg.norm(D,axis=1)+1e-9; u=D/l[:,None]; b=np.roll(u,1,0); sharp=np.degrees(np.arccos(np.clip((u*b).sum(1),-1,1)))>corner
    if not closed: sharp[[0,-1]]=True
    m=(np.roll(D,1,0)+D)/(np.roll(l,1)+l)[:,None]; q=[]
    for i in range(n if closed else n-1):
        j=(i+1)%n; a=u[i] if sharp[i] else m[i]; c=u[i] if sharp[j] else m[j]; k=max(1,int(np.ceil(l[i]/step))); t=np.arange(k)[:,None]/k; q.append((2*t**3-3*t**2+1)*P[i]+(t**3-2*t**2+t)*l[i]*a+(3*t**2-2*t**3)*P[j]+(t**3-t**2)*l[i]*c)
    if not closed: q.append(P[-1:])
    return np.concatenate(q)
def snap(w,view,P,reach,closed=True,px=1.,ds=3.):
    """把線吸到旁邊 reach 公釐內的折線或板縫（法線變化最大的地方），線本身保持順"""
    from scipy import ndimage as nd
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(np.r_[P,P[:1]] if closed else P,axis=0),axis=1))]; n=max(8,int(s[-1]/ds)); Q=np.r_[P,P[:1]] if closed else P; g=np.arange(n)*s[-1]/n if closed else np.linspace(0,s[-1],n); q=np.stack([np.interp(g,s,Q[:,c]) for c in (0,1)],1); m='wrap' if closed else 'nearest'; T=nd.gaussian_filter1d(q,1.2,axis=0,mode=m); T=(np.roll(T,-1,0)-np.roll(T,1,0)) if closed else np.gradient(T,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9; N=np.c_[-T[:,1],T[:,0]]
    e=reach+6; b=(q[:,0].min()-e,q[:,0].max()+e,q[:,1].min()-e,q[:,1].max()+e); I,Z=cast(w,view,b,px); A=np.where((I>=0)[...,None],w.NS[np.maximum(I,0)],0.); G=np.zeros(I.shape)
    for c in range(3): a=nd.gaussian_filter(A[...,c],1.); G+=nd.sobel(a,0)**2+nd.sobel(a,1)**2
    G=np.minimum(np.sqrt(G)/8/.12,1); o=np.arange(-reach,reach+.1); x=(q[:,None]+o[None,:,None]*N[:,None]); E=nd.map_coordinates(G,[((b[3]-x[...,1])/px-.5).ravel(),((x[...,0]-b[0])/px-.5).ravel()],order=1,mode='nearest').reshape(n,-1); U=1-E+.12*(o/reach)**2
    if closed: U=np.r_[U,U]
    C=U[0]; back=[]; sh=np.arange(-2,3); K=len(o)
    for i in range(1,len(U)): M=np.stack([np.where((np.arange(K)-j>=0)&(np.arange(K)-j<K),np.roll(C,j)+.07*j*j,1e9) for j in sh]); k=M.argmin(0); back.append(np.arange(K)-sh[k]); C=M.min(0)+U[i]
    k=int(C.argmin()); r=[k]
    for a in back[::-1]: k=int(a[k]); r.append(k)
    r=o[np.array(r[::-1])]; r=np.r_[r[n:n+n//2],r[n//2:n]] if closed else r; r=nd.gaussian_filter1d(r,1.,mode=m); hit=float(np.mean(nd.map_coordinates(G,[((b[3]-(q+r[:,None]*N)[:,1])/px-.5),(((q+r[:,None]*N)[:,0]-b[0])/px-.5)],order=1,mode='nearest')>.35)); return q+r[:,None]*N,hit
def nearline(q,P):
    """點到封閉折線的距離，裡面是負的"""
    from scipy.spatial import cKDTree; from matplotlib.path import Path as MP
    A,B=P,np.roll(P,-1,0); k=max(1,int(np.ceil(np.linalg.norm(B-A,axis=1).max()/2))); M=np.concatenate([A+(B-A)*i/k for i in range(k)]); _,i=cKDTree(M).query(q); i%=len(P); d=np.full(len(q),1e9)
    for j in (i-1,i,(i+1)%len(P)): a,b=A[j],B[j]; v=b-a; t=np.clip(((q-a)*v).sum(1)/((v*v).sum(1)+1e-12),0,1); d=np.minimum(d,np.linalg.norm(a+t[:,None]*v-q,axis=1))
    return np.where(MP(P).contains_points(q),-d,d)
def split(F,c,ab,new):
    """把這些邊（ab 兩端的點，中間的新點編號 new）切開，c 是可能用到這些邊的面。直接改 F，回傳 新增的面、各來自哪一面、動到的面"""
    n=int(max(F[c].max(),ab.max()))+1; ab=np.sort(ab,1); k=ab[:,0].astype(np.int64)*n+ab[:,1]; o=np.argsort(k); k=k[o]; new=new[o]; f=F[c].copy(); m=np.full((len(c),3),-1)
    for e in range(3): a,b=f[:,e],f[:,(e+1)%3]; q=np.minimum(a,b).astype(np.int64)*n+np.maximum(a,b); j=np.minimum(np.searchsorted(k,q),len(k)-1); m[:,e]=np.where(k[j]==q,new[j],-1)
    add=[]; par=[]; cnt=(m>=0).sum(1); st=lambda *x:np.stack(x,1)
    def out(i,*tr):
        F[c[i]]=tr[0]
        for x in tr[1:]: add.append(x); par.append(c[i])
    for e in range(3):
        a,b,d=e,(e+1)%3,(e+2)%3; i=np.nonzero((cnt==1)&(m[:,a]>=0))[0]; A,B,D,M=f[i,a],f[i,b],f[i,d],m[i,a]; out(i,st(A,M,D),st(M,B,D)); i=np.nonzero((cnt==2)&(m[:,d]<0))[0]; A,B,D,M,Q=f[i,a],f[i,b],f[i,d],m[i,a],m[i,b]; out(i,st(M,B,Q),st(A,M,Q),st(A,Q,D))
    i=np.nonzero(cnt==3)[0]; A,B,D=f[i].T; M,Q,R=m[i].T; out(i,st(M,Q,R),st(A,M,R),st(M,B,Q),st(R,Q,D)); return np.concatenate(add),np.concatenate(par),c[cnt>0]
class Grow:
    """會一直變長的陣列，先留好空位"""
    def __init__(s,x,more): s.d=np.empty((len(x)+more,*x.shape[1:]),x.dtype); s.d[:len(x)]=x; s.n=len(x)
    def add(s,x):
        if s.n+len(x)>len(s.d): s.d=np.concatenate([s.d[:s.n],np.empty((len(x)+len(s.d)//4,*s.d.shape[1:]),s.d.dtype)])
        s.d[s.n:s.n+len(x)]=x; s.n+=len(x)
    a=property(lambda s:s.d[:s.n])
LAB=['?']
def lid(n):
    if n not in LAB: LAB.append(n)
    return LAB.index(n)
def grow(w,sel,seeds,K=6,r=3.5,a0=10):
    """從種子往外長，遇到折線就很難過去：面板會停在板縫。seeds: [(名稱, 看的方向, 橫, 直)]"""
    f=np.nonzero(sel)[0]; loc=np.full(len(w.F),-1); loc[f]=np.arange(len(f)); k=sel[w.a]&sel[w.b]; a,b=loc[w.a[k]],loc[w.b[k]]
    d=np.linalg.norm(w.X[w.a[k]]-w.X[w.b[k]],axis=1)+.05; g=d*(1+K*(np.minimum(w.ang[k],60)/a0)**2); G=sparse.csr_matrix((np.r_[g,g],(np.r_[a,b],np.r_[b,a])),shape=(len(f),len(f)))
    src=[];lab=[]; cache={}
    for n,view,h,v in seeds:
        if view not in cache:
            (i,j,_),_,_=VIEW[view]; q=w.X[f]; dd=VIEW[view][0][2]; cache[view]=cast(w,view,(q[:,i].min()-3,q[:,i].max()+3,q[:,j].min()-3,q[:,j].max()+3),1.5,sel&(w.NS[:,dd]*VIEW[view][1]>-.05))[0],(q[:,i].min()-3,q[:,j].max()+3)
        I,(x0,y1)=cache[view]; x,y=int((h-x0)/1.5),int((y1-v)/1.5); I_=I[max(0,y-3):y+4,max(0,x-3):x+4]; c=I_[I_>=0]
        if not len(c): print('種子落空',n,view,h,v); continue
        m=loc[np.unique(c)]; src+=list(m); lab+=[lid(n)]*len(m)
    src=np.array(src);lab=np.array(lab); u,i=np.unique(src,return_index=True); L=np.zeros(len(f),int); by=np.zeros(len(f),int); by[u]=lab[i]
    D,_,S=dijkstra(G,directed=False,indices=u,min_only=True,return_predecessors=True); ok=np.isfinite(D); L[ok]=by[S[ok]]; return f,L
def tidy(w,L,keep=60,only=None,times=1):
    """太小的碎塊併給旁邊最長交界的那一塊；keep 平方公釐"""
    for _ in range(times):
        k=L[w.a]==L[w.b]; n,c=connected_components(sparse.coo_matrix((np.ones(k.sum()),(w.a[k],w.b[k])),shape=(len(L),len(L))),directed=False); A=np.bincount(c,w.A); sm=A<keep
        if only is not None: q=np.zeros(n,bool); q[c[only]]=True; sm&=q
        e=~k; a=np.r_[w.a[e],w.b[e]]; b=np.r_[w.b[e],w.a[e]]; l=np.r_[w.L[e],w.L[e]]; m=sm[c[a]]; M=sparse.csr_matrix((l[m],(c[a[m]],c[b[m]])),shape=(n,n)); to=np.asarray(M.argmax(1)).ravel(); has=np.asarray(M.max(1).todense()).ravel()>0; mean=np.zeros(n,int); mean[c]=L; new=np.where(sm&has,mean[to],mean); L=new[c]
    return L
def cut(w,sel,U,lam=1.,a0=12,it=2):
    """把每個面分到成本 U[面,類] 最低的一類，交界盡量短、盡量落在折線上（圖割）"""
    import maxflow
    f=np.nonzero(sel)[0]; loc=np.full(len(w.F),-1); loc[f]=np.arange(len(f)); k=sel[w.a]&sel[w.b]; a,b=loc[w.a[k]],loc[w.b[k]]; g=lam*w.L[k]*np.exp(-(w.ang[k]/a0)**2)+.02; Ar=w.A[f]; U=U*Ar[:,None]; L=U.argmin(1); n,K=U.shape
    for t in range(it):
        for c in range(K):
            G=maxflow.Graph[float](n,len(a)); G.add_nodes(n); s=np.full(n,1e12); cur=U[np.arange(n),L].copy(); cur[L==c]=1e12
            G.add_grid_tedges(np.arange(n),np.zeros(n)+cur,U[:,c]); la,lb=L[a],L[b]; same=(la==lb)
            G.add_edges(a[same],b[same],g[same]*(la[same]!=c),g[same]*(la[same]!=c)); d=~same     # 簡化：不同類的鄰居照現況算
            ea=np.zeros(n); np.add.at(ea,a[d],g[d]*(lb[d]!=c)); np.add.at(ea,b[d],g[d]*(la[d]!=c)); eb=np.zeros(n); G.add_grid_tedges(np.arange(n),ea*0+ea,ea*0); G.maxflow(); seg=G.get_grid_segments(np.arange(n)); L=np.where(seg,L,c) if (seg==0).any() else L
    return f,L
def smooth(V,F,L,w,it=14,mx=1.6):
    """兩種材質的交界本來沿著小三角形走，會有鋸齒：沿著交界線把點排順，不離開表面"""
    e=w.e[L[w.a]!=L[w.b]]; n=len(V); deg=np.bincount(e.ravel(),minlength=n); ok=deg==2
    M=sparse.csr_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(n,n)); N=np.zeros((n,3))
    for c in range(3): np.add.at(N,F[:,c],w.N*w.A[:,None])
    N/=np.linalg.norm(N,axis=1)[:,None]+1e-12; i=np.nonzero(ok)[0]; R=M[i]; U=V.copy()
    for t in range(it):
        for f in (.5,-.52):
            q=(R@U)/2-U[i]; q-=(q*N[i]).sum(1)[:,None]*N[i]; U[i]+=f*q
    d=U-V; l=np.linalg.norm(d,axis=1); d*=np.minimum(1,mx/np.maximum(l,1e-9))[:,None]
    # 交界移動時，旁邊的點跟著移一半，三角形才不會翻面
    E=w.e; A=sparse.csr_matrix((np.ones(2*len(E)),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(n,n)); mv=l>0; nb=np.asarray((A@d)/np.maximum(A.sum(1),1)); d2=np.where(mv[:,None],d,nb*.6); print('交界點',mv.sum(),'平均移動 %.2f 最多 %.2f 公釐'%(l[mv].mean(),np.minimum(l,mx).max())); return V+d2
sig=lambda x,m,k:1/(1+np.exp(-np.clip((x-m)/k,-30,30)))
class Cut:
    """切一台車。每個動作都是「選一些面 → 給名稱」；名稱用 parts.py 的標準零件名，材質和減面就自動有了。
    選面：parts(原零件編號…)、named(原零件名稱裡的字…)、has(名稱…)、area(方向,多邊形)、around(x,y) 回傳離軸心多遠、along(點,方向) 回傳沿管子的位置和離中心多遠
    分面：grow 種子長到板縫；two 照亮度或顏色分成兩種；tube 沿中心線找管子；bolts 自己找螺絲；tidy 併碎塊；put 直接指定"""
    def __init__(s,w):
        s.w=w; s.L=np.zeros(len(w.F),int); LAB[:]=['?']; s.fresh()
    parts=lambda s,*i:np.isin(s.S,i)
    def aim(s,view):
        """方向：右左上下前後，或 (az,el) 斜看（見 turned）"""
        if isinstance(view,str): return s.w,view
        c=s.__dict__.setdefault('_turn',{}); c.get(view) or c.__setitem__(view,turned(s.w,*view)); return c[view],'右'
    flip=staticmethod(lambda view,P:(({'左':'右','右':'左'}.get(view,view) if isinstance(view,str) else (-view[0],view[1])),[((-h if view in ('前','後') or not isinstance(view,str) else h),(-v if view in ('上','下') else v)) for h,v in P]))
    def carve(s,regs,fine=6.):
        """沿著畫好的線把三角形切開，交界就是那條線，沒有鋸齒。regs=[(代號, 方向, [(橫,直)…], dict(…))]，回傳 {代號: 線裡面的面}，同一代號會合在一起
        選項：snap 吸到幾公釐內的板縫；both 另一側照做；parts 只切這些原零件；face 面要多朝向你（預設 .05）；depth=(近遠範圍)；corner 尖角的角度。切完面會變多，之前選好的面要重選"""
        w=s.w; V=Grow(w.V.astype(float),900000); F=Grow(w.F,1500000); S,C,L,X,N=[Grow(x,1500000) for x in (w.S,w.C,s.L,w.X,w.N)]; par=Grow(np.arange(len(w.F)),1500000); step=[]; got=[]; todo=[]; s.lines={}
        for k,view,P,*o in regs:
            o=dict(o[0]) if o else {}; todo.append((k,view,P,o))
            if o.get('both'):
                o2=dict(o)
                if 'depth' in o and view in ('左','右'): o2['depth']=(-o['depth'][1],-o['depth'][0])
                todo.append((k,*s.flip(view,P),o2))
        for k,view,P,o in todo:
            q,v=s.aim(view); P=spline(P,corner=o.get('corner',35))
            if o.get('snap'): P,hit=snap(q,v,P,o['snap']); print(f'{k} {view}：{hit:.0%} 在折線上')
            s.lines.setdefault(k,[]).append((view,P)); (i,j,d),sg,_=VIEW[v]; R=np.eye(3)
            if q is not w: a,e=np.radians(view[0]),np.radians(view[1]); dd=np.array([np.cos(a)*np.cos(e),np.sin(e),np.sin(a)*np.cos(e)]); r=np.cross([0,1.,0],dd); r/=np.linalg.norm(r); R=np.stack([r,np.cross(dd,r),dd],1)
            H,Y,D=R[:,i],R[:,j],R[:,d]*sg; lo,hi=P.min(0),P.max(0); h,y=X.a@H,X.a@Y; zone=np.nonzero((h>lo[0]-60)&(h<hi[0]+60)&(y>lo[1]-60)&(y<hi[1]+60))[0]
            def pick():
                x=X.d[zone]; h,y=x@H,x@Y; m=(h>lo[0]-12)&(h<hi[0]+12)&(y>lo[1]-12)&(y<hi[1]+12)&(N.d[zone]@D>o.get('face',.05))
                if 'parts' in o: m&=np.isin(S.d[zone],o['parts'])
                if 'depth' in o: z=x@R[:,d]; m&=(z>o['depth'][0])&(z<o['depth'][1])
                return zone[m]
            def part(ab,t):
                nonlocal zone
                n0=V.n; V.add(V.d[ab[:,0]]*(1-t[:,None])+V.d[ab[:,1]]*t[:,None]); fl=np.zeros(V.n,bool); fl[ab.ravel()]=True; c=zone[fl[F.d[zone]].sum(1)>1]; new,p,ch=split(F.a,c,ab,np.arange(n0,V.n)); f0=F.n; F.add(new); step.append((f0,F.n)); [x.add(x.d[p]) for x in (S,C,L,X,N)]; par.add(p); ch=np.r_[ch,np.arange(f0,F.n)]; zone=np.r_[zone,np.arange(f0,F.n)]; T=V.d[F.d[ch]]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(c,axis=1); N.d[ch]=np.where((a>1e-9)[:,None],c/(a[:,None]+1e-12),N.d[ch]); X.d[ch]=T.mean(1)
            def dist(f): u=np.unique(F.d[f]); z=np.full(V.n,np.nan); z[u]=nearline(np.stack([V.d[u]@H,V.d[u]@Y],1),P); return z
            edges=lambda f:np.unique(np.sort(np.concatenate([F.d[f][:,[0,1]],F.d[f][:,[1,2]],F.d[f][:,[2,0]]]),1),axis=0)
            for _ in range(4):      # 線旁邊的大三角形先切小，彎的地方才會順
                f=pick()
                if not len(f): break
                z=dist(f); e=edges(f); l=np.linalg.norm(V.d[e[:,0]]-V.d[e[:,1]],axis=1); m=(l>fine)&(np.minimum(abs(z[e[:,0]]),abs(z[e[:,1]]))<l)
                if not m.any(): break
                part(e[m],np.full(m.sum(),.5))
            f=pick()
            if not len(f): print('找不到面',k,view); continue
            z=dist(f); e0=edges(f); e=e0; a,b=z[e[:,0]],z[e[:,1]]; m=a*b<0; e,t=e[m],(a/(a-b+1e-30))[m]
            near=np.r_[e,e[:,::-1]]; tt=np.r_[t,1-t]; o_=np.argsort(tt); near,tt=near[o_],tt[o_]; g=tt<.12; u,i0=np.unique(near[g][:,0],return_index=True); mv=near[g][i0]; ts=tt[g][i0]; V.d[u]=V.d[mv[:,0]]*(1-ts[:,None])+V.d[mv[:,1]]*ts[:,None]; z[u]=0      # 很靠近線的點直接移到線上，不切出細長的三角形
            a,b=z[e0[:,0]],z[e0[:,1]]; m=a*b<0; e,t=e0[m],(a/(a-b+1e-30))[m]
            if len(e): part(e,t); z=np.r_[z,np.zeros(V.n-len(z))]
            h=pick(); q_=z[F.d[h]]; ok=~np.isnan(q_).any(1)&(np.nansum(q_,1)<0); got.append((k,h[ok],F.n))
        r={}; P_=par.a
        for k,i,n in got:
            m=np.zeros(F.n,bool); m[i]=True
            for f0,f1 in step:
                if f0>=n: m[f0:f1]=m[P_[f0:f1]]
            r[k]=r[k]|m if k in r else m
        w.V,w.F,w.S,w.C=V.a.copy(),F.a.copy(),S.a.copy(),C.a.copy(); s.L=L.a.copy(); w.geo(); w.cut=True; s.fresh(); print(f'切開：{len(w.F):,} 面'); return r
    def settle(s,a,b,reach=10,lam=6,a0=12):
        """兩個名稱的交界（例如原檔分件的邊）在 reach 公釐內自己貼到折線上"""
        from scipy.spatial import cKDTree
        w=s.w; A,B=s.has(a),s.has(b); k=(A[w.a]&B[w.b])|(B[w.a]&A[w.b])
        if not k.any(): print('沒有交界',a,b); return
        sel=A|B; i=np.nonzero(sel)[0]; d=np.full(len(s.L),1e9); d[i]=cKDTree(w.V[w.e[k]].mean(1)).query(s.X[i],distance_upper_bound=reach+12)[0]; k=d<reach+10; p=np.where(d<reach,.5,np.where(A,1.,0.)); o=s.bi(k,p,lam,a0); s.L[k&o]=lid(a); s.L[k&~o]=lid(b)
    def raised(s,sel,view,width,px=2.):
        """每個面比底下的曲面凸出多少（公釐）：先把比 width 窄的東西抹掉當底"""
        from scipy import ndimage as nd
        q,v=s.aim(view); (i,j,_),sg,_=VIEW[v]; X=q.X[sel]; e=width; b=(X[:,i].min()-e,X[:,i].max()+e,X[:,j].min()-e,X[:,j].max()+e); I,Z=cast(q,v,b,px,sel); Z=Z.copy(); Z[I<0]=np.nan; bad=np.isnan(Z); Z[bad]=Z[tuple(nd.distance_transform_edt(bad,return_distances=False,return_indices=True)[:,bad])]; n=int(width/px)|1; B=nd.gaussian_filter(nd.grey_opening(Z,(n,n)),2); d=np.zeros(len(s.L)); y=((b[3]-X[:,j])/px).astype(int); x=((X[:,i]-b[0])/px).astype(int); d[sel]=q.X[sel][:,_]*sg-B[y,x]; return d
    def circle(s,sel,view,at,r,tol=8):
        """圓管或圓孔的圓心和半徑：at 大概位置、r 大概半徑。只用朝向和圓一致的面"""
        q,v=s.aim(view); (i,j,_),_,_=VIEW[v]; k=np.nonzero(sel&(abs(np.hypot(q.X[:,i]-at[0],q.X[:,j]-at[1])-r)<tol))[0]; x=q.X[k][:,[i,j]]; n=q.N[k][:,[i,j]]; g=np.linalg.norm(n,axis=1); W_=s.A[k]*(g>.8); c=np.array(at,float); R=r
        for _ in range(8): M=np.c_[2*x,np.ones(len(x))]; f=(x*x).sum(1); d=x-c; e=np.hypot(*d.T)-R; ww=np.sqrt(W_/(1+(e/1.5)**2)); u=np.linalg.lstsq(M*ww[:,None],f*ww,rcond=None)[0]; c=u[:2]; R=np.sqrt(max(u[2]+c@c,1))
        print(f'圓心 {c.round(1)} 半徑 {R:.1f}'); return c,float(R)
    def level(s,view,pts,ring=25,**o):
        """抹平一塊凸起（車標、文字）：pts 是比凸起大一點的框，裡面照外面 ring 公釐一圈的曲面補平。skip=(x0,x1,y0,y1) 旁邊這一塊不拿來當參考（鏡頭、凹槽的壁）"""
        from scipy.interpolate import RBFInterpolator
        q,v=s.aim(view); (i,j,d),sg,_=VIEW[v]; V=q.V; P=spline(pts); lo,hi=P.min(0)-ring,P.max(0)+ring; X=q.X; m=(X[:,i]>lo[0])&(X[:,i]<hi[0])&(X[:,j]>lo[1])&(X[:,j]<hi[1])
        if 'parts' in o: m&=np.isin(s.S,o['parts'])
        if 'depth' in o: m&=(X[:,d]>o['depth'][0])&(X[:,d]<o['depth'][1])
        u=np.unique(q.F[m]); z=nearline(V[u][:,[i,j]],P); b=o.get('skip',(0,0,0,0)); h_,v_=V[u][:,i],V[u][:,j]; out=u[(z>0)&(z<ring)&~((h_>b[0])&(h_<b[1])&(v_>b[2])&(v_<b[3]))]; inn=u[z<=0]; pick=out[np.random.default_rng(0).permutation(len(out))[:900]]; f=RBFInterpolator(V[pick][:,[i,j]],V[pick][:,d],smoothing=30,kernel='thin_plate_spline',degree=2); k=np.clip(-z[z<=0]/4,0,1)
        g=np.searchsorted(u,q.F[m]); e=np.r_[g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]; e=np.r_[e,e[:,::-1]]; deg=np.maximum(np.bincount(e[:,0],minlength=len(u)),1); Y=V[u][:,[i,j]].copy(); c=np.nonzero(z<=0)[0]      # 直立的邊壓平後會疊成一條縫：先把裡面的點在平面上攤勻
        for _ in range(60): Y[c]+=.6*k[:,None]*(np.stack([np.bincount(e[:,0],Y[e[:,1],x],len(u)) for x in (0,1)],1)[c]/deg[c,None]-Y[c])
        go=Y[c]-V[inn][:,[i,j]]; dz=f(Y[c])-V[inn][:,d]; ax=np.eye(3)
        if q is not s.w: a=s.w.V[u[:200]]; b=V[u[:200]]; R=np.linalg.lstsq(a-a.mean(0),b-b.mean(0),rcond=None)[0]; ax=R.T
        s.w.V=s.w.V.copy(); s.w.V[inn]+=(dz*k)[:,None]*ax[d]+go[:,:1]*ax[i]+go[:,1:]*ax[j]; print(f'抹平 {len(inn)} 點，最多移 {abs(dz).max():.1f} 公釐'); s.w.cut=True
    def fresh(s):
        """網格改過以後，重新讀位置、方向、顏色"""
        w=s.w; s._turn={}; s.X,s.NS,s.N,s.S,s.A=w.X,w.NS,w.N,w.S,w.A; C=w.C.astype(float); s.C=C; s.lum=C.mean(1); s.gr=C[:,1]-np.maximum(C[:,0],C[:,2]); s.rd=C[:,0]-np.maximum(C[:,1],C[:,2]); s.warm=C[:,0]-C[:,2]; s.az=np.abs(s.X[:,2]); s.side=np.where(s.X[:,2]>0,1,-1); s.out=s.NS[:,2]*s.side
    def named(s,*words): return np.isin(s.S,[i for i,n in enumerate(s.w.part) if any(w in n for w in words)])   # 原檔的零件名稱含有這些字
    has=lambda s,*n:np.isin(s.L,[LAB.index(i) for i in n if i in LAB])
    light=lambda s,at,soft=12:sig(s.lum,at,soft)          # 比 at 亮的程度 0–1；green、red、warmth 同樣是「多像」
    green=lambda s,at=28,soft=6:sig(s.gr,at,soft)
    red=lambda s,at=30,soft=8:sig(s.rd,at,soft)
    warmth=lambda s,at=3,soft=4:sig(s.warm,at,soft)
    def put(s,sel,name): s.L[sel]=lid(name); return sel
    def area(s,view,pts,fold=False):
        """從某個方向看，落在多邊形裡的面；fold=True 左右兩邊一起（用 |z|）"""
        from matplotlib.path import Path as MP
        i,j,_=VIEW[view][0]; q=s.X[:,[i,j]].copy()
        if fold: q=np.where(np.array([i,j])==2,np.abs(q),q)
        return MP(np.array(pts,float)).contains_points(q)
    around=lambda s,x,y:np.hypot(s.X[:,0]-x,s.X[:,1]-y)
    def along(s,p,axis,side=1):
        a=np.array(axis,float)*[1,1,side]; a/=np.linalg.norm(a); Q=s.X-np.array(p,float)*[1,1,side]; t=Q@a; return t,np.linalg.norm(Q-t[:,None]*a,axis=1)
    @staticmethod
    def both(q): return [x for n,v,h,u in q for x in ((n,v,h,u),(n,{'左':'右','右':'左'}.get(v,v),-h if v in '前後' else h,-u if v in '上下' else u))]
    def grow(s,sel,seeds,mirror=False,**k): f,l=grow(s.w,sel,s.both(seeds) if mirror else seeds,**k); s.L[f[l>0]]=l[l>0]
    def bi(s,sel,p,lam=4,a0=14):
        """二選一圖割：p 是像前景的程度 0–1；lam 越大邊界越順、小碎塊越少（公釐）"""
        import maxflow
        w=s.w; f=np.nonzero(sel)[0]; loc=np.full(len(s.S),-1); loc[f]=np.arange(len(f)); k=sel[w.a]&sel[w.b]; a,b=loc[w.a[k]],loc[w.b[k]]; g=lam*w.L[k]*np.exp(-(w.ang[k]/a0)**2)+.02*w.L[k]; A=w.A[f]; q=p[f]
        G=maxflow.Graph[float](len(f),len(a)); G.add_nodes(len(f)); G.add_edges(a,b,g,g); G.add_grid_tedges(np.arange(len(f)),A*q,A*(1-q)); G.maxflow(); o=np.zeros(len(s.S),bool); o[f]=~G.get_grid_segments(np.arange(len(f))); return o
    def two(s,sel,fg,bg,p,lam=4,a0=14):
        k=s.parts(*sel) if isinstance(sel,(tuple,list)) else sel; o=s.bi(k,p,lam,a0); s.L[k&o]=lid(fg)
        if bg: s.L[k&~o]=lid(bg)
        return k&o
    def tidy(s,keep=60,only=None,times=1): s.L[:]=tidy(s.w,s.L,keep,only,times)
    def tube(s,sel,name,segs,seen=None,zmin=60):
        """車架管：segs=[((x,y),(x,y),半徑)…] 是側面看的中心線，兩邊都找；兩點相同＝接頭的圓盤。seen：看得到管子顏色的面（例如 c.gr>25），用它量管子離中線多遠"""
        X,NS=s.X,s.NS; fr=np.zeros(len(s.L),bool)
        for sg in (-1,1):
            k=sel&(X[:,2]*sg>zmin); i0=np.nonzero(k)[0]; n=NS[k]; Z=X[k][:,2]*sg
            for A,B,R in segs:
                A,B=np.array(A,float),np.array(B,float); D=B-A; l=np.linalg.norm(D); D=D/l if l>.1 else np.array([1.,0]); e0=np.array([-D[1],D[0]]); q=X[k][:,:2]-A; t=q@D; e=q@e0; m=(np.abs(e)<5)&(t>-4)&(t<l+4)&(n[:,2]*sg>.75); z=Z[m]
                g=seen[k][m] if seen is not None else np.ones(m.sum(),bool)
                if g.sum()<5 and m.sum(): g=z>np.percentile(z,60)
                if not g.any(): print('找不到管子',sg,A,B); continue
                tt,zz=t[m][g],z[g]; bins=np.linspace(-4,l+4,max(2,int(l/25)+1)); H=[((a+b)/2,np.median(zz[(tt>=a)&(tt<=b)])) for a,b in zip(bins[:-1],bins[1:]) if ((tt>=a)&(tt<=b)).sum()>2]
                if not H: continue
                c,h=np.array(H).T; p=np.polyfit(c,h,1 if len(c)>2 else 0); dz=Z-(np.polyval(p,t)-R); rr=np.hypot(e,dz); rad=((n[:,:2]@e0)*e+n[:,2]*sg*dz)/(rr+1e-6)
                fr[i0[(np.hypot(*q.T)<R)&(np.abs(dz-R)<7) if l<5 else (np.abs(rr-R)<4.5)&(rad>.55)&(t>-3)&(t<l+3)]]=True
        return s.put(fr,name)
    def bolts(s,skip,hand=(),never=(),box=None,name='螺絲',px=.7):
        """螺絲：左右兩面自己找比周圍高一點的小平頂；hand=[(方向,橫,直,半徑)…] 手點的會自己對準最凸的中心。never：這些零件上不放"""
        from scipy import ndimage as nd
        X,NS=s.X,s.NS; lo,hi=np.floor(X.min(0))-3,np.ceil(X.max(0))+3; bx=box or (lo[0],hi[0],lo[1],hi[1]); bb=np.zeros(len(s.L),bool); n0=0; cc={}; sel=~skip; views=list(dict.fromkeys(['右','左']+[q[0] for q in hand])); wide=lambda v:(bx[0],bx[1]) if VIEW[v][0][0]==0 else (lo[2],hi[2])
        with ThreadPoolExecutor(4) as E: C=dict(zip(views,E.map(lambda v:cast(s.w,v,(*wide(v),bx[2],bx[3]),px,sel),views)))      # 幾個方向同時算
        for v,sg in (('右',1),('左',-1)):
            I,Z=C[v]; f=np.where(I<0,-999.,Z); hit=np.zeros(f.shape,int); flat=nd.maximum_filter(f,5)-nd.minimum_filter(f,5)<1.6
            for R in (6,7.5,9,10.5):
                ok=flat&(hit==0)&(I>=0)
                for a in range(16): dy,dx=int(round(np.sin(a*np.pi/8)*R/px)),int(round(np.cos(a*np.pi/8)*R/px)); ok&=f-np.roll(f,(dy,dx),(0,1))>1.3
                hit[ok]=int(R*2)
            lb,n=nd.label(nd.binary_dilation(hit>0,iterations=2))
            for j,o in enumerate(nd.find_objects(lb)):
                m=(lb[o]==j+1)&(hit[o]>0); ar=m.sum()*px*px
                if ar<4 or ar>120: continue
                cy,cx=nd.center_of_mass(m); R=np.median(hit[o][m])/2-1.2; y=bx[3]-(o[0].start+cy)*px; x=bx[0]+(o[1].start+cx)*px; z=float(np.median(Z[o][m])); d=X[:,2]*sg-z; bb|=(np.hypot(X[:,0]-x,X[:,1]-y)<R)&(d>-6)&(d<2)&(NS[:,2]*sg>-.3); n0+=1
        a=np.arange(16)*np.pi/8; miss=[]
        for v,h,y,r in hand:
            (i,j,k_),q,_=VIEW[v]
            if v not in cc: cc[v]=C[v][1],wide(v)[0]
            Z,b0=cc[v]; best=(-9,)
            for dh in np.arange(-6,6.1,px):
                for dy in np.arange(-6,6.1,px):
                    g=lambda R:Z[((bx[3]-y-dy-R*np.sin(a))/px).astype(int),((h+dh+R*np.cos(a)-b0)/px).astype(int)]; c1,c2=g(r*.5),g(r+2.2); sc=np.median(c1)-np.median(c2)-.6*np.std(c1)-.15*np.std(c2)
                    if sc>best[0]: best=(sc,h+dh,y+dy,np.median(c1))
            if best[0]<.25: miss.append((v,h,y)); continue
            z=X[:,k_]*q; bb|=(np.hypot(X[:,i]-best[1],X[:,j]-best[2])<r+.8)&(np.abs(z-best[3])<4)&(NS[:,k_]*q>-.2)
        print(f'螺絲：自己找到 {n0} 顆，手點 {len(hand)} 顆',f'沒有凸起 {miss}' if miss else ''); bb&=~s.has(*never); return s.put(bb,name)
    def left(s):
        """還沒有名稱的面在哪些原零件"""
        k=s.L==0; return {int(i):int(n) for i,n in zip(*np.unique(s.S[k],return_counts=True))}
