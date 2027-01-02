#!/usr/bin/env python3
"""把字型檔縮成只有網站用得到的字，放進 fonts/，網站不必連到 Google。
     python3 dev/fonts.py      出現新的字時 dev/files.mjs 會請你執行；約 20 秒，原始字型第一次會從 GitHub 的 google/fonts 下載（約 12 MB，放在暫存資料夾）
   要 fonttools 和 brotli（pip install fonttools brotli）。換字型：改下面的 NUM"""
import os, subprocess, tempfile, urllib.parse, urllib.request
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); os.chdir(ROOT)
KEEP = os.path.join(tempfile.gettempdir(), 'powerband-fonts'); os.makedirs(KEEP, exist_ok=True); os.makedirs('fonts', exist_ok=True)
SRC = 'https://raw.githubusercontent.com/google/fonts/main/ofl/'
# name of the file: (source, weights of a variable font). num: the numbers and Latin letters of the page. dial: those of the instruments in the 3D view, which have to look like real ones
NUM = {f'num{w}': (f'chakrapetch/ChakraPetch-{n}.ttf', None) for w, n in ((500, 'Medium'), (600, 'SemiBold'), (700, 'Bold'))}
DIAL = {f'dial{w}': (f'barlowsemicondensed/BarlowSemiCondensed-{n}.ttf', None) for w, n in ((600, 'SemiBold'), (700, 'Bold'))}
ALL = {'tc': ('notosanstc/NotoSansTC[wght].ttf', (400, 900)), **NUM, **DIAL}

signs = subprocess.run(['node', 'dev/files.mjs', '--signs'], capture_output=True, text=True).stdout; used = set(signs) | {chr(i) for i in range(32, 127)}
# 專案文件用過的字也放進去：下一則更新說明多半用得到，不必每次重做
used |= {c for f in ('README.md', 'CLAUDE.md', 'PROGRESS.md', 'HANDOFF.md', 'src/README.md', '要求/聲音.md', '要求/畫面.md', '要求/模型.md') for c in open(f, encoding='utf8').read() if '\u4e00' <= c <= '\u9fff'}; signs = ''.join(sorted(c for c in used if ord(c) > 126))
def source(path):
    f = os.path.join(KEEP, path.replace('/', '_'))
    if not os.path.exists(f):
        with urllib.request.urlopen(SRC + urllib.parse.quote(path)) as r: open(f, 'wb').write(r.read())
    return f
missing = None
for name, (path, weights) in ALL.items():
    font = TTFont(source(path)); have = set(map(chr, font.getBestCmap())); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'tnum', 'liga', 'calt', 'ccmp', 'locl', 'mark']; o.name_IDs = ['*']; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in used & have]); s.subset(font)
    if weights: font = instantiateVariableFont(font, {'wght': weights})
    font.flavor = 'woff2'; font.save(f'fonts/{name}.woff2')
    missing = (used if missing is None else missing) - have; print(f'fonts/{name}.woff2  {len(used & have)} 個字，{os.path.getsize(f"fonts/{name}.woff2") / 1024:.0f} KB')
open('dev/signs.txt', 'w', encoding='utf8').write(signs + '\n')
if missing: print('字型裡沒有、由手機自己的字型補上：' + ''.join(sorted(missing)))
