"""crop.py id photo x0 y0 x1 y1 [w] : part of a photo (fractions of its size), for looking"""
import sys; from PIL import Image
i,f,*q=sys.argv[1:]; q=[float(v) for v in q]; im=Image.open(f'./material/dl_photos/x/{i}/photos/{f}').convert('RGB'); W,H=im.size; print(W,H); x0,y0,x1,y1=q[:4] if len(q)>3 else (0,0,1,1); w=int(q[4]) if len(q)>4 else 1200
c=im.crop((int(x0*W),int(y0*H),int(x1*W),int(y1*H))); c=c.resize((w,int(w*c.height/c.width)),Image.LANCZOS); c.save(f'./out/_crop.jpg',quality=90)
