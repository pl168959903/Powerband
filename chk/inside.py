"""closed pieces whose faces look inwards (they cannot be seen): python3 chk/inside.py DIR [ids]"""
import sys,os,glob,json,re,numpy as np
D=sys.argv[1]; src=open('func.py').read(); g={}; exec("import gzip,struct,json,sys,os,numpy as np\nfrom scipy.sparse import coo_matrix\nfrom scipy.sparse.csgraph import connected_components\nD=%r\n"%D+src[src.index('def load(i)'):src.index('def merge')],g)
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
for i in sys.argv[2:] or sorted(os.path.basename(p)[:-4] for p in glob.glob(D+'/*.bin')):
    m,P=g['load'](i); out=[]
    for n,k,V,F in P:
        if k in('mirror','plate','glass','screen','rubberline'): continue
        _,w=np.unique(np.round(V/.0004),axis=0,return_inverse=True); w=w.ravel(); G=w[F]; N=w.max()+1; keep=(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2]); G=G[keep]; W=np.zeros((N,3)); W[w]=V
        A=coo_matrix((np.ones(len(G)*2),(np.r_[G[:,0],G[:,1]],np.r_[G[:,1],G[:,2]])),(N,N)); c=connected_components(A,False)[1][G[:,0]]
        for q in np.unique(c):
            T=G[c==q]; X=W[np.unique(T)]; s=X.max(0)-X.min(0)
            if s.max()<.03 or len(T)<12: continue
            # share of open edges
            e=np.sort(np.r_[T[:,:2],T[:,1:],T[:,[2,0]]],1); u,ct=np.unique(e,axis=0,return_counts=True); op=(ct==1).mean(); ctr=X.mean(0); a,b,d=W[T[:,0]]-ctr,W[T[:,1]]-ctr,W[T[:,2]]-ctr; vol=(a*np.cross(b,d)).sum()/6; ar=.5*np.linalg.norm(np.cross(b-a,d-a),axis=1).sum()
            if op<float(os.environ.get('OP','.12')) and vol<-.02*ar*s[s>0].min()/2 : out.append((round(float(ar),4),k,n,X.mean(0).round(2).tolist(),s.round(3).tolist(),round(float(op),2)))
    out.sort(key=lambda t:-t[0]); sig=[o for o in out if o[0]>float(os.environ.get('AR','.004'))]
    print(i,len(out),sig[:int(os.environ.get('N','4'))])
