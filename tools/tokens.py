"""tokens.py [開始時間 [結束時間]]：統計這個對話的用量，不寫時間就從最後一次 /clear 或自動壓縮算起（時間為 UTC，例如 2026-12-27T21:41）。FILE=路徑 可指定紀錄檔，-v 逐步列出"""
import json,sys,os,glob
a=[x for x in sys.argv[1:] if x!='-v']; t0=a[0] if a else ''; t1=a[1] if len(a)>1 else '9'
f=os.environ.get('FILE') or max(glob.glob(os.path.expanduser('~/.claude/projects/*/*.jsonl')),key=os.path.getmtime)
S,img={},{}
for l in open(f):
    try: d=json.loads(l)
    except ValueError: continue
    m=d.get('message') or {}; c=m.get('content')
    if not a and (d.get('subtype')=='compact_boundary' or d.get('type')=='user' and isinstance(c,str) and '<command-name>/clear</command-name>' in c): t0=max(t0,d['timestamp'])
    if d.get('type')=='assistant' and m.get('id'):
        s=S.setdefault(m['id'],dict(t=d['timestamp'],u=m.get('usage') or {},tools={}))
        for x in c or []:
            if isinstance(x,dict) and x.get('type')=='tool_use': s['tools'][x['id']]=x['name']
    elif d.get('type')=='user' and isinstance(c,list):
        for x in c:
            if isinstance(x,dict) and x.get('type')=='tool_result' and isinstance(x.get('content'),list): img[x['tool_use_id']]=sum(isinstance(q,dict) and q.get('type')=='image' for q in x['content'])
Q=[s for s in S.values() if t0<=s['t']<=t1]; g=lambda s,k:s['u'].get(k) or 0
new=lambda s:g(s,'input_tokens')+g(s,'cache_creation_input_tokens'); old=lambda s:g(s,'cache_read_input_tokens')
if '-v' in sys.argv:
    for s in Q: print(s['t'][11:19],'寫出',g(s,'output_tokens'),'新讀',new(s),'重讀',old(s),' '.join(s['tools'].values())[:80])
W,N,R=(sum(map(k,Q)) for k in (lambda s:g(s,'output_tokens'),new,old)); T=max(1,W+N+R)
print(f'{len(Q)} 步｜合計 {T:,}｜寫出 {W:,}｜新讀 {N:,}｜重讀 {R:,}（{R/T:.0%}）｜平均每步重讀 {R//max(1,len(Q)):,}｜看圖 {sum(img.get(i,0) for s in Q for i in s["tools"])} 張')
