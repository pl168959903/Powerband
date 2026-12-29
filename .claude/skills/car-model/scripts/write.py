"""把造型程式的零件寫成《模型標準》的 .glb，給造型程式 import。
G：物件名 → [(材質, 點 公釐, 面)]，多給一欄方向的就照抄（騎士）；M：材質名 → glTF 材質；anchors：[(名稱, 位置 公尺, 朝向或 None)]；extras：車名、作者、授權、版本；axles：前後輪軸（公釐），名稱有 #前輪 #後輪 的物件以它為原點"""
import json,struct,numpy as np
def mat(M,n,col,m=0.,r=.5,cc=None,em=None,a=None,ds=False):
    """加一種材質：col 是 #rrggbb 或線性三個數，m 金屬感、r 粗糙、cc 透明漆 (強度, 粗糙)、em 發光色、a 透明度、ds 雙面"""
    c=np.array([int(col[i:i+2],16)/255 for i in (1,3,5)]) if isinstance(col,str) else None; c=[float(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c] if c is not None else list(col); q=dict(name=n,pbrMetallicRoughness=dict(baseColorFactor=c+[1. if a is None else a],metallicFactor=m,roughnessFactor=r))
    if cc is not None: q['extensions']={'KHR_materials_clearcoat':dict(clearcoatFactor=cc[0],clearcoatRoughnessFactor=cc[1])}
    if em: q['emissiveFactor']=[int(em[i:i+2],16)/255 for i in (1,3,5)]
    if a is not None: q['alphaMode']='BLEND'
    if ds: q['doubleSided']=True
    M[n]=q; return n
def write(path,G,M,anchors,extras,axles):
    bins=[];views=[];accs=[];at=0; mats=[];mi={};nodes=[];meshes=[]
    def put(a,target):
        nonlocal at
        b=a.tobytes(); views.append(dict(buffer=0,byteOffset=at,byteLength=len(b),target=target)); bins.append(b+b'\0'*(-len(b)%4)); at+=len(bins[-1]); return len(views)-1
    def mt(n):
        if n not in mi: mi[n]=len(mats); mats.append(M[n] if n in M else dict(name=n,pbrMetallicRoughness=dict(baseColorFactor=[.3,.3,.3,1],metallicFactor=0,roughnessFactor=.6)))
        return mi[n]
    tot=0
    for name,ps in G.items():
        by={}
        for m,*x in ps: by.setdefault((m,len(x)),[]).append(tuple(x))
        o=np.array(axles[0] if '#前輪' in name else axles[1] if '#後輪' in name else (0,0,0)); pr=[]
        for (m,_),q in by.items():
            Vs=[];Fs=[];n=0
            if len(q[0])==4:                      # 燙平過的表面：反光方向已經算好，減面時照用
                q=[(V[u],inv.reshape(-1,3),N[u]) for V,f,N,_ in q for u,inv in [np.unique(f,return_inverse=True)]]; flag=dict(extras=dict(lit=1))
            else: flag={}
            if len(q[0])==3:                      # 帶著原本方向的零件（騎士）照抄
                V=((np.concatenate([x[0] for x in q])-o)/1000).astype(np.float32); f=np.concatenate([x[1]+n_ for x,n_ in zip(q,np.r_[0,np.cumsum([len(x[0]) for x in q])[:-1]].astype(int))]).astype(np.uint32); N=np.concatenate([x[2] for x in q]).astype(np.float32); tot+=len(f); accs.append(dict(bufferView=put(V,34962),componentType=5126,count=len(V),type='VEC3',min=V.min(0).tolist(),max=V.max(0).tolist())); accs.append(dict(bufferView=put(N,34962),componentType=5126,count=len(V),type='VEC3')); accs.append(dict(bufferView=put(f.ravel(),34963),componentType=5125,count=f.size,type='SCALAR')); pr.append(dict(attributes=dict(POSITION=len(accs)-3,NORMAL=len(accs)-2),indices=len(accs)-1,material=mt(m),**flag)); continue
            for V,f in q: u,inv=np.unique(f,return_inverse=True); Vs.append(V[u]);Fs.append(inv.reshape(-1,3)+n);n+=len(u)
            V=((np.concatenate(Vs)-o)/1000).astype(np.float32); f=np.concatenate(Fs).astype(np.uint32); u,inv=np.unique(V,axis=0,return_inverse=True); f=inv.reshape(-1)[f]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])].astype(np.uint32); V=u; tot+=len(f)
            c=np.cross(V[f[:,1]]-V[f[:,0]],V[f[:,2]]-V[f[:,0]]); N=np.stack([np.bincount(f.ravel(),np.repeat(c[:,a],3),len(V)) for a in range(3)],1); N=(N/(np.linalg.norm(N,axis=1)[:,None]+1e-20)).astype(np.float32)
            accs.append(dict(bufferView=put(V,34962),componentType=5126,count=len(V),type='VEC3',min=V.min(0).tolist(),max=V.max(0).tolist())); accs.append(dict(bufferView=put(N,34962),componentType=5126,count=len(V),type='VEC3')); accs.append(dict(bufferView=put(f.ravel(),34963),componentType=5125,count=f.size,type='SCALAR')); pr.append(dict(attributes=dict(POSITION=len(accs)-3,NORMAL=len(accs)-2),indices=len(accs)-1,material=mt(m)))
        meshes.append(dict(name=name,primitives=pr)); q=dict(name=name,mesh=len(meshes)-1); o.any() and q.update(translation=(o/1000).tolist()); nodes.append(q)
    for name,p,d in anchors:
        q=dict(name=name,translation=[float(x) for x in p])
        if d is not None:
            d=np.array(d,float); d/=np.linalg.norm(d); y=np.array([0,1,0.]); ax=np.cross(y,d); c=y@d; r=np.r_[ax,1+c]; r/=np.linalg.norm(r); q['rotation']=[float(x) for x in r]
        nodes.append(q)
    J=dict(asset=dict(version='2.0',generator='Powerband car-model'),scene=0,scenes=[dict(nodes=list(range(len(nodes))),extras=extras)],nodes=nodes,meshes=meshes,materials=mats,accessors=accs,bufferViews=views,buffers=[dict(byteLength=at)],extensionsUsed=['KHR_materials_clearcoat'])
    j=json.dumps(J,ensure_ascii=False).encode(); j+=b' '*(-len(j)%4); b=b''.join(bins); open(path,'wb').write(b'glTF'+struct.pack('<II',2,28+len(j)+len(b))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(b),b'BIN\0')+b); print(path,f'{tot:,} 面',len(nodes),'物件',round(len(b)/1e6,1),'MB')
