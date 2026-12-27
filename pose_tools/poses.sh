#!/bin/bash
# poses.sh id… : only solve the riding position (no mesh), one line per bike
cd "$(dirname "$0")/.."
one(){ i=$1; f=bikes/$i.py; [ $i = p2 -o $i = pv4 ] && f=imp/$i.py; POSE=1 PYTHONPATH=kit:imp:bikes timeout 300 python3 -W ignore kit/x_rider.py $f 2>&1 | grep -a "^pose\|Error" | tail -1 | sed "s/^/$i: /"; }
export -f one; printf '%s\n' "$@" | xargs -P 4 -I{} bash -c 'one {}'
