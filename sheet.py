"""sheet.py id a.jpg b.jpg ... [h=620] : photos side by side"""
import sys; from PIL import Image
i=sys.argv[1]; fs=[f for f in sys.argv[2:] if '=' not in f]; h=int([f for f in sys.argv if f.startswith('h=')][0][2:]) if any(f.startswith('h=') for f in sys.argv) else 620
L=[Image.open(f'./material/dl_photos/x/{i}/photos/{f}.jpg').convert('RGB') for f in fs]; print([(f,x.size) for f,x in zip(fs,L)])
L=[x.resize((int(x.width*h/x.height),h)) for x in L]; c=Image.new('RGB',(sum(x.width for x in L),h)); q=0
for x in L: c.paste(x,(q,0)); q+=x.width
c.save('./out/_s.jpg',quality=90)
