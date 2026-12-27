#!/bin/bash
# rebuild.sh ids… : final build (no pictures) of these vehicles, bikes with the new rider; log in rb/<id>.txt; those already done since rb/START are left out
cd "$(dirname "$0")"; export PYTHONPATH=$PWD/kit OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1; mkdir -p rb
for i in "$@"; do [ rb/$i.txt -nt rb/START ] && grep -q '^OK' rb/$i.txt && continue; f=cars/$i.py; r=; [ -f $f ] || { f=bikes/$i.py; r=kit/x_rider.py; }
 if timeout 240 python3 -W ignore $r $f > rb/$i.txt 2>&1; then echo OK >> rb/$i.txt; else echo "FAIL $?" >> rb/$i.txt; fi; done; echo done $1
