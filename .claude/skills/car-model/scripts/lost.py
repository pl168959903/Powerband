"""python3 lost.py 原檔.glb 減面.glb 車代號   減面少了多少：每個零件的表面移了多遠、凹凸少了多少"""
import sys,os; sys.dont_write_bytecode=True; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glb import *
from scipy.spatial import cKDTree
a,o=args(__doc__,3); L=spec(a[2])['length']; A,B=(Model(f,L,o.get('front','+z')).parts for f in a[:2]); R=[]
if len(A)!=len(B): print(f'✗ 零件數不同：{len(A)} → {len(B)}')
def gap(x,T):
    """點到三角形（裡面、邊、角）的距離。以前拿取樣點來算，大零件的取樣點隔 4–5 公釐，會把 0.1 公釐量成 4 公釐"""
    a,b,c=T[:,0],T[:,1],T[:,2]; seg=lambda p,q:np.linalg.norm(x-p-(q-p)*np.clip(((x-p)*(q-p)).sum(1)/np.maximum(((q-p)**2).sum(1),1e-12),0,1)[:,None],axis=1); n=np.cross(b-a,c-a); l=np.linalg.norm(n,axis=1); n=n/np.maximum(l,1e-12)[:,None]; side=lambda p,q:(np.cross(q-p,x-p)*n).sum(1)>=0; d=np.abs(((x-a)*n).sum(1)); return np.where(side(a,b)&side(b,c)&side(c,a)&(l>1e-9),d,np.minimum(np.minimum(seg(a,b),seg(b,c)),seg(c,a)))
def one(g_):
    p,q=A[g_],B[g_]; rng=np.random.default_rng(g_); T,N,ar=tri(p); H,M,br=tri(q); w=ar.sum(); x,i=sample(T,ar,int(np.clip(w/8,4000,40000)),rng); s,t=sample(H,br,int(np.clip(w*1.5,20000,600000)),rng); s,t=np.r_[s,H.mean(1)],np.r_[t,np.arange(len(H))]; d,j=cKDTree(s).query(x,k=12); nj=M[t[j]]; e=np.stack([gap(x,H[t[j[:,c]]]) for c in range(12)],1); k=e.argmin(1); r=np.arange(len(x)); e=e[r,k]; g=np.degrees(np.arccos(np.clip(np.abs((N[i]*nj[r,k]).sum(1)),0,1))); return p['i'],len(T),len(H),np.percentile(e,95),e.max(),(g>25).mean()*100,w
import multiprocessing as mp
with mp.get_context('fork').Pool(min(4,os.cpu_count() or 1)) as P: R=P.map(one,sorted(range(min(len(A),len(B))),key=lambda i:-len(A[i]['F']) if 'F' in A[i] else 0),chunksize=1)   # 每個零件各算各的，同時跑
R=np.array(R); w=R[:,6]; print(f"{int(R[:,1].sum()):,} → {int(R[:,2].sum()):,} 面｜95% 的表面差在 {(R[:,3]*w).sum()/w.sum():.2f} 公釐內，最大 {R[:,4].max():.1f}｜方向差超過 25 度的表面（凹凸變淡）{(R[:,5]*w).sum()/w.sum():.1f}%")
print('少最多的零件，拍近照看這幾個：'); [print(f"  #{int(r[0])} {A[int(r[0])]['name'][:24]}  {int(r[1]):,} → {int(r[2]):,} 面  95% 差 {r[3]:.2f}  最大 {r[4]:.1f}  凹凸變淡 {r[5]:.0f}%") for r in R[np.argsort(-R[:,5]*np.sqrt(w))][:8]]
