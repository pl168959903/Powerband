# Powerband 進度

更新：2026-12-28｜線上版本：**v1.12.2**

## 現況
- 94 台車（29 台汽車、65 台兩輪車）都有 3D 模型，也都對照過實車照片和影片。
- 沒有進行中的功能修改。
- 改模型的效率問題已處理：`modelling` 分支有單一指令 `./one`、零件名稱和微調表，用法在 `docs/quick.md`（一頁）。
- JET 已改成「一台車一個資料夾、零件用標準 `.glb`」：`modelling` 分支的 `vehicles/jet/`，45 個零件檔，約 2.3 MB。拆開再組回，8 個角度的畫面改動都是 0.0%；用 Blender 放大後照鏡再放回去，只有後照鏡改變，左右都有變。網站上的 JET 沒有改變，所以沒有發新版。
- **等使用者用桌面版 Blender 試改 `後照鏡.glb`。** 使用者覺得可以，才進 `HANDOFF.md` 第二輪。
- 使用者交回改好的零件時：放進 `../modelling/vehicles/jet/parts/`（檔名相同），執行 `./one jet 後照鏡`，把圖給使用者看；同意後才 `./one jet save` 並發版。

## 東西放在哪
| 位置 | 內容 |
|---|---|
| `main` 分支 | 網站。推送後自動部署 |
| `main` 的 `m/<代號>.bin` | 網站用的模型，自訂壓縮格式，Blender 打不開 |
| [`modelling` 分支](https://github.com/pl168959903/Powerband/tree/modelling) | 建模程式、檢查工具、測試。用法在該分支的 `README.md` |
| `modelling` 的 `one`、`docs/quick.md` | 改一台車的唯一指令，和一頁說明 |
| `modelling` 的 `vehicles/` | 一台車一個資料夾：`car.json`、`說明.md`、`parts/*.glb`。規格和 Blender 用法在該資料夾的 `README.md` |
| `modelling` 的 `parts/`、`tweak/` | 每台車的零件清單；依零件名稱的微調 |
| `modelling` 的 `glb/` | `.bin` 與 `.glb` 互轉、送進 Blender 的試驗程式 |
| `modelling` 的 `sound/` | 聲音測試工具 |
| `modelling` 的 `tools/tokens.py` | 統計對話用量 |

取用建模分支（在網站資料夾裡執行）：
```bash
git fetch origin modelling:modelling
git worktree add ../modelling modelling
ln -s "$PWD" ../modelling/site
```

參考照片、影片和授權模型原始檔不在 GitHub，在使用者的 Google Drive，需要時請使用者提供。A80、Huracán、AE86、Panigale V4、MT-07 這 5 台沒有原始檔就不能重做。

## 待決定
- 加細節從哪台車開始。建議先做一台，請使用者在手機上確認流暢，再做其他車。檔案變大後手機跑不跑得動，還沒量過。
- 其餘車輛是否轉換：等使用者用桌面版 Blender 試過 JET 再決定。
- 騎士是否可以隱藏、換衣服。JET 的騎士已經拆成衣服、手套、靴子、安全帽、配件五個檔，但網站上還沒有這個功能。

## 已決定
- 取消單檔 680 KB 的上限，細節越多越好（使用者 2026-12-28）。只是取消限制，現有模型還沒有加細節。
- 一台車一個資料夾，零件拆開，格式用標準 `.glb`；改車時只讀相關零件（使用者 2026-12-28 同意，JET 已完成）。
- 共用做法只用來產生零件，不再影響做好的車。看得出車款差異的零件（引擎、卡鉗、排氣管）要各車單獨做。

## 待辦
提升效率的後續項目（環境腳本、聲音指令、發版指令等）都在 `HANDOFF.md`。
- 車殼多半只有行號、沒有名字（目前約六成的面有名字，JET 已全部補好）。改到哪台再用 `part('名稱')` 補。
- 小修改實測（全新助手改 JET 後照鏡）：第 4 步改好，約 29 萬 token；連同多餘的驗證共 11 步、92 萬。之後工具又補了接點和位移的數字，下次改零件時再量一次。
- 還沒量過的：換車頭這種大修改的實際用量，目標是 12 步、150 萬 token 以內。下次做大修改時記下來。
- GitHub 每次推送都有一個舊的自動建置失敗，不影響網站。加 `.nojekyll` 無效，要由使用者把 Settings → Pages → Source 改成 GitHub Actions。

## 最近完成
完整紀錄在 `README.md` 的版本紀錄。
- 交辦第一輪：JET 拆成零件檔（網站沒有改變，不發版）。
- v1.12.2：JET SL+ 換成新款 V 字車頭；修正面朝內而看不到的零件，共更新 66 台。
- v1.12.1：修正隼誤用舊版騎士。
- 建模程式存到 `modelling` 分支。
