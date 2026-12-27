# Powerband 建模程式

[Powerband](https://pl168959903.github.io/Powerband/) 裡 94 台車的 3D 模型是用這些 Python 程式做出來的。網站本身在 `main` 分支，這個分支只放建模工具，不會部署到網站。

## 內容
| 位置 | 用途 |
|---|---|
| `bikes/`、`cars/` | 每台車一支程式，檔名就是車的代號 |
| `imp/` | 五台由授權模型修改而來的車（A80、AE86、Huracán、Panigale V4、MT-07）的轉換程式，要自備原始模型才能跑 |
| `kit/` | 共用零件：車身曲面、輪胎輪圈、燈具、引擎、排氣管；`x_rider.py`、`x_pose.py` 是騎士和騎乘姿勢 |
| `looks/` | 每台車的顏色 |
| `cars.json`、`bikes.json`、`plates.json`、`clk.json` | 尺寸與規格、車牌、指針錶的位置 |
| `bundle.py`、`clk.py` | 把做好的模型連同顏色和儀表資料打包成網站用的檔案 |
| `func.py`、`chk/`、`sc/`、`tests/` | 檢查燈具與排氣管位置、找出面朝內而看不到的零件（`chk/inside.py`）、拍檢查用的圖、網頁測試 |
| `glb/` | 試驗中：`convert.py` 把網站的 `.bin` 轉成標準的 `.glb` 再轉回來，`blender_roundtrip.py` 送進 Blender 再輸出，`web_check.js` 確認 Three.js 讀得到 |
| `tools/tokens.py` | 統計 Claude 對話的 token 用量 |
| `docs/` | 建模規格、零件功能、騎乘姿勢、各車招牌特徵 |

**沒有放進來的：** 參考照片和影片、授權模型的原始檔。因為沒有這些，`cmp.py`、`cmp_cam.py`、`grid.py`、`vcmp.py` 等對照照片的工具要自己準備 `material/` 資料夾才能用。

## 重做模型
需要 Python 3（numpy、scipy、shapely、pillow、trimesh、mapbox-earcut、embreex）、gcc；拍圖和測試另外需要 Node.js 的 Playwright 和 ffmpeg。所有指令都在這個資料夾執行。

```bash
gcc -O2 -shared -fPIC -o kit/libdec.so kit/dec.c -lm
git worktree add site main          # 網站放在 site/
mkdir -p web/m rb out/m pose
bash rebuild.sh jet avent           # 結果在 web/m/，紀錄在 rb/
python3 clk.py                      # 指針錶的位置
SRC=./ OUT=site/m/ python3 bundle.py jet avent
```

機車一定要用 `rebuild.sh`（或 `./mk`）重做，它會加上騎士。直接執行 `bikes/<代號>.py` 得到的是舊版騎士。

## 授權
程式碼用 MIT 授權，與 `main` 分支相同。車輛模型的作者和授權列在 `main` 分支的 `THIRD_PARTY_LICENSES`。
