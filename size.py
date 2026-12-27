import gzip,struct,json,sys
r=gzip.decompress(open(sys.argv[1],'rb').read());n=struct.unpack('<I',r[:4])[0];h=json.loads(r[4:4+n]);print('largest:',[(p['n'],p['m'],p['v'],p['f']) for p in sorted(h['parts'],key=lambda p:-p['v'])[:12]])
