#!/bin/sh
# 改完 3D 畫面後，用真的顯示卡比兩個版本的速度。只在 Google Colab 的 T4 機器上用（約 4 分鐘）：
#   git clone -q https://github.com/pl168959903/powerband /content/pb && sh /content/pb/dev/chip.sh main claude/perf-test
# 後面是要比的版本：分支或提交，第一個是改之前的。每次呼叫超過 60 秒會斷線，所以放背景跑，再回來看結果。CAR、SIZE、ROUNDS、FX 見 chip.mjs
set -e
cd "$(dirname "$0")/.."
PB=$PWD
if ! command -v google-chrome >/dev/null; then
  wget -q -P /tmp https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  (apt-get update -qq && apt-get install -y -qq /tmp/google-chrome-stable_current_amd64.deb libvulkan1 fonts-noto-cjk) >/tmp/apt.log 2>&1 || { tail -20 /tmp/apt.log; exit 1; }
fi
[ -d ../node_modules/playwright-core ] || (cd .. && npm install --no-audit --no-fund --silent playwright-core)
# libGLX_nvidia 在 Colab 起不來，要用 libEGL_nvidia
export LD_LIBRARY_PATH=/usr/lib64-nvidia VK_ICD_FILENAMES=/tmp/nvidia_icd.json
echo '{"file_format_version":"1.0.0","ICD":{"library_path":"/usr/lib64-nvidia/libEGL_nvidia.so.0","api_version":"1.4.312"}}' >$VK_ICD_FILENAMES
# 時脈固定，不然數字忽高忽低
nvidia-smi -lgc 1590,1590 >/dev/null && nvidia-smi -ac 5001,1590 >/dev/null
ROOTS=
for v in "$@"; do
  git fetch -q origin "$v"
  c=$(git rev-parse --short FETCH_HEAD)
  [ -d "../at-$c" ] || git worktree add -q --detach "../at-$c" "$c"
  ROOTS="$ROOTS,$v=$(dirname "$PB")/at-$c"
done
ROOTS=${ROOTS#,} exec node dev/chip.mjs
