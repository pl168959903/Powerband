"""python3 photo.py 模型.glb 車代號 側面照.jpg 前輪x,y,半徑 後輪x,y,半徑 輸出.png [front=+z]
把模型的輪廓（紅線）疊在正側面的照片上，前後輪心對齊。輪子的位置用眼睛看照片估，程式會再校正。用減面後的檔案，比較快"""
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
look=subprocess.run([sys.executable,'-I',str(Path(__file__).with_name('look.py')),a[0],a[1],'front='+o.get('front','+z')],capture_output=True,text=True).stdout; m=re.search(r'前 (-?\d+),(\d+)　後 (-?\d+),(\d+)',look)
if not m: sys.exit('量不到模型的輪軸，不能對齊')
fx,fy,rx,ry=map(float,m.groups()); s=1 if F[0]>R[0] else -1; q=complex(s*(F[0]-R[0]),-(F[1]-R[1]))/complex(fx-rx,fy-ry); D=ImageDraw.Draw(I:=Image.new('L',(W,H)))
for p in Model(a[0],S['length'],o.get('front','+z')).parts:
    w=(p['P'][:,0]-rx+1j*(p['P'][:,1]-ry))*q; X=R[0]+s*w.real; Y=R[1]-w.imag; [D.polygon([(X[i],Y[i]) for i in t],fill=255) for t in p['F']]
N=np.asarray(I)>0; e=N^nd.binary_erosion(N,iterations=3); O=A.astype(np.uint8).copy(); O[e]=[255,0,0]; ys,xs=np.nonzero(N); u=int(.05*W); Z=Image.fromarray(O).crop((max(0,xs.min()-u),max(0,ys.min()-u),min(W,xs.max()+u),min(H,ys.max()+u))); Z.thumbnail((1600,1600)); Z.save(a[5])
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
