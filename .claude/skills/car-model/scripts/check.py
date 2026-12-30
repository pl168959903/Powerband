"""標準檢查：量出以前要使用者用眼睛抓的毛病，再把該看的角度一次拍成一張
  python3 check.py <車> [檔.glb] [照片.jpg …]   沒給檔就用 car.py 做好的 slim.glb。印不超過 15 行，拼圖在 out/make/<車>/標準檢查.jpg，照片排在最後一列
  不拍          只量，約 15 秒
  只拍 車頭,碟盤   只重拍這幾格（名稱就是拼圖上印的），放大成 1100×760
門檻在 LIMIT，是用 H2 的 v1.29.0（使用者抓到毛病的）和 v1.29.1（使用者認可的）定出來的"""
import sys,os,json,struct,re,time,subprocess as sp; sys.dont_write_bytecode=True; import numpy as np
from scipy import ndimage as nd, sparse
from scipy.sparse.csgraph import connected_components
_T={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; _K={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def quat(q): x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
class Car:
    """《模型標準》的 .glb：V 點（公釐）、N 點的反光方向、F 面、G 每個面屬於哪一組；group[i]=(物件, 材質名, 材質)；spot=[(名稱, 位置, 箭頭方向)]。標了 #鏡射 的補上另一邊"""
    def __init__(s,f):
        d=open(f,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); B=d[28+n:]; V=[];N=[];F=[];G=[]; s.group=[]; s.spot=[]; at=0
        def acc(i): a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; t=np.dtype(_T[a['componentType']]); k=_K[a['type']]; w=k*t.itemsize; r=np.ndarray((a['count'],k),t,B,v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride') or w,t.itemsize)); return r/np.iinfo(t).max if a.get('normalized') else r.astype(float) if t.kind=='f' else r
        def walk(i,R,o,mir,up):
            nonlocal at
            q=J['nodes'][i]; M=np.array(q['matrix'],float).reshape(4,4).T if 'matrix' in q else np.eye(4)
            if 'matrix' not in q: M[:3,:3]=quat(q.get('rotation',[0,0,0,1]))*np.array(q.get('scale',[1,1,1])); M[:3,3]=q.get('translation',[0,0,0])
            o=R@M[:3,3]+o; R=R@M[:3,:3]; name=q.get('name',''); mir=mir or '#鏡射' in name; full=name if '#' in name or not up else name+' '+' '.join(re.findall(r'#\S+',up))
            if 'mesh' in q:
                for p in J['meshes'][q['mesh']]['primitives']:
                    v=acc(p['attributes']['POSITION'])@R.T+o; m=acc(p['attributes']['NORMAL'])@R.T; f=acc(p['indices']).reshape(-1,3).astype(np.int64); mt=J['materials'][p['material']] if 'material' in p else {}; s.group.append((full,mt.get('name',''),mt)); g=len(s.group)-1
                    for sg in (1,-1) if mir else (1,): V.append(v*[1,1,sg]*1000); N.append(m*[1,1,sg]); F.append((f if sg>0 else f[:,::-1])+at); G.append(np.full(len(f),g)); at+=len(v)
            elif '#' in name:
                for sg in (1,-1) if mir else (1,): a=R[:,1]/np.linalg.norm(R[:,1]); s.spot.append((name,o*[1,1,sg]*1000,a*[1,1,sg]))
            for c in q.get('children',[]): walk(c,R,o,mir,full)
        for i in J['scenes'][J.get('scene',0)]['nodes']: walk(i,np.eye(3),np.zeros(3),False,'')
        s.V,s.N,s.F,s.G=map(np.concatenate,(V,N,F,G)); s.N/=np.linalg.norm(s.N,axis=1)[:,None]+1e-12; T=s.V[s.F]; c=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); l=np.linalg.norm(c,axis=1); s.A=l/2; s.n=c/(l[:,None]+1e-12); s.X=T.mean(1); s.old=float(J['scenes'][0].get('extras',{}).get('x',0) or 0)
    def of(s,test): return np.isin(s.G,[i for i,g in enumerate(s.group) if test(*g)])
    def rays(s,sel):
        from trimesh import Trimesh; m=Trimesh(s.V,s.F[sel],process=False); V=m.vertices; T=np.asarray(V)[m.faces]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])
        def hit(O,D):      # 走多遠碰到第一個面；沒碰到是 inf
            D=np.broadcast_to(D,O.shape); i=m.ray.intersects_first(O,D); t=np.full(len(O),np.inf); k=i>=0; q=n[i[k]]; t[k]=((T[i[k],0]-O[k])*q).sum(1)/((D[k]*q).sum(1)+1e-30); return t
        return hit
def blobs(m,area):
    """m 這張極座標圖（半徑×角度）裡每一塊的面積和位置，角度頭尾相連"""
    l,n=nd.label(m,np.ones((3,3)))
    for a,b in zip(l[:,0],l[:,-1]):
        if a and b and a!=b: l[l==b]=a
    return sorted(((area[l==i].sum(),i) for i in np.unique(l) if i),reverse=True),l
def turning(c):
    """會轉的零件缺塊：同一個花樣會重複好幾次，有一次和其他次不一樣就是缺了（或多了碎塊）。回傳 [(物件, 哪邊, 重複幾次, 缺的平方公釐, 在半徑, 角度, 多的平方公釐)]"""
    out=[]; NA=1440
    for name in dict.fromkeys(g[0] for g in c.group if re.search('#(前輪|後輪)',g[0]) and '輪胎' not in g[0]):
        k=c.of(lambda a,*_:a==name); ax=[]; w='前輪' if '#前輪' in name else '後輪'; t=c.of(lambda a,*_:'#'+w in a); lo,hi=c.X[t].min(0),c.X[t].max(0); cx,cy=(lo+hi)[:2]/2; z=c.X[:,2]; mid=(z[k].min()+z[k].max())/2 if np.ptp(z[k])<500 else 0
        A=c.A*k; near=A[np.abs(z-mid)<20].sum()/A.sum(); sides=[('',k)] if near>.12 or np.ptp(z[k])<60 else [('右',k&(z>mid)),('左',k&(z<mid))]
        for sd,q in sides:
            if q.sum()<200: continue
            R=np.percentile(np.hypot(c.X[q,0]-cx,c.X[q,1]-cy),99.9); r=np.arange(18,R+3,1.25); th=np.arange(NA)*2*np.pi/NA; rr,tt=np.meshgrid(r,th,indexing='ij'); area=rr*1.25*(2*np.pi/NA); hit=c.rays(q); zs=z[q].max()+50,z[q].min()-50; best=None
            for zz,dz in ((zs[0],-1),(zs[1],1)):
                O=np.stack([cx+rr*np.cos(tt),cy+rr*np.sin(tt),np.full(rr.shape,zz)],2).reshape(-1,3); d=hit(O,np.array([0,0,float(dz)])).reshape(rr.shape); M=np.where(np.isfinite(d),d,400.); fold=[]; ring=np.median(M,1)[:,None]; full=((np.abs(M-ring)<2.5).mean(1)>.8)&(ring[:,0]<400); disc=re.search('碟盤|齒盤',name)
                for n in range(3,49): s=np.roll(M,NA//n if NA%n==0 else round(NA/n),1); fold.append((((np.abs(s-M)<1.5)*area).sum()/area.sum()+n*1e-5,n))
                n=max(fold)[1]; C=np.median(np.stack([np.roll(M,round(NA*i/n),1) for i in range(n)]),0) if disc else np.where(full[:,None],ring,M); miss=nd.binary_opening(M>C+2.5,np.ones((3,3))); more=nd.binary_opening(M<C-2.5,np.ones((3,3))); a,l=blobs(miss,area); b,_=blobs(more,area); big=[x for x in a if x[0]>40]; e=(name,sd,n,sum(x[0] for x in big),0,0,sum(x[0] for x in b if x[0]>40))
                if big: y,x=np.nonzero(l==big[0][1]); v=np.exp(1j*th[x]).mean(); e=(*e[:4],r[y].mean(),np.degrees(np.angle(v)),e[6])
                if best is None or e[3]>best[3]: best=e
            out.append(best)
    return out
def pipes(c):
    """排氣口：從後面沿著箭頭看進去，定位點離管壁幾公釐（孔的半徑是一半的寬度）、方向差幾度、前面有沒有東西擋住"""
    out=[]; hit=c.rays(c.of(lambda a,*_:'#騎士' not in a))
    for name,p,d in c.spot:
        if '#排氣口' not in name: continue
        m=re.search(r'排氣口=(\d+)',name); D=float(m[1]) if m else 50.; u=np.cross(d,[0,0,1.]); u/=np.linalg.norm(u); v=np.cross(d,u); g=np.arange(-1.7*D,1.7*D+.1,1.); a,b=np.meshgrid(g,g,indexing='ij'); O=p+d*150+a.reshape(-1,1)*u+b.reshape(-1,1)*v; s=(150-hit(O,-d)).reshape(a.shape); H=nd.binary_closing(s<-20,np.ones((3,3))); l,n=nd.label(H); best=None; o=len(g)//2; near=nd.distance_transform_edt(l==0,return_indices=True)[1][:,o,o] if n else None
        if n and np.hypot(*(near-o))<.6*D:
            q=l==l[tuple(near)]
            if not (q[0].any() or q[-1].any() or q[:,0].any() or q[:,-1].any()): w=nd.distance_transform_edt(q); best=(w[o,o],w.max(),np.array([a[w==w.max()].mean(),b[w==w.max()].mean()]))      # 離管壁多近、孔最寬的地方的半徑和中心
        turn=None
        if best:
            o=p+u*best[2][0]+v*best[2][1]; Q=c.X-o; t=Q@d; rad=Q-t[:,None]*d; r=np.linalg.norm(rad,axis=1); k=(r<best[1]*1.25)&(t<8)&(t>-70)&((c.n*rad).sum(1)<-.6*r)&(np.abs(c.n@d)<.45)
            if k.sum()>20: w=c.A[k][:,None]; e=np.linalg.eigh((c.n[k]*w).T@c.n[k])[1][:,0]; turn=np.degrees(np.arccos(min(1,abs(e@d))))
        free=hit((p+d*6)[None],d)[0]; out.append((name,best and best[0],best and best[1]*2,D,turn,free))
    return out
SHINY=lambda m:(m.get('pbrMetallicRoughness',{}).get('roughnessFactor',1)<.3 or 'KHR_materials_clearcoat' in m.get('extensions',{}))
PAINT=re.compile('site:(paint|chrome|gloss|carbon|screen)|車漆|第二色|飾條|亮黑')
def weld(c):
    q=np.round(c.V/.02).astype(np.int64); return np.unique(q,axis=0,return_inverse=True)[1].ravel()
def edges(c,W):
    """相鄰的面：a、b 兩個面，va、vb 是那條邊在兩個面各自的點，L 長度"""
    F=c.F; m=len(F); E=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; w=W[E]; sw=w[:,0]>w[:,1]; E[sw]=E[sw][:,::-1]; w=np.sort(w,1); key=w[:,0]*(W.max()+1)+w[:,1]; o=np.argsort(key,kind='stable'); k=key[o]; j=np.nonzero((k[1:]==k[:-1])&(w[o[1:],0]!=w[o[1:],1]))[0]; f=np.tile(np.arange(m),3); a,b=o[j],o[j+1]; return f[a],f[b],E[a],E[b],np.linalg.norm(c.V[E[a,0]]-c.V[E[a,1]],axis=1)
def corners(c,E):
    """稜角：亮面零件上，相鄰兩個面的反光方向突然跳開 5–40 度的邊有多長（每平方公尺幾公尺）；更大的是真的折線，不算"""
    a,b,va,vb,L=E; s=np.array([bool(SHINY(g[2]) or PAINT.search(g[1])) and not re.search('#(前輪|後輪|騎士)',g[0]) for g in c.group]); k=s[c.G[a]]&s[c.G[b]]&(c.G[a]==c.G[b]); u=lambda x:x/(np.linalg.norm(x,axis=1)[:,None]+1e-12); na,nb=[u(c.N[v[k,0]]+c.N[v[k,1]]) for v in (va,vb)]; j=np.degrees(np.arccos(np.clip((na*nb).sum(1),-1,1))); dh=np.degrees(np.arccos(np.clip((c.n[a[k]]*c.n[b[k]]).sum(1),-1,1))); l=L[k]; A=np.bincount(c.G,c.A,len(c.group)); g=c.G[a[k]]; bad=(j>5)&(j<40); by=np.bincount(g,l*bad,len(c.group)); tot=A[s].sum(); fl=(dh>5)&(dh<40)
    return by.sum()/tot*1000,(l*fl).sum()/tot*1000,sorted(((by[i]/A[i]*1000,by[i],c.group[i][0],c.group[i][1]) for i in range(len(A)) if s[i] and A[i]>3000),reverse=True)
def seams(c,E,W):
    """顏色交界像撕裂：交界線有鋸齒，又不在折線上，而且從外面看得到。回傳 [(這種地方有幾公釐長, 物件, 物件, 位置)] 和交界總長"""
    a,b,va,_,L=E; g,h=c.G[a],c.G[b]; vis=np.array([bool(SHINY(x[2]) or PAINT.search(x[1])) and not re.search('#(前輪|後輪|騎士)',x[0]) for x in c.group]); mat=np.unique([x[1] for x in c.group],return_inverse=True)[1]; k=(mat[g]!=mat[h])&(vis[g]|vis[h]); lo=np.minimum(g,h)[k]; hi=np.maximum(g,h)[k]; e=W[va[k]]; n1,n2=c.n[a[k]],c.n[b[k]]; flat=(n1*n2).sum(1)>np.cos(np.radians(12)); M=W.max()+1; pos=np.zeros((M,3)); pos[W]=c.V; key=np.minimum(e[:,0],e[:,1])*M+np.maximum(e[:,0],e[:,1]); o=np.argsort(key); keys=key[o]; nn=n1+n2; nn/=np.linalg.norm(nn,axis=1)[:,None]+1e-12; hit=c.rays(c.of(lambda a,*_:'#騎士' not in a)); mid=pos[e].mean(1); free=np.zeros(len(mid),bool)
    for d in ((0,0,0),(0,0,1),(0,0,-1),(0,.7,0)): q=nn+np.array(d); q/=np.linalg.norm(q,axis=1)[:,None]+1e-12; free|=(hit(mid+nn*1.5,q)>400)&((q*nn).sum(1)>.3)
    out=[]; total=0
    for x,y in np.unique(np.c_[lo,hi],axis=0):
        q=np.unique(np.sort(e[(lo==x)&(hi==y)],1),axis=0); nb={}
        for i,j in q: nb.setdefault(i,[]).append(j); nb.setdefault(j,[]).append(i)
        seen=set()
        def path(i,j):      # 沿著交界走到底，或走到岔路
            P=[i,j]; seen.add((min(i,j),max(i,j)))
            while len(nb[P[-1]])==2:
                n=[t for t in nb[P[-1]] if t!=P[-2]]
                if not n or (min(P[-1],n[0]),max(P[-1],n[0])) in seen: break
                seen.add((min(P[-1],n[0]),max(P[-1],n[0]))); P.append(n[0])
            return np.array(P)
        for i in sorted(nb,key=lambda i:len(nb[i])==2):
            for j in nb[i]:
                if (min(i,j),max(i,j)) in seen: continue
                I=path(i,j); P=pos[I]; dl=np.linalg.norm(np.diff(P,axis=0),axis=1); s=np.r_[0,np.cumsum(dl)]
                if s[-1]<40: continue
                w=o[np.searchsorted(keys,np.minimum(I[1:],I[:-1])*M+np.maximum(I[1:],I[:-1]))]; t=np.arange(0,s[-1],1.); u=np.clip(np.searchsorted(s,t,side='right')-1,0,len(w)-1); Q=np.stack([np.interp(t,s,P[:,d]) for d in range(3)],1); wrap='wrap' if I[0]==I[-1] else 'nearest'; S=nd.gaussian_filter1d(Q,1.5,axis=0,mode=wrap); d=np.diff(S,axis=0); d/=np.linalg.norm(d,axis=1)[:,None]+1e-12; x_=np.cross(d[:-1],d[1:]); turn=np.zeros(len(t)); turn[1:len(d)]=np.degrees(np.arcsin(np.clip((x_*nn[w][u][1:len(d)]).sum(1),-1,1))); f=lambda z:nd.uniform_filter1d(z.astype(float),WIN,mode=wrap); wig=(f(np.abs(turn))-np.abs(f(turn)))*WIN
                bad=(wig>WG)&(f(flat[w][u])>.5)&(f(free[w][u])>.5); total+=s[-1]
                if bad.any(): out.append((int(bad.sum()),c.group[x][0]+'/'+c.group[x][1],c.group[y][0]+'/'+c.group[y][1],Q[bad].mean(0).round()))
    return sorted(out,key=lambda q:-q[0]),total
WIN,WG=61,220      # 看多長一段（公釐）、來回扭超過幾度
LIMIT=dict(缺塊=300,離壁=.6,箭頭=10,稜角=35,撕裂=140)      # 平方公釐、孔半徑的幾倍、度、公尺／平方公尺、公釐。H2 壞的：12810、.22、11、69、245；好的：96、.84、6、17、96
def numbers(f):
    """量五件事，回傳 [(合不合格, 一行字)]"""
    c=Car(f); W=weld(c); E=edges(c,W); o=[]; n0=lambda n:n.split(' #')[0]; say=lambda ok,t:o.append((None if ok is None else bool(ok),t))      # numpy 的 False 不是 False
    t=turning(c); bad=[q for q in t if q[3]>LIMIT['缺塊']]; say(not bad,'轉動零件：'+('、'.join(f'{n0(q[0])}{q[1]} 缺一塊（{q[3]:.0f} 平方公釐，離輪心 {q[4]:.0f} 公釐，車頭方向起 {q[5]:.0f} 度）' for q in bad[:4]) or f'{len(t)} 個都完整'))
    for name,wall,wide,D,turn,free in pipes(c):
        n=n0(name)
        if wall is None: say(False,f'{n}：定位點那裡沒有看到孔，火會從實心的地方噴出來'); continue
        k=wall/(wide/2); ok=k>=LIMIT['離壁'] and (turn is None or turn<=LIMIT['箭頭']) and free>400; say(ok,f'{n}：在孔裡，離管壁 {wall:.0f} 公釐（正中間是 {wide/2:.0f}）'+(f'，方向差 {turn:.0f} 度' if turn is not None else '')+('' if free>400 else f'，前面 {free:.0f} 公釐就被擋住'))
    if not any('#排氣口' in q[0] for q in c.spot): say(None,'沒有排氣口的定位點')
    a,_,l=corners(c,E); say(a<=LIMIT['稜角'],f'亮面的稜角 {a:.0f}（標準 {LIMIT["稜角"]} 以下，H2 是 17）'+('' if a<=LIMIT['稜角'] else '，最多的：'+'、'.join(f'{n0(q[2])} {q[0]:.0f}' for q in sorted(l,key=lambda q:-q[1])[:4])))
    S,T=seams(c,E,W); bad=[q for q in S if q[0]>LIMIT['撕裂']]; at=lambda p:f'前後 {p[0]:.0f} 高 {p[1]:.0f} {"右" if p[2]>0 else "左"}'; say(not bad,'顏色交界：'+('、'.join(f'{q[1]} 和 {q[2]} 像撕裂（{q[0]} 公釐，{at(q[3])}）' for q in bad[:4]) or f'{T/1000:.0f} 公尺都順，最差的一段 {S[0][0] if S else 0} 公釐')); return o,c
def views(c,car,e):
    """每一格：名稱 → (地點, 視角, 相機和狀態)。相機照這台車的大小算"""
    body=~c.of(lambda a,*_:'#騎士' in a); V=c.X[body]/1000; lo,hi=V.min(0),V.max(0); L,H=hi[0]-lo[0],hi[1]; bike=car['kind']!='car'; k=c.of(lambda a,*_:'#前輪' in a); w=c.X[k]/1000; R=np.ptp(w[:,1])/2; ax=(w[:,0].min()+w[:,0].max())/2; zw=0 if bike else hi[2]*.9; P=[(p/1000,d) for n,p,d in c.spot if '#排氣口' in n]; at=lambda t,o,f:dict(at=dict(p=[round(float(a+b),3) for a,b in zip(t,o)],t=[round(float(x),3) for x in t],fov=f)); mid=[0,H*.47,0]; far=L*2.15 if bike else L*2.45; f=21
    def full(d): d=np.array(d,float); return at(mid,d/np.linalg.norm(d)*far,f)
    q=dict(右前=('open','out',full((.6,.13,.8))),左後=('open','out',full((-.62,.2,-.8))),車頭=('open','out',at([ax*.94 if bike else hi[0]-.13*L,H*(.78 if bike else .5),.02],[L*.6,H*.37,L*.3],19)),車尾=('open','out',at([lo[0]+(.2 if bike else .13)*L,H*(.75 if bike else .55),0],[-L*.3,H*.12,-L*.62] if bike else [-L*.5,H*.35,-L*.35],19)))
    for i,x in enumerate((0,.25,.55)): q[f'碟盤{i+1}']=('open','out',dict(at([ax,R,zw+.05],[.63,.09,1.3],20),s=x))
    if P: p,d=P[0]; sd=1 if p[2]>=0 else -1; q['噴火']=('garage','out',dict(at(p,[-.9,.25,.5*sd],28),rpm=6000,bang=1)); q['管口']=('open','out',at(p,[-.62,.18,.42*sd],20))
    for x in q: q[x][2].setdefault('air',dict(time='day',weather='clear'))      # 外形在白天最清楚
    n=dict(air=dict(time='night',weather='clear')); q['頭燈']=('open','out',dict(at([hi[0]-.2*L,H*.65,0],[L*.75,H*.15,L*.22],22),**n)); q['煞車燈']=('open','out',dict(at([lo[0]+.2*L,H*.65,0],[-L*.75,H*.2,-L*.22],22),brk=1,**n)); m=e.get('engine',{}); red=m.get('redline') or m.get('red') or 7000; q['駕駛座']=('open','in',dict(air=dict(time='day',weather='clear'),max=m.get('max') or round(red*1.12/1000)*1000,red=red)); return q
def sheet(car,binf,shots,out,photos=(),size=(600,400),cols=4):
    """用網站自己的程式拍，拼成一張。binf 是轉好的檔；網站資料夾用捷徑複製一份，不動到真的"""
    import tempfile,shutil; from PIL import Image,ImageDraw; from mesh import font; D=tempfile.mkdtemp(); SITE=os.path.realpath(TOOLS+'/site'); os.makedirs(D+'/s/m')
    for x in os.listdir(SITE):
        if x not in ('m','.git'): os.symlink(f'{SITE}/{x}',f'{D}/s/{x}')
    for x in os.listdir(SITE+'/m'):
        if x!=car+'.bin': os.symlink(f'{SITE}/m/{x}',f'{D}/s/m/{x}')
    os.symlink(os.path.abspath(binf),f'{D}/s/m/{car}.bin'); T=3; Q=sorted(enumerate(shots.values()),key=lambda q:(q[1][0]=='open',q[1][2].get('air',{}).get('time')!='night')); cut=[len(Q)*i//T for i in range(T+1)]; J=[[f'{car}:{p}:{v}:{json.dumps(dict(o,tag="q%d"%i,n=8 if j else 16))}' for j,(i,(p,v,o)) in enumerate(Q[x:y])] for x,y in zip(cut,cut[1:]) if y>x];      # 每張之前先畫 8 張讓畫面穩定（剛開的 16 張），和畫 24 張的看不出差別；同一個地點和天氣排在一起
    env=dict(os.environ,SITE=D+'/s',OUT=D,SIZE='%dx%d'%size); R=[sp.Popen(['node',SITE+'/dev/look.mjs',*q],env=env,stdout=sp.PIPE,stderr=sp.STDOUT,text=True) for q in J]; log=''.join(q.communicate()[0] for q in R); ims=[]
    for i,(n,(p,v,_)) in enumerate(shots.items()):
        f=f'{D}/look-{car}-{p}-{v}-q{i}.png'; im=Image.open(f).convert('RGB') if os.path.exists(f) else Image.new('RGB',size,'#600'); ImageDraw.Draw(im).text((8,6),n,font=font(22),fill='white',stroke_width=2,stroke_fill='black'); ims.append(im)
    for f in photos: im=Image.open(f).convert('RGB'); im.thumbnail(size); q=Image.new('RGB',size,'white'); q.paste(im,((size[0]-im.width)//2,(size[1]-im.height)//2)); ims.append(q)
    cols=min(cols,len(ims)); o=Image.new('RGB',(size[0]*cols,size[1]*-(-len(ims)//cols))); [o.paste(m,(i%cols*size[0],i//cols*size[1])) for i,m in enumerate(ims)]; o.save(out,quality=88); shutil.rmtree(D); return [l for l in log.split('\n') if l.strip() and not l.startswith(D)]
ROOT=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../../../../../powerband-cars'); TOOLS=ROOT+'/tools'
if __name__=='__main__':
    t0=time.time(); a=sys.argv[1:]; a and os.path.exists(f'{ROOT}/cars/{a[0]}') or sys.exit(__doc__); car=a[0]; W_=os.environ.get('WORK') or f'{TOOLS}/out/make/{car}'; os.makedirs(W_,exist_ok=True); g=[os.path.abspath(x) for x in a if x.endswith('.glb')]; f=g[0] if g else W_+'/slim.glb'; os.path.exists(f) or sys.exit('先用 car.py 做出 slim.glb，或給一個 .glb'); rd=lambda q:json.load(open(f'{ROOT}/cars/{car}/{q}',encoding='utf8')); spec=rd('car.json'); only=a[a.index('只拍')+1].split(',') if '只拍' in a else None; pic=None; b=f'{W_}/check.bin'
    if '不拍' not in a: pic=sp.Popen(['node','glb.mjs','make',car,f,b,b+'.json'],cwd=TOOLS,stdout=sp.PIPE,stderr=sp.STDOUT,text=True)
    if only: c=Car(f)
    else: o,c=numbers(f); print('標準檢查：'+('合格' if all(k is not False for k,_ in o) else '有毛病，先修好再給使用者看')); [print(('✓ ','✗ ','・ ')[0 if k else 1 if k is False else 2]+t) for k,t in o]; sys.stdout.flush()
    if pic:
        out,_=pic.communicate(); pic.returncode and sys.exit('轉檔失敗：'+out[-600:]); q=views(c,spec,rd('engine/engine.json')); q={n:v for n,v in q.items() if any(n.startswith(x) for x in only)} if only else q; to=W_+('/近照.jpg' if only else '/標準檢查.jpg'); bad=sheet(car,b,q,to,[x for x in a if re.search(r'\.(jpe?g|png|webp)$',x,re.I)],(1100,760) if only else (600,400),2 if only else 4); print('圖：'+to,'　'.join(q)); bad and print('拍圖有問題：',*bad[:3])
    print(f'{time.time()-t0:.0f} 秒')
