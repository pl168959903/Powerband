# Powerband 進度

更新：2026-12-27｜線上版本：**v1.12.2**

## 現況
- 94 台車（29 台汽車、65 台兩輪車）都有 3D 模型，也都對照過實車照片和影片。
- 沒有進行中的功能修改。
- **下一件事：解決改模型效率極低的問題**，見 `HANDOFF.md`。

## 東西放在哪
| 位置 | 內容 |
|---|---|
| `main` 分支 | 網站。推送後自動部署 |
| `main` 的 `m/<代號>.bin` | 網站用的模型，自訂壓縮格式，Blender 打不開 |
| [`modelling` 分支](https://github.com/pl168959903/Powerband/tree/modelling) | 建模程式、檢查工具、測試。用法在該分支的 `README.md` |
| `modelling` 的 `glb/` | `.bin` 與 `.glb` 互轉、送進 Blender 的試驗程式 |
| `modelling` 的 `tools/tokens.py` | 統計對話用量 |

取用建模分支（在網站資料夾裡執行）：
```bash
git fetch origin modelling:modelling
git worktree add ../modelling modelling
ln -s "$PWD" ../modelling/site
```

參考照片、影片和授權模型原始檔不在 GitHub，在使用者的 Google Drive，需要時請使用者提供。A80、Huracán、AE86、Panigale V4、MT-07 這 5 台沒有原始檔就不能重做。

## 待決定
- 模型是否改用標準格式 glTF（`.glb`）當正本，用 Blender 修改。初步測試可行，**使用者還沒同意轉換**。
- 騎士是否和機車分開（可隱藏、換衣服）。

## 待辦
- 模型零件目前依材質合併，沒有「車頭蓋」「左後照鏡」這種可單獨修改的物件。
- GitHub 每次推送都有一個舊的自動建置失敗，不影響網站。加 `.nojekyll` 無效，要由使用者把 Settings → Pages → Source 改成 GitHub Actions。

## 最近完成
完整紀錄在 `README.md` 的版本紀錄。
- v1.12.2：JET SL+ 換成新款 V 字車頭；修正面朝內而看不到的零件，共更新 66 台。
- v1.12.1：修正隼誤用舊版騎士。
- 建模程式存到 `modelling` 分支。
