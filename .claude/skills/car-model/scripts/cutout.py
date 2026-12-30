"""python3 cutout.py 輸出資料夾 前=照片 左=照片 後=照片 右=照片   四面圖：去背、把車調成一樣高、放到 2048 見方的白底，並指出哪張不能用
輸出 前.png 左.png 後.png 右.png 和對照圖 四面圖.jpg（上排原圖、下排結果）。只在本機處理，不上傳。
已經是白底的圖（Muse 整理的那批）不再去背，也不用裝東西；要去背時先裝：pip install rembg onnxruntime（模型會自動從 GitHub 下載，170 MB）"""
import sys,os; sys.dont_write_bytecode=True; len(sys.argv)>2 or sys.exit(__doc__)
import numpy as np; from PIL import Image,ImageOps
out=sys.argv[1]; os.makedirs(out,exist_ok=True); N=2048; P={}; bad={}; note={}; s=None
def shape(k,b): return np.asarray(Image.fromarray(k[b[1]:b[3],b[0]:b[2]]).resize((200,120)))
for x in sys.argv[2:]:
    n,_,f=x.partition('='); im=ImageOps.exif_transpose(Image.open(f)).convert('RGB'); g=np.asarray(im.convert('L')); bad[n]=[]; note[n]=[]
    if min(np.percentile(e,2) for e in (g[:4],g[-4:],g[:,:4],g[:,-4:]))>=250: k=g<243; a=im.copy(); a.putalpha(255); soft=0
    else:
        from rembg import new_session,remove
        s=s or new_session('isnet-general-use'); a=remove(im,session=s); m=np.asarray(a)[:,:,3]; k=m>128; soft=((m>25)&(m<230)).sum()/max(1,k.sum())
    if not k.any(): bad[n].append('找不到車'); continue
    y,x_=np.nonzero(k); b=tuple(int(v) for v in (x_.min(),y.min(),x_.max()+1,y.max()+1)); P[n]=(im,a,b,b[2]-b[0],b[3]-b[1],k)
    side=[t for t,q in (('左',b[0]<3),('上',b[1]<3),('右',b[2]>im.width-3),('下',b[3]>im.height-3)) if q]
    if side: bad[n].append('車被裁掉（'+'、'.join(side)+'邊）')
    if soft>.12: bad[n].append(f'去背不乾淨（{soft:.0%} 半透明），背景和車太像')
if not P: sys.exit('四張都找不到車')
q=[P[n][3]/P[n][4] for n in '左右' if n in P]; car=bool(q) and max(q)>2.3                          # 正側面的長寬比：汽車約 3，機車不到 2.2
for n,(im,a,b,w,h,k) in P.items():
    if n in '前後':
        if w/h>(2.05 if car else .95): bad[n].append(f'寬是高的 {w/h:.1f} 倍，不像正{n}方')
        if not car and k[b[3]-max(2,h//60):b[3],b[0]:b[2]].any(0).mean()>.5: bad[n].append('底部是平的，輪胎被裁掉了')
        if min(w,h)<400: note[n].append('像素少，細節會比較糊，有更大的同一張就換')
    elif max(w,h)<900: bad[n].append('太小')
if '左' in P and '右' in P:
    L,R=(shape(P[n][5],P[n][2]) for n in '左右'); iou=lambda a,b:(a&b).sum()/(a|b).sum(); same,flip=iou(L,R),iou(L,R[:,::-1])
    p=[np.asarray(P[n][0].crop(P[n][2]).convert('L').resize((300,180)),float) for n in '左右']
    if same>flip+.04: bad['左'].append('左右兩張的車頭朝同一邊，有一張放錯了（左側的車頭要朝左）')
    elif np.abs(p[0]-p[1][:,::-1]).mean()<6: bad['左'].append('左右是同一張翻轉的，和實車不同')
for n in bad: print('✗' if bad[n] else '✓',n,'；'.join(bad[n]+note[n]) or '可以用',f'（{P[n][3]}×{P[n][4]}）' if n in P else '')
H=min(.9*N*min(1,h/w) for _,_,_,w,h,_ in P.values()); T=Image.new('RGB',(500*len(P),1000),'#888')      # 四張的車一樣高
for i,(n,(im,a,b,w,h,_)) in enumerate(P.items()):
    q=a.crop(b).resize((round(w*H/h),round(H)),3); o=Image.new('RGB',(N,N),'white'); o.paste(q,((N-q.width)//2,(N-q.height)//2),q.split()[3]); o.save(f'{out}/{n}.png')
    for j,z in enumerate((im,o)): z=z.copy(); z.thumbnail((490,490)); T.paste(z,(500*i+5,500*j+5))
T.save(out+'/四面圖.jpg',quality=88); print('圖：'+out+'/四面圖.jpg'); print('程式看不出來、要自己看圖的：是不是同一款同一年、車歪不歪、有沒有殘影、缺不缺後照鏡')
