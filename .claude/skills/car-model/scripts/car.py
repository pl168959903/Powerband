"""把一個現成的模型做成網站的車。每台車只寫一份 powerband-cars/cars/<車>/做法.py（座標、顏色、尺寸），程式都在這裡，共用。
放背景跑，做完只印結果（15 行左右），過程在 過程.txt。沒變的東西不重算：投影、燙平的每一小塊、轉檔
  python3 car.py <車> 原檔.glb          從頭做到好：切 → 修比例 → 組車上材質 → 減面 → 檢查。沒改的步驟自動跳過；第一次要給原檔，之後不用
  python3 car.py <車> 看 右 [左 前…]     切好的結果上色、帶刻度的圖 → 看.png。加 色＝原檔顏色、件＝原零件編號、形＝灰色加紅色交界線、近=小x,大x,小y,大y（或 左@小x,大x,小y,大y 各自放大）、藏=／單= 名稱或原零件編號、斜30/20＝從車頭往右轉 30 度、抬高 20 度看、盒=x0,x1,y0,y1,z0,z1 只看這一塊（剖面）
  python3 car.py <車> 只 頭燈,儀表       只做這幾個物件和緊鄰的，做完直接印檢查、拍近照 → 近照.jpg
  python3 car.py <車> 粗 ／ 快           粗：減面放寬三倍，先看整台；快：做到組車就停，不減面
做法.py 裡寫：FRONT='+z'（車頭朝原檔的哪邊）、cut(c)、fit(f)、dress(d)，用到的東西見 mesh.Cut、fit.Fit、made.py 和這裡的 Dress。範例：cars/h2/做法.py
結果在 powerband-cars/tools/out/make/<車>/：slim.glb 交件用、full.bin 網站用、標準檢查.jpg 十二個角度、report.txt 檢查全文、clocks.json 收下時填進 car.json"""
import sys,os,time,json,struct,hashlib,subprocess as sp,re; sys.dont_write_bytecode=True; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
import numpy as np
from concurrent.futures import ThreadPoolExecutor as TP
import mesh,made,parts,fit as fitting,iron as ironing,write
from mesh import *; from matplotlib.path import Path as MP
ROOT=os.path.abspath(HERE+'/../../../../../powerband-cars'); TOOLS=ROOT+'/tools'; T0=time.time()
OUT=sys.stdout; TIMES=[]; WARN=re.compile('種子落空|找不到|沒有|沒給|←差太多|✗')
def say(*a): t=time.time()-T0; TIMES.append((a[0],t-sum(x for _,x in TIMES))); print(f'[{t:.0f} 秒]',*a,flush=True)
def end(*lines):
    """只把結果印在畫面上：各段幾秒、要注意的事、檢查"""
    sys.stdout.flush(); sys.stdout=OUT; log=open('過程.txt',encoding='utf8').read().split('\n'); print('｜'.join(f'{n} {t:.0f}' for n,t in TIMES if t>=.5)+f'｜共 {time.time()-T0:.0f} 秒'); odd=[l.strip()[:200] for l in log if WARN.search(l) or '實車／模型' in l]; print('\n'.join(odd[:8]+([f'（還有 {len(odd)-8} 件，見 過程.txt）'] if len(odd)>8 else [])+[l for l in lines if l]))
def load(f):
    """讀 .glb 的物件：名稱 → [(材質, 點 公釐, 面, 方向)]，和定位點"""
    d=open(f,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); B=d[28+n:]; T={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}; K={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
    def acc(i): a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); t=np.dtype(T[a['componentType']]); w=K[a['type']]*t.itemsize; st=v.get('byteStride') or w; q=np.frombuffer(B,np.uint8,(a['count']-1)*st+w,o); x=np.lib.stride_tricks.as_strided(q,(a['count'],w),(st,1)).copy().view(t).reshape(a['count'],-1); return x.astype(float)/np.iinfo(t).max if a.get('normalized') else x
    O={};A={}
    for q in J['nodes']:
        if 'mesh' not in q: A[q.get('name','')]=np.array(q.get('translation',(0,0,0))); continue
        O[q['name']]=[(J['materials'][p['material']]['name'],(acc(p['attributes']['POSITION']).astype(float)+q.get('translation',(0,0,0)))*1000,acc(p['indices']).reshape(-1,3).astype(int),acc(p['attributes']['NORMAL']).astype(float)) for p in J['meshes'][q['mesh']]['primitives']]
    return O,A
def drop(src,dst,word):
    """拿掉名稱裡有 word 的物件"""
    d=open(src,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); out={i for i,q in enumerate(J['nodes']) if word in q.get('name','')}; s=J['scenes'][J.get('scene',0)]; s['nodes']=[i for i in s['nodes'] if i not in out]; at=np.cumsum([i not in out for i in range(len(J['nodes']))])-1; J['nodes']=[q for i,q in enumerate(J['nodes']) if i not in out]; s['nodes']=[int(at[i]) for i in s['nodes']]; j=json.dumps(J,ensure_ascii=False).encode(); j+=b' '*(-len(j)%4); r=d[20+n:]; open(dst,'wb').write(b'glTF'+struct.pack('<II',2,20+len(j)+len(r))+struct.pack('<I4s',len(j),b'JSON')+j+r)
class Dress(Cut):
    """組車。d.X 是修好比例後的位置，d.X0 是切的時候的位置；選面和切的時候一樣用 has、parts、area、along
    d.color(車漆=(…),第二色=…,飾條=…) 顏色；d.use('物件','材質','名稱 名稱') 改標準表；d.add(物件,材質,點,面,位置) 放新零件
    d.wheels() 輪胎＋輪圈外環；d.on(輪軸,側面位置,零件) 放在輪軸上；d.anchor(名稱,位置,朝向) 定位點；d.rider() 騎士"""
    def __init__(s,wd,X0,car,axles):
        super().__init__(wd); s.X0=X0; s.az0=np.abs(X0[:,2]); s.car=car; s.bike=car['kind']!='car'; s.front,s.rear=axles; s.M={}; s.G={}; s.anchors=[]; s.clocks={}; s.tol=dict(parts.TOL); s.to={k:(n,m) for n,r in parts.PART.items() for m,ks in r for k in ks.split()}; s.gone=set(parts.DROP); [s.mat(n,*a) for n,a in parts.MAT.items()]; s.names=mesh.LAB
        spec=[made.size(t,'car' if not s.bike else 'bike') for t in car['tyres']]; s.tyres=spec; s.old=None
        for f in (f"{ROOT}/cars/{car['id']}/model/model.glb",f"{TOOLS}/out/hand/{car['id']}.glb",f"{TOOLS}/out/hand/{car['id']}/{car['id']}.glb"):
            if os.path.exists(f): s.old=f; break
        s.was,s.marks=load(s.old) if s.old else ({},{})
    def mat(s,n,*a,**k): return write.mat(s.M,n,*a,**k)
    def color(s,**k): [s.mat(n,*(a if isinstance(a,tuple) else (a,))) for n,a in k.items()]
    def use(s,node,m,names): [s.to.__setitem__(n,(node,m)) for n in names.split()]
    def add(s,node,m,V,F,at=(0,0,0)): s.G.setdefault(node,[]).append((m,np.asarray(V,float)+np.array(at,float),np.asarray(F)))
    def plane(s,sel): return made.plane(s.w,sel)
    def drape(s,view,path,wd,node,m,sel,**k): made.drape(s.add,s.w,view,path,wd,node,m,sel,**k)
    def wheels(s,pattern=None,inner=(None,None),rimw=(None,None),stripe=None,face='輪圈黑',line='飾條',track=None,**over):
        """前後輪胎和輪圈外環；尺寸來自 car.json 的 tyres。汽車左右各一個"""
        if not s.bike and not track: track=(s.car['size']['width']*1000-2*s.tyres[0]['hw']-40,s.car['size']['width']*1000-2*s.tyres[1]['hw']-40); print('輪距沒給（track=(前,後)），先估',track)
        pattern=pattern or (('運動前','運動後') if s.bike else ('汽車','汽車'))
        for i,(ax,n) in enumerate(((s.front,'前'),(s.rear,'後'))):
            z=made.size(s.car['tyres'][i],'bike' if s.bike else 'car',rimw[i]); z['R']=ax[1]; tv,tf=made.tyre(z,pattern[i],**{k:(v[i] if isinstance(v,tuple) else v) for k,v in over.items()}); V,F,L=made.rim(z,inner[i],stripe)
            for sd in ((0,) if s.bike else (1,-1)):
                at=np.array(ax,float)+[0,0,sd*track[i]/2 if sd else 0]; k={0:'',1:'右',-1:'左'}[sd]; s.add(f'{n}{k}輪胎 #{n}輪','輪胎',tv,tf,at); s.add(f'{n}{k}輪圈 #{n}輪',face,V,F,at); len(L) and s.add(f'{n}{k}輪圈 #{n}輪',line,V,L,at)
    def on(s,wheel,z,node,m,part): ax=s.front if wheel=='前' else s.rear; s.add(node,m,*part,(ax[0],ax[1],z))
    def anchor(s,name,at,to=None): s.anchors.append((name,tuple(float(x)/1000 for x in at),to))
    def clock(s,i,at,to,r,tilt,name='轉速錶'):
        """第 i 個指針錶：定位點加上 car.json 的 clocks 前五個數字（at、to、tilt 是 gauge() 的結果，r 錶面半徑），收下時自動填"""
        s.anchor(f'{name} #儀表={i}',at,to); s.clocks[i]=[round(float(x),4) for x in (*np.asarray(at)/1000,r/1000)]+[round(tilt)]
    def bar(s,sel):
        """長條零件（握把、消音器、叉管）的中心和軸向"""
        c=np.average(s.X[sel],0,s.A[sel]); v=np.linalg.svd(((s.X[sel]-s.X[sel].mean(0))*np.sqrt(s.A[sel])[:,None])[::max(1,sel.sum()//20000)],full_matrices=False)[2][0]; t=(s.X[sel]-c)@v; return c+v*np.percentile(t,[2,98]).mean(),v
    def lumps(s,i):
        """i 這些面（編號）各屬於哪一塊相連的東西"""
        u,g=np.unique(s.w.F[i],return_inverse=True); g=g.reshape(-1,3); return connected_components(sparse.coo_matrix((np.ones(2*len(g)),(np.r_[g[:,0],g[:,1]],np.r_[g[:,1],g[:,2]])),shape=(len(u),)*2),False)[1][g[:,0]]
    def mouth(s,inner):
        """排氣口：inner 是管口的內壁。量最大的那一根管子的圓和軸，開口（可以是斜切的）取整圈的正中間，不受零星碎面影響。回傳 中心、朝外方向、口徑"""
        i=np.nonzero(inner)[0]; l=s.lumps(i); i=i[l==np.bincount(l,s.A[i]).argmax()]
        X,N,A=s.X[i],s.N[i],s.A[i]; k=np.ones(len(i))
        for _ in range(4): v=np.linalg.eigh((N*(A*k)[:,None]).T@N)[1][:,0]; k=(np.abs(N@v)<.25)*1.+1e-6      # 軸：和管壁的面都垂直
        v=v*(-np.sign(v[0]) if abs(v[0])>.3 else np.sign(v[1])); a=np.cross(v,np.eye(3)[np.abs(v).argmin()]); a/=np.linalg.norm(a); b=np.cross(v,a); x=np.stack([X@a,X@b],1); n=np.stack([N@a,N@b],1); W_=A*k
        for _ in range(12):      # 圓：每個面的法線都指向圓心，(x−c)·n＝−r
            M=np.c_[n,np.ones(len(n))]; c=np.linalg.lstsq(M*np.sqrt(W_)[:,None],(x*n).sum(1)*np.sqrt(W_),rcond=None)[0]; e=np.abs(M@c-(x*n).sum(1)); W_=A*k/(1+(e/2)**2)
        r=abs(c[2]); q=(x-c[:2]); on=(np.abs(np.hypot(*q.T)-r)<r*.15)&(k>.5); w=((np.degrees(np.arctan2(q[:,1],q[:,0]))+360)%360//15).astype(int); t=X@v; top=[t[on&(w==j)].max() for j in range(24) if (on&(w==j)).any()]
        return a*c[0]+b*c[1]+v*np.median(top),v,round(2*r)
    def rider(s,grip,bar=None,was=None,near=115,far=340,low=800):
        """騎士取自這台車原本的標準檔，手移到新的握把 grip（公釐）。bar 新握把的方向、was 舊握把的方向，都給才會轉手腕"""
        n=next((n for n in s.was if '#騎士' in n),None)
        if not n: say('原本的標準檔沒有騎士：先在 tools 執行 ./one',s.car['id'],'hand'); return
        c0=next(v for k,v in s.marks.items() if '#握把' in k)*1000; mine=s.old.endswith('model/model.glb'); c0=c0+(0,0,0 if mine else 2.2); was=None if mine else was   # 已經收下的新模型：手在上次就轉好了，只跟著握把移
        a0,a1=[np.array(a,float)/np.linalg.norm(a) for a in ((was,bar) if bar is not None and was is not None else ((0,0,1),)*2)]; ax=np.cross(a0,a1); sn=np.linalg.norm(ax); th=np.arctan2(sn,a0@a1); ax=ax/sn if sn>1e-6 else np.array([0,1.,0])
        def rot(v,t): t=t[:,None]; return v*np.cos(t)+np.cross(ax,v)*np.sin(t)+ax*(v@ax)[:,None]*(1-np.cos(t))
        out=[]
        for m,V,F,N in s.was[n]: r=np.linalg.norm(V-c0,axis=1); k=1-np.clip((r-near)/(far-near),0,1); k=k*k*(3-2*k)*np.clip((V[:,1]-low+20)/40,0,1); out.append((m,V+rot(V-c0,k*th)-(V-c0)+k[:,None]*(np.array(grip)-c0),F,rot(N,k*th)))
        s.G[n]=out
    def finish(s):
        for k,v in s.marks.items():
            if '#眼睛' in k and not any('#眼睛' in a[0] for a in s.anchors): s.anchors.insert(0,(k,tuple(map(float,v)),None))
        miss=[n for i,n in enumerate(s.names) if (s.L==i).any() and n not in s.to and n not in s.gone]
        if miss: sys.exit(f'這些名稱沒有材質，在 dress 裡用 d.use(物件, 材質, 名稱) 指定，或加進 d.gone 丟掉：{miss}')
        P,F,par,lit=s.w.fine; L=s.L[par]; on=~np.isnan(lit[F]).any((1,2)); m=np.bincount(L,on,len(s.names))/np.maximum(np.bincount(L,minlength=len(s.names)),1); P,L=ironing.seams(P,F,L,[i for i,n in enumerate(s.names) if m[i]>.5 or n in parts.SEAM])      # 燙平過的零件，加上緊鄰車殼的大片
        for i,n in enumerate(s.names):
            k=L==i
            if n in s.gone or not k.any(): continue
            node,m=s.to[n]; f_=F[k]; f=~np.isnan(lit[f_]).any((1,2))      # 名稱在原本的面上分，寫出去的是切細、燙平過的
            if f.any(): s.G.setdefault(node,[]).append((m,P,f_[f],lit,'順'))
            if not f.all(): s.add(node,m,P,f_[~f])
        need={m for q in s.G.values() for m,*_ in q if not m.startswith('site:') and m not in s.M}-{m for q in s.was.values() for m,*_ in q}
        if need: sys.exit(f'這些材質沒有顏色，用 d.color 或 d.mat 給：{sorted(need)}')
def main():
    a=sys.argv[1:]; len(a) or sys.exit(__doc__); car=a[0]; R=f'{ROOT}/cars/{car}'; W_=os.environ.get('WORK') or f'{TOOLS}/out/make/{car}'; os.makedirs(W_,exist_ok=True); spec=json.load(open(R+'/car.json')); src=next((x for x in a[1:] if x.endswith('.glb')),None); rp=os.environ.get('RECIPE') or R+'/做法.py'
    os.path.exists(rp) or sys.exit(f'先寫 {rp}，複製 cars/h2/做法.py 來改'); text=open(rp,encoding='utf8').read(); r={'__file__':rp,'__name__':'做法'}; r.update({k:v for k,v in {**vars(mesh),**vars(made),'curve':fitting.curve,'MP':MP}.items() if not k.startswith('__')}); r['np']=np; exec(compile(text,rp,'exec'),r)
    os.chdir(W_); mesh.MEMO=W_+'/cast'; sys.stdout=open('過程.txt','w',encoding='utf8'); sec=lambda n:re.search(rf'^def {n}\(.*?(?=^\S|\Z)',text,re.S|re.M); body=lambda n:(sec(n) or [''])[0]; const=re.sub(r'^def \w+\(.*?(?=^\S|\Z)','',text,flags=re.S|re.M); code=lambda *f:''.join(open(f'{HERE}/{x}').read() for x in f); H=lambda *x:hashlib.sha1('|'.join(map(str,x)).encode()).hexdigest(); st=json.load(open('state.json')) if os.path.exists('state.json') else {}
    made_=lambda f:hashlib.sha1(open(f,'rb').read()).hexdigest()
    def stale(k,h,f): return st.get(k)!=h or not all(os.path.exists(x) for x in f)
    def done(k,h): st[k]=h; json.dump(st,open('state.json','w'))
    if src: src=os.path.join(CWD,src); k=f'{os.path.getsize(src)} {hashlib.sha1(open(src,"rb").read()).hexdigest()} {r.get("FRONT","+z")} {r.get("LENGTH",0)}'
    else: k=st.get('src') or sys.exit('第一次要給原檔.glb')
    if stale('src',k,['whole.npz']): src or sys.exit('原檔不在了，再給一次'); mesh.whole(os.path.join(CWD,src),r.get('LENGTH') or spec['size']['length']*1000,'whole.npz',r.get('FRONT','+z')); done('src',k); say('讀進來',f"{len(np.load('whole.npz')['F']):,} 面")
    h1=H(k,const,body('cut'),code('mesh.py')); w=None
    if stale('cut',h1,['cut.npz']):
        w=W('whole.npz'); c=Cut(w); r['cut'](c); w=c.w; cutmesh=getattr(w,'cut',False); cutmesh and (w.geo(),np.savez('mesh.npz',V=w.V,F=w.F,S=w.S,C=w.C,part=np.array(w.part))); os.path.exists('mesh.npz') and not cutmesh and os.remove('mesh.npz'); np.savez('cut.npz',L=c.L,names=np.array(mesh.LAB)); done('cut',h1); q=c.left(); say('切好',len(mesh.LAB)-1,'個名稱'+(f'；還沒分的（原零件編號: 面數）{q}' if q else ''))
    base='mesh.npz' if os.path.exists('mesh.npz') else 'whole.npz'; d=np.load('cut.npz'); L=d['L'].copy(); mesh.LAB[:]=[str(x) for x in d['names']]
    if '看' in a: sys.stdout=OUT; return look(w or W(base),L,a[a.index('看')+1:])
    h2=H(made_('cut.npz'),const,body('fit'),code('fit.py'),json.dumps(spec['size']),spec['tyres'])
    tz=[made.size(t,'car' if spec['kind']=='car' else 'bike') for t in spec['tyres']]; wb=spec['size']['wheelbase']*500; axles=[(wb,round(tz[0]['R']),0),(-wb,round(tz[1]['R']),0)]
    if stale('fit',h2,['fit.npz']):
        w=w or W(base); f=fitting.Fit(smooth(w.V,w.F,L,w),w.F,L,w.S,mesh.LAB); f.axles=axles; f.size={k:v*1000 for k,v in spec['size'].items()}; r['fit'](f); T=f.P[w.F]; n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); bad=((n*w.N).sum(1)<0)&(w.A>.2); keep=~np.isin(L,[i for i,x in enumerate(mesh.LAB) if x in parts.DROP]); np.savez('fit.npz',P=f.P); done('fit',h2); q=f.P[np.unique(w.F[keep])]; say('比例修好',f'翻面 {bad.sum()}'); X=T.mean(1); seat=(L==mesh.LAB.index('坐墊'))&(np.abs(X[:,2])<40)&(n[:,1]>.8*np.linalg.norm(n,axis=1)) if '坐墊' in mesh.LAB else np.zeros(len(L),bool)
        print('   實車／模型（公釐）：'+'｜'.join(f'{a_} {b:.0f}／{c_:.0f}'+(' ←差太多' if abs(c_/b-1)>.02 else '') for a_,b,c_ in [('全長',f.size['length'],max(q[:,0].max(),axles[0][0]+axles[0][1])-min(q[:,0].min(),axles[1][0]-axles[1][1])),('全高',f.size['height'],q[:,1].max())]+([('座高',f.size['seat'],np.percentile(X[seat][:,1],3))] if seat.any() and 'seat' in f.size else [])))
    pick=[x for x in mesh.LAB if x in r.get('IRON',parts.IRON)]; big=[x for x in mesh.LAB if x in r.get('FAIR',())]; hi=H(made_('cut.npz'),made_('fit.npz'),pick,*([big] if big else []),code('iron.py'))
    if stale('iron',hi,['iron.npz']):
        w=w or W(base); P,V_,F_,par=ironing.refine(np.load('fit.npz')['P'],w.V,w.F,np.isin(L,[mesh.LAB.index(x) for x in pick]),L=L); P,NV=ironing.iron(P,F_,np.isin(L[par],[mesh.LAB.index(x) for x in pick]),store='blocks.npz'); P,NV=ironing.fair(P,F_,NV,np.isin(L[par],[mesh.LAB.index(x) for x in big])) if big else (P,NV); np.savez('iron.npz',P=P,V=V_,F=F_,par=par,N=NV); done('iron',hi); say('表面燙平了')
    only=a[a.index('只')+1].split(',') if '只' in a else None; h3=H(made_('cut.npz'),made_('iron.npz'),const,body('dress'),code('car.py','made.py','parts.py','write.py'),[open(f'{R}/{x}',encoding='utf8').read() for x in sorted(os.listdir(R)) if x.endswith('.py') and f'{R}/{x}'!=rp],os.path.exists(f'{R}/model/model.glb'),json.dumps({k_:v for k_,v in spec.items() if k_!='clocks'},sort_keys=True))
    if only or stale('dress',h3,['raw.glb']):
        w=w or W(base); q=np.load('iron.npz'); X0=w.X.copy(); w2=object.__new__(W); w2.V,w2.F,w2.S,w2.C,w2.part=q['P'][:len(w.V)],w.F,w.S,w.C,w.part; w2.geo(); w2.fine=(q['P'],q['F'],q['par'],q['N']); g=Dress(w2,X0,spec,axles); mesh.LAB[:]=[str(x) for x in d['names']]; g.L[:]=L; g.N0=w.N; r['dress'](g); g.finish(); G=g.G
        if only: must=('把手','消音器','前輪圈','後輪圈','前輪胎','後輪胎','頭燈','尾燈','煞車燈','定位燈','後方向燈','車牌'); node=np.array([g.to.get(n,('',))[0].split(' ')[0] for n in mesh.LAB]); mine=np.isin(node,only); x,y=g.L[w.a],g.L[w.b]; by=set(node[x[mine[y]]])|set(node[y[mine[x]]]); G={k_:v for k_,v in G.items() if k_.split()[0] in must or '輪胎 #' in k_ or k_.split()[0] in by or any(k_.startswith(o) for o in only)}      # 緊鄰的一起做，才看得出交界順不順
        write.write('part.raw.glb' if only else 'raw.glb',G,g.M,g.anchors,{'車名':spec['name'],'作者':r.get('AUTHOR','使用者（外形）、Claude（切零件、比例、材質）'),'授權':r.get('LICENCE','保留所有權利，只供 Powerband 使用'),'版本':1},(g.front,g.rear)); json.dump(g.tol,open('tol.json','w'),ensure_ascii=False); only or json.dump(g.clocks,open('clocks.json','w')); only or done('dress',h3); say('組好',len(G),'個物件')
    if '快' in a: return end()
    tol=json.load(open('tol.json')); loose=3 if '粗' in a or only else 1; own=[f'{k_}={round(v*loose,2) if v>.1 else v}' for k_,v in sorted(tol.items(),key=lambda x:len(x[0]))]; h4=0 if only else H(made_('raw.glb'),own,code('slim.mjs','slim_work.mjs')); run=lambda *c,**k_:sp.run(c,capture_output=True,text=True,**k_); pack=lambda s_,b_:run('node','glb.mjs','make',car,f'{W_}/{s_}',f'{W_}/{b_}',f'{W_}/{b_}.json',cwd=TOOLS)
    def ok(q,what): q.returncode and sys.exit(f'{what}失敗：\n{(q.stdout+q.stderr)[-900:]}'); return q.stdout
    raw,slim=('part.raw.glb','part.glb') if only else ('raw.glb','slim.glb'); pool=TP(4); first=[]; h5=H(h4,'check',code('back.py','lost.py','check.py'))
    def early(): drop(raw,'raw0.glb','#騎士'); return [pool.submit(run,sys.executable,HERE+'/back.py','bare.glb'),pool.submit(run,sys.executable,'-I',HERE+'/lost.py','raw0.glb','bare.glb',car,'front=+x')]      # 這兩項不用等轉檔，和轉檔一起做
    if only or stale('slim',h4,['slim.glb','full.bin']):
        print(ok(run('node',HERE+'/slim.mjs',raw,slim,car,str(.7*loose),*own),'減面').strip().split('\n')[-1].split('（')[0]); drop(slim,'bare.glb','#騎士')
        say('減面'); first=[] if only or loose>1 else early(); print(ok(pack('bare.glb','part.bin') if only else pack(slim,'full.bin'),'轉檔').strip()); only or done('slim',h4); say('轉檔')      # bare.bin 要拍對照時 shoot.py 自己做
    if only:
        n=[o for o in only if any(k_.startswith(o) for k_ in G)][:3]; miss=[o for o in only if o not in n]
        with TP(2) as P: x,y=P.map(lambda c_:run(*c_,env=dict(os.environ,SIZE='900x600')),[(sys.executable,HERE+'/check.py',car,f'{W_}/part.glb','不拍'),(sys.executable,HERE+'/shoot.py',car,W_+'/近照.jpg',W_+'/part.bin',*[f'@{o}:{v}' for o in n for v in ('右前','左後')])])
        say('檢查、近照'); return end('只看這幾個和緊鄰的：'+'、'.join(sorted({k_.split()[0] for k_ in G})),*(x.stdout or x.stderr[-500:]).strip().split('\n')[1:-1],'圖：'+W_+'/近照.jpg' if not y.returncode else y.stderr[-300:],'沒有這個物件：'+'、'.join(miss) if miss else '')
    if loose>1: return end()
    if stale('check',h5,['report.txt']):
        J=(first or early())+[pool.submit(run,'./one',car,'check',W_+'/slim.glb',cwd=TOOLS),pool.submit(run,sys.executable,HERE+'/check.py',car)]; out=[x.result() for x in J]
        t='\n'.join(f'== {j}\n{(q.stdout+q.stderr).strip()}' for j,q in zip(('朝反','細節','交件','標準'),out)); open('report.txt','w').write(t); done('check',h5); say('檢查')
    t=open('report.txt').read(); p={k_:v.strip().split('\n') for k_,v in re.findall(r'== (朝反|細節|交件|標準)\n(.*?)(?=\n== |\Z)',t,re.S)}; end('朝反：'+p['朝反'][0]+'（標準 0.1 左右，超過 1 一定要修）','細節：'+p['細節'][0],*[l[:200] for l in p['交件'] if re.search('合格|✗|・|^全長 ',l)],*p['標準'][:-1],'全文：'+W_+'/report.txt')
def look(w,L,v):
    """切好的結果：每個名稱一種顏色。形＝灰色加紅線（名稱的交界），看交界有沒有在板縫上；藏=名稱,…／單=名稱,… 不看／只看這些；方向@x0,x1,y0,y1 各自放大；斜方位/仰角；盒=x0,x1,y0,y1,z0,z1"""
    n=len(mesh.LAB); rng=np.random.default_rng(4); col=rng.uniform(70,255,(max(n,int(w.S.max())+1),3)); mode='tex' if '色' in v else 'shape'; lab=w.S.astype(int) if '件' in v else L; num=lambda s:tuple(map(float,s.split(','))); opt=lambda k:next((x[len(k):] for x in v if x.startswith(k)),None); box=opt('近='); q=[]; sel=None
    key=lambda s:np.isin(L,[mesh.LAB.index(x) for x in s.split(',') if x in mesh.LAB])|np.isin(w.S,[int(x) for x in s.split(',') if x.isdigit()])      # 名稱或原零件編號
    if opt('藏='): sel=~key(opt('藏='))
    if opt('單='): sel=key(opt('單='))
    if opt('盒='): b=num(opt('盒=')); k=((w.X>=b[::2])&(w.X<=b[1::2])).all(1); sel=k if sel is None else sel&k
    w0=w
    for x,b in [(x.split('@')[0],num(x.split('@')[1]) if '@' in x else None) for x in v if x.split('@')[0] in VIEW or x.startswith('斜')] or [('右',None)]:
        w=w0
        if x[0]=='斜': w=mesh.turned(w0,*map(float,x[1:].split('/'))); x='右'
        i,j,_=VIEW[x][0]; X=w.X if sel is None else w.X[sel]; lo,hi=X.min(0),X.max(0); b=b or (num(box) if box else (lo[i]-20,hi[i]+20,lo[j]-20,hi[j]+20)); px=max((b[1]-b[0])/1500,(b[3]-b[2])/1100); im,I=pic(w,x,b,px,None,lab=None if mode=='tex' or '形' in v else lab,col=col,sel=sel,mode=mode,grid=50 if px>.5 else 10); f=font(14); fl=x in ('左','前'); J=I[:,::-1] if fl else I; M=np.where(J>=0,lab[np.maximum(J,0)],-1)
        if '形' in v: e=(M!=np.roll(M,1,0))|(M!=np.roll(M,1,1)); a=np.asarray(im).copy(); a[e]=(230,0,0); im=Image.fromarray(a)
        D=ImageDraw.Draw(im)
        for t in np.unique(M[M>=0]):
            m=M==t
            if m.sum()<250: continue
            from scipy import ndimage as nd
            d=nd.distance_transform_edt(m); y,xx=np.unravel_index(d.argmax(),d.shape); s=str(t) if '件' in v else mesh.LAB[t]; D.text((xx,y),s,fill='black',font=f,anchor='mm',stroke_width=2,stroke_fill='white')
        q.append(im)
    tile(q,'看.png',1 if len(q)<2 else 2)
if __name__=='__main__': CWD=os.getcwd(); main()
