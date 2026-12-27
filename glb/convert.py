"""bin <-> glb. python3 glb/convert.py to IN.bin OUT.glb | python3 glb/convert.py back IN.glb REF.bin OUT.bin"""
import sys,gzip,struct,json,re,numpy as np
VJ=open('site/veh.js').read()
def rd(p):
    r=gzip.decompress(open(p,'rb').read()); n=struct.unpack('<I',r[:4])[0]; h=json.loads(r[4:4+n]); o=4+n; P=[]
    for p in h['parts']:
        v,f=p['v'],p['f']; V=np.frombuffer(r,np.uint16,v*3,o).reshape(3,v).T*np.array(p['sc'])+np.array(p['lo']); b=np.frombuffer(r,np.uint8,v*4,o+v*6).reshape(4,v)
        if h.get('nf'):
            l=b[2].astype(int); x=((b[0].astype(int)<<4)|(l>>4))/2047.5-1; y=((b[1].astype(int)<<4)|(l&15))/2047.5-1; z=1-abs(x)-abs(y); N=np.stack([np.where(z<0,(1-abs(y))*np.where(x<0,-1,1),x),np.where(z<0,(1-abs(x))*np.where(y<0,-1,1),y),z],1)
        else: N=b[:3].view(np.int8).T.astype(float)
        N=N/np.maximum(1e-9,np.linalg.norm(N,axis=1))[:,None]; o+=v*10; t=np.int32 if p['big'] else np.int16; u=np.uint32 if p['big'] else np.uint16
        F=np.cumsum(np.frombuffer(r,t,f*3,o).astype(np.int64)).astype(u).reshape(-1,3); o+=f*3*(4 if p['big'] else 2); P.append((p['n'],p['m'],V.astype(np.float32),N.astype(np.float32),b[3]/127.,F.astype(np.uint32)))
    return h,P
def mat(m,L):
    lin=lambda c:[round(((int(c[i:i+2],16)/255+.055)/1.055)**2.4 if int(c[i:i+2],16)>10 else int(c[i:i+2],16)/255/12.92,4) for i in (0,2,4)]
    k={'paint':'hex','paint2':'hex2','paint3':'hex3','paint4':'hex4'}.get(m); q=re.search(r'\b%s: [PM]\(\{(.*?)\}'%m,VJ); q=q.group(1) if q else ''; c=re.search(r"color: (?:0x|C\([^)]*?'#)([0-9a-fA-F]{6})",q); g=lambda n,d:float((re.search(n+r': ([\d.]+)',q) or [0,d])[1])
    L={a:(b if isinstance(b,str) and re.fullmatch('#?[0-9a-fA-F]{6}',b) else None) for a,b in L.items()}; col=(L.get(k) if k else L.get(m)) or (c and c.group(1)) or '222222'; return dict(name=m,doubleSided=False,pbrMetallicRoughness=dict(baseColorFactor=lin(col.strip('#'))+[1],metallicFactor=g('metalness',.0),roughnessFactor=g('roughness',.35)))
def to(a,b):
    h,P=rd(a); G=dict(asset=dict(version='2.0',generator='Powerband'),scene=0,scenes=[dict(nodes=[],extras=dict(powerband=json.dumps(dict(meta=h['meta'],look=h.get('look',{})),separators=(',',':'))))],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[],buffers=[]); B=bytearray(); M={}
    def acc(x,ct,ty,tg,mm=False):
        while len(B)%4: B.append(0)
        G['bufferViews'].append(dict(buffer=0,byteOffset=len(B),byteLength=x.nbytes,target=tg)); B.extend(x.tobytes()); d=dict(bufferView=len(G['bufferViews'])-1,componentType=ct,count=len(x) if ty!='SCALAR' or x.ndim==1 else x.size,type=ty)
        if mm: d.update(min=x.min(0).tolist(),max=x.max(0).tolist())
        G['accessors'].append(d); return len(G['accessors'])-1
    for n,m,V,N,ao,F in P:
        if m not in M: M[m]=len(G['materials']); G['materials'].append(mat(m,h.get('look',{})))
        G['meshes'].append(dict(name=f'{n}.{m}',primitives=[dict(attributes=dict(POSITION=acc(V,5126,'VEC3',34962,True),NORMAL=acc(N,5126,'VEC3',34962),_AO=acc(ao.astype(np.float32),5126,'SCALAR',34962)),indices=acc(F.ravel(),5125,'SCALAR',34963),material=M[m])]))
        k=len(G['meshes'])-1; ax,R=h['meta']['ax'],h['meta']['R']; w={'wf':0,'wr':1}.get(n)
        z=h['meta'].get('z'); T=[]
        if n=='half': T=[('body.R.'+m,None,None),('body.L.'+m,None,[1,1,-1])]
        elif w is None: T=[('body.C.'+m,None,None)]
        else: T=[(f'wheel.{"front" if w==0 else "rear"}.{s}{m}',[ax[w],R[w],zz],sc) for s,zz,sc in ([('',0,None)] if not z else [('R.',z[w],None),('L.',-z[w],[1,1,-1])])]
        for nm,t,sc in T:
            d=dict(name=nm,mesh=k); 
            if t: d['translation']=[float(q) for q in t]
            if sc: d['scale']=sc
            G['nodes'].append(d); G['scenes'][0]['nodes'].append(len(G['nodes'])-1)
    for j,e in enumerate(h['meta']['exh']): G['nodes'].append(dict(name=f'point.exhaust.{j+1}',translation=[float(q) for q in e[:3]])); G['scenes'][0]['nodes'].append(len(G['nodes'])-1)
    G['nodes'].append(dict(name='point.eye',translation=[float(q) for q in h['meta']['eye']])); G['scenes'][0]['nodes'].append(len(G['nodes'])-1)
    G['buffers']=[dict(byteLength=len(B))]; j=json.dumps(G,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); B+=b'\0'*(-len(B)%4); open(b,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(B),b'BIN\0')+B); print(b,len(G['nodes']),'objects',len(M),'materials')
def glb(p):
    r=open(p,'rb').read(); n=struct.unpack('<I',r[12:16])[0]; G=json.loads(r[20:20+n]); B=r[28+n:]; D={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}
    def A(i): a=G['accessors'][i]; v=G['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; x=np.frombuffer(B,D[a['componentType']],a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)); return x.reshape(-1,c) if c>1 else x
    return G,A
def back(a,ref,out):
    h,_=rd(ref); G,A=glb(a); D={}; 
    for nd in G['nodes']:
        nm=nd['name']; q=nm.split('.')
        if 'mesh' not in nd or q[0]=='body' and q[1]=='L' or q[0]=='wheel' and q[2]=='L': continue
        n={'body':{'R':'half','C':'full'}.get(q[1]),'wheel':{'front':'wf','rear':'wr'}.get(q[1])}[q[0]]
        for p in G['meshes'][nd['mesh']]['primitives']:
            at=p['attributes']; V=A(at['POSITION']).astype(float); s=np.array(nd.get('scale',[1,1,1])); V=V*s
            if q[0]=='body': V=V+np.array(nd.get('translation',[0,0,0]))
            D[(n,q[-1])]=(V,A(at['NORMAL']),A(at['_AO']) if '_AO' in at else np.ones(len(V)),A(p['indices']).astype(np.int64).reshape(-1,3))
    H={k:v for k,v in h.items() if k!='parts'}; H['nf']=2; H['parts']=[]; blob=b''
    for p in h['parts']:
        V,N,ao,F=D[(p['n'],p['m'])]; lo,hi=V.min(0),V.max(0); sc=np.maximum(hi-lo,1e-6)/65535; q=np.round((V-lo)/sc).astype(np.uint16); n=N/np.maximum(1e-12,abs(N).sum(1))[:,None]; x,y,z=n.T; w=z<0; u=np.where(w,(1-abs(y))*np.where(x<0,-1,1),x); v=np.where(w,(1-abs(x))*np.where(y<0,-1,1),y); u,v=(np.clip(np.round((g*.5+.5)*4095),0,4095).astype(np.int64) for g in (u,v)); big=len(V)>65535
        blob+=q.T.tobytes()+np.array([u>>4,v>>4,(u&15)<<4|v&15,np.round(np.clip(ao,0,1)*127)]).astype(np.uint8).tobytes()+np.diff(F.ravel(),prepend=0).astype(np.int32 if big else np.int16).tobytes(); H['parts'].append(dict(n=p['n'],m=p['m'],v=len(V),f=len(F),lo=[float(t) for t in lo],sc=[float(t) for t in sc],big=int(big)))
    j=json.dumps(H,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(out,'wb').write(gzip.compress(struct.pack('<I',len(j))+j+blob,9))
class Glb:
    """small writer: meshes with one primitive per material, nodes by name"""
    def __init__(s,extra=None): s.G=dict(asset=dict(version='2.0',generator='Powerband'),scene=0,scenes=[dict(nodes=[],extras=extra or {})],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[],buffers=[]); s.B=bytearray(); s.m={}
    def acc(s,x,ct,ty,tg,mm=False):
        s.B+=b'\0'*(-len(s.B)%4); s.G['bufferViews'].append(dict(buffer=0,byteOffset=len(s.B),byteLength=x.nbytes,target=tg)); s.B.extend(x.tobytes()); d=dict(bufferView=len(s.G['bufferViews'])-1,componentType=ct,count=len(x),type=ty)
        if mm: d.update(min=x.min(0).tolist(),max=x.max(0).tolist())
        s.G['accessors'].append(d); return len(s.G['accessors'])-1
    def mesh(s,name,prims):
        L=[]
        for P,N,F,m in prims:
            if m['name'] not in s.m: s.m[m['name']]=len(s.G['materials']); s.G['materials'].append(m)
            L.append(dict(attributes=dict(POSITION=s.acc(np.ascontiguousarray(P,np.float32),5126,'VEC3',34962,True),NORMAL=s.acc(np.ascontiguousarray(N,np.float32),5126,'VEC3',34962)),indices=s.acc(np.ascontiguousarray(F,np.uint32).ravel(),5125,'SCALAR',34963),material=s.m[m['name']]))
        s.G['meshes'].append(dict(name=name,primitives=L)); return len(s.G['meshes'])-1
    def names(s): return [n['name'] for n in s.G['nodes']]
    def node(s,name,mesh,t=None,k=None):
        d=dict(name=name,mesh=mesh)
        if t: d['translation']=[float(q) for q in t]
        if k: d['scale']=k
        s.G['nodes'].append(d); s.G['scenes'][0]['nodes'].append(len(s.G['nodes'])-1)
    def write(s,p):
        s.B+=b'\0'*(-len(s.B)%4); s.G['buffers']=[dict(byteLength=len(s.B))]; j=json.dumps(s.G,separators=(',',':'),ensure_ascii=False).encode(); j+=b' '*(-len(j)%4); open(p,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(j)+len(s.B))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(s.B),b'BIN\0')+s.B)
if __name__=='__main__': {'to':to,'back':back}[sys.argv[1]](*sys.argv[2:])
