"""python3 back.py 檔.glb   從 36 個方向看整台車，找出面朝反的地方（網站只畫朝外的面，朝反的看起來是透的）。超過 1% 就要修"""
import sys; sys.dont_write_bytecode=True; len(sys.argv)>1 or sys.exit(__doc__)
import json,struct,numpy as np,trimesh
d=open(sys.argv[1],'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); B=d[28+n:]
def acc(i): a=J['accessors'][i]; v=J['bufferViews'][a['bufferView']]; t={5126:'<f4',5125:'<u4',5123:'<u2'}[a['componentType']]; c={'VEC3':3,'SCALAR':1}[a['type']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); return np.frombuffer(B,t,a['count']*c,o).reshape(-1,c)
Vs=[];Fs=[];Nm=[];o=0
for q in J['nodes']:
    if 'mesh' not in q: continue
    for p in J['meshes'][q['mesh']]['primitives']: V=acc(p['attributes']['POSITION']).astype(float)+np.array(q.get('translation',[0,0,0])); F=acc(p['indices']).reshape(-1,3).astype(int); Vs.append(V);Fs.append(F+o);o+=len(V);Nm+=[(q['name'],J['materials'][p['material']]['name'])]*len(F)
V=np.concatenate(Vs);F=np.concatenate(Fs)

dbl={q['name'] for q in J['materials'] if q.get('doubleSided')}; m=trimesh.Trimesh(V,F,process=False); lo,hi=V.min(0),V.max(0); tot={};bad={}; where={}
for az in range(0,360,30):
    for el in (-5,20,50):
        a,e=np.radians(az),np.radians(el); d=np.array([np.cos(e)*np.cos(a),np.sin(e),np.cos(e)*np.sin(a)]); c=(lo+hi)/2; r=np.cross(d,[0,1,0]); r/=np.linalg.norm(r); u=np.cross(r,d); g=np.arange(-1.15,1.15,.006); X,Y=np.meshgrid(g,g[np.abs(g)<.75]); O=c+d*3+X.reshape(-1,1)*r+Y.reshape(-1,1)*u; t=m.ray.intersects_first(O,np.tile(-d,(len(O),1))); t=t[t>=0]; b=m.face_normals[t]@d<-.02
        for i,x in zip(t,b):
            k=Nm[i]; tot[k]=tot.get(k,0)+1
            if x: bad[k]=bad.get(k,0)+1; where.setdefault(k,[]).append(i)
print('看到背面的比例',round(sum(bad.values())/sum(tot.values())*100,2),'%')
for k in sorted(bad,key=lambda k:-bad[k])[:12]: c=V[F[where[k]]].mean(1)*1000; print(k,bad[k],f'{bad[k]/tot[k]*100:.0f}%',np.percentile(c,10,axis=0).round(),np.percentile(c,90,axis=0).round(),'雙面' if k[1] in dbl else '')
