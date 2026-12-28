# 網站程式的結構，和怎麼加東西

瀏覽器原生 ES 模組，沒有打包工具。改完執行 `node dev/files.mjs`：它更新 `sw.js` 的離線清單和 `index.html` 的預先載入清單，並檢查下面的規則。部署前會再檢查一次，不合就不會上線。

| 位置 | 內容 | 可以使用 |
|---|---|---|
| `sim/` | 引擎模擬、設計檢查。不碰畫面和網路 | 只有自己 |
| `io/` | 讀車輛資料和模型、存設定、安裝與更新。**只有這裡碰網路和儲存** | 只有自己 |
| `audio/` | 聲音執行緒、Web Audio、曲線計算 | `sim`、`state.js` |
| `view3d/` | 剖面引擎（`stage.js`）、車輛、場景、火焰、鏡頭、後製。不讀目前狀態，需要的都由呼叫者傳入 | `sim`、`io` |
| `ui/` | 一個面板一個檔 | 全部 |
| `state.js` | 目前狀態 `S` 和事件 | |
| `drive.js`、`edit.js` | 駕駛動作（發動、檔位、衝線）；改設定（復原、還原、存檔） | |
| `app.js` | 把上面接起來，加上每格畫面的迴圈 | 全部 |

- 任何地方都可以讀 `S`。改了 `S` 就要發事件，不直接改別的檔案的變數。
- 程式裡不出現車的代號。版號和模型版次在 `version.js`。

## 加一台車
不用改程式。在私人存放庫 `powerband-cars` 新增 `cars/<車>/`，編譯後會產生 `data/cars.json` 和 `m/<車>.bin`（步驟見它的 `cars/README.md`），再把 `version.js` 的 `MODELS` 加 1。

## 加一個場景（例如中午的公路）
1. 新增 `view3d/places/<名稱>.js`，`export default` 一個物件，欄位如下。最快的做法是從最像的場景複製。
2. 在 `view3d/places/index.js` 加一行 `import`，並放進 `PLACES`。選單、迴音、燈光、鏡頭都會自己接上。

| 欄位 | 意思 |
|---|---|
| `id`、`name` | 代號（會存進使用者的設定，之後不要改）、選單上的名稱 |
| `sound` | `dry` 直接音、`wet` 迴音量、`tail` 殘響秒數、`echo` 早期反射 `[[毫秒, 強度], …]`。開闊的地方用 `echo: []` |
| `sun` 或 `lamps` | 二選一：太陽光，或兩排燈 |
| `sun` | `at` 方向；`light` 陽光；`sky`、`horizon`、`ground` 環境光；`above` 天空由低到高三色；`glow` 太陽旁的光暈兩色；`body`、`strong` 照在車身上的顏色和強度；`picture` 車身反射的天空圖；`bridge` 天橋影子的位置（沒有就不寫） |
| `lamps` | `color`、`high` 高度、`side` 離中線多遠、`every` 間隔、`long` 燈長、`middle` 中線偏移、`share` 亮度；`body` 是照在車身上的那一份 |
| `fog`、`haze` | 霧的濃度、室內霧的顏色 |
| `back`、`exposure` | 背景色、曝光 |
| `mirror` | `true`：地板映出車子 |
| `camera` | `height(z)` 路邊鏡頭的高度；`far` 最遠能站多遠；`side` 左右牆、`ceiling` 天花板，鏡頭不會穿過去 |
| `build()` | 回傳 `THREE.Group`。用 `surface.js` 的 `mat`（材質）、`extrude`（沿路拉長的斷面）、`many` 和 `every`（重複的東西）、`solid`。每 600 公尺重複一次，`every` 的間隔要能整除 600 |

顏色都是線性的 `[紅, 綠, 藍]`，可以大於 1。

## 加一個運鏡
1. 新增 `view3d/cameras/<名稱>.js`，`export default` 一個物件，欄位如下。站在路邊的從 `road.js` 複製，繞著車的從 `tail.js` 複製。
2. 在 `view3d/cameras/index.js` 加一行 `import`，並放進 `CAMERAS`。按鈕、聲音、存檔、拖曳、縮放都會自己接上。
3. 執行 `node dev/cams.mjs`：約 25 秒，不畫圖，用 94 台車的模型在三個場景、五種螢幕上檢查停著時不動（路邊只能輕晃）、整台車在畫面內、過線後不拉遠、抓住的點跟著手指、不穿牆，以及路邊看車的視線沒有被樹或柱子擋住。發版時也會跑。

| 欄位 | 意思 |
|---|---|
| `id`、`name` | 代號（會存進使用者的設定，之後不要改）、按鈕上的名稱 |
| `hear` | 從哪裡聽：`road` 路邊、`out` 車尾、`in` 車上 |
| `note`、`drag` | 畫面下方的說明；能拖曳時多接的一句 |
| `inside`、`edge` | `true` 是從車內看（車窗變清楚、騎士的頭不擋視線）；畫面四角變暗多少 |
| `aim(C, k)` | 每格呼叫一次，填 `C`：`p` 位置、`t` 看哪裡、`fov` 上下視角（弧度），不必每次都填的有 `near`、`roll`、`soft` 整個畫面失焦、`blur` 最遠處失焦多少、`clear` 多近以內全都清楚、`fade` 再遠幾公尺才糊到底（車永遠清楚）。要記住的東西放 `C.own`，換鏡頭時會清空。`k` 有 `o` 這一格的狀態、`V` 車、`here` 場景、`dt`、`time`、`asp` 畫面寬高比、`fresh`（剛切換或車被移走，不要延續上一格） |
| `turn(C, k, dx, dy, pix)`、`grab(C, k, 射線)` | 手指拖了幾像素、手指按下的地方。沒有 `turn` 就不能拖。轉了多少放 `C.orbit` |
| `zoom` | `[最小, 最大]` 縮放倍率，自己用 `lens.js` 的 `zoomed` 套進 `fov`。沒有就不能縮放 |

`cameras/lens.js` 是共用的：`focus(C, whole(…))` 設定景深，給運鏡用：車和比車近的都清楚，車後越遠越模糊。繞著車看的和車內的鏡頭不用。`whole` 算出放得下整台車的視角，`seen` 算一個點出現在畫面哪裡，`wander`、`tremor` 是手持的晃動，一定要乘上 `rolling(車速)`，車停著時才會完全靜止。只有路邊例外：`road.js` 的 `HAND` 是手持的輕晃，停著時也在，要調強弱就改它。裝置設定成減少動態時完全不晃。

## 駕駛座的儀表
`view3d/panel.js` 照模型 `meta` 裡的 `panels` 畫儀表和螢幕，程式裡沒有任何一台車的樣子；格式寫在檔頭。`meta` 的 `eye`、`wheel`、`rim`、`lean` 是眼睛、方向盤中心、外徑、仰角。這些都來自私人存放庫的 `cars/<車>/model/cockpit.json`。每台汽車都要有，沒有就不會有儀表。機車的顯示幕另外由 `veh.js` 的 `dials`、指針錶由 `clocks` 畫。

改完執行 `node dev/seat.mjs <車…>`：量從駕駛座往下看得到幾度（至少 5 度）、儀表有沒有被擋住、是否在方向盤上半圈裡。約 5 秒，`OUT=資料夾` 連圖一起畫。發版時會自動檢查有自己儀表的車。

## 加一個面板
1. 新增 `ui/<名稱>.js`，`export default function () { … }`。開站時執行一次，在裡面用 `on('事件', …)` 接收變化。
2. 在 `app.js` 加一行 `import`，並放進 `PANELS`。陣列的順序就是接到事件的順序。
3. 要占一個分頁時：`index.html` 加 `<section id="v-<代號>" class="v" hidden>`，`ui/nav.js` 的 `VIEWS` 加一項。

## 事件
| 事件 | 什麼時候 |
|---|---|
| `boot` | 面板都接好、設定也讀回來了 |
| `frame`(快照, 秒, 時刻)、`slow`(快照)、`scope` | 每格畫面、每 0.1 秒、每 0.2 秒 |
| `cfg`(選項)、`built`、`set`、`hist`(能否復原) | 換車或改設定；新引擎已裝好；設定值變了；復原紀錄變了 |
| `calc`(完成數, 總數)、`curve`、`charts`、`pull` | 曲線計算中；算好了；圖畫好了；油門全開實測的紀錄變了 |
| `view`、`refresh`、`resize` | 換分頁；重畫眼前的東西；視窗大小變了 |
| `unit`、`gfx`、`mute`、`ear`、`dock` | 單位、畫質、靜音、聽聲位置變了；操作區要重排 |
| `gear`、`mode`、`auto`、`thr`(0–1)、`brk`(0–1) | 檔位、駕駛方式、自動換檔、油門、煞車 |
| `maystart` | 發動前。任何一個面板回傳 `false` 就不發動 |
| `opencfg`(分頁或 `false`)、`back`、`sleep` | 開關設定；返回鍵；頁面被切到背景 |
