import sys,gzip,struct,json,collections
for id in sys.argv[1:]:
    r=gzip.decompress(open(f'web/m/{id}.bin','rb').read()); n=struct.unpack('<I',r[:4])[0]; h=json.loads(r[4:4+n]); c=collections.Counter(); p=collections.Counter()
    for q in h['parts']: c[(q['n'],q['m'])]+=q['f']; p[(q['n'],q['m'])]+=q['v']
    print(id,sum(c.values()),sum(p.values())); print(' '.join(f'{a}/{b}:{k}/{p[(a,b)]}' for (a,b),k in c.most_common(40)))
