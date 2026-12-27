#!/bin/bash
# pwaup.sh REV from to models_from models_to : an installed older version meets the working tree
cd "$(dirname "$0")"; sed -e "s/@REV/$1/g; s/@A/$2/g; s/@B/$3/g; s/@M/$4/g; s/@N/$5/g" pwa_t.js.txt > _pwaup.js; timeout 100 node _pwaup.js
