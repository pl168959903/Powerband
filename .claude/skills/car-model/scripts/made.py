"""新做的零件，給 cars/<車>/做法.py 用。尺寸全部是參數，預設值從輪胎規格和直徑推算；沒有哪一台車的數字寫死在這裡。公釐；輪子以輪軸為原點、繞 z 軸，右邊 +z。
回傳 (點, 面)。做完跑 back.py：剖面走反了，整個零件會朝內，在網站上是透的
  size('200/55R17') → 半徑、寬、輪圈寬…      tyre 輪胎（花紋 PATTERN 或自己給）  rim＋rimlathe 輪圈外環
  disc 碟盤   sprocket 齒盤   nut 螺帽   lathe 任意剖面轉一圈   extr 任意外形擠出
  放到車上：turn 旋轉件  post 板子或柱子  plane＋panel 貼在一個平面上  drape 貼在表面的細線
  貼著曲面：outline 一塊面的外框  surface 平滑曲面  onto 平面座標→車上的點  sheet 任意平面外形貼上去、有厚度  wall 直壁  cells 菱形或蜂巢的網  well 把一塊面換成凹進去的井
  整組：gauge 指針錶  screen 螢幕  reservoir 油壺  damper 轉向阻尼  mirror 鏡面  lamp 圓燈  plate 車牌"""
import numpy as np, trimesh; from shapely.geometry import Polygon, Point, LineString, box as _box; from shapely.ops import unary_union; from shapely import affinity
from scipy.interpolate import PchipInterpolator as PC
def lathe(prof,n=180,closed=False):
    """prof: [(z,r)…]，繞 z 軸一圈；沿著 prof 走，外側在左手邊"""
    p=np.array(prof,float); m=len(p); a=np.arange(n)*2*np.pi/n; V=np.stack([np.outer(np.cos(a),p[:,1]),np.outer(np.sin(a),p[:,1]),np.tile(p[:,0],(n,1))],-1).reshape(-1,3); F=[]
    i=np.arange(n)[:,None]; j=np.arange(m if closed else m-1)[None]; a0=i*m+j; a1=i*m+(j+1)%m; b0=((i+1)%n)*m+j; b1=((i+1)%n)*m+(j+1)%m; F=np.r_[np.stack([a0,b0,b1],-1).reshape(-1,3),np.stack([a0,b1,a1],-1).reshape(-1,3)]; return V,F
def rounded(p,r=2.,n=4):
    """把折角修圓"""
    p=np.array(p,float); o=[p[0]]
    for a,b,c in zip(p[:-2],p[1:-1],p[2:]):
        u,v=a-b,c-b; lu,lv=np.linalg.norm(u),np.linalg.norm(v); d=min(r,lu*.45,lv*.45); A,B=b+u/lu*d,b+v/lv*d
        for t in np.linspace(0,1,n): o.append((1-t)**2*A+2*t*(1-t)*b+t*t*B)
    return np.array(o+[p[-1]])
import re
def size(t,kind='bike',rimw=None):
    """'200/55R17'、'110/70-13'、'130/90B16' → R 外徑的一半、hw 半寬、lip 輪圈邊緣半徑、W 輪圈寬（公釐）。輪圈寬沒給就用常見搭配，吋"""
    w,a,r=(float(x) for x in re.match(r'(\d+)/(\d+)\D+([\d.]+)',str(t)).groups()); W=rimw or round(w/25.4*(.88 if kind=='car' else .75)*2)/2; return dict(R=r*12.7+w*a/100,hw=w/2,lip=r*12.7+13.1,W=W*25.4)
# 花紋：每組溝是 (起點, 終點, 往後斜幾弧度, 錯開幾分之一節, 寬, 深)，起點終點是離中線多遠（半寬的倍數）。N 一圈幾節；ribs 是繞一圈的直溝 (位置, 寬, 深)；round 截面有多圓（2＝圓，越大越平）；shoulder 胎肩多高
PATTERN={
 '運動前':dict(N=11,groove=[(.10,.66,.30,0,5.2,3.6),(.30,.80,.16,.52,4.2,3.2),(.80,.93,.03,.30,3.2,2.)],dir=1,round=1.72),
 '運動後':dict(N=12,groove=[(.10,.66,.30,0,6.4,3.6),(.30,.80,.16,.52,5.4,3.2),(.80,.93,.03,.30,3.2,2.)],dir=-1,round=1.95),
 '旅行':dict(N=16,groove=[(.05,.55,.26,0,5,4.5),(.35,.92,.20,.5,5,4.2)],ribs=[(0,5,4.5)],dir=1,round=1.85),
 '經典':dict(N=30,groove=[(.18,.60,.05,0,4,4.5),(.52,.95,-.04,.5,4.5,4.5)],ribs=[(0,3.5,4.5),(.30,3.5,4.5)],dir=1,round=1.9),
 '速克達':dict(N=20,groove=[(.12,.70,.16,0,4,4),(.55,.94,.08,.5,4,4)],ribs=[(0,4,4)],dir=1,round=2.),
 '汽車':dict(N=54,groove=[(.10,.30,.02,0,2.2,5),(.66,.99,.015,.5,3.2,5)],ribs=[(.14,9,7),(.52,9,7)],dir=1,round=5.5,shoulder=.60)}
def tyre(t,pattern='運動前',px=2.,bead=None,kind='bike',rimw=None,**over):
    """輪胎，胎面是真的溝紋。t 是規格字串或 size() 的結果；over 可以改 PATTERN 的任何一項"""
    z=t if isinstance(t,dict) else size(t,kind,rimw); q={**PATTERN[pattern],**over}; R,hw,seat=z['R'],z['hw'],z['lip']; bead=bead or min(z['W']/2+6,hw*.97); H=R-seat; sh=q.get('shoulder',.55); z0=hw*.985; r0=seat+H*sh; e=q['round']
    t_=np.linspace(0,1,40)[1:]*np.pi/2; h=np.r_[[(bead,seat-1.5),(max(hw*.93,bead),seat+min(4,H*.1)),(hw,seat+H*.38),(z0,r0)],np.c_[z0*np.cos(t_)**(2/e),r0+(R-r0)*np.sin(t_)**(2/e)]]
    prof=np.r_[h,(h*[-1,1])[::-1][1:]]; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; u=np.linspace(0,s[-1],int(s[-1]/px)); p=np.c_[np.interp(u,s,prof[:,0]),np.interp(u,s,prof[:,1])]
    for _ in range(6): p[1:-1]=(p[:-2]+2*p[1:-1]+p[2:])/4
    V,F=lathe(p,int(2*np.pi*R/px)); r=np.hypot(V[:,0],V[:,1]); az=np.abs(V[:,2])/hw; P=2*np.pi/q['N']; th=np.arctan2(V[:,1],V[:,0])+np.where(V[:,2]>0,0,P/2); D=np.zeros(len(V))
    for a,b,sweep,ph,w,dep in q['groove']:
        x=np.clip((az-a)/(b-a),0,1); d=np.abs((th-(P*ph+q['dir']*sweep*x**1.5)+P/2)%P-P/2)*r; slope=sweep*1.5*x**.5/((b-a)*hw); d=d/np.sqrt(1+(slope*r)**2); o=np.maximum(a-az,az-b)*hw; d=np.where(o>0,np.hypot(d,o),d); D=np.maximum(D,dep*np.clip((w/2+.9-d)/1.3,0,1))
    for a,w,dep in q.get('ribs',()): D=np.maximum(D,dep*np.clip((w/2+.9-np.abs(az-a)*hw)/1.3,0,1))
    D*=np.clip((r-(R-H*.50))/4,0,1); ring=.45*(np.abs((r-seat-9)%14-7)<.8)*((r<R-H*.47)&(az>.7)); f=(r-D-ring)/r; V[:,0]*=f; V[:,1]*=f; return V,F[:,::-1]
def rim(t,inner=None,stripe=None,n=300,kind='bike',rimw=None):
    """輪圈外環：左右法蘭＋看得見的內圈面。inner 最裡面的半徑；stripe=(內,外) 離邊緣幾公釐：那一圈另外回傳，貼邊條的顏色。回傳 (點, 面, 邊條的面)"""
    z=t if isinstance(t,dict) else size(t,kind,rimw); h=z['W']/2; L=z['lip']; rin=inner or L-37
    o=[(h+7,L-9),(h+7.2,L-2.5),(h+5,L),(h+2,L-.5),(h,L-4),(h-1,L-11.5),(h-14,L-13.5)]; i=[(h+6.2,L-13),(h+3,L-21.5),(h-3,L-24),(h*.62,rin+5.5),(h*.36,rin+.6),(0,rin)]; a=np.array(i[::-1]+o); p=rounded(np.r_[(a*[-1,1])[::-1][:-1],a],2.2,5)
    V,F=lathe(p,n); F=F[:,::-1]; m=len(p); zr=(p[:-1]+p[1:])/2; g=(np.abs(zr[:,0])>h+1.5)&(zr[:,1]>L-stripe[0])&(zr[:,1]<L-stripe[1]) if stripe else np.zeros(m-1,bool); g=np.tile(g[np.tile(np.arange(m-1),n)],2); return V,F[~g],F[g]
def outward(V,F):
    """封閉的零件：面一律朝外"""
    T=V[F]-V.mean(0); return V,(F if (T[:,0]*np.cross(T[:,1],T[:,2])).sum()>0 else F[:,::-1])
def extr(poly,t,z=0): m=trimesh.creation.extrude_polygon(poly,t); V=np.array(m.vertices); V[:,2]+=z-t/2; return V,np.array(m.faces)
def ringpoly(ri,ro,n=240): return Point(0,0).buffer(ro,quad_segs=n//4).difference(Point(0,0).buffer(ri,quad_segs=n//4))
def pt(r,a): return r*np.cos(np.radians(a)),r*np.sin(np.radians(a))
def disc(D,band=30,t=5,holes=(7.5,14.5,21.5),count=24,hole=3.1,notch=8,arms=8,hub=(40,66),buttons=8,hat=None,vent=False,tabs=0,light=0):
    """碟盤。D 外徑，band 外環多寬，holes 是孔離外緣多遠、每圈 count 個；arms 內盤幾爪（0＝沒有內盤），hub 內盤中心的內外半徑，buttons 浮動扣。tabs 外環往內伸出的耳朵半徑（Brembo 那種，扣子在耳朵上，內盤從兩旁包住），light 內盤的減重孔數。汽車用 hat=(半徑, 深)＋vent=True（兩片中間有縫）。回傳 外環、內盤、扣子的清單，沒有的是空的"""
    R=D/2; ri=R-band; k=360/max(count,1); H=[Point(*pt(R-r,a*k+j*k/3)).buffer(hole,quad_segs=5) for j,r in enumerate(holes) for a in range(count)]; g=ringpoly(ri,R).difference(unary_union(H)) if H else ringpoly(ri,R)
    if tabs: rb=ri-tabs*.55; Bt=[Point(*pt(rb,a*360/buttons)) for a in range(buttons)]; g=unary_union([g]+[b.buffer(tabs) for b in Bt]).buffer(3).buffer(-3).difference(unary_union(H)); notch=0
    if notch: g=g.difference(unary_union([Point(*pt(ri,(a+.5)*360/notch)).buffer(7,quad_segs=6) for a in range(notch)]))
    if vent: a,b=extr(g,t*.3,t*.35),extr(g,t*.3,-t*.35); v,f=outward(*lathe([(-t*.21,R-6),(t*.21,R-6),(t*.21,ri+3),(-t*.21,ri+3)],120,True)); out=(np.r_[a[0],b[0],v],np.r_[a[1],b[1]+len(a[0]),f+len(a[0])+len(b[0])])
    else: out=extr(g,t)
    inn=[]
    if hat: r,dep=hat; inn=[outward(*lathe(rounded([(-t/2,ri+2),(-t/2,r),(dep,r),(dep,hub[0]),(dep-5,hub[0]),(dep-5,r-6),(-t/2+5,r-6),(-t/2+5,ri+2)],1.2),160,True))]
    elif tabs:      # 內盤：中間一圈，伸出去的爪子包住每個耳朵的兩旁
        w=tabs+6; q=[affinity.rotate(Polygon([(hub[1]-9,-w*1.35),(rb-3,-w),(rb+3,-w*.8),(rb+3,w*.8),(rb-3,w),(hub[1]-9,w*1.35)]),a*360/buttons,origin=(0,0)) for a in range(buttons)]
        c=unary_union([ringpoly(*hub)]+q).buffer(2.5).buffer(-5).buffer(2.5).difference(unary_union([b.buffer(tabs+1) for b in Bt])).intersection(ringpoly(0,ri-1)); m=(hub[0]+hub[1])/2
        if light: c=c.difference(unary_union([Point(*pt(m,(a+.5)*360/light)).buffer((hub[1]-hub[0])*.2,quad_segs=6) for a in range(light)]+[Point(*pt(rb-tabs-6,a*360/buttons)).buffer(4,quad_segs=6) for a in range(buttons)]))
        inn=[extr(c,t+.4)]
    elif arms: w=np.pi*2*hub[1]/arms/2.6*.9; inn=[extr(unary_union([ringpoly(*hub)]+[affinity.rotate(Polygon([(hub[1]-11,-w/2),(ri+1,-w*.39),(ri+1,w*.39),(hub[1]-11,w/2)]),a*360/arms,origin=(0,0)) for a in range(arms)]).buffer(3).buffer(-3),t+.4)]
    but=[]
    if buttons: v,f=lathe(rounded([(-t/2-2.7,.01),(-t/2-2.7,7.2),(t/2+2.7,7.2),(t/2+2.7,.01)],1),20); r=rb if tabs else ri-2; but=[(v+np.r_[pt(r,a*360/buttons),0],f) for a in range(buttons)]
    return out,inn,but
def tone(ri=46,ro=62,n=48,t=2):
    """ABS 感應環：一圈方孔"""
    h=(ro-ri)*.5; w=np.pi*(ri+ro)/n*.5; m=(ri+ro)/2; return extr(ringpoly(ri,ro).difference(unary_union([affinity.rotate(_box(m-h/2,-w/2,m+h/2,w/2),a*360/n,origin=(0,0)) for a in range(n)])),t)
CHAIN={'415':12.7,'420':12.7,'428':12.7,'520':15.875,'525':15.875,'530':15.875}
def sprocket(teeth,chain='525',bore=80,slots=12,t=6.):
    """後齒盤：齒數、鏈條號數、中間的孔、減重孔幾個"""
    p=CHAIN[str(chain)]; n=teeth; R=p/2/np.sin(np.pi/n); a=np.arange(n)*2*np.pi/n; k=p/15.875; ro=R+3.8*k; roll=[Point(R*np.cos(x+np.pi/n),R*np.sin(x+np.pi/n)).buffer(5.3*k,quad_segs=5) for x in a]; W=2*np.pi/n/.1428; tip=unary_union([Polygon([(0,0)]+[(np.cos(x+d*W)*r,np.sin(x+d*W)*r) for d,r in ((-.0720,R-2),(-.045,R-2),(-.016,ro+2),(.016,ro+2),(.045,R-2),(.0720,R-2))]) for x in a]); g=Point(0,0).buffer(ro,quad_segs=90).difference(unary_union(roll)).intersection(tip).difference(Point(0,0).buffer(bore,quad_segs=60)); h=(R-bore)/2
    if slots and h>8: g=g.difference(unary_union([affinity.translate(affinity.rotate(affinity.scale(Point(0,0).buffer(1,quad_segs=10),4,h-5.65),x*360/slots,origin=(0,0)),*pt((R+bore)/2+1.35,x*360/slots)) for x in range(slots)]))
    return extr(g,t)
def nut(r=8,h=8,n=6):
    V,F=lathe(rounded([(0,r*1.25),(1.6,r*1.25),(1.6,r),(h,r),(h,.01)],.7,3),n*4); return V,F
# ---- 擺到車上：add(物件, 材質, 點, 面) 由造型程式自己定，w 是 mesh.W
from trimesh.creation import triangulate_polygon
def plane(w,k):
    """選到的面最接近的平面：中心、朝外方向、往上、往右"""
    X,NS=w.X,w.NS
    c=np.average(X[k],0,w.A[k]); u,s_,vt=np.linalg.svd((X[k]-c)[::max(1,k.sum()//4000)],full_matrices=False); n=vt[2]; m=(NS[k]*w.A[k][:,None]).sum(0); n=n*np.sign(n@m); up=np.array([0,1,0.])-n*n[1]; up/=np.linalg.norm(up); return c,n,up,np.cross(up,n)
def panel(poly,c,n,u,h,z0,t=None):
    """poly 用 (橫 h, 直 u) 座標；t 有給就做成有厚度的板"""
    if t: V_,F_=extr(poly,t,z0-t/2)
    else: V2,F_=triangulate_polygon(poly,engine='earcut'); V_=np.c_[V2,np.full(len(V2),z0)]
    R=np.c_[h,u,n]; return c+V_@R.T,(F_ if np.linalg.det(R)>0 else F_[:,::-1])
# 貼在表面上的線條
def drape(add,w,view,path,wd,node,m,sel,px=.35,n_=90,cols=5,lift=1.3):
    """貼在表面上的細線：path 是 view 方向看的折線，wd 是各點的寬度，lift 浮起幾公釐（減面後才不會被蓋住）"""
    (i,j,k_),q,_=__import__("mesh").VIEW[view]; p=np.array(path,float); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; uu=np.linspace(0,t[-1],n_); c2=np.c_[PC(t,p[:,0])(uu),PC(t,p[:,1])(uu)]; ww=PC(t,np.array(wd,float))(uu); d=np.gradient(c2,axis=0); d/=np.linalg.norm(d,axis=1)[:,None]; nn=np.c_[-d[:,1],d[:,0]]; g=np.linspace(-.5,.5,cols); Q=c2[:,None]+nn[:,None]*(g[None,:,None]*ww[:,None,None])
    b=(Q[...,0].min()-4,Q[...,0].max()+4,Q[...,1].min()-4,Q[...,1].max()+4); I,Z=__import__("mesh").cast(w,view,b,px,sel); Z=np.where(I<0,np.nan,Z); from scipy import ndimage as nd; idx=nd.distance_transform_edt(np.isnan(Z),return_distances=False,return_indices=True); Z=Z[tuple(idx)]; Z=nd.gaussian_filter(Z,2.2); y=((b[3]-Q[...,1])/px); x=((Q[...,0]-b[0])/px); z=nd.map_coordinates(Z,[y,x],order=1); gy,gx=np.gradient(Z,px); sx=nd.map_coordinates(gx,[y,x],order=1); sy=-nd.map_coordinates(gy,[y,x],order=1); nz=1/np.sqrt(1+sx**2+sy**2)
    V_=np.zeros(Q.shape[:2]+(3,)); V_[...,i]=Q[...,0]-sx*nz*lift; V_[...,j]=Q[...,1]-sy*nz*lift; V_[...,k_]=(z+nz*lift)*q; a=np.arange((n_-1)*cols).reshape(n_-1,cols)[:,:-1]; f_=np.r_[np.stack([a,a+cols,a+cols+1],-1).reshape(-1,3),np.stack([a,a+cols+1,a+1],-1).reshape(-1,3)]; V_=V_.reshape(-1,3)
    T=V_[f_]; o=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,k_]*q; f_=np.where((o<0)[:,None],f_[:,::-1],f_); add(node,m,V_,f_)
def turn(add,node,m,prof,at,axis,n_=48):
    """繞軸轉出來的零件；prof 是 (沿軸, 半徑)"""
    a=np.array(axis,float); a/=np.linalg.norm(a); e=np.array([0,1,0.]) if abs(a[1])<.9 else np.array([1,0,0.]); b=np.cross(e,a); b/=np.linalg.norm(b); R=np.c_[b,np.cross(a,b),a]; v,f_=lathe(np.array(prof,float),n_); c0=v.mean(0)*[0,0,1]; T=v[f_]; o=(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])*(T.mean(1)-c0)).sum(); add(node,m,np.array(at,float)+v@R.T,f_ if o>0 else f_[:,::-1])
def post(add,node,m,poly,at,axis,t):
    a=np.array(axis,float); a/=np.linalg.norm(a); e=np.array([1,0,0.]); e=e-a*(a@e); e/=np.linalg.norm(e); b=np.cross(a,e); R=np.c_[e,b,a]; v,f_=extr(poly,t,t/2); add(node,m,np.array(at,float)+v@R.T,f_ if np.linalg.det(R)>0 else f_[:,::-1])
rr=lambda a,b,r:Polygon([(-a/2+r,-b/2+r),(a/2-r,-b/2+r),(a/2-r,b/2-r),(-a/2+r,b/2-r)]).buffer(r,quad_segs=6)
rod=lambda a,b,r,c=1.: rounded([(a,.01),(a,r),(b,r),(b,.01)],c)
def notch(r,k_=28): a=np.linspace(0,2*np.pi,k_*4,endpoint=False); q=np.where(np.arange(len(a))%4<2,r,r*.955); return Polygon(np.c_[q*np.cos(a),q*np.sin(a)])
def cham(a,b,q,at=(0,0)): return affinity.translate(Polygon([(-a/2+q,-b/2),(a/2-q,-b/2),(a/2,-b/2+q),(a/2,b/2-q),(a/2-q,b/2),(-a/2+q,b/2),(-a/2,b/2-q),(-a/2,-b/2+q)]).buffer(-.8).buffer(.8,quad_segs=4),*at)
# ---- 整組的零件。pl=(中心, 朝外, 往上, 往右) 是 plane() 的結果；位置都用這個平面上的 (右, 上) 公釐
def gauge(add,node,pl,at,r,ring=None,cut=None,lamps=(),z=0.):
    """指針錶的框：at 指針軸心、r 錶面半徑、ring=(中心偏移, 半徑) 外框；cut 錶面右邊切齊的位置（D 形窗）；lamps=[(角度, 寬, 高, 材質)…] 排在外框上。錶面和指針由網站畫。回傳 (軸心, 朝外, 仰角)，給 #儀表=1 和 clocks"""
    c,n,u,h=pl; t=c-u*0; pa=lambda m,poly,z0,th=None: add(node,m,*panel(poly,t,n,u,h,z+z0,th)); at=np.array(at,float); dx,R=ring or (0,r+7); cen=at+[dx,0]; win=Point(*at).buffer(r,quad_segs=24)
    if cut is not None: win=win.intersection(Polygon([(at[0]-2*r,at[1]-2*r),(at[0]+cut,at[1]-2*r),(at[0]+cut,at[1]+2*r),(at[0]-2*r,at[1]+2*r)]))
    g=Point(*cen).buffer(R,quad_segs=30); pa('儀表框',g.difference(win),15,6); pa('儀表框',g.buffer(-1.3).difference(win.buffer(1.2)),15.9,2); pa('平黑',win.buffer(1),10.4,2); q=(r+R)/2-.25
    for an,b,d,m in lamps: x=np.radians(an); pa(m,affinity.translate(affinity.rotate(rr(b,d,1.4),-an,origin=(0,0)),cen[0]+q*np.sin(x),cen[1]+q*np.cos(x)),16.3,1.2)
    return t+n*(z+11.6)+h*at[0]+u*at[1],n,float(np.degrees(np.arcsin(n[1])))
def screen(add,node,pl,at,w,h_,frame=5.5,corner=8,view=None,z=0.):
    """彩色螢幕：w×h 是外框；view=(寬, 高, 右, 上) 會亮的範圍，內容由網站畫"""
    c,n,u,h=pl; fx,fy=frame if isinstance(frame,tuple) else (frame,frame); pa=lambda m,poly,z0,th=None: add(node,m,*panel(poly,c,n,u,h,z+z0,th)); q=lambda a,b,cr:cham(w-2*a,h_-2*b,max(cr,1.5),at); vw,vh,vx,vy=view or (w-2*fx-8,h_-2*fy-8,0,0)
    pa('儀表框',q(0,0,corner).difference(q(fx,fy,corner/2)),17.4,9); pa('儀表框',q(1.2,1.2,corner*.925).difference(q(fx-1,fy-1,corner*.55)),18.2,2); pa('亮黑',q(fx-.6,fy-.6,corner*.375),14.4,2); pa('site:dash',affinity.translate(rr(vw,vh,1),at[0]+vx,at[1]+vy),14.8); return c+n*(z+14.8)+h*(at[0]+vx)+u*(at[1]+vy)
def reservoir(add,node,at,r,h,m='油壺',screws=False,stem=60,side=None,tilt=20):
    """煞車或離合器油壺：at 底部中心、r 半徑、h 高；stem 底下的管子多長；side=1/-1 支架在外側哪邊"""
    x,y0,z=at; y1=y0+h; p=(x,0,z); Y=(0,1,0); T=lambda m,q,n=48,o=(0,0):turn(add,node,m,q,(x+o[0],0,z+o[1]),Y,n); T(m,rounded([(y0,.01),(y0,r*.62),(y0+5,r*.9),(y1-13,r*.9),(y1-13,.01)],1.5)); post(add,node,'平黑',notch(r),(x,y1-13.5,z),Y,9.5); T('平黑',rounded([(y1-4.5,.01),(y1-4.5,r*.97),(y1,r*.9),(y1,.01)],1.2)); T('平黑',rod(y0-stem,y0+.5,r*.3),24); T('平黑',rod(y0+3.5,y0+6.5,r*.95,.6))
    if screws: [T('銀螺絲',rod(y1-.4,y1+1.4,r*.12,.5),20,(q*r*.51,q*r*.39)) for q in (1,-1)]
    if side: s=h; g=rr(11,s,3).difference(affinity.translate(rr(4.4,s*.33,2),0,s*.22)).difference(affinity.translate(rr(4.4,s*.33,2),0,-s*.22)); v,f=extr(g,2.4,0); a=np.radians(tilt); R=np.array([[np.cos(a),np.sin(a),0],[-np.sin(a),np.cos(a),0],[0,0,1]]); add(node,'支架黑',np.array((x-15.,y0+5,z+side*(r*.9+1.5)))+v@R.T,f)
def damper(add,node,at,body=115,r=12,left=50,right=42,bolt=None):
    """橫在三角台上的轉向阻尼：at 中心、body 筒身長、left 粗調節段長、right 拉桿長。bolt=(往前, 往上)：右端固定座相對中心的位置"""
    x,y,z0=at; A=(0,0,1); h=body/2; D=lambda m,a,b,q,c=1.:turn(add,node,m,rod(a,b,q,c),at,A,40); D('亮黑',-h,h,r*.96,2); D('平黑',-h-left,-h,r*1.07,2.5); D('平黑',h-4,h+2,r*1.03,1); D('銀件',h,h+right,r*.35,.5); post(add,node,'平黑',notch(r*1.18,22),(x,y,z0-h+5),A,11)
    if bolt: bx,by=x+bolt[0],y+bolt[1]; z=z0+h+right+11; Y=(0,1,0); T=lambda m,a,b,q,c:turn(add,node,m,rod(a,b,q,c),(bx,by,z),Y); post(add,node,'平黑',affinity.scale(Point(0,0).buffer(r,quad_segs=8),1.2,1),(bx,by,z),Y,9); T('金件',8,10,r*.75,.4); T('銀件',9,15,r*.62,2)
def mirror(add,node,w,sel,pts,m='site:mirror',lift=1.2):
    """後照鏡鏡面：sel 殼子朝後的面，pts 鏡面的外形（那個平面上的 右, 上），貼一片平的鏡子"""
    c,n,u,h=plane(w,sel); z=(w.X[sel]-c)@n; g=Polygon(pts).buffer(-3).buffer(3,quad_segs=6); o=np.percentile(z,99); add(node,m,*panel(g,c,n,u,h,o+lift)); add(node,'平黑',*panel(g.buffer(1.8),c,n,u,h,o+lift-.4,3))
def lamp(add,node,pl,r,ring=8,role='頭燈面 #頭燈',down=0.):
    """圓形燈：r 燈面半徑，外面一圈銀環，燈面微凸"""
    c,n,u,h=pl; c=c-u*down
    for m,p in (('燈環',rounded([(1,r+ring),(7.5,r+ring-1),(9,r+ring-3.5),(8,r+1.4),(3,r)],1.5)[::-1]),(role,np.c_[3+9*np.sin(np.linspace(0,np.pi/2,9)),np.maximum((r+.1)*np.cos(np.linspace(0,np.pi/2,9)),.01)][::-1])):
        v,f=lathe(p,48); v=c+v@np.c_[h,u,n].T; T=v[f]; o=(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])@n).sum(); add(node,m,v,f if o>0 else f[:,::-1])
def plate(add,node,w,sel,W=182,H=96,frame=True):
    """車牌：貼在車牌架的平面上，字由網站畫。機車 182×96（大型重機 260×140 之類照實車改），汽車 380×160"""
    c,n,u,h=plane(w,sel); z=np.percentile((w.X[sel]-c)@n,99.5); add(node,'site:plate',*panel(rr(W,H,8),c,n,u,h,z+.8)); frame and add(node,'平黑',*panel(rr(W+2,H+2,9),c,n,u,h,z+.5,3))

# ---- 貼著曲面的零件：水箱罩網、燈的內部、導光條、車標、格柵。view 是看的方向（前後左右上下），平面座標是那個方向的（橫, 直）；外形一律用 shapely
def loops(w,sel):
    """一塊面的邊：只屬於一個面的邊，方向和原本的面相同"""
    F=w.F[np.nonzero(sel)[0]]; e=np.r_[F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]; k=np.sort(e,1); _,i,n=np.unique(k,axis=0,return_index=True,return_counts=True); return e[i[n==1]]
def outline(w,sel,view,grow=0.,smooth_=0.,least=40.):
    """這塊面從某個方向看的外框；view 也可以是 (橫軸, 直軸) 兩個向量。grow 往外放大、smooth_ 磨掉多大的毛邊（公釐）、least 丟掉小於幾平方公釐的碎塊"""
    from shapely.ops import polygonize
    M=np.eye(3)[list(__import__("mesh").VIEW[view][0][:2])] if isinstance(view,str) else np.asarray(view,float); e=loops(w,sel); g=unary_union(list(polygonize(unary_union([LineString(x) for x in w.V[e]@M.T])))); r=smooth_; g=g.buffer(r).buffer(-2*r).buffer(r+grow) if r else g.buffer(grow)
    q=[x for x in getattr(g,'geoms',[g]) if x.area>least]; return unary_union([Polygon(x.exterior) for x in q])
def surface(w,sel,view,order=3):
    """照這塊面擬合一片平滑的曲面：f(橫, 直) → 深度座標。原本糊掉的起伏會不見"""
    (i,j,k),_q,_=__import__("mesh").VIEW[view]; X=w.X[sel]; A=w.A[sel]; c=np.average(X,0,A); s_=np.maximum(X.std(0),1.); T=lambda h,v:np.stack([((np.asarray(h,float)-c[i])/s_[i])**a*((np.asarray(v,float)-c[j])/s_[j])**b for a in range(order+1) for b in range(order+1-a)],-1); M=T(X[:,i],X[:,j]); W_=A.copy()
    for _ in range(6): co=np.linalg.lstsq(M*np.sqrt(W_)[:,None],X[:,k]*np.sqrt(W_),rcond=None)[0]; r=np.abs(M@co-X[:,k]); W_=A/(1+(r/(np.median(r)*2+.1))**2)
    return lambda h,v:T(h,v)@co
def onto(view,f):
    """view 方向的平面 → 車上的點。f(橫, 直) 是深度座標（函式或一個數）；回傳 at(橫直, 浮起幾公釐)，浮起是朝看的人"""
    (i,j,k),q,_=__import__("mesh").VIEW[view]
    def at(P,o=0.): P=np.asarray(P,float).reshape(-1,2); V=np.zeros((len(P),3)); V[:,i]=P[:,0]; V[:,j]=P[:,1]; V[:,k]=(f(P[:,0],P[:,1]) if callable(f) else f)+q*np.asarray(o,float); return V
    return at
def tiles(poly,step=None):
    """平面外形切成三角形。step 有給就在裡面每 step 公釐加點，貼到曲面上才會順"""
    P,F=[],[]; n=0
    for g in getattr(poly,'geoms',[poly]):
        if g.is_empty or g.geom_type!='Polygon' or g.area<.05: continue
        if step:
            from scipy.spatial import Delaunay; import shapely
            b=shapely.segmentize(g,step*.6); p=np.concatenate([np.array(r.coords)[:-1] for r in (b.exterior,*b.interiors)]); lo,hi=p.min(0),p.max(0); a,c=np.meshgrid(np.arange(lo[0],hi[0],step),np.arange(lo[1],hi[1],step*.866)); a=a+np.where(np.arange(len(a))%2,step/2,0)[:,None]; q=np.c_[a.ravel(),c.ravel()]; q=q[shapely.contains_xy(g.buffer(-step*.45),q[:,0],q[:,1])]; v=np.r_[p,q]; f=Delaunay(v).simplices; m=v[f].mean(1); f=f[shapely.contains_xy(g,m[:,0],m[:,1])]
        else: v,f=triangulate_polygon(g,engine='earcut'); v,f=np.asarray(v),np.asarray(f)
        T=v[f]; o=(T[:,1,0]-T[:,0,0])*(T[:,2,1]-T[:,0,1])-(T[:,1,1]-T[:,0,1])*(T[:,2,0]-T[:,0,0]); f=f[np.abs(o)>1e-6]; o=o[np.abs(o)>1e-6]; f=np.where((o<0)[:,None],f[:,::-1],f); P.append(v); F.append(f+n); n+=len(v)
    return (np.concatenate(P),np.concatenate(F)) if P else (np.zeros((0,2)),np.zeros((0,3),int))
def sheet(poly,at,top=0.,t=None,step=None,edge=0.):
    """平面外形貼到曲面上：上表面浮起 top，t 厚度（沒給就是一片，只有正面）；top 也可以是函式 top(橫, 直)。edge 上緣倒角幾公釐。回傳 (點, 面)"""
    v,f=tiles(poly,step)
    if not len(f): return np.zeros((0,3)),np.zeros((0,3),int)
    up=lambda p:(np.asarray(top(p[:,0],p[:,1]),float) if callable(top) else np.full(len(p),float(top))); A=at(v,up(v)); T=A[f]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]).sum(0); d=(at(v,up(v)+1)-A).mean(0); s_=1 if n@d>0 else -1; g=f[:,::s_]
    if t is None: return A,g
    e=np.r_[f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]; k=np.sort(e,1); _,i,c=np.unique(k,axis=0,return_index=True,return_counts=True); e=e[i[c==1]]; V=[A]; F=[g]; n=len(v); B=at(v,up(v)-t); lay=[A,B]
    if edge:      # 倒角：上表面縮一點，邊上多一圈
        E=v[e]; q=E[:,1]-E[:,0]; q/=np.linalg.norm(q,axis=1)[:,None]+1e-9; nn=np.stack([-q[:,1],q[:,0]],1); m=np.zeros_like(v); [np.add.at(m,e[:,c],nn) for c in (0,1)]; b=np.linalg.norm(m,axis=1); m[b>0]/=b[b>0][:,None]; vi=v+m*edge; A=at(vi,up(v)); lay=[A,at(v,up(v)-edge),B]; V=[A]
    V+=lay[1:]; F.append((f+n*(len(lay)-1))[:,::-s_])
    for a in range(len(lay)-1): F.append(np.r_[np.c_[e[:,0]+a*n,e[:,1]+(a+1)*n,e[:,1]+a*n],np.c_[e[:,0]+a*n,e[:,0]+(a+1)*n,e[:,1]+(a+1)*n]][:,::s_])
    return np.concatenate(V),np.concatenate(F)
def wall(poly,at,a,b,inside=True,step=4.):
    """沿著外形的邊，從浮起 a 到浮起 b 的直壁；inside 面朝裡（井、燈座的內壁）"""
    import shapely; V,F=[],[]; n=0
    for g in getattr(poly,'geoms',[poly]):
        for r in (g.exterior,*g.interiors):
            p=np.array(shapely.segmentize(r,step).coords)[:-1]; m=len(p); A,B=at(p,a),at(p,b); i=np.arange(m); j=(i+1)%m; f=np.r_[np.c_[i,j,j+m],np.c_[i,j+m,i+m]]; q=p[j]-p[i]; q/=np.linalg.norm(q,axis=1)[:,None]+1e-9; c=(p+p[j])/2; h=np.stack([-q[:,1],q[:,0]],1); import shapely as sh; ins=sh.contains_xy(g,*(c+h*.05).T); h=np.where(ins[:,None],h,-h)*(1 if inside else -1); d=at(c+h*.5,a)-at(c,a); W=np.r_[A,B]; T=W[f[:m]]; o=(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])*d).sum()
            V.append(W); F.append((f if o>0 else f[:,::-1])+n); n+=2*m
    return np.concatenate(V),np.concatenate(F)
def cells(region,w,h,bar,kind='菱形',at=(0,0),rim=0.):
    """網：在 region 裡挖一格一格的洞，每格寬 w 高 h（中心到中心），桿子粗 bar；kind 菱形（左右尖、上下短平）或 蜂巢；rim 邊上留一圈多寬的框。回傳外形，再用 sheet 貼上去"""
    a,b=w/2,h/2; c=.16 if kind=='菱形' else .5; hexa=Polygon([(-a,0),(-a*c,b),(a*c,b),(a,0),(a*c,-b),(-a*c,-b)]).buffer(-bar/2,join_style=2) if kind=='菱形' else Polygon([(-a*2/3,0),(-a/3,b),(a/3,b),(a*2/3,0),(a/3,-b),(-a/3,-b)]).buffer(-bar/2,join_style=2); x0,y0,x1,y1=region.bounds; px=w*(1+c)/2 if kind=='菱形' else w/2; inner=region.buffer(-rim) if rim else region; H=[]
    from shapely.prepared import prep; pi_=prep(inner); pr=prep(inner)
    for i in range(int((x0-at[0])/px)-2,int((x1-at[0])/px)+3):
        for j in range(int((y0-at[1])/h)-2,int((y1-at[1])/h)+3):
            g=affinity.translate(hexa,at[0]+i*px,at[1]+j*h+(b if i%2 else 0))
            if pi_.contains(g): H.append(g)
            elif pr.intersects(g): g=g.intersection(inner); H+=[x for x in getattr(g,'geoms',[g]) if x.geom_type=='Polygon' and x.area>2]
    return region.difference(unary_union(H))
def well(w,sel,view,to,floor=True):
    """把一塊面換成凹進去的井：從它的邊直直往裡到深度座標 to，底是平的。回傳 (壁的點, 面), (底的點, 面)；原本的面另外丟掉"""
    (i,j,k),q,_=__import__("mesh").VIEW[view]; e=loops(w,sel); u,x=np.unique(e,return_inverse=True); x=x.reshape(-1,2); A=w.V[u]; B=A.copy(); B[:,k]=to; n=len(u); W_=(np.r_[A,B],np.r_[np.c_[x[:,0],x[:,1],x[:,1]+n],np.c_[x[:,0],x[:,1]+n,x[:,0]+n]]); return W_,(sheet(outline(w,sel,view,grow=1.),onto(view,to)) if floor else None)
def cone(at,axis,prof,n=64):
    """繞軸轉的薄殼或杯子：prof [(沿軸, 半徑)…]，外側在走的方向左手邊（和 lathe 相同），不會自己翻面，杯子裡面也能做"""
    a=np.array(axis,float); a/=np.linalg.norm(a); e=np.array([0,1,0.]) if abs(a[1])<.9 else np.array([1,0,0.]); b=np.cross(e,a); b/=np.linalg.norm(b); v,f=lathe(np.array(prof,float),n); return np.array(at,float)+v@np.c_[b,np.cross(a,b),a].T,f
flip=lambda q,ax=2:(q[0]*np.where(np.arange(3)==ax,-1,1),q[1][:,::-1])      # 照到左邊
