#!/bin/bash
# vt.sh id pairs... : vcmp on the test build without the rider (batch sb1)
cd "$(dirname "$0")"; export PYTHONPATH=$PWD/kit; id=$1; shift; [ -n "$NB" ] || NR=1 timeout 100 python3 -W ignore bikes/$id.py; ln -sf $id.json looks/${id}_.json; python3 vcmp.py ${id}_ "$@"
