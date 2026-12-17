# 電子圖小教室｜頭 20 種元素互動網頁與 3 分鐘挑戰

專為初中化學科設計的互動式教學網頁（全繁體中文，含化學符號），採用柔和活潑馬卡龍配色，適合電腦滑鼠及課室 iPad 觸控操作。

## 檔案結構

```text
electron-diagram-game/
├── index.html             # 主頁面（電子圖小教室、3 分鐘限時挑戰、排行榜）
├── css/
│   ├── style.css          # 整體柔和活潑配色與響應式排版
│   └── animations.css     # 放電子彈跳、答錯抖動、計時脈動、彩帶動畫
├── js/
│   ├── elements.js        # 頭 20 種元素資料庫（H–Ca、排佈、生活小知識）
│   ├── audio.js           # 瀏覽器 Web Audio API 輕快音效（含靜音掣）
│   ├── diagram.js         # SVG 電子圖核心（先上右下左單放、滿 4 粒兩兩成對）
│   ├── api.js             # 串接 Google Sheet（未設定時自動啟用示範模式）
│   ├── game.js            # 固定 3 分鐘挑戰、洗牌出題、連擊計分與錯題紀錄
│   └── app.js             # 主程式控制（分頁、教學動畫、排行榜切換）
├── apps-script/
│   └── Code.gs            # 貼入 Google Sheet 的後端 Apps Script 程式
└── README.md              # 本說明檔
```

---

## 第一步：喺 VS Code 即時預覽網頁

1. 解壓後用 **VS Code** 打開 `electron-diagram-game` 資料夾。
2. 如未安裝，請喺 Extensions 搜尋並安裝 **Live Server**（作者：Ritwick Dey）。
3. 喺 `index.html` 上按右鍵 → **Open with Live Server**。
4. 網頁會自動喺瀏覽器開啟（預設已載入**示範預覽模式**，可以直接試玩同睇排行榜效果）。

> **電腦鍵盤快捷鍵（方便老師投影測試）：**
> 進行限時挑戰時，按 `1` `2` `3` `4` 可喺第 1–4 層加電子；`Shift + 1..4` 減電子；`Enter` 提交或跳去下一題；`C` 清空。

---

## 第二步：串接 Google Sheet 紀錄成績與排行榜

1. 開啟一個全新的 **Google Sheet**（例如命名為：`中三化學電子圖成績`）。
2. 點擊上方選單 **「擴充功能」→「Apps Script」**。
3. 刪除編輯器內預設嘅 `myFunction()`，將本專案 **`apps-script/Code.gs`** 嘅全部內容複製貼上，按 Ctrl/Cmd + S 儲存。
4. （建議做一次）喺上方函式下拉選單揀 **`setupSheets`**，按 **「執行」** 並完成授權，就會自動建立好 **`Records`**（保存所有作答）同 **`Leaderboard`**（自動整理全級頭 10＋分班頭 10）兩張工作表。
5. 按右上角 **「部署」→「新增部署作業」**：
   - 齒輪選取類型：**「網頁應用程式」**
   - 執行身分：**「我」**
   - 誰可以存取：**「所有人」**（重要！學生唔使登入 Google 都可以交成績）
6. 按「部署」後，複製取得嘅 Web App 網址（格式：`https://script.google.com/macros/s/xxxxxx/exec`）。
7. 打開專案 **`js/api.js`**，將網址貼入 `GAS_URL`：
   ```javascript
   const API_CONFIG = {
     GAS_URL: 'https://script.google.com/macros/s/xxxxxx/exec',
     ...
   };
   ```
8. 儲存並重新整理網頁，右上角狀態標籤就會由「示範預覽模式」變成 **「已連接 Google Sheet」**！

> **小提示：** 若之後想改成「同一位學生每次作答都上排行榜」（預設係每人只取最高分上榜，但 `Records` 一樣會紀錄全部作答），只需喺 `Code.gs` 頂部將 `BEST_PER_STUDENT: true` 改成 `false`，再重新部署新版本即可。

---

## 第三步：派發俾全班學生玩（免費上線）

推薦將整個 `electron-diagram-game` 資料夾上載至 **GitHub Pages**（或學校內聯網空間）：
1. 建立一個公開嘅 GitHub Repository，上載所有檔案。
2. 喺 Repository 的 **Settings → Pages → Build and deployment**，Branch 選 `main`、資料夾選 `/ (root)`，按 **Save**。
3. 等約 1 分鐘就會得到一條網址，產生 QR Code 投影喺課室白板，學生用 iPad 或電腦掃一掃即玩！

---

## 教學規則備註

- 頭 20 種元素（氫 H 至 鈣 Ca）電子層上限：**2, 8, 8, 2**
- **交叉「×」排列方式**：
  - 第 1、4 層（最多 2 粒）：先放正上方（12 點），第 2 粒放正下方（6 點）。
  - 第 2、3 層（最多 8 粒）：先「**上 → 右 → 下 → 左**」單放，滿 4 粒後逐個方位**兩兩成對**。
- **學生欄位與排行榜**：開始前透過下拉選單揀班別（`3A`–`3D`）同學號（`1`–`40`），排行榜提供**全級頭 10**及 **3A、3B、3C、3D 分班頭 10**。
