# hit.py id axis a b [half]: which faces a line along x (axis f: a=z,b=y) or -x (r) or z (s: a=x,b=y) meets, in file coordinates
import sys,runpy,os; os.environ['NR']='1'; import numpy as np
g=runpy.run_path('bikes/%s.py'%sys.argv[1],run_name='x'); b=g['b']; ax={'f':(2,1,0),'r':(2,1,0),'s':(0,1,2)}[sys.argv[2]]; p=np.array([float(sys.argv[3]),float(sys.argv[4])]); out=[]
for nm in ('full','half'):
    M=getattr(b,nm); V=np.asarray(M.V); F=np.asarray(M.F); mt=np.asarray(M.M)
    T=V[F]; a,c,d=[T[:,k][:,ax[:2]] for k in range(3)]; q=lambda u,v:(u[:,0]*v[:,1]-u[:,1]*v[:,0]); w0=q(c-p,d-p); w1=q(d-p,a-p); w2=q(a-p,c-p); s=((w0>0)&(w1>0)&(w2>0))|((w0<0)&(w1<0)&(w2<0))
    for i in np.where(s)[0]: t=w0[i]+w1[i]+w2[i]; out.append(((w0[i]*T[i,0,ax[2]]+w1[i]*T[i,1,ax[2]]+w2[i]*T[i,2,ax[2]])/t,nm,mt[i]))
out.sort(reverse=sys.argv[2]=='r')
for o in out[:14]: print('%.4f %s %s'%o)
