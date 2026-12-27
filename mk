#!/bin/bash
# mk id [views] [nophoto] : build one vehicle and render it
cd "$(dirname "$0")"; export PYTHONPATH=$PWD/kit; f=cars/$1.py; r=; [ -f $f ] || { f=bikes/$1.py; r=kit/x_rider.py; }
(flock 9; true) 9>./out/.lock; timeout 100 python3 -W ignore $r $f && timeout 80 node shot.js $1 "${2:-side,rear,front,chase,nose,back}" "$PWD/out/$1.jpg" $3
