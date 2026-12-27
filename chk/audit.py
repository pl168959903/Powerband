# audit.py : facts of every finished model, and what is out of bounds
import gzip,struct,json,os,numpy as np
D='./';PL=json.load(open('./plates.json'));T=0;bad=0
for i in sorted(PL):
    p=f'./site/m/{i}.bin';r=gzip.decompress(open(p,'rb').read());n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);m=h['meta'];s=os.path.getsize(p);T+=s;q=[]
    if s>680000:q.append(f'size {s}')
    lo=np.min([a['lo'] for a in h['parts'] if a['n'] not in('wf','wr')],0)[1]
    if lo<-.004:q.append(f'low {lo:.3f}')
    for k in('ax','R','exh','eye'):
        if not m.get(k):q.append('no '+k)
    if not any('plate' in a['m'] or a['m'] in('yellow','red') and i in('forza','tmax','vespa','xmax') for a in h['parts']):q.append('no plate')
    if not any(a['m'] in('ledr','red') for a in h['parts']):q.append('no tail lamp')
    if not os.path.exists(f'./looks/{i}.json'):q.append('no look')
    if q:bad+=1;print(i,q)
print(len(PL),'models',round(T/1e6,1),'MB,',bad,'to look at');print('meta keys',sorted(m))
