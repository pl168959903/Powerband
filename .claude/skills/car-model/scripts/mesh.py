"""切零件用的底子：整台車併成一個網格、從某個方向看到哪一面、拍帶刻度的圖、把面分到各個零件。給自己寫的切割程式 import，不能直接執行。
座標：公釐，x 往前、y 往上、z 往右。標籤存在 L（每個面一個整數），名稱在 LAB。
  whole('原檔.glb',2085,'whole.npz')   先做一次；W('whole.npz') 讀回來：V 點 F 面 S 原零件編號 C 顏色 X 面中心 N/NS 方向 A 面積
  pic(w,'右',(小,大,小,大),每像素公釐,'圖.png',sel=要看的面)   方向：左右上下前後
  grow 從種子往外長，停在板縫；cut 照每面的成本分類；tidy 併掉碎塊；smooth 把交界的鋸齒排順"""
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFont
from scipy import sparse
from scipy.sparse.csgraph import connected_components
VIEW=dict(左=((0,1,2),-1,1),右=((0,1,2),1,1),上=((0,2,1),1,1),下=((0,2,1),-1,1),前=((2,1,0),1,-1),後=((2,1,0),-1,1))   # (橫軸,直軸,深度軸),深度方向
class W:
    def __init__(s,f='whole.npz'):
        d=np.load(f); s.V,s.F,s.S,s.C=[d[k] for k in 'VFSC']; s.geo()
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
    (h,v,d),sg,_=VIEW[view]; f=np.arange(len(w.F)) if sel is None else np.nonzero(sel)[0]; X=w.X[f]; k=(X[:,h]>box[0]-9)&(X[:,h]<box[1]+9)&(X[:,v]>box[2]-9)&(X[:,v]<box[3]+9); f=f[k]; T=w.V[w.F[f]]
    WW,H=int((box[1]-box[0])/px),int((box[3]-box[2])/px); Z=np.full(H*WW,-1e9); I=np.full(H*WW,-1); g=[]
    ln=np.maximum(np.ptp(T[:,:,h],1),np.ptp(T[:,:,v],1)); lv=np.clip(np.ceil(np.log2(np.maximum(ln/px*1.3,1))),0,6).astype(int)
    for l in range(7):
        q=np.nonzero(lv==l)[0]
        if not len(q): continue
        m=2**l; b=[(i,j,m-i-j) for i in range(m+1) for j in range(m+1-i)] if m>1 else [(1,1,1),(1,0,0),(0,1,0),(0,0,1)]; b=np.array(b,float); b/=b.sum(1)[:,None]
        for c in b:
            p=(T[q]*c[None,:,None]).sum(1); x=((p[:,h]-box[0])/px).astype(int); y=((box[3]-p[:,v])/px).astype(int); ok=(x>=0)&(x<WW)&(y>=0)&(y<H); r=y[ok]*WW+x[ok]; z=p[ok,d]*sg; o=np.argsort(z); r,z,i=r[o],z[o],f[q[ok]][o]; b2=z>Z[r]; Z[r[b2]]=z[b2]; I[r[b2]]=i[b2]
    return I.reshape(H,WW),Z.reshape(H,WW)
FONT=None
def font(z=13):
    import glob
    return ImageFont.truetype(sorted(glob.glob('/usr/share/fonts/**/*.tt[fc]',recursive=True))[0],z)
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
        for g in range(int(np.ceil(box[0]/100))*100,int(box[1])+1,100): x=(g-box[0])/px; x=WW-x if flip and view!='下' else x; D.text((x+2,1),str(g),fill=(200,60,0),font=f)
        for g in range(int(np.ceil(box[2]/100))*100,int(box[3])+1,100): D.text((1,(box[3]-g)/px+1),str(g),fill=(0,60,200),font=f)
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
    P,F,S,C=map(np.concatenate,(P,F,S,C)); _,i,w=np.unique(np.round(P/1e-2).astype(np.int64),axis=0,return_index=True,return_inverse=True); F=w.ravel()[F]; k=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]); np.savez(out,V=P[i],F=F[k],S=S[k],C=C[k])
from scipy.sparse.csgraph import dijkstra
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
