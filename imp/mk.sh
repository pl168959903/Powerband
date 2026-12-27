#!/bin/bash
# mk.sh id : build my converted vehicle, put it in place, quick sheet
cd "$(dirname "$0")/.."; PYTHONPATH=kit:imp timeout 900 python3 -W ignore imp/$1.py > tmpf/$1.log 2>&1 || { tail -5 tmpf/$1.log; exit 1; }
n=$1n; [ $1 = hura ] && n=huran; cp web/m/$n.bin web/m/$1.bin; cp looks/$n.json looks/$1.json; python3 func.py $1 | cut -c1-180; tail -1 tmpf/$1.log
