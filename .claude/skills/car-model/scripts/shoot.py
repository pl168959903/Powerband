"""python3 shoot.py <車> 輸出.jpg 檔.bin [檔2.bin] 畫面…   用網站的材質拍照；兩個檔就左右並排
畫面：左 右 前 後 上 左前 右前 左後 右後｜@物件名稱[:方向] 自動對準那個物件拍近照，例如 @頭燈:右前 @儀表:駕駛｜名稱=相機x,y,z/看x,y,z/視角（公尺）｜後面加 +亮 開頭燈、+煞 踩煞車
python3 shoot.py <車> 輸出.jpg 對照 新.bin [舊.bin] 左=照片.jpg@x0,y0,x1,y1 右前=照片.jpg …   實車｜新的｜網站現在的，一列一個角度；照片框的是車子（從輪胎到車尾），會縮成一樣大
環境變數 SIZE=1100x700、COLS=2"""
import sys,json,os,tempfile,struct,subprocess as sp,re; sys.dont_write_bytecode=True; from PIL import Image,ImageDraw,ImageFont; import numpy as np,glob
R=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../../../../../powerband-cars'); T=R+'/tools'; a=sys.argv[1:]; len(a)>3 or sys.exit(__doc__); car,out,*a=a; pair='對照' in a; a=[x for x in a if x!='對照']; fs=[x for x in a if x.endswith('.bin')]; vs=[x for x in a if x not in fs]; w,h=[int(x) for x in os.environ.get('SIZE','1100x700').split('x')]; c=json.load(open(f'{R}/cars/{car}/car.json')); Z=c['size']; L=Z['length']; H=Z['height']; D=tempfile.mkdtemp()   # 各用各的資料夾，兩個一起跑才不會互相蓋掉
for f in fs:      # 沒有騎士的檔，要拍時才轉
    g=f[:-3]+'glb'
    if os.path.basename(f)=='bare.bin' and os.path.exists(g) and (not os.path.exists(f) or os.path.getmtime(f)<os.path.getmtime(g)): sp.run(['node','glb.mjs','make',car,os.path.abspath(g),os.path.abspath(f),os.path.abspath(f)+'.json'],cwd=T,check=True,capture_output=True)
DIR={'右':(0,.06,1),'左':(0,.06,-1),'前':(1,.06,0),'後':(-1,.1,0),'上':(.001,1,0),'右前':(.55,.12,.85),'左前':(.55,.12,-.85),'右後':(-.62,.2,.8),'左後':(-.62,.2,-.8),'駕駛':(-.62,.62,0)}
def box(name):
    f=max((x for x in (f'{os.path.dirname(os.path.abspath(fs[0]))}/{n}.glb' for n in ('slim','part')) if os.path.exists(x)),key=lambda x:(('part' in os.path.basename(fs[0]))==('part.glb' in x),os.path.getmtime(x)),default=None) or sys.exit('先用 car.py 做出 slim.glb'); d=open(f,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; J=json.loads(d[20:20+n]); lo,hi=[],[]
    for q in J['nodes']:
        if 'mesh' in q and q['name'].split()[0]==name:
            for p in J['meshes'][q['mesh']]['primitives']: x=J['accessors'][p['attributes']['POSITION']]; o=np.array(q.get('translation',(0,0,0))); lo.append(o+x['min']); hi.append(o+x['max'])
    if not lo: sys.exit(f'沒有這個物件：{name}。有的：'+'、'.join(sorted({q["name"].split()[0] for q in J['nodes'] if 'mesh' in q})))
    return np.min(lo,0),np.max(hi,0)
def cam(v):
    v,*fl=v.split('+'); s={}; F=dict(亮='on',煞='brk'); s.update({F.get(x,x):True for x in fl})
    if v.count('/')==2: n,q=v.split('=') if '=' in v else ('',v); p,t,f=q.split('/'); return dict(s,p=[float(x) for x in p.split(',')],t=[float(x) for x in t.split(',')],fov=float(f))
    if v[0]=='@':
        n,_,g=v[1:].partition(':'); lo,hi=box(n); g=np.array(DIR[g or '右前'],float); t=(lo+hi)/2
        if abs(lo[2]+hi[2])<.1 and hi[2]-lo[2]>.25 and abs(g[2])>.5: t[2]=(hi[2] if g[2]>0 else lo[2])*.75
        r=max(np.linalg.norm(hi-lo)/2*1.15,.09); r=min(r,.55); d=max(r*4.2,.55); return dict(s,p=list(t+g/np.linalg.norm(g)*d),t=list(t),fov=float(np.degrees(2*np.arcsin(min(r/d,.9)))*(.8)))
    g=np.array(DIR[v],float); g/=np.linalg.norm(g); d=L*4.4; return dict(s,p=list(np.array([0,H*.48,0])+g*d),t=[0,H*.48,0],fov=float(np.degrees(2*np.arctan(L*.56*h/w/d))) if not pair else float(np.degrees(2*np.arctan(L*.54*h/w/d))))
def run(shots):
    json.dump(dict(files=[os.path.abspath(f) for f in fs],look=dict(c['look'],plate=c.get('plate')),shots=shots,w=w,h=h,dir=D),open(D+'/job.json','w')); r=sp.run(['node',T+'/sc/one.js',D+'/job.json'],capture_output=True,text=True,cwd=T); r.returncode and sys.exit((r.stdout+r.stderr)[-700:]); return [Image.open(f'{D}/{i}.png').convert('RGB') for i in range(len(shots))]
font=lambda z:ImageFont.truetype(next(iter(glob.glob('/usr/share/fonts/**/unifont_jp.otf',recursive=True)+glob.glob('/usr/share/fonts/**/*CJK*',recursive=True)+glob.glob('/usr/share/fonts/**/*.ttf',recursive=True))),z)
if pair:
    ph=[]; V=[]
    for v in vs: n,_,q=v.partition('='); f,_,b=q.partition('@'); ph.append((f,b)); V.append(n)
    P=run([dict(cam(v),f=i) for v in V for i in range(len(fs))]); n=len(fs)+1; o=Image.new('RGB',(w*n,46+h*len(V)),'#f4f4f4'); d=ImageDraw.Draw(o); [d.text((i*w+14,8),t,fill='#111',font=font(28)) for i,t in enumerate(('實車','新模型','網站上現在的')[:n])]
    for r,(f,b) in enumerate(ph):
        im=Image.open(f).convert('RGB'); b=[float(x) for x in b.split(',')] if b else [0,0,*im.size]; k=w/1.08/(b[2]-b[0]); im=im.resize((round(im.width*k),round(im.height*k)),3); q=Image.new('RGB',(w,h),im.getpixel((3,3))); cx=(b[0]+b[2])/2*k; ground=b[3]*k; q.paste(im,(round(w/2-cx),round(h/2+H*.48*w/(L*1.08)-ground))); o.paste(q,(0,46+r*h))
        for i in range(len(fs)): o.paste(P[r*len(fs)+i],((i+1)*w,46+r*h))
else:
    P=run([dict(cam(v),f=i) for v in vs for i in range(len(fs))]); k=int(os.environ.get('COLS',len(fs) if len(fs)>1 else min(2,len(vs)))); o=Image.new('RGB',(w*k,h*((len(P)+k-1)//k))); [o.paste(p,(i%k*w,i//k*h)) for i,p in enumerate(P)]
o.save(out,quality=90) if out.endswith('jpg') else o.save(out); print(out,o.size)
