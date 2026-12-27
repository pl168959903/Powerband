# func.py [id…] : does every open pipe end have its flame, and what lights where.  M=dir reads other files.  -q prints only what looks wrong
import gzip,struct,json,sys,os,numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
H=os.path.dirname(os.path.abspath(__file__));D=os.environ.get('M',H+'/web/m');PL=json.load(open(H+'/plates.json'));q='-q' in sys.argv;ids=[a for a in sys.argv[1:] if a!='-q'] or sorted(PL)
OLD=set('ae86 ek9 rx7 rx8 nsx r34 a80 i4 v6 h4 evo i6 cgt'.split())   # no daytime running light
def load(i):
    r=gzip.decompress(open(f'{D}/{i}.bin','rb').read());n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);o=4+n;P=[]
    for p in h['parts']:
        v,f=p['v'],p['f'];V=np.frombuffer(r,np.uint16,v*3,o).reshape(3,v).T*np.array(p['sc'])+np.array(p['lo']);o+=v*10;t=np.int32 if p['big'] else np.int16
        F=(np.cumsum(np.frombuffer(r,t,f*3,o).astype(np.int64))&(0xffffffff if p['big'] else 0xffff)).reshape(-1,3);o+=f*3*(4 if p['big'] else 2);P.append((p['n'],p['m'],V,F))
    return h['meta'],P
def comps(V,F,gap=.004):
    _,w=np.unique(np.round(V/gap),axis=0,return_inverse=True);w=w.ravel();G=w[F];n=w.max()+1;A=coo_matrix((np.ones(len(G)*2),(np.r_[G[:,0],G[:,1]],np.r_[G[:,1],G[:,2]])),(n,n));c=connected_components(A,False)[1][w];ar=.5*np.linalg.norm(np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]),axis=1);out=[]
    for k in np.unique(c[F[:,0]]):
        s=c[F[:,0]]==k;p=V[np.unique(F[s])];out.append((p.min(0),p.max(0),ar[s].sum()))
    return out
def merge(L,g):
    L=[[a.copy(),b.copy(),c] for a,b,c in L];go=True
    while go:
        go=False
        for i in range(len(L)):
            for j in range(i+1,len(L)):
                if (L[i][0]-g<L[j][1]).all() and (L[j][0]-g<L[i][1]).all():L[i]=[np.minimum(L[i][0],L[j][0]),np.maximum(L[i][1],L[j][1]),L[i][2]+L[j][2]];del L[j];go=True;break
            if go:break
    return L
tot=0
for i in ids:
    m,P=load(i);bad=[];say=[];car=not m.get('bike');E=[]
    for n,k,V,F in P:
        if k=='exh' and n in('half','full'):
            for a,b,c in merge(comps(V,F),.002):
                E.append((a,b))
                if n=='half' and max(abs(a[2]),abs(b[2]))>.03:E.append((np.array([a[0],a[1],-b[2]]),np.array([b[0],b[1],-a[2]])))
    X=np.array([e[:3] for e in m['exh']],float);un=[]
    for a,b in E:
        o=np.array([a[0],(a[1]+b[1])/2,(a[2]+b[2])/2]);d=max(b[1]-a[1],b[2]-a[2])
        if d<.018 or a[0]>.6*(m['L']/2):continue
        if not ((X>a-.05)&(X<b+.05)).all(1).any():un.append([*np.round(o,2).tolist(),round(float(d),3)])
    if un:bad.append(f'{len(un)} open ends without a flame {un[:6]}')
    lone=[np.round(x,2).tolist() for x in X if not any(((x>a-.06)&(x<b+.06)).all() for a,b in E)]
    if lone:bad.append(f'flame where no open end is {lone[:6]}')
    if car and len(X)>1 and abs(X[:,2].sum())>.12 and len(X)%2==0:bad.append('outlets not symmetrical')
    if len(X)>8:bad.append('more than 8 outlets')
    have={}
    for n,k,V,F in P:
        if k=='caliper' and n in('wf','wr'):bad.append('caliper turns with the wheel '+n)
        if k=='disc' and n in('half','full') and V[:,1].min()<2*m['R'][0]:
            e=np.ptp(V,axis=0);bad.append('disc material on the body, size '+str(np.round(e,2).tolist())) if car else 0
        if k in('red','tail','stop','ledr','led','bulb') and n not in('wf','wr'):
            for a,b,c in merge(comps(V,F),.012):
                if c<2e-5:continue
                x=(a[0]+b[0])/2;have.setdefault(k,[]).append(f'{n[0]} x{x:.2f} y{(a[1]+b[1])/2:.2f} z{(a[2]+b[2])/2:.2f} {100*(b[2]-a[2]):.0f}x{100*(b[1]-a[1]):.0f}cm')
                if k in('tail','stop','ledr') and x>0:bad.append(f'{k} in the front half (gauge needles are `needle`): {have[k][-1]}')
                if k in('led','bulb') and x<-.1:bad.append(f'{k} in the rear half: {have[k][-1]}')
    for w in('wf','wr'):
        if not any(k=='disc' and n==w for n,k,_,_ in P):bad.append('no disc in '+w)
    if not have.get('stop') and not have.get('ledr'):bad.append('nothing lights when braking')
    if not have.get('tail') and not have.get('ledr'):bad.append('no tail light')
    if not have.get('bulb'):bad.append('no headlamp (bulb)')
    if m.get('dash') is None and car:pass
    if i in OLD and have.get('led'):bad.append('daytime running light on a car that has none')
    if i in('rx7','nsx','ae86') and not m.get('pop'):bad.append('pop-up lamps do not move')
    if i in('cgt','avent') and not m.get('wing'):bad.append('wing does not move')
    tot+=bool(bad)
    if bad or not q:print(i,'outlets',len(X),'| '+' ; '.join(bad) if bad else '| fine')
    if not q:
        for k,v in have.items():print('   ',k,len(v),' / '.join(v[:10]))
print(tot,'of',len(ids),'to look at')
