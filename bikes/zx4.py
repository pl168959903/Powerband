from x_sb2 import *
b = Bike('zx4', 1.990, 1.380, .299, '120/70R17', '160/60R17')
running(b, star(5, .036, .018, .022), star(5, .040, .021, .026), .145, .110, 'dark', dz=.066, twin=True, calang=12); rimtape(b, 'paint')
fork(b, (.576,.897), .102, 'black', .052)
clips(b, .340, x=.582, y=.900, back=.115, tilt=.050, up=.02, res=False)
small_ninja(b, True)
innertrim(b, .36, .76); binnacle(b, (.470,.965,0), [(0,-.050),(.052,-.050),(.083,-.036),(.089,.012),(.071,.043),(0,.049)], (0,.001,.108,.064), lamps=[(-.066,.012,'amber'),(-.066,0,'white'),(.066,.012,'white'),(.066,0,'amber')], sym=True); topdress(b, 'gold'); cupbox(b, b.mc + (-.042,.036,-.006))
ride(b, (1.290, .872), (.985, 1.215), (.790, 1.368), face=6, helmet='paint')
if __name__ == '__main__': print(b.save(out('zx4')))
