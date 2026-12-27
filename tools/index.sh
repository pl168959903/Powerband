#!/bin/bash
# 重建全部車輛（不含 5 台授權模型），更新零件清單 parts/，並列出和網站版不同的車。約 2.5 分鐘
cd "$(dirname "$0")/.."; export PYTHONPATH=$PWD/kit OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1; mkdir -p web/m out/m rb parts pose
ls cars/*.py bikes/*.py | grep -vE '/(_.*|a80|ae86|hura|p2|pv4)\.py$' | xargs -P"$(nproc --all)" -I{} bash -c 'i=$(basename {} .py); PARTS=parts/$i.json timeout 280 python3 -W ignore kit/x_parts.py {} > rb/$i.txt 2>&1 && SRC=./ OUT=out/m/ python3 bundle.py $i > /dev/null || echo "失敗 $i"; cmp -s out/m/$i.bin site/m/$i.bin || echo "不同 $i"'
echo "完成 $(ls parts | wc -l) 台"
