"""python3 photo.py 模型.glb 車代號 側面照.jpg 前輪x,y,半徑 後輪x,y,半徑 輸出.png [front=+z]
把模型的輪廓（紅線）疊在正側面的照片上，前後輪心對齊。輪子的位置用眼睛看照片估，程式會再校正。用減面後的檔案，比較快。
模型也可以給 car.py 的工作資料夾（tools/out/make/<車>）：直接用修好比例的那一份，輪軸照規格，不用先組車"""
import sys,os; sys.dont_write_bytecode=True; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from glb import *
from PIL import ImageDraw; from scipy import ndimage as nd; from scipy.optimize import least_squares
import subprocess
a,o=args(__doc__,6); S=spec(a[1]); im=Image.open(a[2]).convert('RGB'); K=max(1,round(2400/im.width)); im=im.resize((im.width*K,im.height*K),Image.LANCZOS); A=np.asarray(im).astype(float); H,W=A.shape[:2]; g=nd.gaussian_gradient_magnitude(A.mean(2),2)
def fit(t):
    x,y,r=[float(v)*K for v in t.split(',')]
    for d in (.10,.04):                 # the strongest edge along every ray that leaves the wheel sideways or down
        an=np.radians(np.arange(-15,196,2)); q=np.linspace(1-d,1+d,60)*r; X=x+np.outer(np.cos(an),q); Y=y+np.outer(np.sin(an),q); v=nd.map_coordinates(g,[Y.ravel(),X.ravel()],order=1).reshape(X.shape); j=v.argmax(1); n=np.arange(len(an)); f=lambda s:np.hypot(X[n,j]-s[0],Y[n,j]-s[1])-s[2]; s=least_squares(f,[x,y,r],loss='soft_l1',f_scale=2).x
        if np.median(np.abs(f(s)))>.02*r or abs(s[2]/r-1)>d: print('・輪子邊緣不清楚，用你估的位置'); break
        x,y,r=s
    return x,y,r
F,R=fit(a[3]),fit(a[4]); px=np.hypot(F[0]-R[0],F[1]-R[1])/S['wheelbase']; print(f"照片裡：前輪直徑 {2*F[2]/px/10:.1f} 公分（規格 {S['tyre'][0][0]/10:.1f}），後輪 {2*R[2]/px/10:.1f}（{S['tyre'][-1][0]/10:.1f}）。差超過 2 公分表示照片不是正側面，或輪子沒對準")
if os.path.isdir(a[0]):
    import mesh; d=a[0]; w=mesh.W(d+('/mesh.npz' if os.path.exists(d+'/mesh.npz') else '/whole.npz')); w.V=np.load(d+'/fit.npz')['P'][:len(w.V)]; w.X=w.V[w.F].mean(1); fx=S['wheelbase']/2; rx=-fx; fy,ry=round(S['tyre'][0][0]/2),round(S['tyre'][-1][0]/2); s=1 if F[0]>R[0] else -1; q=complex(s*(F[0]-R[0]),-(F[1]-R[1]))/complex(fx-rx,fy-ry); lo,hi=w.V.min(0)-20,w.V.max(0)+20; m=nd.binary_closing(mesh.cast(w,'右',(lo[0],hi[0],lo[1],hi[1]),2.)[0]>=0,iterations=2)
    yy,xx=np.mgrid[:H,:W]; mm=lambda X,Y:rx+1j*ry+((X-R[0])*s-1j*(Y-R[1]))/q; near=S['width']/2-25; U=w.V[np.random.default_rng(0).permutation(len(w.V))[:400000]]; BG=nd.binary_opening((A.min(2)<215)|(np.ptp(A,2)>25),iterations=2); cx=np.arange(4,W-4,4); cy=np.array([np.argmax(BG[:,x]) if BG[:int(R[1]),x].any() else -1 for x in cx]); ok=cy>0; p_=mm(cx[ok],cy[ok]); bins=np.arange(lo[0]-200,hi[0]+200,20.); ph=np.full(len(bins),np.nan); i_=np.digitize(p_.real,bins)-1
    for i,y in zip(i_,p_.imag):
        if 0<=i<len(bins): ph[i]=np.nanmax([ph[i],y])
    def cam(P,v): k=v[0]/(v[0]+near-s*P[:,2]); return np.c_[v[1]+(P[:,0]-v[1])*k,v[2]+(P[:,1]-v[2])*k]      # 照片有遠近：離輪子那一面越遠越小。v＝鏡頭離輪子多遠、左右、高度
    def top(v): c=cam(U,v); h=np.full(len(bins),-1e9); i=np.clip(np.digitize(c[:,0],bins)-1,0,len(bins)-1); np.maximum.at(h,i,c[:,1]); return h
    def err(v): h=top(v); g=np.isfinite(ph)&(h>300)&(ph>300); e=np.clip(np.where(g,h-ph,0),-150,150)[::3]; c=cam(U,v)[:,0]; return np.r_[e,(c.min()-p_.real.min())*3,(c.max()-p_.real.max())*3]
    if np.isfinite(ph).sum()>40:
        v=min((least_squares(err,[D0,x0,900.],loss='soft_l1',f_scale=15,diff_step=[.05,.05,.05],x_scale=[5000,500,500],bounds=([2500,-1500,100],[60000,1500,2500])) for D0 in (6000,12000) for x0 in (-300.,300.)),key=lambda r:r.cost).x; print(f'鏡頭離車約 {v[0]/1000:.1f} 公尺、高 {v[2]/1000:.1f} 公尺'); c=cam(w.V,v); e_=top(v)-ph; e_[(top(v)<300)|~(ph>300)]=np.nan; w.V=np.c_[c,w.V[:,2]]; w.X=w.V[w.F].mean(1); g=np.nonzero(np.isfinite(e_))[0]; print(f'上緣高度（算進遠近）：中位數 {np.median(abs(e_[g])):.0f} 公釐；'+'、'.join(f'x={bins[j]:.0f} {e_[j]:+.0f}' for j in g[::max(1,len(g)//24)])+'（正數是模型比較高）')
        m=nd.binary_closing(mesh.cast(w,'右',(lo[0],hi[0],lo[1],hi[1]),2.)[0]>=0,iterations=2)
    z=mm(xx,yy); N=nd.map_coordinates(m.astype(float),[(hi[1]-z.imag)/2,(z.real-lo[0])/2],order=1,cval=0)>.5
else:
    look=subprocess.run([sys.executable,'-I',str(Path(__file__).with_name('look.py')),a[0],a[1],'front='+o.get('front','+z')],capture_output=True,text=True).stdout; m=re.search(r'前 (-?\d+),(\d+)　後 (-?\d+),(\d+)',look)
    if not m: sys.exit('量不到模型的輪軸，不能對齊')
    fx,fy,rx,ry=map(float,m.groups()); s=1 if F[0]>R[0] else -1; q=complex(s*(F[0]-R[0]),-(F[1]-R[1]))/complex(fx-rx,fy-ry); D=ImageDraw.Draw(I:=Image.new('L',(W,H)))
    for p in Model(a[0],S['length'],o.get('front','+z')).parts:
        w=(p['P'][:,0]-rx+1j*(p['P'][:,1]-ry))*q; X=R[0]+s*w.real; Y=R[1]-w.imag; [D.polygon([(X[i],Y[i]) for i in t],fill=255) for t in p['F']]
    N=np.asarray(I)>0
e=N^nd.binary_erosion(N,iterations=3); O=A.astype(np.uint8).copy(); O[e]=[255,0,0]; ys,xs=np.nonzero(N); u=int(.05*W); Z=Image.fromarray(O).crop((max(0,xs.min()-u),max(0,ys.min()-u),min(W,xs.max()+u),min(H,ys.max()+u))); Z.thumbnail((1600,1600)); Z.save(a[5])
c=np.r_[A[:20].reshape(-1,3),A[:,:8].reshape(-1,3),A[:,-8:].reshape(-1,3)]
if np.percentile(c.min(1),20)>235:      # a clean white background: the heights can be compared as well
    B=nd.binary_opening((A.min(2)<215)|(np.ptp(A,2)>25),iterations=2); G=int(max(R[1]+R[2],F[1]+F[2])); r=[]
    for d in range(-600,int(S['wheelbase'])+500,50):
        x=int(R[0]+s*d*px)
        if 4<x<W-4:
            h=np.nonzero(B[:G,x-4:x+4].any(1))[0]; v=[np.nonzero(N[:,x+int(e*px)])[0] for e in range(-20,21,5) if 0<=x+int(e*px)<W]; v=[(h[0]-t[0])/px for t in v if len(t) and len(h)]     # a steep edge that is 2 cm off sideways is not a difference in height
            if v: r.append((d,min(v,key=abs)))
    r=np.array(r); k=np.argsort(-np.abs(r[:,1]))[:3]; print(f"上緣高度：和照片差的中位數 {np.median(np.abs(r[:,1]))/10:.1f} 公分；差最多的在 "+'、'.join(f"後輪心{'前' if r[i,0]>=0 else '後'} {abs(r[i,0])/10:.0f} 公分處 {r[i,1]/10:+.1f}" for i in k)+'（正數是模型比較高）')
else: print('・照片背景不是白的，只疊圖，不量高度')
