# 用 Tripo 的時候才讀
## 分割
使用者同意用它的分割功能（2026-12-29）。先說會上傳哪個檔、跑幾次；會用到他的點數，同一個設定不要重跑。
- **它不收文字提示**，只有 `simple`、`balanced`、`detailed` 三檔。要它切準重點，靠的是餵什麼：
  1. 一律用 `detailed`。
  2. 檔案沒有分零件時才切整台。上限 100 MB，`tripo_create_model_upload_grant` → PUT → `tripo_import_model` → `tripo_segment_model`。
  3. 切完對照上面的表。還黏著的重點零件（例如前叉連碟盤），把**那一塊單獨存成一個檔**再切一次，它就只能往細處切。〔未走過〕
  4. 還是切不開的，用第 3 步自己切。
- 切完匯出 `glb`（`tripo_export_model` → `tripo_get_model_export`）。有壓縮就先用 `open.mjs`。下載的網址被擋時，請使用者自己下載再上傳。
- 切開後裡面是空的。`tripo_complete_model` 會補上看不到的那一面，但那是它猜的，要用先問使用者。
- **用圖片生成整台**要另外問過使用者才做：前、後、左、右四張，背景乾淨、比例一致；`family=hd`、最新版、`geometry_quality=detailed`、`texture=false`、`generate_parts=true`、`segmentation_granularity=detailed`。不要貼圖：它會把光影和假文字畫進去。生成的外形是推測的，第 1 步的比例檢查更不能省。


## 用 Tripo 重畫網格（`tripo_remesh_model`）：不要用在整台
使用者要求試過一次（2026-12-29，H2 整台 240 萬面送進去，四邊形、上限 5 萬面）：拿回來 14 萬個三角形，**車殼破成碎片**（8 萬條破邊），不能用。它一次最多 5 萬面，機車的零件太多太碎；也只收沒有貼圖、沒有分零件的檔案，拿回來要重新切。單獨一片乾淨的車殼可能可以，沒試過。每送一次都扣使用者的點數。
- 下載網址的主機是 `tripo-data.rg1.data.tripo3d.com`，被擋時用 `update_environment` 請使用者允許（H2 的環境已經允許）。
