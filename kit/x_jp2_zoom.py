# x_jp2_zoom.py photo x0 y0 x1 y1 out [scale] : crop with a pixel grid, to read coordinates off a photo
import sys
from PIL import Image, ImageDraw
f,x0,y0,x1,y1,o=sys.argv[1],*map(int,sys.argv[2:6]),sys.argv[6]; k=float(sys.argv[7]) if len(sys.argv)>7 else 1500/(x1-x0)
im=Image.open(f).convert('RGB'); w,h=im.size; im=im.crop((x0,y0,x1,y1)).resize((int((x1-x0)*k),int((y1-y0)*k)),3); d=ImageDraw.Draw(im); st=20 if x1-x0>300 else 10
for x in range((x0//st+1)*st,x1,st): b=x%(st*5)==0; d.line([((x-x0)*k,0),((x-x0)*k,im.size[1])],fill=(255,255,0) if b else (120,120,60),width=1); b and d.text(((x-x0)*k+2,2),str(x),fill=(255,0,0))
for y in range((y0//st+1)*st,y1,st): b=y%(st*5)==0; d.line([(0,(y-y0)*k),(im.size[0],(y-y0)*k)],fill=(255,255,0) if b else (120,120,60),width=1); b and d.text((2,(y-y0)*k+1),str(y),fill=(255,0,0))
im.save(o,quality=90); print(w,h)
