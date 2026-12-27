# bundle.py [ids…]: puts the finished models with their colours into the site
import gzip,struct,json,sys,glob,os
D=os.environ.get('SRC','./');O=os.environ.get('OUT','./site/m/');os.makedirs(O,exist_ok=True);T=0
PL=json.load(open('./plates.json'));SC='cyg drg jet krv nmax xmax forza tmax vespa c125'.split()
EY=dict(avent=.970,v8f=1.005,a80=1.060);ids=sys.argv[1:] or sorted(PL);CK=json.load(open('./clk.json'))
for i in ids:
    r=gzip.decompress(open(D+f'web/m/{i}.bin','rb').read());n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);p=D+f'looks/{i}.json';h['look']=json.load(open(p)) if os.path.exists(p) else {}
    if i in CK: h['meta']['clk']=CK[i]
    if i in EY: h['meta']['eye'][1]=EY[i]
    if i in PL and i not in SC: h['look']['plate']=PL[i]
    j=json.dumps(h,separators=(',',':')).encode();j+=b' '*(-len(j)%4);b=gzip.compress(struct.pack('<I',len(j))+j+r[4+n:],9,mtime=0);open(O+i+'.bin','wb').write(b);T+=len(b)
print(len(ids),'models',round(T/1e6,1),'MB')
