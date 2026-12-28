#!/bin/bash
# ./car.sh jet：準備改一台車。從私人存放庫只下載工具和那台車，連結網站資料夾，補齊建模套件。可重複執行，也可再加別台
# ./car.sh jet <車輛素材的資料夾 ID> [照片|影片|參考模型]：同時從雲端硬碟下載那台車的素材，放在 ../material/
set -e; cd "$(dirname "$0")"; W=$PWD; R=$W/../powerband-cars; [ -n "$1" ] || { sed -n 2,3p car.sh; exit 1; }
if [ ! -d "$R/.git" ]; then
  git clone -q --depth 1 --filter=blob:none --sparse https://github.com/pl168959903/powerband-cars "$R"
  git -C "$R" sparse-checkout set --no-cone '/*' '!/cars/*/' "/cars/$1/"
elif [ "$(git -C "$R" config core.sparseCheckout)" = true ]; then git -C "$R" sparse-checkout add "/cars/$1/"; fi
ln -sfn "$W" "$R/tools/site"
python3 -c 'import scipy, shapely, trimesh, mapbox_earcut, embreex, skimage, fast_simplification' 2>/dev/null || python3 -m pip install -q --root-user-action=ignore scipy shapely trimesh mapbox-earcut embreex scikit-image fast-simplification
[ -z "$2" ] || python3 "$R/tools/drive_get.py" "$2" "$1" "$W/../material/$1" ${3:+"$3"}
[ -d "$R/cars/$1" ] || { echo "沒有這台車：$1。代號看 $(realpath "$R")/cars/index.json"; exit 1; }
echo "可以改了：cd $(realpath "$R")/tools，先看 ../cars/$1/說明.md，$(du -sh --exclude=.git "$R" | cut -f1)"
