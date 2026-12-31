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
def border(w,A,B,least=60.,keep=None):
    """兩組面的交界，串成一條一條的線（點的位置）。keep(點)：只留符合的一段"""
    k=(A[w.a]&B[w.b])|(B[w.a]&A[w.b]); nb={}; used=set(); out=[]; V=w.V; key=lambda x,y:(x,y) if x<y else (y,x)
    for x,y in w.e[k].tolist(): nb.setdefault(x,[]).append(y); nb.setdefault(y,[]).append(x)
    for s0 in [v for v,q in nb.items() if len(q)==1]+[v for v,q in nb.items() if len(q)!=1]:
        for n0 in nb[s0]:
            if key(s0,n0) in used: continue
            c=[s0,n0]; used.add(key(s0,n0))
            while c[-1]!=s0:
                q,p=c[-1],c[-2]; r=[z for z in nb[q] if key(q,z) not in used]
                if not r: break
                z=max(r,key=lambda z:(V[z]-V[q])@(V[q]-V[p])/(np.linalg.norm(V[z]-V[q])+1e-9)); used.add(key(q,z)); c.append(z)
            out.append(V[c])
    if keep:
        cut=[]
        for P in out:
            if np.allclose(P[0],P[-1]) and not keep(P).all(): i=int(np.argmin(keep(P))); P=np.r_[P[i:-1],P[:i+1]]      # 一圈的從斷開的地方開始
            m=np.r_[False,keep(P),False]; a=np.nonzero(m[1:]!=m[:-1])[0]; cut+=[P[i:j] for i,j in zip(a[::2],a[1::2]) if j-i>1]
        out=cut
    size=lambda P:np.linalg.norm(np.diff(P,axis=0),axis=1).sum(); out=sorted([P for P in out if size(P)>6],key=size)[::-1]; done=[]
    while out:      # 中間斷開 20 公釐以內的接起來
        P=out.pop(0); again=True
        while again and np.linalg.norm(P[0]-P[-1])>1e-6:
            again=False
            for i,Q in enumerate(out):
                for a,b in ((P,Q),(P,Q[::-1]),(Q,P),(Q[::-1],P)):
                    if np.linalg.norm(a[-1]-b[0])<20: P=np.r_[a,b]; out.pop(i); again=True; break
                if again: break
        if size(P)>least: done.append(P)
    return done
def gap(add,w,lines,node,m,sel,wd=3.6,lift=.25,reach=4.,shift=None,soft=1.,fill=True):
    """沿著線鋪一條黑的板縫，連續、粗細一致。自己找溝底對正；fill：先把舊的淺溝（左右各 7 公釐）填到和兩邊齊平，壁上才不會反光變成亮線（改的是燙平過的表面 w.fine）。sel 是縫兩邊的面；shift=(一組面, 幾公釐)：整條往那組面移；soft 線要多順"""
    from scipy import ndimage as nd; from scipy.spatial import cKDTree; f=np.nonzero(sel)[0]; T0=cKDTree(w.X[f]); fine=getattr(w,'fine',None); U=fine[0][np.unique(fine[1][sel[fine[2]]])] if fine else w.V[np.unique(w.F[f])]; T1=cKDTree(U); T2=cKDTree(w.X[shift[0]]) if shift else None
    for P in lines:
        ring=np.linalg.norm(P[0]-P[-1])<8; md='wrap' if ring else 'nearest'; g=lambda a,s:nd.gaussian_filter1d(a,s,axis=0,mode=md)
        for s_ in (1.,2.):
            t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; n=max(8,int(t[-1]/2)); u=np.linspace(0,t[-1],n+ring)[:n]; P=np.stack([np.interp(u,t,P[:,c]) for c in range(3)],1); a,b=P[0].copy(),P[-1].copy(); P=g(P,s_*1.5*soft)
            if not ring: P[0],P[-1]=a,b
            else: P=np.r_[P,P[:1]]
        if ring: P=P[:-1]
        d,J=T0.query(P,k=min(90,len(f))); q=np.exp(-d*d/128)*w.A[f[J]]; N=(w.NS[f[J]]*q[:,:,None]).sum(1); N=g(N/np.linalg.norm(N,axis=1)[:,None],3); t=np.gradient(np.r_[P[-2:],P,P[:2]],axis=0)[2:-2] if ring else np.gradient(P,axis=0); t/=np.linalg.norm(t,axis=1)[:,None]; N-=(N*t).sum(1)[:,None]*t; N/=np.linalg.norm(N,axis=1)[:,None]; S=np.cross(N,t)
        R=max(reach+wd/2+4,13.); o=np.arange(-R,R+.5); Q=P[:,None]+S[:,None]*o[None,:,None]; _,J=T1.query(Q.reshape(-1,3),k=6); D=U[J].reshape(len(P),len(o),6,3)-Q[:,:,None]; h=(D*N[:,None,None]).sum(3); q=1/((D*D).sum(3)-h*h+.4)*(np.abs(h)<12)+1e-9; e=g((q*h).sum(2)/q.sum(2),1.5); base=e[:,:3].mean(1)[:,None]*(R-o)/(2*R)+e[:,-3:].mean(1)[:,None]*(o+R)/(2*R); dip=np.where(np.abs(o)<=reach,base-e-.03*np.abs(o),-9); i=dip.argmax(1); q=np.clip(dip.max(1)-.2,0,1.5); c=g(g(o[i]*q,6)/(g(q,6)+.02),6*min(soft,2))
        if shift: d=1 if ((w.X[shift[0]][T2.query(P,k=8)[1]].mean(1)-P)*S).sum(1).mean()>0 else -1; c=c+d*shift[1]
        if not fill: e=g(nd.maximum_filter1d(e,max(5,int(3*soft)),axis=0,mode=md),max(2,1.2*soft))      # 蓋在毛邊上的膠條：照比較高的那邊走
        at=lambda x:g(np.array([np.interp(x_,o,r) for x_,r in zip(x,e)]),3); a,b=at(c-wd/2),at(c+wd/2)
        if fill and fine:
            r=7.; ha,hb=at(c-r),at(c+r); sa,sb=[np.clip(x,-1.,1.)*r for x in ((ha-at(c-r-3))/3,(at(c+r+3)-hb)/3)]; her=lambda x,k:(lambda s:(2*s**3-3*s*s+1)*ha[k]+(s**3-2*s*s+s)*2*sa[k]+(3*s*s-2*s**3)*hb[k]+(s**3-s*s)*2*sb[k])((x+1)/2)
            ids=np.unique(fine[1][sel[fine[2]]]); d,k=cKDTree(P).query(fine[0][ids],distance_upper_bound=r+8); m_=np.isfinite(d); ids,k=ids[m_],k[m_]; D=fine[0][ids]-P[k]; x=((D*S[k]).sum(1)-c[k])/r; h=(D*N[k]).sum(1); z=(np.abs((D*t[k]).sum(1))<2.6)&(np.abs(h)<12); M=fine[3][ids]; ok=z&~np.isnan(M).any(1); side=[]
            for lo,hi in ((-1.5,-1.),(1.,1.5)): u=ok&(x>lo)&(x<hi); A=np.stack([np.bincount(k[u],M[u,j],len(P)) for j in range(3)],1); A=g(A,4)+1e-6*N; side.append(A/np.linalg.norm(A,axis=1)[:,None])
            q=np.clip((1-np.abs(x))/.25,0,1)*z; fine[0][ids]+=N[k]*((her(np.clip(x,-1,1),k)-h)*q)[:,None]; s_=np.clip((x+1)/2,0,1)[:,None]; A=side[0][k]*(1-s_)+side[1][k]*s_; A=M*(1-q[:,None])+A*q[:,None]; fine[3][ids[ok]]=(A/np.linalg.norm(A,axis=1)[:,None])[ok]; i=np.arange(len(P)); a,b=her(-wd/2/r+0*c,i),her(wd/2/r+0*c,i)
        O=np.stack([c-wd/2-.5,c-wd/2,c,c+wd/2,c+wd/2+.5],1); H=np.stack([a-1.2,a+lift,(a+b)/2+lift,b+lift,b-1.2],1); V=P[:,None]+S[:,None]*O[:,:,None]+N[:,None]*H[:,:,None]; n=len(P); i=np.arange(n if ring else n-1)[:,None]*5+np.arange(4)[None]; j=np.where(i+5>=n*5,i+5-n*5,i+5) if ring else i+5; F=np.r_[np.stack([i,i+1,j+1],-1).reshape(-1,3),np.stack([i,j+1,j],-1).reshape(-1,3)]; V=V.reshape(-1,3); T=V[F]; z=(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])*np.repeat(N,5,0)[F[:,0]]).sum(1); add(node,m,V,F if z.sum()>0 else F[:,::-1])
def patch(w,view,poly,sel,ref=None,ring=18.,deep=12.,fade=5.):
    """把燙平過的表面（w.fine）抹平一塊：poly 是 view 方向看的框，裡面照外面 ring 公釐一圈的曲面補，反光方向一起改。sel 要含直立的小壁（不然會留下尖刺），ref 是拿來當參考的乾淨的面。回傳 (at, 框裡的面)：白模在這裡有破洞或倒過來的小壁時，把框裡的面丟掉、sheet(poly,at) 鋪一片新的。座標是修好比例後的；和 Cut.level 不同，不用重切"""
    import shapely; from scipy.interpolate import RBFInterpolator as RBF; (i,j,k),q,_=__import__("mesh").VIEW[view]; fine=w.fine; ids=np.unique(fine[1][sel[fine[2]]]); H=fine[0][ids][:,[i,j]]; g=Polygon(poly); d=shapely.distance(shapely.points(H),g.exterior); inn=shapely.contains_xy(g,H[:,0],H[:,1]); out=np.nonzero(~inn&(d<ring)&(np.isin(ids,fine[1][ref[fine[2]]]) if ref is not None else True))[0]; out=out[np.random.default_rng(0).permutation(len(out))[:900]]; f=RBF(H[out],fine[0][ids[out],k],smoothing=20,kernel='thin_plate_spline',degree=2)
    u=np.nonzero(inn)[0]; dz=f(H[u])-fine[0][ids[u],k]; ok=np.abs(dz)<deep; u,dz=u[ok],dz[ok]; b=np.clip(d[u]/fade,0,1); fine[0][ids[u],k]+=b*dz; n=np.zeros((len(u),3)); n[:,k]=q; n[:,i]=-q*(f(H[u]+[1,0])-f(H[u]-[1,0]))/2; n[:,j]=-q*(f(H[u]+[0,1])-f(H[u]-[0,1]))/2; M=fine[3][ids[u]]; n=np.where(np.isnan(M),M,M*(1-b[:,None])+n/np.linalg.norm(n,axis=1)[:,None]*b[:,None]); fine[3][ids[u]]=n/np.linalg.norm(n,axis=1)[:,None]; print(f'抹平一塊 {len(u):,} 點，最多移 {np.abs(dz).max() if len(dz) else 0:.1f} 公釐'); return onto(view,lambda h,v:f(np.c_[h,v])),sel&shapely.contains_xy(g.buffer(-2),w.X[:,i],w.X[:,j])
def bridge(w,view,rails,sel,ref,deep=30.,m=61):
    """一條長的面整段重做：rails=[(橫, 邊1, 邊2), …] 兩條邊。兩側接上原本的高度和坡度，頭尾兩個截面的形狀漸變過去，所以稜線會連續（patch 只會鼓出一個圓的）。框裡的點貼到新面上；回傳 (at, 框, 框裡的面)，再把面丟掉、sheet(框,at) 鋪上"""
    import shapely; from scipy.interpolate import LinearNDInterpolator as LI,RegularGridInterpolator as RG,PchipInterpolator as PC; from scipy.ndimage import gaussian_filter1d as g1; (i,j,k),q,_=__import__("mesh").VIEW[view]; fine=w.fine; R=np.array(sorted(rails),float); a,b=PC(R[:,0],R[:,1]),PC(R[:,0],R[:,2]); x0,x1=R[0,0],R[-1,0]; h=np.linspace(x0,x1,m*2); po=Polygon(np.r_[np.c_[h,a(h)],np.c_[h,b(h)][::-1]]).buffer(0)
    ids=np.unique(fine[1][ref[fine[2]]]); P=fine[0][ids]; P=P[shapely.contains_xy(po.buffer(22),P[:,i],P[:,j])]; f0=LI(P[:,[i,j]],P[:,k]); u=np.linspace(0,1,m); her=lambda y0,s0,y1,s1:(lambda s:(2*s**3-3*s*s+1)*y0+(s**3-2*s*s+s)*s0+(3*s*s-2*s**3)*y1+(s**3-s*s)*s1)(u[None])
    A,B=a(h),b(h); wd=B-A; e=np.sign(wd); Y=lambda v:g1(f0(np.c_[h,v]),4)[:,None]; ya,yb=Y(A),Y(B); sa,sb=((ya-Y(A-6*e))/6*(wd*e)[:,None]),((Y(B+6*e)-yb)/6*(wd*e)[:,None]); H=her(ya,sa,yb,sb); end=lambda n:g1(f0(np.c_[np.full(m,h[n]),A[n]+u*wd[n]]),1)-H[n]; s=np.linspace(0,1,len(h))[:,None]; s=s*s*(3-2*s); H=H+(1-s)*end(0)+s*end(-1); G=RG((h,u),H,bounds_error=False,fill_value=None,method='cubic')
    f=lambda x,v:(lambda x,v:G(np.c_[np.clip(x,x0,x1),np.clip((v-a(np.clip(x,x0,x1)))/(b(np.clip(x,x0,x1))-a(np.clip(x,x0,x1))),0,1)]))(np.asarray(x,float),np.asarray(v,float)); ids=np.unique(fine[1][sel[fine[2]]]); Q=fine[0][ids]; z=shapely.contains_xy(po,Q[:,i],Q[:,j]); ids=ids[z]; dz=f(Q[z][:,i],Q[z][:,j])-Q[z][:,k]; ok=np.abs(dz)<deep; fine[0][ids[ok],k]+=dz[ok]; print(f'重做一條 {ok.sum():,} 點，最多移 {np.abs(dz[ok]).max():.1f} 公釐')
    return onto(view,f),po,sel&shapely.contains_xy(po.buffer(-.2),w.V[:,i],w.V[:,j])[w.F].all(1)      # 三個角都在框裡才丟，新的面才蓋得滿
def edging(w,view,A,B,smooth_=10.,near=20.):
    """兩組面的交界很毛、斷成好幾段時用：照 A 從 view 看的外框磨順成一條線，深度取附近交界點的平均。回傳一條線（點的位置），只留靠近 B 的那一段；給 gap 鋪膠條"""
    from scipy.ndimage import gaussian_filter1d as g1; from scipy.spatial import cKDTree; import shapely; (i,j,k),_q,_=__import__("mesh").VIEW[view]; P=np.concatenate(border(w,A,B,least=8.)); g=outline(w,A,view,smooth_=smooth_); g=max(getattr(g,'geoms',[g]),key=lambda q:q.area); E=np.array(shapely.segmentize(g.exterior,3.).coords)[:-1]; n=len(E); r=cKDTree(P[:,[i,j]]).query(E)[0]>near; from scipy.ndimage import binary_opening as bo; r=np.nonzero(bo(np.tile(r,3),np.ones(40,bool))[n:2*n])[0]      # 短的缺口照樣接起來
    if len(r): c=np.r_[r,r[0]+n]; m=np.diff(c).argmax(); E=np.roll(E,-c[m]-1,0)[:c[m+1]-c[m]-1]
    d,q=cKDTree(P[:,[i,j]]).query(E,k=min(12,len(P))); o=np.exp(-(d/8)**2)+1e-6; O=np.zeros((len(E),3)); O[:,[i,j]]=E; O[:,k]=(P[q][:,:,k]*o).sum(1)/o.sum(1); return g1(O,4,axis=0,mode='nearest')
def bead(w,M,n,depth,poly,sel,wide,mirror=1,inner=2.1,lift=.8,soft=2.):
    """燈罩四周的膠條：沿外框 poly 走一整圈，連續、等寬。白模的洞口邊很碎時用：膠條照車身（sel 的面）的最高輪廓貼上去，把碎邊整個蓋住，不動車身。
    M 是 (橫, 直) 兩個方向、n 是朝外的方向、depth(平面點) 是燈罩面的高度；wide(外框點, 往外方向) 回傳每一點往外幾公釐，inner 壓在燈罩上幾公釐；mirror=-1 做另一邊。回傳 (點, 面, 整片落在框裡的碎面)"""
    import shapely; from scipy import ndimage as nd; from scipy.spatial import cKDTree; from scipy.interpolate import RegularGridInterpolator as RG; g1=nd.gaussian_filter1d; flip_=np.array([1,1,mirror]); r=shapely.geometry.polygon.orient(poly).exterior; nr=int(r.length/2.); C=g1(shapely.get_coordinates(r.interpolate(np.arange(nr)*r.length/nr)),soft,axis=0,mode='wrap'); T=np.roll(C,-1,0)-np.roll(C,1,0); T/=np.linalg.norm(T,axis=1)[:,None]; R=np.c_[T[:,1],-T[:,0]]; W=np.asarray(wide(C,R),float); K=cKDTree(C)
    a,b=C.min(0)-40,C.max(0)+40; gx,gy=np.arange(a[0],b[0],4.),np.arange(a[1],b[1],4.); dz=RG((gx,gy),depth(np.stack(np.meshgrid(gx,gy,indexing='ij'),-1).reshape(-1,2)).reshape(len(gx),len(gy)),bounds_error=False,fill_value=None); P,F,par=w.fine[:3]
    def local(q): u=q@M.T; d,k=K.query(u,distance_upper_bound=26); ok=np.isfinite(d); k=np.where(ok,k,0); return ok,k,((u-C[k])*R[k]).sum(1),q@n-dz(u)
    f=F[sel[par]]; ok,k,s,h=local(P*flip_); f=f[(ok&(s>-9)&(s<W.max()+9)&(h>-9)&(h<45))[f].all(1)]; B=np.array([(i,j,6-i-j) for i in range(7) for j in range(7-i)])/6.; q=np.einsum('bk,nkd->nbd',B,P[f]*flip_).reshape(-1,3); ok,k,s,h=local(q); S=.5; ns=int((W.max()+6)/S); c=np.floor((s+3)/S).astype(int); m=ok&(c>=0)&(c<ns)&(h>-6); E=np.full((nr,ns),-9.); np.maximum.at(E,(k[m],c[m]),h[m]); E=nd.maximum_filter(E,(5,3),mode=('wrap','nearest')); E=np.maximum(E,0); E=nd.gaussian_filter(E,(3.,1.),mode=('wrap','nearest')); H=lambda s:(lambda x:(lambda i,t:E[np.arange(nr),i]*(1-t)+E[np.arange(nr),i+1]*t)(x.astype(int),x-x.astype(int)))(np.clip((s+3)/S-.5,0,ns-1.01))
    rows=[(-inner-.5+0*W,-1.6+0*W)]+[(x:=-inner+(W+inner)*t,H(x)+lift*min(1,.25+4*t,.4+4*(1-t))) for t in np.linspace(0,1,11)]+[(W+.9,H(W+.9)-2.)]; V=np.stack([(C+R*a[:,None])@M+(dz(C+R*a[:,None])+b)[:,None]*n for a,b in rows],1).reshape(-1,3); nw=len(rows); i=np.arange(nr)[:,None]*nw+np.arange(nw-1)[None]; j=(i+nw)%(nr*nw); G=np.r_[np.stack([i,i+1,j+1],-1).reshape(-1,3),np.stack([i,j+1,j],-1).reshape(-1,3)]; t3=V[G]; z=(np.cross(t3[:,1]-t3[:,0],t3[:,2]-t3[:,0])@n).sum(); G=G if (z>0)==(mirror>0) else G[:,::-1]
    ok,k,s,h=local(w.V*flip_); print(f'膠條一圈 {r.length:.0f} 公釐，往外 {W.min():.1f}–{W.max():.1f}，外邊比燈罩高',np.percentile(H(W),[0,50,100]).round(1)); return V*flip_,G,sel&(ok&(s<.3)&(np.abs(h)<30))[w.F].all(1)
