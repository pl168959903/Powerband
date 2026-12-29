"""新做的零件，給造型程式 import（公釐；輪子以輪軸為原點、繞 z 軸）。回傳 (點, 面)。
輪胎 tyre、輪圈外環 rim＋lathe、碟盤 reardisc、齒盤 sprocket、螺帽 nut、任意剖面旋轉 lathe、任意外形擠出 extr。尺寸和花紋照那台車改。
做完一定跑 back.py：lathe 的剖面走反了，整個零件會朝內，在網站上是透的。"""
import numpy as np, trimesh; from shapely.geometry import Polygon, Point, LineString; from shapely.ops import unary_union; from shapely import affinity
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
def tyre(R,hw,seat=229,front=True,N=13,px=1.6):
    """胎面是真的溝紋：左右各一組長弧溝，外側加短溝。hw 半寬"""
    crown=.30 if front else .235; zt=hw*.985
    # 截面：胎唇 → 胎側最寬 → 胎肩 → 胎面正中
    shape=[(hw*.86 if front else hw*.80,seat-1.5),(hw*.93,seat+4),(hw,seat+(R-seat)*.38),(hw*.985,seat+(R-seat)*.55)]
    q=np.array(shape); arc=[]; z0,r0=shape[-1]
    for t in np.linspace(0,1,40)[1:]:
        a=t*np.pi/2; e=1.72 if front else 1.95; arc.append((z0*np.cos(a)**(2/e),r0+(R-r0)*np.sin(a)**(2/e)))
    h=np.r_[q,arc]; prof=np.r_[h,(h*[-1,1])[::-1][1:]]; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; m=int(s[-1]/px); u=np.linspace(0,s[-1],m); p=np.c_[np.interp(u,s,prof[:,0]),np.interp(u,s,prof[:,1])]
    # 平滑截面
    for _ in range(6): p[1:-1]=(p[:-2]+2*p[1:-1]+p[2:])/4
    n=int(2*np.pi*R/px); V,F=lathe(p,n); r=np.hypot(V[:,0],V[:,1]); th=np.arctan2(V[:,1],V[:,0]); z=V[:,2]; az=np.abs(z)/hw; side=z>0; P=2*np.pi/N; dirn=1 if front else -1
    def groove(z0,z1,sweep,phase,w,depth,bend=.5):
        """從離中線 z0 到 z1（半寬的倍數），往後斜 sweep 弧度"""
        t=np.clip((az-z0)/(z1-z0),0,1); c=phase+dirn*sweep*(t**(1+bend)); d=(th-c+P/2)%P-P/2; ds=np.abs(d)*r; slope=sweep*(1+bend)*t**bend/((z1-z0)*hw); dist=ds/np.sqrt(1+(slope*r)**2)
        over=np.maximum(z0-az,az-z1)*hw; dist=np.where(over>0,np.hypot(dist,over),dist); return depth*np.clip((w/2+.9-dist)/1.3,0,1)
    off=np.where(side,0,P/2); th0=th; th=th+off
    D=np.maximum.reduce([groove(.10,.66,.30,0,5.2 if front else 6.4,3.6),groove(.30,.80,.16,P*.52,4.2 if front else 5.4,3.2),groove(.80,.93,.03,P*.30,3.2,2.)])
    D*=np.clip((r-(R-(R-seat)*.50))/4,0,1)
    # 胎側的細環線
    rs=(r<R-(R-seat)*.47)&(az>.7); ring=.45*(np.abs((r-seat-9)%14-7)<.8)*rs
    f=(r-D-ring)/r; V[:,0]*=f; V[:,1]*=f; return V,F[:,::-1]
def rim(W,rin,lip=229,stripe=True):
    """輪圈外環：左右法蘭＋看得見的內圈面。W 法蘭內距"""
    h=W/2; o=[(h+7,lip-9),(h+7.2,lip-2.5),(h+5,lip),(h+2,lip-.5),(h,lip-4),(h-1,217.5),(h-14,215.5)]   # 外側（輪胎壓住的一面）
    i=[(h+6.2,lip-13),(h+3,207.5),(h-3,205),(h*.62,rin+5.5),(h*.36,rin+.6),(0,rin)]
    a=np.array(i[::-1]+o); left=(a*[-1,1])[::-1][:-1]; prof=rounded(np.r_[left,a],2.2,5); return prof
def extr(poly,t,z=0): m=trimesh.creation.extrude_polygon(poly,t); V=np.array(m.vertices); V[:,2]+=z-t/2; return V,np.array(m.faces)
def ringpoly(ri,ro,n=240): return Point(0,0).buffer(ro,quad_segs=n//4).difference(Point(0,0).buffer(ri,quad_segs=n//4))
def pt(r,a): return r*np.cos(np.radians(a)),r*np.sin(np.radians(a))
def reardisc():
    """後碟 250：銀色外環有孔，黑色內盤 5 爪"""
    hole=[Point(*pt(r,a*15+o)).buffer(3.1,quad_segs=5) for r,o in ((117.5,0),(110.5,5),(103.5,10)) for a in range(24)]; ring=ringpoly(95,125).difference(unary_union(hole)); cut=[Point(*pt(95,a*45+22.5)).buffer(7,quad_segs=6) for a in range(8)]; ring=ring.difference(unary_union(cut))
    arms=unary_union([affinity.rotate(Polygon([(55,-9),(96,-7),(96,7),(55,9)]),a*45,origin=(0,0)) for a in range(8)]); car=unary_union([ringpoly(40,66),arms]).buffer(3).buffer(-3)
    but=[(lambda V,F:(V+np.r_[pt(93,a*45),0],F))(*lathe(rounded([(-5.2,0.01),(-5.2,7.2),(5.2,7.2),(5.2,.01)],1),20)) for a in range(8)]; return extr(ring,5),extr(car,5.4),but
def sprocket(n=44,pitch=15.875,k=1.):
    """後齒盤 44 齒（鏈條 525），有減重孔"""
    R=pitch/2/np.sin(np.pi/n); a=np.arange(n)*2*np.pi/n; ro=R+3.8; roll=[Point(R*np.cos(x+np.pi/n),R*np.sin(x+np.pi/n)).buffer(5.3,quad_segs=5) for x in a]; tooth=Point(0,0).buffer(ro,quad_segs=90).difference(unary_union(roll)); tip=unary_union([Polygon([(0,0)]+[(np.cos(x+d)*(ro+2 if d in(-.016,.016) else R-2),np.sin(x+d)*(ro+2 if d in(-.016,.016) else R-2)) for d in (-.0714,-.045,-.016,.016,.045,.0714)]) for x in a]); g=tooth.intersection(tip)
    slot=unary_union([affinity.rotate(affinity.scale(Point(0,0).buffer(1,quad_segs=10),4.2,9.5),x*30).buffer(0) if 0 else affinity.translate(affinity.rotate(affinity.scale(Point(0,0).buffer(1,quad_segs=10),4.0,10.),x*30,origin=(0,0)),*pt(97,x*30)) for x in range(12)]); g=g.difference(slot).difference(Point(0,0).buffer(80,quad_segs=60)); return extr(g,6.)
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
rr=lambda a,b,r:Polygon([(-a/2+r,-b/2+r),(a/2-r,-b/2+r),(a/2-r,b/2-r),(-a/2+r,b/2-r)]).buffer(r,quad_segs=6)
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
rod=lambda a,b,r,c=1.: rounded([(a,.01),(a,r),(b,r),(b,.01)],c)
