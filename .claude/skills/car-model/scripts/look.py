"""python3 look.py 模型.glb 車代號 [front=+z]   收到模型時的檢查：面數、零件怎麼切、破洞、比例、顏色。front 是車頭朝檔案的哪一邊，看圖確認（+z -z +x -x）"""
import sys,os; sys.dont_write_bytecode=True; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glb import *
from scipy.optimize import least_squares; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
a,o=args(__doc__,2); S=spec(a[1]); M=Model(a[0],S['length'],o.get('front','+z')); G=M.parts; J=M.J; rng=np.random.default_rng(0); L=S['length']; num=lambda x:f'{x:,}'; ls=lambda x,n=14:'、'.join(x[:n])+(f' …共 {len(x)} 個' if len(x)>n else '')
if M.long: sys.exit('長的那一邊不是車頭方向，front 給錯了')
faces=sum(len(p['F']) for p in G); T=[tri(p) for p in G]
print(f"{S['name']}｜{M.size/1e6:.1f} MB｜{num(faces)} 面｜{len(G)} 個零件、{len(J.get('materials',[]))} 個材質、{len(J.get('images',[]))} 張貼圖｜軟體 {J['asset'].get('generator','?')}"); print('網站現有：機車 7–12 萬面、汽車 10–24 萬面')
names=[p['name'] for p in G]; serial=sum(bool(re.search(r'(part|mesh|object|node|cube|cylinder)[_\W]*[\da-f-]*$',n,re.I)) or not n for n in names)
if serial>len(G)/2: print(f'・名稱是流水號（{serial}/{len(G)}），零件是什麼要看圖')
hole=[];loose=[]
for p in G:
    _,w=np.unique(np.round(p['P'],3),axis=0,return_inverse=True); q=w.ravel()[p['F']]; n=q.max()+1; e=np.sort(np.r_[q[:,[0,1]],q[:,[1,2]],q[:,[2,0]]],1); _,c=np.unique(e[:,0]*n+e[:,1],return_counts=True); r=(c==1).mean()*100; k=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)),directed=False)[0]
    if r>3: hole.append((r,f"#{p['i']} {r:.1f}%"))
    if k>1: loose.append(f"#{p['i']} {k}")
print('破洞（只有一側有面的邊，超過 3% 才列）：'+(ls([x for _,x in sorted(hole)[::-1]]) or '沒有')); print('一個零件裡有不相連的好幾塊：'+(ls(loose) or '沒有'))
def circle(E,g): f=lambda t:np.hypot(E[:,0]-t[0],E[:,1]-t[1])-t[2]; s=least_squares(f,g,loss='soft_l1',f_scale=1); return s.x,np.percentile(np.abs(f(s.x)),95)
R=[]                                   # round parts, seen from the side
for p,(t,_,ar) in zip(G,T):
    P=p['P']; b=np.ptp(P,0)
    if not (.03*L<b[0]<.45*L and abs(b[0]/b[1]-1)<.08): continue
    c=(P.min(0)+P.max(0))/2; P=np.concatenate([P,sample(t,ar,60000,rng)[0]]); x,y=P[:,0]-c[0],P[:,1]-c[1]; k=((np.arctan2(y,x)/np.pi+1)*90).astype(int)%180; r=np.hypot(x,y); q=np.lexsort((r,k)); q=q[np.r_[k[q][1:]!=k[q][:-1],True]]; s,e=circle(P[q][:,:2],[c[0],c[1],r.max()])
    if e<max(4,.02*s[2]): R.append((p['i'],*s))
W=[r for r in R if r[3]>.055*L and r[2]-r[3]<.02*L]; W=sorted(W,key=lambda r:-r[1]); f=[r for r in W if r[1]>0]; b=[r for r in W if r[1]<0]; how='零件'
if not(f and b) and S['bike']:         # nothing to take out: the tyre's outline in a thin slice through the middle
    A=np.concatenate([t[2] for t in T]); Q,_=sample(np.concatenate([t[0] for t in T]),A,600000,rng); Q=Q[np.abs(Q[:,2])<.05*L]; how='切面'
    def cut(s): q=Q[Q[:,0]*s>.15*L]; E=[]; [E.append(v[np.argmax(v[:,0]*s)][:2]) for h in np.arange(8,.17*L,8) for v in [q[(q[:,1]>=h)&(q[:,1]<h+8)]] if len(v)]; return circle(np.array(E),[s*.35*L,.15*L,.15*L])[0]
    f=[(-1,*cut(1))]; b=[(-1,*cut(-1))]
def row(n,m,r): d=m-r; print(f"  {n}  模型 {m/10:.1f}  實車 {r/10:.1f}  差 {d/10:+.1f} 公分（{d/r*100:+.1f}%）{'  ←' if abs(d/r)>.02 else ''}")
print('比例（放大到實車全長 %.1f 公分；差超過 2%% 標 ←）：'%(L/10)); row('寬    ',M.box[2],S['width']); S['bike'] and print('          （機車的規格寬度多半不含後照鏡，寬一點不算錯）'); row('高    ',M.box[1],S['height'])
if f and b:
    f,b=max(f,key=lambda r:r[3]),max(b,key=lambda r:r[3]); row('軸距  ',f[1]-b[1],S['wheelbase'])
    A=np.concatenate([t[2] for t in T]); Q,_=sample(np.concatenate([t[0] for t in T]),A,900000,rng)
    for n,w,(D,wd) in (('前輪',f,S['tyre'][0]),('後輪',b,S['tyre'][-1])):
        g=np.arctan2(Q[:,1]-w[2],Q[:,0]-w[1]); r=np.hypot(Q[:,0]-w[1],Q[:,1]-w[2]); z=Q[(r>w[3]-50)&(r<w[3]+5)&(g<-1)&(g>-2.1),2]; z=z if S['bike'] else z[z>0]; row(n+'直徑',2*w[3],D)
        if len(z)>200: row(n+'胎寬',np.ptp(np.percentile(z,[.5,99.5])),wd)
    print(f"輪軸（{how}量的，公釐，x 往前 y 往上，原點在車長正中的地面）：前 {f[1]:.0f},{f[2]:.0f}　後 {b[1]:.0f},{b[2]:.0f}")
    rd={r[0] for r in R}; print('圓的零件，可以自己轉：'+(ls([f"#{r[0]}（半徑 {r[3]:.0f}，{'前輪軸' if np.hypot(r[1]-f[1],r[2]-f[2])<25 else '後輪軸' if np.hypot(r[1]-b[1],r[2]-b[2])<25 else '別處'}）" for r in R]) or '沒有'))
    for n,w in (('前',f),('後',b)):    # a full ring round the axle inside a part that is not round: a disc or sprocket stuck to something that must not turn
        for p,(t,N,ar) in zip(G,T):
            c=(p['P'].min(0)+p['P'].max(0))/2
            if p['i'] in rd or np.hypot(c[0]-w[1],c[1]-w[2])<25: continue      # centred on the axle: it turns as a whole
            m=t.mean(1); d=m-[w[1],w[2],0]; r=np.hypot(d[:,0],d[:,1]); k=(np.abs(N[:,2])>.95)&(r>.25*w[3])&(r<.62*w[3]); best=0
            for h in np.unique((m[k,2]//5).astype(int)): j=k&(np.abs(m[:,2]-h*5-2.5)<5); best=max(best,len(np.unique((np.arctan2(d[j,1],d[j,0])*18/np.pi).astype(int)))/36 if j.sum()>30 else 0)
            if best>.85: print(f"・#{p['i']} 有一整圈繞著{n}輪軸的圓盤（碟盤或齒盤），但和不轉的東西連在一起 → 要切開")
else: print('・找不到輪子，量不到軸距和輪徑')
def kind(C):
    x=C.max(1); s=(x-C.min(1))/(x+1e-9); d=x-C.min(1)+1e-9; h=np.where(x==C[:,0],((C[:,1]-C[:,2])/d)%6,np.where(x==C[:,1],(C[:,2]-C[:,0])/d+2,(C[:,0]-C[:,1])/d+4))*60; K=np.where(x<75,'黑',np.where(x<130,'灰','銀白')).astype(object); v=(s>.4)&(x>70); K[v]=np.select([h[v]<18,h[v]<48,h[v]<70,h[v]<170,h[v]<265,h[v]<330],['紅','橙棕','黃','綠','藍','紫'],'紅'); return K
mix=[]
for p,(t,N,ar) in zip(G,T):
    K=kind(M.colours(p)); u={c:ar[K==c].sum()/ar.sum()*100 for c in set(K)}; g=[(v,c) for c,v in u.items() if c!='灰' and v>(12 if c in('黑','銀白') else 3)]
    if len(g)>1: mix.append((ar.sum(),f"#{p['i']}（"+' '.join(f'{c}{v:.0f}%' for v,c in sorted(g)[::-1])+'）'))
print('一個零件混了好幾種顏色，上色前要切開（大的在前）：'+(ls([x for _,x in sorted(mix)[::-1]],10) or '沒有'))
