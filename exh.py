# is every exhaust outlet at the open end of a pipe?  distance to the nearest surface, and whether anything stands behind it
import gzip,struct,json,sys,numpy as np
PL=json.load(open('plates.json'));bad=0
for i in sorted(PL):
    r=gzip.decompress(open(f'web/m/{i}.bin','rb').read());n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);o=4+n;m=h['meta'];P=[]
    for p in h['parts']:
        v,f=p['v'],p['f'];q=np.frombuffer(r,np.uint16,v*3,o).reshape(3,v).T*np.array(p['sc'])+np.array(p['lo']);o+=v*10+f*3*(4 if p['big'] else 2)
        if p['n']in('wf','wr'):continue
        P.append(q)
        if p['n']=='half':P.append(q*[1,1,-1])
    P=np.concatenate(P);out=[]
    dirs=m.get('exdir')
    for k,e in enumerate(m['exh']):
        e=np.array(e[:3]);d=P-e;L=np.linalg.norm(d,axis=1);near=L.min();D=np.array(dirs[k][:3] if dirs and isinstance(dirs[0],list) else (dirs[:3] if dirs else [-1,0,0]),float);D[0]=-abs(D[0]);D/=np.linalg.norm(D)
        t=d@D;rad=np.linalg.norm(d-np.outer(t,D),axis=1);front=((t>.03)&(t<.5)&(rad<.03)).sum()
        if near>.09 or front>3:out.append((np.round(e,2).tolist(),'near',round(float(near),3),'in the way',int(front)))
    if out:bad+=1;print(i,len(m['exh']),out[:4])
print('exhausts to look at:',bad)
