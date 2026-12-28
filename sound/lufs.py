import sys,numpy as np,scipy.signal as S
fs=48000;K1=S.tf2sos([1.53512485958697,-2.69169618940638,1.19839281085285],[1,-1.69065929318241,.73248077421585]);K2=S.tf2sos([1,-2,1],[1,-1.99004745483398,.99007225036621]);PH=np.vstack([S.butter(4,450,'high',fs=fs,output='sos'),S.butter(2,12000,'low',fs=fs,output='sos')])
L=lambda y:-.691+10*np.log10(np.mean(S.sosfilt(K2,S.sosfilt(K1,y))**2)+1e-12)
SEG=((.3,2.4),(3,4.9),(5.7,7.9))
if __name__=='__main__':
    ids=(sys.argv[2] if len(sys.argv)>2 else 'v8x,avent,r34,i4,gsxr1k,fat,krv,v8f').split(',')
    print('LUFS idle/part/full: whole sound | through a phone speaker | peak');
    for c in sys.argv[1].split(','):
        T=[]
        for i in ids:
            y=np.fromfile('o_%s_%s.f32'%(i,c),np.float32).astype(float);q=S.sosfilt(PH,y);r=[L(y[int(a*fs):int(b*fs)]) for a,b in SEG]+[L(q[int(a*fs):int(b*fs)]) for a,b in SEG]+[abs(y).max()];T.append(r);print(c.ljust(9),i.ljust(7),' '.join('%6.1f'%v for v in r[:3]),' |',' '.join('%6.1f'%v for v in r[3:6]),' | %.2f'%r[6])
        print(c.ljust(9),'MEAN   ',' '.join('%6.1f'%v for v in np.mean(T,0)[:3]),' |',' '.join('%6.1f'%v for v in np.mean(T,0)[3:6]))
