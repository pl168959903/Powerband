# 改模型速查（一頁）
改車前只讀這頁。要查某個函式用 `./one fn 名稱`，不要打開 `kit/` 的檔案通讀。

## 流程
1. `./one <車> parts`：看零件名稱。`./one <車> parts 後照鏡`：看大小、位置、在程式第幾行。
2. 選一種改法：
   - **大小、位置、角度、材質、隱藏** → 微調，不碰程式：`./one jet 後照鏡 scale=1.1 out=.02 at=接點`
   - **形狀** → 只改 `parts` 列出的那幾行，再執行 `./one <車> 零件名`。**有 `vehicles/<車>/` 的車（目前只有 `jet`）以零件檔為準**，改程式沒有用：只讀 `car.json` 和那個零件，做法見 `vehicles/README.md`
3. 看印出來的數字就能判斷：「接點」要是貼合，「變動零件」只能有你要改的，尺寸會列出改前→改後。這些都對就**不必另外寫程式量**。需要看造型時才看 `out/one_<車>.jpg`，只看一張。
4. 滿意後 `./one <車> save`，把成品放進網站資料夾。之後照 `CLAUDE.md` 發版。

`./one` 約 10–20 秒，已包含：重建、打包、燈具與排氣管檢查、朝內的面檢查、和網站版逐角度比對。不必另外跑這些。

圖的順序：1 前側、2 正側、3 後側、4 上、5 前、6 後、7 煞車加噴火（黃色錐體是火焰位置）、8 頭燈。有指定零件時，下面是放大圖，OLD 是網站版、NEW 是新版。

## 微調欄位（`tweak/<車>.json`，每次重建自動套用）
| 欄位 | 意思 |
|---|---|
| `scale=1.1` 或 `scale=1,1.2,1` | 倍率；三個數字是前後、上下、左右 |
| `ahead=` `up=` `out=` | 往前、往上、往外幾公尺（負數反向） |
| `rot=y,10` | 繞 x（前後軸）、y（垂直軸）、z（左右軸）轉幾度 |
| `at=接點` | 以哪裡為準。**連著車身的零件用 `接點`**：固定的一端不動，支架自己拉長；遠端那塊（例如鏡子本體）以自己的中心縮放，中心剛好移動你寫的距離。其他選擇是外框的中（預設）、底、頂、前、後、內（靠車身側） |
| `side=左` | 只改一邊；不寫就兩邊一起 |
| `mat=black` | 只改這個零件裡的某種材質 |
| `paint=chrome`、`hide=1` | 換材質、隱藏 |

拿掉最後一筆：`./one jet undo`。給 Blender 用的檔案：`./one jet glb`（每次改完要重新輸出）。移動消音器時，噴火點會自動跟著；手把移動時，騎士的手**不會**跟著。

## 座標與單位
- 程式裡：公尺。`x` 從車頭往**後**，`y` 從地面往上，`z` 從中心往右。只做右半邊，左邊自動鏡射。
- `b.half` 是會鏡射的零件，`b.full` 是整件（中間或只有一邊），`b.wf`、`b.wr` 是前後輪。
- `parts` 和微調用的是車的方向：前、上、外，以前後輪的中點為 0。
- 用 `Fold` 的車（速克達等）：點寫成 `名稱 x y z`，`x` 往**前**，以前後輪的中點為 0；`f.X(x)` 換成程式座標。

## 命名
共用函式做的零件自動有名字。車殼多半只有行號（`L23`），改到哪台再補：在該段程式前加 `part('車頭蓋')`，結束加 `part()`。名稱不影響成品。範例見 `bikes/jet.py`。

## 最常用的函式
| 函式 | 做什麼 |
|---|---|
| `tube(P, r, mat)` | 沿路徑 `P` 的圓管；`r` 可以每點不同 |
| `loft(secs, mat, caps=(1, 1))` | 把一串封閉斷面連成實體，斷面點數要相同 |
| `lathe([(半徑, 沿軸)…], n, mat, axis)` | 車床件：輪框、燈杯、旋鈕 |
| `plate(P, z0, z1, mat, bevel, holes)` | 側面輪廓切出的板子 |
| `box(中心, 尺寸, mat, bevel)`、`ball(中心, r, mat)` | 方塊、球 |
| `panel(P, Z, mat)` | 側面輪廓的整流罩板，`Z` 給幾個點的外擴量 |
| `net(R, crease, step)` | 車身曲面：多條橫向點列織成 |
| `stamp(M, 視角, P, mat, depth, r)` | 在曲面上照輪廓換材質或壓深；視角 `side` `front` `rear` `top` |
| `line(M, 視角, P, w, mat)` | 貼著曲面的細線：板縫、飾條 |
| `bump` / `crest(M, 視角, P, h)` | 沿線鼓起／做出稜線 |
| `.move(d)` `.rot(軸, 度, at)` `.scale(k)` `.mirror()` `.mat(m)` `.add(M)` | 每個零件都有的操作 |
| `f.pts('名 x y z; …')`、`f.patch(材質, '*a b *c *d', 朝向)` | `Fold`：先給點，再用點圍出面；`*` 是角 |
| `f.bar` `f.gap` `f.loft` `f.tube` `f.plate` `mirror(f, …)` | `Fold`：燈條、板縫、實體、管、車牌、後照鏡 |
| `b.fork` `b.bars` `b.lamp` `b.can` `b.pipes` `b.swingarm` `b.shock` `b.chain` `b.pegs` | 機車共用零件 |
| `c.arches` `c.wheels` `c.cabin` `c.exhaust` | 汽車共用零件 |

機車、汽車各系列另有自己的零件檔（`kit/x_*.py`），看該車程式第一行的 `import` 就知道用哪個。

## 材質
車漆 `paint` `paint2` `paint3` `paint4`（顏色在 `looks/<車>.json`）｜`gloss` 亮黑、`black` 霧黑、`grey`、`carbon`、`rubber`、`gap` 板縫、`grille`
金屬 `metal` `chrome` `alu` `dark` `gold` `titan` `burnt` `case` `frame` `disc` `caliper` `rim` `rim2` `spring`｜`exh` 排氣管內孔
燈 `led` `bulb` `lens` `clear` `reflector` `amber` 方向燈、`tail` 尾燈、`stop` 煞車燈、`ledr` 尾燈兼煞車燈、`red` 不會亮的紅色（反光片、燈殼）｜`glass` `screen` `tint` `mirror` `plate` 車牌
內裝 `seat` `leather` `inside` `dash` `needle`｜騎士 `skin` `skin2` `cloth` `flesh`

## 注意
- A80、AE86、Huracán、MT-07（代號 `p2`）、Panigale V4 不能用 `./one`，要有授權模型原始檔並用 `imp/`。`cars/`、`bikes/` 裡的同名程式是舊版，不要拿來覆蓋。
- 檔案大小沒有上限，細節越多越好（使用者 2026-12-28 決定）。改了共用檔 `kit/` 就要跑 `tools/index.sh`（約 2.5 分鐘），它會列出哪些車跟著變了。
- 儀表移動過的機車要跑 `python3 clk.py` 重算指針位置，`./one` 會提醒。
