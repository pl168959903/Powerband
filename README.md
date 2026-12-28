# Powerband 建模程式

[Powerband](https://pl168959903.github.io/Powerband/) 裡 94 台車的 3D 模型是用這些 Python 程式做出來的。網站本身在 `main` 分支，這個分支只放建模工具，不會部署到網站。

## 改一台車
先看 [`docs/quick.md`](docs/quick.md)（一頁）。平常只需要一個指令：
```bash
./one jet parts                          # 有哪些零件，在哪一行
./one jet 後照鏡 scale=1.1 out=.02 at=接點 # 微調、重建、檢查、和網站版比對、拍圖
./one jet save                           # 放進網站資料夾
```

## 內容
| 位置 | 用途 |
|---|---|
| [`vehicles/`](vehicles/README.md) | 一台車一個資料夾，零件是標準 `.glb`，可以用 Blender 改。有資料夾的車以這裡為準（目前：JET SL+） |
| `bikes/`、`cars/` | 每台車一支程式，檔名就是車的代號 |
| `imp/` | 五台由授權模型修改而來的車（A80、AE86、Huracán、Panigale V4、MT-07）的轉換程式，要自備原始模型才能跑 |
| `kit/` | 共用零件：車身曲面、輪胎輪圈、燈具、引擎、排氣管；`x_rider.py`、`x_pose.py` 是騎士和騎乘姿勢 |
| `looks/` | 每台車的顏色 |
| `one` | 一個指令跑完一輪：改、重建、檢查、比對、拍圖 |
| `kit/x_parts.py` | 替每個零件取名字，並套用 `tweak/<車>.json` 的微調 |
| `kit/x_files.py` | 把車拆成 `vehicles/<車>/`，再從零件檔組回來 |
| `parts/` | 每台車的零件清單：名稱、大小、位置、在程式第幾行。`tools/index.sh` 重做全部 |
| `cars.json`、`bikes.json`、`plates.json`、`clk.json` | 尺寸與規格、車牌、指針錶的位置 |
| `bundle.py`、`clk.py` | 把做好的模型連同顏色和儀表資料打包成網站用的檔案 |
| `func.py`、`chk/`、`sc/`、`tests/` | 檢查燈具與排氣管位置、找出面朝內而看不到的零件（`chk/inside.py`）、拍檢查用的圖、網頁測試 |
| `glb/` | 試驗中：`convert.py` 把網站的 `.bin` 轉成標準的 `.glb` 再轉回來，`blender_roundtrip.py` 送進 Blender 再輸出，`web_check.js` 確認 Three.js 讀得到。`./one <代號> glb` 輸出零件有名字的檔案 |
| `sound/` | 聲音測試工具，用法在該資料夾的 `README.md` |
| `tools/tokens.py` | 統計 Claude 對話的 token 用量 |
| `docs/` | 建模規格、零件功能、騎乘姿勢、各車招牌特徵 |

**沒有放進來的：** 參考照片和影片、授權模型的原始檔。因為沒有這些，`cmp.py`、`cmp_cam.py`、`grid.py`、`vcmp.py` 等對照照片的工具要自己準備 `material/` 資料夾才能用。

## 重做模型
需要 Python 3（numpy、scipy、shapely、pillow、trimesh、mapbox-earcut、embreex、scikit-image、fast-simplification）、gcc；拍圖和測試另外需要 Node.js 的 Playwright 和 ffmpeg。所有指令都在這個資料夾執行，並先把網站連結成 `site`（`ln -s <網站資料夾> site`）。

一台用 `./one <代號>`，全部用 `tools/index.sh`（4 核心約 2.5 分鐘）。

不要直接執行 `bikes/<代號>.py`，那樣得到的是舊版騎士，也不會套用微調。`imp/` 的五台不能用 `./one` 重做。

## 授權
程式碼用 MIT 授權，與 `main` 分支相同。車輛模型的作者和授權列在 `main` 分支的 `THIRD_PARTY_LICENSES`。
