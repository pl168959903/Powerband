from x_imp import *
S = 2.55 / 3.855; M = load('a80', 3.475, S)
fa = (3.475 - 2.06) * S; print('front axle', fa)
c = own('a80'); R = c.RF
M = nowheels(M, [(fa, .305, .325), (fa + 2.55, .305, .33)], 1.0, .5)
win = lambda p: np.where((p[:, 0] < .75) | ((p[:, 0] > 3.95) & (p[:, 1] < .95)), 'screen', 'glass')
lampin = lambda p: np.where(p[:, 0] < .75, 'reflector', np.where(np.abs(p[:, 2]) > .53, 'amber', np.where(np.abs(p[:, 2]) < .325, 'reflector', 'black')))
lip = lambda p: np.where((p[:, 0] < .62) & (p[:, 1] < .183), 'black', 'paint')
T = {'Metal.002': lip, 'Paint': 'paint', 'Glass': win, 'Rubber': 'rubber', 'Plastic': 'black', 'Headlight_Glass_Border': 'black', 'Grille': 'grille', 'Material.007': 'black', 'Material.036': 'well', 'Chrome': 'mirror', 'Headlight_Backface': lampin, 'Material.029': 'amber', 'Orange_Light': 'amber', 'material_0.001': 'reflector',
 'Trunk_Stoplight': 'ledr', 'Bright_Red_Light': 'ledr', 'Material.002': 'red', 'Material.003': 'screen', 'Bumper_Chassis': 'grey', 'Skirt_Chassis': 'black', 'Light_Chrome': 'reflector', 'null': 'reflector', 'Material.001': 'black', 'Material.004': 'screen', 'Material.030': 'reflector', 'Material.028': 'screen', 'Material.032': 'screen', 'Material.031': 'amber', 'Material.051': 'bulb', 'Parchii': 'black', 'Kafpoosh': 'well', 'Engine': 'well', 'Trunk': 'black'}
M = rename(M, T, None); q_ = cen(M); z_ = np.abs(q_[:, 2]); M.M = M.M.astype(object)
M.M[(M.M == 'black') & (((q_[:, 0] > .255) & (q_[:, 0] < .292) & (z_ > .35) & (z_ < .495)) | ((q_[:, 0] > .318) & (q_[:, 0] < .345) & (z_ > .615) & (z_ < .695))) & (q_[:, 1] > .515) & (q_[:, 1] < .645)] = 'reflector'      # main beam and side light: silver bowls, not black domes
M = seen(M)
# the big hoop wing, read off side-1: blade top 1.215 at x 4.36, feet on the boot shoulder x 3.99-4.31 y .955
def extra(q):
    # trim inside the windscreen pillar: no daylight between frame and glass
    from kit import tube as _t
    q.half.add(_t([(1.735, .862, .700), (1.800, .893, .690), (1.905, .955, .657), (1.965, .990, .636), (2.025, 1.023, .615), (2.080, 1.054, .594), (2.152, 1.098, .565), (2.200, 1.138, .480), (2.205, 1.158, .32), (2.202, 1.166, .16), (2.200, 1.168, 0)], .014, 'black', 8, .03))
    P = [(4.150,1.190,0),(4.150,1.190,.20),(4.146,1.187,.36),(4.138,1.172,.445),(4.122,1.140,.505),(4.095,1.085,.545),(4.06,1.02,.575),(4.02,.965,.600),(3.985,.915,.620)]; ch = (.225,.225,.225,.226,.230,.243,.265,.300,.335); S = []; T_ = np.gradient(np.array(P, float), axis=0); lift = (.030,.030,.030,.030,.028,.022,.014,.008,.004)
    for p, t, k, u0 in zip(P, T_, ch, lift):
        n = np.array([0, t[2], -t[1]]); n /= np.linalg.norm(n); S.append([np.array(p) + [u * k, u * u0, 0] + n * v for u, v in [(0,0),(.04,.010),(.18,.018),(.45,.019),(.8,.014),(1.0,.012),(1.0,.004),(.7,-.012),(.35,-.016),(.06,-.010)]])
    q.half.add(loft(S, 'paint', (0, 0), .03))
c.meta.update(eye=[round(2.56, 3), 1.060, -.36])
c.wheels(dict(n=5, arms=[[(0,0,.112,0,.036),(.30,0,.084,.40,.03),(.70,0,.086,.90,.026),(1,0,.150,1,.022)]], dish=.026, hub=.078, lip=.010, tip=.006, cap='rim', nuts=5), None, (.162,.162), ('dark','dark'))
q_ = cen(M); M = keep(M, ~((q_[:, 0] > 3.6) & (np.abs(q_[:, 2]) > .58) & (q_[:, 1] > .88) & (q_[:, 1] < 1.08) & np.isin(M.M.astype(str), ('rubber', 'black', 'well'))))     # aerial
if __name__ == '__main__': car(c, M, (fa, fa + 2.55), {'paint': .42, 'rubber': .5, 'well': .15, 'black': .4, 'reflector': .4, 'amber': .35, 'bulb': .3, 'chrome': .5, '*': .7}, exhaust=([(4.47, .285, -.55, .095)], dict(shape='oval', w=.125, L=.25, t=.004)), extra=extra, cabin=(1.75, 3.7, .2, 1.05, .64), plate=(4.462, .60, 4), name='a80n', y=.017)
