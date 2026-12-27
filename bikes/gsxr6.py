from x_sb1_gsx import *
# white with a black flash and a red line on the flanks, dark grey round the lamp, silver wheels
def side_(M):
    st(M, 'side', [(.50,.712),(.40,.692),(.30,.683),(.33,.655),(.42,.672),(.52,.680),(.60,.672),(.56,.690)], 'gloss', only=PAINTS); st(M, 'side', [(.375,.640),(.46,.660),(.54,.662),(.625,.645),(.70,.545),(.735,.490),(.60,.545),(.50,.585),(.41,.600)], 'gloss', only=PAINTS)
    st(M, 'side', [(.40,.623),(.50,.622),(.500,.612),(.405,.610)], 'paint3', only=['gloss']); st(M, 'side', [(.52,.592),(.665,.560),(.660,.568),(.53,.600)], 'paint3', only=['gloss'])
b = gsxr('gsxr6', 1.385, dict(hood='paint', low='paint4', guard='gloss', tank='paint', fork='black', side=side_, helmet='paint'))
if __name__ == '__main__': print(b.save('web/m/gsxr6.bin'))
