"""python3 cutout.py 輸出資料夾 前=照片 左=照片 後=照片 右=照片   四面圖：去背、把車調成一樣高、放到 2048 見方的白底，並指出哪張不能用
輸出 前.png 左.png 後.png 右.png 和對照圖 四面圖.jpg（上排原圖、下排去背）。只在本機處理，不上傳。
第一次先裝：pip install rembg onnxruntime（模型會自動從 GitHub 下載，170 MB）"""
import sys,os; sys.dont_write_bytecode=True; len(sys.argv)>2 or sys.exit(__doc__)
import numpy as np; from PIL import Image,ImageOps; from rembg import new_session,remove
out=sys.argv[1]; os.makedirs(out,exist_ok=True); s=new_session('isnet-general-use'); N=2048; P=[]
for x in sys.argv[2:]:
    n,_,f=x.partition('='); im=ImageOps.exif_transpose(Image.open(f)).convert('RGB'); a=remove(im,session=s); m=np.asarray(a)[:,:,3]; k=m>128; bad=[]
    if not k.any(): print('✗',n,'找不到車'); continue
    y,x_=np.nonzero(k); b=(x_.min(),y.min(),x_.max()+1,y.max()+1); w,h=b[2]-b[0],b[3]-b[1]; soft=((m>25)&(m<230)).sum()/k.sum()
    side=[t for t,q in (('左',b[0]<3),('上',b[1]<3),('右',b[2]>im.width-3),('下',b[3]>im.height-3)) if q]
    if side: bad.append('車被裁掉（'+'、'.join(side)+'邊）')
    if soft>.12: bad.append(f'去背不乾淨（{soft:.0%} 半透明），背景和車太像')
    if max(w,h)<900: bad.append(f'車只有 {w}×{h} 像素，太小')
    if n in '前後' and w>h*1.15: bad.append(f'寬是高的 {w/h:.1f} 倍，不是正{n}方')
    P.append((n,im,a,b,w,h)); print('✗' if bad else '✓',n,'；'.join(bad) or f'{w}×{h}，可以用')
if not P: sys.exit(1)
H=min(.9*N*min(1,h/w) for *_,w,h in P); T=Image.new('RGB',(500*len(P),1000),'#888')      # 四張的車一樣高
for i,(n,im,a,b,w,h) in enumerate(P):
    q=a.crop(tuple(int(v) for v in b)).resize((round(w*H/h),round(H)),3); o=Image.new('RGB',(N,N),'white'); o.paste(q,((N-q.width)//2,(N-q.height)//2),q.split()[3]); o.save(f'{out}/{n}.png')
    for j,z in enumerate((im,o)): z=z.copy(); z.thumbnail((490,490)); T.paste(z,(500*i+5,500*j+5))
T.save(out+'/四面圖.jpg',quality=88); print('圖：'+out+'/四面圖.jpg')
