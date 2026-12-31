"""把切好的模型修成實車比例，給 cars/<車>/做法.py 用。P 是每個點（公釐）。輪子、車身高度、車尾、碟盤分開修，不要整台硬拉"""
import numpy as np
from scipy.interpolate import PchipInterpolator as PC
from scipy import ndimage as nd
ss=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
def curve(v,pairs): a=np.array(pairs,float); return PC(a[:,0],a[:,1])(v)
class Fit:
    """f.P 點；f.of(面) 面用到的點；place 整台放大、移動；height 高度照對照表改；pull 把一端收進來；disc 改碟盤大小並修正圓"""
    def __init__(s,V,F,L,S,names): s.P=V.copy(); s.F=F; s.L=L; s.S=S; s.n={n:i for i,n in enumerate(names)}
    def of(s,f): b=np.zeros(len(s.P),bool); b[s.F[f].ravel()]=True; return b
    has=lambda s,*n:s.of(np.isin(s.L,[s.n[x] for x in n if x in s.n]))
    parts=lambda s,*i:s.of(np.isin(s.S,i))
    def wheels(s,front,rear,axles):
        """量到的前後輪軸 (x,y) → 實車的輪軸（公釐，從 car.json 算）：等比放大、左右移、上下移"""
        f,r,A,B=(np.array(q,float) for q in (front,rear,*axles)); k=(A[0]-B[0])/(f[0]-r[0]); s.P*=k; s.P[:,0]+=(A[0]+B[0])/2-k*(f[0]+r[0])/2; s.P[:,1]+=(A[1]+B[1])/2-k*(f[1]+r[1])/2; s.k=k; print(f'軸距 → {A[0]-B[0]:.0f}，放大 {k:.4f}，前後軸高差 {k*(f[1]-r[1]):.0f}（實車 {A[1]-B[1]:.0f}）'); return s
    def place(s,scale,dx=0,dy=0): s.P[:,0]=(s.P[:,0]+dx)*scale; s.P[:,1]=s.P[:,1]*scale+dy; s.P[:,2]*=scale; return s
    def height(s,pairs): s.up=lambda y:curve(np.asarray(y,float),pairs); s.P[:,1]=s.up(s.P[:,1]); return s
    def along(s,pairs): s.P[:,0]=curve(s.P[:,0],pairs); return s      # 前後方向照對照表改：輪拱那段斜率保持 1 才會是圓的
    def flare(s,axle,by,near,far,z=(650,850),skip=None):
        """輪拱往外撐 by 公釐：離輪軸 near 以內全撐，到 far 慢慢歸零；|z| 小於 z[0] 不動。skip 這些點不動"""
        a=abs(s.P[:,2]); d=np.hypot(s.P[:,0]-axle[0],s.P[:,1]-axle[1]); u=ss((far-d)/(far-near))*ss((a-z[0])/(z[1]-z[0]))
        if skip is not None: u=np.where(skip,0,u)
        s.P[:,2]+=np.sign(s.P[:,2])*by*u; return s
    def wheel(s,sel,at,to,k=1,dz=0):
        """輪子上的零件整組移到輪軸 to，直徑乘 k，往外移 dz；at 是現在的輪軸。k 不改寬度，不會變橢圓"""
        s.P[sel,:2]=(s.P[sel,:2]-np.array(at,float))*k+np.array(to[:2],float); s.P[sel,2]+=np.sign(s.P[sel,2])*dz; return s
    def pull(s,sel,to,start,length,above=None):
        """sel 的最後面（或最前面）移到 x=to，從 start 開始慢慢過渡 length 公釐；above=(高度,過渡)：這個高度以下不動"""
        d=np.sign(to); x=s.P[sel][:,0]; end=x.min() if d<0 else x.max(); u=ss((s.P[:,0]*d-abs(start))/length); u*=ss((s.P[:,1]-above[0])/above[1]) if above else 1; s.P[sel,0]+=((to-end)*u)[sel]; print(f'一端 {end:.0f} → {to}'); return s
    def edge(s,sel,ax):
        """圓盤真正的外緣：每一圈鋪滿了多少，掉到一半以下的地方（不受零星突出的點影響）"""
        T=s.P[s.F[sel[s.F].all(1)]]; A=np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1)/2; r=np.hypot(*(T.mean(1)[:,:2]-ax).T); h=np.histogram(r,np.arange(0,r.max()+2),weights=A)[0]/(2*np.pi*(np.arange(len(np.arange(0,r.max()+2))-1)+.5)); full=np.median(h[h>0][-40:]); return float(np.nonzero(h>full/2)[0].max()+1)
    def disc(s,axle,disc,inner,R,follow=None,step=None):
        """碟盤：inner 半徑以內不動，外緣變成 R 並修成正圓；follow=0–1 跟著移的程度（卡鉗）。step=(點, 爪數)：扣子整顆平移，不變形"""
        ax=np.array(axle,float); q=s.P[:,:2]-ax; r=np.hypot(*q.T); th=np.arctan2(q[:,1],q[:,0]); R0=s.edge(disc,ax); k=(R-inner)/(R0-inner); f=np.where(r>inner,(inner+(r-inner)*k)/np.maximum(r,1),1.); g=disc.astype(float); btn=np.zeros(len(r),bool)
        if step: btn=step[0]&~disc; g[btn]=0
        if follow is not None: j=~disc&~btn; g[j]=follow[j]
        if btn.any(): c=np.round(th/(2*np.pi/step[1]))*(2*np.pi/step[1]); m=np.median(r[btn])*(1-k)-inner*(1-k); s.P[btn,0]-=(m*np.cos(c))[btn]; s.P[btn,1]-=(m*np.sin(c))[btn]
        s.P[:,:2]=np.where((g>0)[:,None],ax+q*(1+(f-1)*g)[:,None],s.P[:,:2]); q=s.P[:,:2]-ax; r=np.hypot(*q.T); a=R-25; b=((np.arctan2(q[:,1],q[:,0])+np.pi)/(2*np.pi)*720).astype(int)%720; m=np.zeros(720); o=disc&(r>a); np.maximum.at(m,b[o],r[o]); m=nd.uniform_filter1d(nd.maximum_filter1d(m,5,mode='wrap'),3,mode='wrap')
        s.P[:,:2]=ax+q*np.where(o,(a+(r-a)*(25/np.maximum(m[b]-a,1)))/np.maximum(r,1),1)[:,None]; print(f'碟盤外徑 {R0*2:.0f} → {R*2:.0f}'); return s
