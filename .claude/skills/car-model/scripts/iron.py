"""把生成模型表面的細波浪和鋸齒邊燙平，折線和圓角不變。car.py 在修比例之後會自動做，要燙哪些零件寫在 parts.py 的 IRON"""
import numpy as np, os, hashlib, mmap
from scipy.spatial import cKDTree
_G=None; CELL=48.      # 一塊 48 公釐見方
_unit=lambda x:x/(np.linalg.norm(x,axis=1)[:,None]+1e-12)
_sum=lambda w,A,B:(A*w[:,:,None]).transpose(0,2,1)@B      # 每個點對它的鄰居加權相加
def _flat(U,N,Q,J,i0,sa,sp,sf):
    """一批點：照附近的面修正。平的地方貼合一片順的曲面，折線的地方沿著折線的方向取平均（圓角留著，鋸齒和波浪去掉）"""
    n=len(J); D=U.take(J,0)-U[i0][:,None]; M=N.take(J,0); c=(M@N[i0][:,:,None])[:,:,0]; r2=(D*D).sum(2); near=(c>-.2)*Q.take(J)
    w=np.exp(-r2/18)*near; T=_sum(w,M,M)/w.sum(1)[:,None,None]; ev,E=np.linalg.eigh(T); a=np.clip((ev[:,1]-.006)/.03,0,1); e=E[:,:,0]; O=np.zeros((n,3))
    k=a>0
    if k.any():      # 折線：沿 e 方向，用垂直方向也靠近的點配二次曲線
        d=D[k]; t=(d@e[k][:,:,None])[:,:,0]; p2=r2[k]-t*t; g=np.exp(-t*t/(2*sa*sa)-p2/(2*sp*sp))*near[k]; B=np.stack([np.ones_like(t),t/sa,(t/sa)**2],2); G=_sum(g,B,B)+np.eye(3)*[1e-6,1e-3,3e-2]; R=_sum(g,B,d); x=np.linalg.solve(G,R)[:,0]; x-=np.einsum('nc,nc->n',x,e[k])[:,None]*e[k]; O[k]+=x*a[k][:,None]
    k=a<1
    if k.any():      # 平面和曲面：只沿著法線動
        d=D[k]; nn=N[i0][k]; u=np.cross(nn,np.where(np.abs(nn[:,:1])<.8,[[1.,0,0]],[[0,1.,0]])); u/=np.linalg.norm(u,axis=1)[:,None]; v=np.cross(nn,u); q=d@np.stack([u,v,nn],2)/sf; x,y,h=q[:,:,0],q[:,:,1],q[:,:,2:]; g=np.exp(-r2[k]/(2*sf*sf)-(1-c[k])/.03)*near[k]; B=np.stack([np.ones_like(x),x,y,x*x,x*y,y*y],2); G=_sum(g,B,B)+np.eye(6)*[1e-6,1e-3,1e-3,2e-2,2e-2,2e-2]; z=np.linalg.solve(G,_sum(g,B,h))[:,0,0]*sf; O[k]+=(nn*z[:,None])*(1-a[k])[:,None]
    return O
def _light(U,N,Q,J,i0,sa,sp,sf):
    """反光方向：平面取附近的平均，折線只沿著折線取平均，反射才不會有鋸齒"""
    D=U.take(J,0)-U[i0][:,None]; M=N.take(J,0); c=(M@N[i0][:,:,None])[:,:,0]; r2=(D*D).sum(2); near=(c>0)*Q.take(J); w=np.exp(-r2/18)*near; T=_sum(w,M,M)/w.sum(1)[:,None,None]; ev,E=np.linalg.eigh(T); a=np.clip((ev[:,1]-.006)/.03,0,1)[:,None]
    t=(D@E[:,:,:1])[:,:,0]; g=np.exp(-t*t/(2*sa*sa)-(r2-t*t)/(2*sp*sp))*near; h=np.exp(-r2/(2*sf*sf)-(1-c)/.02)*near; return _unit(_unit((g[:,None]@M)[:,0])*a+_unit((h[:,None]@M)[:,0])*(1-a))
def _cell(b):
    """算一塊。需要的只有這一塊和周圍的點；這些點和上次完全相同，就只回傳代號，用上次的結果。回傳 (範圍不夠大的代號, 代號, 結果或 None)"""
    W0,U,N,Q,at,grid,known,near,far,(kind,par)=_G; c=grid[0][b]; a0,a1=at[b],at[b+1]; R=32.; lo,hi=W0[a0:a1].min(0),W0[a0:a1].max(0); small=[]; K=near.shape[1]
    while True:      # 周圍要拿多遠：直到每個點的鄰居都在裡面
        m=int(np.ceil(R/CELL)); s=np.concatenate([np.arange(at[q],at[q+1]) for x in range(-m,m+1) for y in range(-m,m+1) for z in range(-m,m+1) if (q:=grid[1].get((c[0]+x,c[1]+y,c[2]+z))) is not None]); w=W0[s]; k=((w>=lo-R)&(w<=hi+R)).all(1); s=s[k]; w=w[k]; i0=np.nonzero((s>=a0)&(s<a1))[0]
        u,n,q=U[s],N[s],Q[s]; key=hashlib.sha1(b''.join(x.tobytes() for x in (w,u,n,q))+repr((a1-a0,int(i0[0]),kind,par,R,K)).encode()).digest(); g=known.get(key)
        if g and g[0]<0: small.append(key); R*=2; continue
        if g: return small,key,None
        kk=min(K,len(s))
        if far[b]==R: J=near[a0:a1,:kk].astype(np.int64); break
        d,J=cKDTree(w,leafsize=32).query(w[i0],k=kk)
        if R>=64 or kk==K and d[:,-1].max()<=R:      # 候選的鄰居只找一次，多找一些，之後幾輪從裡面挑。64 公釐以外的權重等於 0，不必再遠
            if len(s)<65536: near[a0:a1,:kk]=J; far[b]=R
            break
        small.append(key); R*=2
    O=np.zeros((a1-a0,3)); move=np.linalg.norm(u-w,axis=1); slack=move.max()+move[i0]; reach=np.linalg.norm(w[J[:,-1]]-w[i0],axis=1) if kk==K else np.full(len(i0),1e9); tr=None; far2=None if kk<=24 else np.empty(J.shape)      # far2：現在離每個候選多遠（平方），一輪只算一次
    def nearest(h,k):
        """h 這些點現在最近的 k 個：從候選裡挑；候選的範圍不夠確定時才重新找"""
        nonlocal tr
        if k>=kk: return J[h]
        e=far2[h]; o=np.argpartition(e,k-1,axis=1)[:,:k]; c=np.take_along_axis(J[h],o,1); q=np.sqrt(np.take_along_axis(e,o,1).max(1))>reach[h]-slack[h]
        if q.any(): tr=tr or cKDTree(u,leafsize=32); c[q]=tr.query(u[i0[h[q]]],k=k)[1]
        return c
    B=200; cut=lambda g:[g[i:i+B] for i in range(0,len(g),B)]; every=np.arange(a1-a0)      # 一次算少一點，都放得進快取
    if far2 is not None:
        for h in cut(every): e=u.take(J[h],0); e-=u[i0[h]][:,None]; far2[h]=np.einsum('nkc,nkc->nk',e,e)
    if kind=='光': groups=((every,200),)
    else: vary=np.concatenate([1-(n[nearest(h,24)]@n[i0[h]][:,:,None])[:,:,0].min(1) for h in cut(every)]); groups=((np.nonzero(vary<=.03)[0],90),(np.nonzero(vary>.03)[0],260))      # 折線附近要看遠一點
    for g,k in groups:
        for h in cut(g): O[h]=(_light if kind=='光' else _flat)(u,n,q,nearest(h,k),i0[h],*par)
    return small,key,O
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
        d,J=cKDTree(P[idx]).query(P[idx],k=16,distance_upper_bound=5,workers=-1); n=N[idx]; q=np.where(J<len(idx),(n.take(np.minimum(J,len(idx)-1),0)@n[:,:,None])[:,:,0],1.); hot=np.zeros(len(P),bool); hot[idx]=q.min(1)<.96
        if L is not None: l=L[par[k]]; lo=np.full(len(P),9999); hi=np.full(len(P),-1); np.minimum.at(lo,G.ravel(),np.repeat(l,3)); np.maximum.at(hi,G.ravel(),np.repeat(l,3)); hot|=hi>lo
        SIDE=((0,1),(1,2),(2,0)); E=[]      # 先挑出要切的邊再排序，只有它們要找編號
        for i,j in SIDE: a,b=G[:,i],G[:,j]; c=hot[a]|hot[b]; a,b=a[c],b[c]; c=np.linalg.norm(P[a]-P[b],axis=1)>h; a,b=a[c],b[c]; E.append(np.minimum(a,b)*len(P)+np.maximum(a,b))
        key=np.sort(np.concatenate(E))
        if not len(key): break
        key=key[np.r_[True,key[1:]!=key[:-1]]]; E=np.stack([key//len(P),key%len(P)],1); m=np.full(F.shape,-1)
        for x,(i,j) in enumerate(SIDE): a,b=F[:,i],F[:,j]; c=np.nonzero(hot[a]|hot[b])[0]; a,b=a[c],b[c]; w=np.minimum(a,b)*len(P)+np.maximum(a,b); z=np.minimum(np.searchsorted(key,w),len(key)-1); m[c,x]=np.where(key[z]==w,z+len(P),-1)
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
def iron(V,F,pick,times=3,along=6.,across=1.1,flat=5.,most=.8,K=320,store=None):
    """燙平：pick 這些面的表面去掉生成模型留下的細波浪和鋸齒邊，折線和圓角的形狀不變。along 沿折線看多遠、across 折線旁邊看多寬、flat 平面看多遠、most 最多移動（公釐）
    store：記住每一塊結果的檔。改了一個零件，只有它和旁邊的塊要重算，結果和整台重算的相同"""
    global _G; from multiprocessing import get_context; F1=F[pick]; on=np.zeros(len(V),bool); on[F1]=True; idx=np.nonzero(on)[0]; W0=V[idx]
    # 點照位置排順序，面也是：別處多了或少了點，這裡的順序不變，算出來才會一模一樣
    ce=np.floor(W0/CELL).astype(np.int64); o=np.lexsort((W0[:,2],W0[:,1],W0[:,0],ce[:,2],ce[:,1],ce[:,0])); idx,W0,ce=idx[o],W0[o],ce[o]; loc=np.full(len(V),-1); loc[idx]=np.arange(len(idx)); G=loc[F1]; r=G.argmin(1)[:,None]; G=np.take_along_axis(G,(r+[0,1,2])%3,1); G=G[np.lexsort((G[:,2],G[:,1],G[:,0]))]
    at=np.r_[0,np.nonzero((np.diff(ce,axis=0)!=0).any(1))[0]+1,len(idx)]; cs=[tuple(x) for x in ce[at[:-1]].tolist()]; grid=(cs,{c:i for i,c in enumerate(cs)}); U=W0.copy(); old={}; data=None; keep=[]; redo=0; order=np.argsort(-np.diff(at),kind='stable'); share=lambda t,*n:np.frombuffer(mmap.mmap(-1,int(np.prod(n))*np.dtype(t).itemsize),t).reshape(n); near=share(np.uint16,len(idx),K); far=share(float,len(cs))      # 幾個程序共用
    if store and os.path.exists(store): z=np.load(store); data=z['O']; old={x.tobytes():(a,b) for x,a,b in zip(z['key'],z['a'].tolist(),z['b'].tolist())}
    def norm(U):
        T=U[G]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); N=np.stack([np.bincount(G.ravel(),np.repeat(n[:,c],3),len(U)) for c in range(3)],1); l=np.linalg.norm(N,axis=1); N/=l[:,None]+1e-12; z=np.nonzero(l<1e-9)[0]
        if len(z):      # 四周的面都縮成一條線，沒有方向：用相鄰的點的
            g=G[np.isin(G,z).any(1)]; M=np.zeros(U.shape); [np.add.at(M,g[:,a],N[g[:,b]]) for a in range(3) for b in range(3) if a!=b]; m=M[z]; e=np.linalg.norm(m,axis=1); N[z]=np.where(e[:,None]>1e-9,m/np.maximum(e,1e-9)[:,None],[0,1.,0])
        return N,n
    def run(U,N,what):
        nonlocal redo
        global _G; _G=(W0,U,N,Q,at,grid,old,near,far,what); O=np.zeros(U.shape)
        with get_context('fork').Pool(os.cpu_count()) as P:
            for b,(small,key,v) in zip(order,P.imap(_cell,order.tolist(),chunksize=4)):
                keep.extend((x,None) for x in small)
                if v is None: a,e=old[key]; v=data[a:e]
                else: redo+=1
                O[at[b]:at[b+1]]=v; keep.append((key,v))
        return O
    n0=norm(U)[1]; ar=np.linalg.norm(n0,axis=1)/6; Q=np.bincount(G.ravel(),np.repeat(ar,3),len(U)); Q=np.sqrt(np.clip(Q,.05,20))   # 點有多密不影響結果
    for t in range(times): U=U+run(U,norm(U)[0],('面',(along,across,flat))); d=U-W0; l=np.linalg.norm(d,axis=1); U=W0+d*np.minimum(1,most/np.maximum(l,1e-9))[:,None]
    n1=norm(U)[1]; bad=((n0*n1).sum(1)<0)&(ar*3>.3); b=np.unique(G[bad]); U[b]=W0[b]; l=np.linalg.norm(U-W0,axis=1); L=run(U,norm(U)[0],('光',(5.,.7,7.))); print(f'燙平 {len(idx):,} 點，最多移動 {l.max():.2f} 公釐；翻面還原 {bad.sum()}；重算 {redo}／{(times+1)*len(cs)} 塊')
    if store: n=[0 if v is None else len(v) for _,v in keep]; e=np.cumsum([0]+n); np.savez(store+'.new.npz',key=np.frombuffer(b''.join(q for q,_ in keep),np.uint8).reshape(-1,20),a=np.where(n,e[:-1],-1),b=e[1:],O=np.concatenate([v for _,v in keep if v is not None])); os.replace(store+'.new.npz',store)
    O=V.copy(); O[idx]=U; M=np.full(V.shape,np.nan); M[idx]=L; return O,M
def _fit(a):
    """一批代表點：附近同方向的點配一片二次曲面，縫和雕刻線（離曲面遠的）自動不算"""
    S,M,T,s=_H; i0=np.arange(*a); r,J=T.query(S[i0],k=min(int(8*(s/6)**2*2.5)+30,len(S)),distance_upper_bound=2.6*s); bad=J>=len(S); J=np.where(bad,0,J); n=M[i0]; u=np.cross(n,np.where(np.abs(n[:,:1])<.8,[[1.,0,0]],[[0,1.,0]])); u/=np.linalg.norm(u,axis=1)[:,None]; v=np.cross(n,u)
    q=(S[J]-S[i0][:,None])@np.stack([u,v,n],2)/s; c=(M[J]@n[:,:,None])[:,:,0]; x,y,h=q[:,:,0],q[:,:,1],q[:,:,2:]; g0=np.exp(-(x*x+y*y)/2-(1-c)/.008)*~bad; B=np.stack([np.ones_like(x),x,y,x*x,x*y,y*y],2); g=g0; R=np.eye(6)*[1e-6,1e-4,1e-4,2e-3,2e-3,2e-3]
    for t in range(3): z=np.linalg.solve(_sum(g,B,B)+R,_sum(g,B,h))[:,:,0]; g=g0/(1+(((B@z[:,:,None])-h)[:,:,0]*s/.25)**2)
    near=r<12; bend=np.degrees(np.arccos(np.clip(np.where(near&~bad,c,1).min(1),-1,1))); return z,u,v,np.clip((bend-6)/7,0,1)
def _lay(a):
    U,M,S,Q,Z,u,v,c0,T,s=_H; i=np.arange(*a); r,J=T.query(U[i],k=8); D=U[i][:,None]-S[J]; x=(D*u[J]).sum(2)/s; y=(D*v[J]).sum(2)/s; z=Z[J]; h=(z[:,:,0]+z[:,:,1]*x+z[:,:,2]*y+z[:,:,3]*x*x+z[:,:,4]*x*y+z[:,:,5]*y*y)*s-(D*Q[J]).sum(2); gx=z[:,:,1]+2*z[:,:,3]*x+z[:,:,4]*y; gy=z[:,:,2]+z[:,:,4]*x+2*z[:,:,5]*y
    n=Q[J]-gx[:,:,None]*u[J]-gy[:,:,None]*v[J]; w=np.exp(-r*r/72-(1-(Q[J]*M[i][:,None]).sum(2))/.01)+1e-12; W_=w.sum(1); b=(w*(1-c0[J])).sum(1)/W_; k=w[:,:,None]*(1-c0[J])[:,:,None]+1e-12; m=(k*n).sum(1); m/=np.linalg.norm(m,axis=1)[:,None]; o=(k*h[:,:,None]*Q[J]).sum(1)/k.sum(1)
    l=np.linalg.norm(o,axis=1); e=np.degrees(np.arccos(np.clip((m*M[i]).sum(1),-1,1))); b=b*(1-np.clip((e-4)/4,0,1))*(1-np.clip((l-.7)/.6,0,1)); b=np.where(np.isfinite(b)&np.isfinite(l),b,0)[:,None]; q=M[i]*(1-b)+np.nan_to_num(m)*b; return U[i]+np.nan_to_num(o)*b,q/np.linalg.norm(q,axis=1)[:,None]
def fair(P,F,N,pick,reach=20.,step=6.):
    """大片板件再順一次：燙平只看 5 公釐，生成模型 20–60 公釐長的波浪還在。pick 這些面每 step 公釐取一點，配 reach 公釐寬的曲面，把點和反光方向移過去；折線、圓角、板縫（方向差 4–8 度以上，或離曲面 0.7 公釐以上）不動"""
    global _H; from multiprocessing import get_context; idx=np.unique(F[pick]); idx=idx[~np.isnan(N[idx]).any(1)]; U,M=P[idx],N[idx]; ce=np.round(U/step).astype(np.int64); o=np.lexsort((((U-ce*step)**2).sum(1),ce[:,2],ce[:,1],ce[:,0])); c=ce[o]; f=o[np.r_[True,(np.diff(c,axis=0)!=0).any(1)]]; S,Q=U[f].copy(),M[f].copy(); part=lambda n,k:[(a,min(a+k,n)) for a in range(0,n,k)]; ctx=get_context('fork')
    for t in range(3):      # 前兩輪移代表點，第三輪留下曲面
        T=cKDTree(S); _H=(S,Q,T,reach)
        with ctx.Pool(os.cpu_count()) as p: R=p.map(_fit,part(len(S),600))
        Z,u,v,a=[np.concatenate(x) for x in zip(*R)]
        if t<2: d=Z[:,0]*reach; ok=(np.abs(d)<1.2)&(a<1); n=Q-Z[:,1:2]*u-Z[:,2:3]*v; n/=np.linalg.norm(n,axis=1)[:,None]; w=((1-a)*ok)[:,None]; S=S+Q*d[:,None]*w; Q=Q*(1-w)+n*w; Q/=np.linalg.norm(Q,axis=1)[:,None]
    _H=(U,M,S,Q,Z,u,v,a,cKDTree(S),reach)
    with ctx.Pool(os.cpu_count()) as p: R=p.map(_lay,part(len(U),20000))
    A,B=[np.concatenate(x) for x in zip(*R)]; l=np.linalg.norm(A-U,axis=1); print(f'大片順過 {len(U):,} 點（代表點 {len(S):,}），移動：一般 {np.median(l):.2f}、95% {np.percentile(l,95):.2f}、最多 {l.max():.2f} 公釐'); O,L=P.copy(),N.copy(); O[idx]=A; L[idx]=B; return O,L
