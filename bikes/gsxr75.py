from x_sb1_gsx import *
# white sides and tail, blue tank and nose, midnight blue flanks and belly
def side_(M): pass
b = gsxr('gsxr75', 1.390, dict(hood='paint3', low='paint3', guard='paint', tank='paint2', fork='gold', can='titan', side=side_, helmet='paint2'))
if __name__ == '__main__': print(b.save('web/m/gsxr75.bin'))
