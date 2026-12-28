# Powerband 進度

更新：2026-12-28｜線上版本：**v1.12.2**

## 現況
- 94 台車（29 台汽車、65 台兩輪車）都有 3D 模型，也都對照過實車照片和影片。
- 沒有進行中的功能修改。
- 改模型的效率問題已處理：`modelling` 分支有單一指令 `./one`、零件名稱和微調表，用法在 `docs/quick.md`（一頁）。
- **下一件事：`HANDOFF.md` 第一輪**，JET 試做「一台車一個資料夾、零件用標準 `.glb`」。

## 東西放在哪
| 位置 | 內容 |
|---|---|
| `main` 分支 | 網站。推送後自動部署 |
| `main` 的 `m/<代號>.bin` | 網站用的模型，自訂壓縮格式，Blender 打不開 |
| [`modelling` 分支](https://github.com/pl168959903/Powerband/tree/modelling) | 建模程式、檢查工具、測試。用法在該分支的 `README.md` |
| `modelling` 的 `one`、`docs/quick.md` | 改一台車的唯一指令，和一頁說明 |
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
- 其餘車輛是否轉換：等 JET 試做完成，使用者用桌面版 Blender 試過再決定。
- 騎士是否和機車分開（可隱藏、換衣服）。

## 已決定
- 一台車一個資料夾，零件拆開，格式用標準 `.glb`；改車時只讀相關零件（使用者 2026-12-28 同意，先做 JET）。
- 共用做法只用來產生零件，不再影響做好的車。看得出車款差異的零件（引擎、卡鉗、排氣管）要各車單獨做。

## 待辦
提升效率的後續項目（環境腳本、聲音指令、發版指令等）都在 `HANDOFF.md`。
- 車殼多半只有行號、沒有名字（目前約六成的面有名字，JET 已全部補好）。改到哪台再用 `part('名稱')` 補。
- 小修改實測（全新助手改 JET 後照鏡）：第 4 步改好，約 29 萬 token；連同多餘的驗證共 11 步、92 萬。之後工具又補了接點和位移的數字，下次改零件時再量一次。
- 還沒量過的：換車頭這種大修改的實際用量，目標是 12 步、150 萬 token 以內。下次做大修改時記下來。
- GitHub 每次推送都有一個舊的自動建置失敗，不影響網站。加 `.nojekyll` 無效，要由使用者把 Settings → Pages → Source 改成 GitHub Actions。

## 最近完成
完整紀錄在 `README.md` 的版本紀錄。
- v1.12.2：JET SL+ 換成新款 V 字車頭；修正面朝內而看不到的零件，共更新 66 台。
- v1.12.1：修正隼誤用舊版騎士。
- 建模程式存到 `modelling` 分支。
