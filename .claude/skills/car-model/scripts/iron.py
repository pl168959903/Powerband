"""把生成模型表面的細波浪和鋸齒邊燙平，折線和圓角不變。car.py 在修比例之後會自動做，要燙哪些零件寫在 parts.py 的 IRON"""
import numpy as np, os
from scipy.spatial import cKDTree
_G=None
def _flat(q):
    """一批點：照附近的面修正。平的地方貼合一片順的曲面，折線的地方沿著折線的方向取平均（圓角留著，鋸齒和波浪去掉）"""
    (U,N,Q,tr),(kk,i0,sa,sp,sf)=_G,q; J=tr.query(U[i0],k=kk)[1]; n=len(J); D=U[J]-U[i0][:,None]; M=N[J]; c=np.einsum('nkc,nc->nk',M,N[i0]); r2=(D*D).sum(2); near=(c>-.2)*Q[J]
    w=np.exp(-r2/18)*near; T=np.einsum('nk,nka,nkb->nab',w,M,M)/w.sum(1)[:,None,None]; ev,E=np.linalg.eigh(T); a=np.clip((ev[:,1]-.006)/.03,0,1); e=E[:,:,0]; O=np.zeros((n,3))
    k=a>0
    if k.any():      # 折線：沿 e 方向，用垂直方向也靠近的點配二次曲線
        d=D[k]; t=np.einsum('nkc,nc->nk',d,e[k]); p2=r2[k]-t*t; g=np.exp(-t*t/(2*sa*sa)-p2/(2*sp*sp))*near[k]; B=np.stack([np.ones_like(t),t/sa,(t/sa)**2],2); G=np.einsum('nk,nka,nkb->nab',g,B,B)+np.eye(3)*[1e-6,1e-3,3e-2]; R=np.einsum('nk,nka,nkc->nac',g,B,d); x=np.linalg.solve(G,R)[:,0]; x-=np.einsum('nc,nc->n',x,e[k])[:,None]*e[k]; O[k]+=x*a[k][:,None]
    k=a<1
    if k.any():      # 平面和曲面：只沿著法線動
        d=D[k]; nn=N[i0][k]; u=np.cross(nn,np.where(np.abs(nn[:,:1])<.8,[[1.,0,0]],[[0,1.,0]])); u/=np.linalg.norm(u,axis=1)[:,None]; v=np.cross(nn,u); x,y,h=[np.einsum('nkc,nc->nk',d,z)/sf for z in (u,v,nn)]; g=np.exp(-r2[k]/(2*sf*sf)-(1-c[k])/.03)*near[k]; B=np.stack([np.ones_like(x),x,y,x*x,x*y,y*y],2); G=np.einsum('nk,nka,nkb->nab',g,B,B)+np.eye(6)*[1e-6,1e-3,1e-3,2e-2,2e-2,2e-2]; z=np.linalg.solve(G,np.einsum('nk,nka,nk->na',g,B,h)[:,:,None])[:,0,0]*sf; O[k]+=(nn*z[:,None])*(1-a[k])[:,None]
    return O
def _light(q):
    """反光方向：平面取附近的平均，折線只沿著折線取平均，反射才不會有鋸齒"""
    (U,N,Q,tr),(kk,i0,sa,sp,sf)=_G,q; J=tr.query(U[i0],k=kk)[1]; D=U[J]-U[i0][:,None]; M=N[J]; c=np.einsum('nkc,nc->nk',M,N[i0]); r2=(D*D).sum(2); near=(c>0)*Q[J]; w=np.exp(-r2/18)*near; T=np.einsum('nk,nka,nkb->nab',w,M,M)/w.sum(1)[:,None,None]; ev,E=np.linalg.eigh(T); a=np.clip((ev[:,1]-.006)/.03,0,1)[:,None]
    t=np.einsum('nkc,nc->nk',D,E[:,:,0]); g=np.exp(-t*t/(2*sa*sa)-(r2-t*t)/(2*sp*sp))*near; h=np.exp(-r2/(2*sf*sf)-(1-c)/.02)*near; unit=lambda x:x/(np.linalg.norm(x,axis=1)[:,None]+1e-12); return unit(unit(np.einsum('nk,nkc->nc',g,M))*a+unit(np.einsum('nk,nkc->nc',h,M))*(1-a))
def _split(F,m):
    """m：每個面三條邊（01 12 20）的中點編號，沒有就是 -1。相鄰的面切在同一點，不會裂開。回傳新的面、來自哪個舊的面"""
    n=(m>=0).sum(1); out=[F[n==0]]; par=[np.nonzero(n==0)[0]]
    def put(i,*T): out.extend(np.stack(t,1) for t in T); par.extend([i]*len(T))
    for r in range(3):       # 轉到固定的樣子
        i=np.nonzero((n==1)&(m[:,r]>=0))[0]; a,b,c=F[i,r],F[i,(r+1)%3],F[i,(r+2)%3]; x=m[i,r]; put(i,(a,x,c),(x,b,c))
        i=np.nonzero((n==2)&(m[:,r]<0))[0]; a,b,c=F[i,r],F[i,(r+1)%3],F[i,(r+2)%3]; y,z=m[i,(r+1)%3],m[i,(r+2)%3]; put(i,(z,y,c),(a,b,y),(a,y,z))
    i=np.nonzero(n==3)[0]; a,b,c=F[i].T; x,y,z=m[i].T; put(i,(a,x,z),(x,b,y),(z,y,c),(x,y,z)); return np.concatenate(out),np.concatenate(par)
def refine(P,V,F,pick,h=2.,times=5,L=None):
    """折線附近的面切細到邊長 h 公釐以內，燙平時才有足夠的點排成一直線。L 有給的話，兩種名稱的交界也切細。P 現在的位置、V 切零件時的位置，一起切。回傳 P、V、F、每個面來自哪個舊的面"""
    par=np.arange(len(F)); n0=len(F)
    for t in range(times):
        k=pick[par]; G=F[k]; on=np.zeros(len(P),bool); on[G]=True; idx=np.nonzero(on)[0]; T=P[G]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); N=np.stack([np.bincount(G.ravel(),np.repeat(c[:,x],3),len(P)) for x in range(3)],1); N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
        d,J=cKDTree(P[idx]).query(P[idx],k=16,distance_upper_bound=5,workers=-1); q=np.where(J<len(idx),np.einsum('nkc,nc->nk',N[idx][np.minimum(J,len(idx)-1)],N[idx]),1.); hot=np.zeros(len(P),bool); hot[idx]=q.min(1)<.96
        if L is not None: l=L[par[k]]; lo=np.full(len(P),9999); hi=np.full(len(P),-1); np.minimum.at(lo,G.ravel(),np.repeat(l,3)); np.maximum.at(hi,G.ravel(),np.repeat(l,3)); hot|=hi>lo
        E=np.concatenate([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]); E=np.sort(E,1); E=np.unique(E[:,0]*len(P)+E[:,1]); E=np.stack([E//len(P),E%len(P)],1); E=E[(hot[E[:,0]]|hot[E[:,1]])&(np.linalg.norm(P[E[:,0]]-P[E[:,1]],axis=1)>h)]
        if not len(E): break
        key=E[:,0]*len(P)+E[:,1]; m=np.full(F.shape,-1)
        for x,(i,j) in enumerate(((0,1),(1,2),(2,0))): a,b=F[:,i],F[:,j]; w=np.minimum(a,b)*len(P)+np.maximum(a,b); z=np.minimum(np.searchsorted(key,w),len(key)-1); m[:,x]=np.where(key[z]==w,z+len(P),-1)
        F,q=_split(F,m); par=par[q]; P=np.r_[P,P[E].mean(1)]; V=np.r_[V,V[E].mean(1)]
    print(f'折線切細 {n0:,} → {len(F):,} 面'); return P,V,F,par
def seams(P,F,L,ok,r=3.5,most=1.2):
    """兩種顏色的交界本來沿著原檔的大三角形走，會有鋸齒：附近同方向的面投票決定名稱，再把交界線排順（最多移 most 公釐，不離開表面）。ok 是可以動的名稱。回傳 新的點、新的名稱"""
    i=np.nonzero(np.isin(L,ok))[0]; T=P[F[i]]; X=T.mean(1); n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); A=np.linalg.norm(n,axis=1); N=n/(A[:,None]+1e-12); l=L[i].copy()
    def edge(l,z):      # z 這些面裡，交界的邊
        g=F[i[z]]; e=np.r_[g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]; key=np.minimum(e[:,0],e[:,1])*len(P)+np.maximum(e[:,0],e[:,1]); o=np.argsort(key,kind='stable'); q=key[o]; j=np.nonzero(q[1:]==q[:-1])[0]; f=np.tile(np.arange(len(g)),3); a,b=f[o[j]],f[o[j+1]]; m=l[z]; k=m[a]!=m[b]; return e[o[j]][k]
    lo=np.full(len(P),9999); hi=np.full(len(P),-1); g=F[i]
    for c in range(3): np.minimum.at(lo,g[:,c],l); np.maximum.at(hi,g[:,c],l)
    e=np.nonzero(hi>lo)[0]
    if not len(e): return P,L
    near=cKDTree(P[e]); box=np.nonzero(np.isfinite(near.query(X,distance_upper_bound=3*r,workers=-1)[0]))[0]; s=box; d,J=cKDTree(X[s]).query(X[s],k=min(60,len(s)),workers=-1); W=np.exp(-d*d/(2*r*r)-(1-np.einsum('nkc,nc->nk',N[s][J],N[s]))/.03)*A[s][J]; names,z=np.unique(l[s],return_inverse=True); K=len(names); was=l.copy(); row=np.arange(len(s))[:,None]*K
    for _ in range(4): z=np.bincount((row+z[J]).ravel(),W.ravel(),len(s)*K).reshape(-1,K).argmax(1)
    l[s]=names[z]
    O=L.copy(); O[i]=l; e=edge(l,s); u,g=np.unique(e,return_inverse=True); g=g.reshape(-1,2); deg=np.bincount(g.ravel(),minlength=len(u)); from scipy.sparse import coo_matrix; M=coo_matrix((np.ones(2*len(g)),(np.r_[g[:,0],g[:,1]],np.r_[g[:,1],g[:,0]])),shape=(len(u),)*2).tocsr(); loc=np.full(len(P),-1); loc[u]=np.arange(len(u)); G=loc[F[i]]; nn=np.zeros((len(u),3)); H=G[s]; h=n[s]; [np.add.at(nn,H[:,c][H[:,c]>=0],h[H[:,c]>=0]) for c in range(3)]; nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12; U=P[u].copy(); fix=deg!=2
    for _ in range(30):
        for f in (.5,-.52): q=(M@U)/np.maximum(deg,1)[:,None]-U; q-=(q*nn).sum(1)[:,None]*nn; q[fix]=0; U+=f*q
    d=U-P[u]; m=np.linalg.norm(d,axis=1); d*=np.minimum(1,most/np.maximum(m,1e-9))[:,None]; R=P.copy(); R[u]+=d; f=i[(G>=0).any(1)]; T=R[F[f]]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); T0=P[F[f]]; c0=np.cross(T0[:,1]-T0[:,0],T0[:,2]-T0[:,0]); bad=np.unique(F[f][(c*c0).sum(1)<=0]); R[bad]=P[bad]; print(f'顏色交界：{(l!=was).sum():,} 個小面換邊，{len(u):,} 點排順'); return R,O
def iron(V,F,pick,times=3,along=6.,across=1.1,flat=5.,most=.8,k=(90,260)):
    """燙平：pick 這些面的表面去掉生成模型留下的細波浪和鋸齒邊，折線和圓角的形狀不變。along 沿折線看多遠、across 折線旁邊看多寬、flat 平面看多遠、most 最多移動（公釐）"""
    global _G; from multiprocessing import get_context; F1=F[pick]; idx=np.unique(F1); loc=np.full(len(V),-1); loc[idx]=np.arange(len(idx)); G=loc[F1]; U=V[idx].copy(); W0=U.copy()
    def norm(U):
        T=U[G]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); N=np.stack([np.bincount(G.ravel(),np.repeat(n[:,c],3),len(U)) for c in range(3)],1); l=np.linalg.norm(N,axis=1); return N/(l[:,None]+1e-12),n
    n0=norm(U)[1]; ar=np.linalg.norm(n0,axis=1)/6; Q=np.bincount(G.ravel(),np.repeat(ar,3),len(U)); Q=np.sqrt(np.clip(Q,.05,20))   # 點有多密不影響結果
    for t in range(times):
        N,_=norm(U); tr=cKDTree(U); near=tr.query(U,k=24,workers=-1)[1]; vary=1-np.einsum('nkc,nc->nk',N[near],N).min(1); jobs=[]
        for sel,kk in ((np.nonzero(vary<=.03)[0],k[0]),(np.nonzero(vary>.03)[0],k[1])):      # 折線附近要看遠一點
            jobs+=[(min(kk,len(U)),sel[i:i+4000],along,across,flat) for i in range(0,len(sel),4000)]
        _G=(U,N,Q,tr)
        with get_context('fork').Pool(os.cpu_count()) as P: R=P.map(_flat,jobs,chunksize=1)
        U=U.copy()
        for q,o in zip(jobs,R): U[q[1]]+=o
        d=U-W0; l=np.linalg.norm(d,axis=1); U=W0+d*np.minimum(1,most/np.maximum(l,1e-9))[:,None]
    n1=norm(U)[1]; bad=((n0*n1).sum(1)<0)&(ar*3>.3); b=np.unique(G[bad]); U[b]=W0[b]; l=np.linalg.norm(U-W0,axis=1); N,_=norm(U); _G=(U,N,Q,cKDTree(U)); print(f'燙平 {len(idx):,} 點，最多移動 {l.max():.2f} 公釐；翻面還原 {bad.sum()}')
    with get_context('fork').Pool(os.cpu_count()) as P: R=P.map(_light,[(min(200,len(U)),np.arange(i,min(i+4000,len(U))),5.,.7,7.) for i in range(0,len(U),4000)],chunksize=1)
    O=V.copy(); O[idx]=U; M=np.full(V.shape,np.nan); M[idx]=np.concatenate(R); return O,M
