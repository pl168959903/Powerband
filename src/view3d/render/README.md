# 共用的光影

場景和車只說自己長什麼樣，光影都在這裡算。**這個資料夾不認識任何一個場景、任何一台車。** 給使用者看的架構圖是私人頁面「Powerband 渲染架構」。

```
places/<場景>.js                          車（veh.js）
  形狀：kit/shapes、placing                 形狀、車漆
  燈的數字：lamps、sun、fog                     │
  表面：mat(看起來怎樣)                         │
        └────────────┬────────────────────────┘
render/index.js      ▼  唯一的入口：lighting(R)，scene.js 只用它
  table.js     燈光表：現在有哪些燈，寫成數字（U.*）。換時間、天氣只改這裡，不重編著色器
  lights/      燈怎麼照：sun、sky、rows（成排的路燈和頂燈）、beams（車燈）、sparks（火光）
  shadows/     什麼擋住光：world（場景投到車和路上、遮住天空）、vehicle（車擋太陽和燈）、ground（車在路面的影子）
  matter/      表面是什麼做的：Matter（場景）、Skin（車）、KINDS（種類）、relief（凹凸）、wet（積水）
  cabin.js     車內的光：量三面窗外多亮，照比例進到車裡
  air.js       霧，和雨滴的亮度
                     ▼
three.js：物理材質、光線公式、著色器        meshoptimizer：把車簡化成投影子用的外形
```

## 誰做什麼
- **three.js 做的**：反光和透光的公式（`MeshPhysicalNodeMaterial`、`MeshSSSNodeMaterial`）、燈光清單（`lights([...])`）、著色器、WebGPU 和 WebGL 2。
- **自己寫的**，因為現成的不適合手機：
  - 成排的燈：隧道有上百盞，內建的燈每個點要算每一盞。`rows.js` 只算最近的幾盞，倒影一次算完整排。
  - 車內光：真的一次次反彈太重，改成量窗外。
  - 影子圖由我們決定什麼時候重畫（車停著不畫）。three.js 的 `ShadowNode` 每張都畫，而且會在畫到一半時觸發另一次繪圖。

## 加東西
| 想加 | 做法 |
|---|---|
| 一種燈 | 在 `lights/` 新增一個檔：`export const x = lamp('名稱', s => { … })`，用 `s.direct`、`s.diffuse`、`s.mirrors`、`s.ambient`（說明在 `lamp.js`）。再到 `lights/index.js` 加進 `ON_PLACE`（場景）、`ON_VEHICLE`（車） |
| three.js 內建的燈 | `new T.PointLight()`、`T.SpotLight()` 直接加進同一張清單，路、牆、車都會被照到（2026-12-31 試過）。它們沒有影子，影子要另外接 |
| 一種材質 | 在 `matter/kinds.js` 的 `KINDS` 加一行 |
| 一個場景 | `src/README.md` 的「加一個場景」 |
| 影子 | 材質寫 `casts: 1`，它就會投影子、遮住天空。樹這種薄板另外寫 `apart`，不然會被自己的影子蓋住 |

## 場景的表面怎麼寫
```js
mat(({ P, N, V, wx, k, uv, front }) => ({ color, gloss, … }), { kind: 'steel', casts: 1, … })
```
回傳的欄位（`matter.js`）：`color`、`gloss`（0 霧面到 1 濕石頭）、`metal`、`normal`、`open`（環境光有多少進得來）、`seen`（燈光有多少照得到）、`through`（透過來的顏色）、`glow`（自己發的光）、`film`（積水，`pool()` 給的）。**不要在這裡算光**，連「被太陽照到所以亮一點」也不要。

## 容易出錯的地方
- 著色器裡，第一次在 `If` 裡面算出來的東西，到了外面就不見。`lamp.js` 的 `surface()` 因此先在最外層取用法線、位置，和兩個加總（漏了加總時，燈的漫射光會全部消失）。
- 車內的 `ao`（烤進模型的陰影）幾乎是 0，因為從車裡看不到天空。所以車內只看影子圖和 `cabin.js`，不乘 `ao`。
- **著色器越長，開場越久**（一台車有二十幾種，每次打開都要重做）。同樣的事做好幾次就用 `Loop`，不要用 JavaScript 的迴圈攤開（2026-12-31：影子的四點取樣改成 `Loop` 後，第一張畫面的準備從 11.8 秒降到 7.4 秒，v1.35.0 是 4.1 秒；開場全部備好 52.9 秒，v1.35.0 是 55.1 秒，都是用處理器畫的）。改了燈或影子以後要和上一版比。
- 影子圖要在主畫面之前畫好（`shine.before`）。畫了別的東西之後（預覽圖、反射圖）要呼叫 `shine.forget()`。
- 車內多亮由 `cabin.js` 的 `SHARE`、`DAZZLE`、`LEAST` 決定，是「成品畫面」的亮度，和曝光無關。
- 新用到 three.js 的名稱要重做 `three.js`（`src/README.md` 的「3D 畫面怎麼畫」）。

## 還沒搬過來的
車庫、高架、跨海大橋、賽車場還用 `view3d/surface.js` 的舊光線（`lit`、`ground`、舊的 `mat`），所以它們的東西不會投影子到車上。新場景的檔案寫 `shared: true`；全部搬完後刪掉 `surface.js` 和這個欄位。
