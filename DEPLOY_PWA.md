# 🌙「我是有錢人」極速深色 PWA 部署手冊（\$0／月 · 0.2 秒秒開）

這套升級版把原本的 Streamlit 網頁替換成**零外部相依、僅 ~40 KB 的純前端深色 PWA**，同時 **100% 沿用你原本的 Google 試算表與 Android Tasker 自動記帳**！

---

## 📦 檔案清單

| 檔案 | 說明 |
| :--- | :--- |
| `gas_api_v2.gs` | 升級版 Google Apps Script（**完全相容原本 Tasker 自動記帳** ＋ 新增 PWA 完整讀寫 API） |
| `pwa/index.html` | 深色模式極速 PWA 主程式（免編譯、離線秒開、內建計算機、分期、預算、圖表、月曆、設定管理） |
| `pwa/manifest.json` | Android PWA 安裝設定檔（加到主畫面後全螢幕無網址列、深色狀態列） |
| `pwa/sw.js` | Service Worker（本機快取整個 App 外殼，0.1～0.2 秒瞬間開啟） |
| `pwa/icon.svg` | 午夜深色桌面圖示 |

---

## 🚀 三步驟 3 分鐘完成上線

### 步驟 1：更新 Google Apps Script（沿用原本 `/exec` 網址，Tasker 一行都不用改！）
1. 打開你的記帳 Google 試算表 → 上方選單 **「擴充功能」→「Apps Script」**。
2. 全選取代原本程式碼，貼上 **`gas_api_v2.gs`** 全部內容。
3. 修改第 14 行 `SECRET_TOKEN` 為你原本的暗號（與 Tasker `%AUTO_ACCT_TOKEN` 一致）並存檔（`Ctrl+S`）。
4. 點右上角 **「部署」→「管理部署作業」** → 點原本部署右側的編輯 **✏️**：
   - 版本選擇 **「建立新版本」**
   - 確認執行身分：**我**、誰可以存取：**所有人**
   - 點 **「部署」**（原本 `/exec` 網址保持不變，Tasker 繼續正常運作！）。

---

### 步驟 2：免費託管 PWA（選一種最方便的，永久 \$0、永不休眠）

#### 方式 A：Cloudflare Pages（最簡單、直接拖拉資料夾 10 秒上線！）
1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) → 左側 **Workers & Pages** → **Create** → **Pages** → **Direct Upload**。
2. 專案取名（例如 `my-accounting-pwa`），直接把整個 **`pwa/` 資料夾**拖進去上傳 → 點 **Deploy site**。
3. 立刻獲得永久 HTTPS 網址（例如 `https://my-accounting-pwa.pages.dev`）。

#### 方式 B：GitHub Pages（直接放在 `handsomewilliamyang/my-accounting`）
1. 把 `pwa/` 內的 4 個檔案（`index.html`、`manifest.json`、`sw.js`、`icon.svg`）放進 Repo 的 `docs/` 資料夾並 Push 到 `main` 分支。
2. 到 GitHub Repo 的 **Settings → Pages → Source** 選 **Deploy from a branch** → Branch 選 **`main`**、資料夾選 **`/docs`** → Save。
3. 約 1 分鐘後即可開啟：`https://handsomewilliamyang.github.io/my-accounting/`。

---

### 步驟 3：手機安裝成全螢幕 App 並綁定試算表
1. 用手機 **Chrome** 打開你的 PWA 網址。
2. 點右上角 **⚙️ 設定** → 在「Google 試算表雲端連線」貼上：
   - **Apps Script `/exec` 網址**
   - **安全暗號 `SECRET_TOKEN`**
   - 點 **「儲存並立即同步」** → 你的全部歷史帳本、預算、固定支出與自動分類規則會立刻拉回手機本機快取！
3. 點 Chrome 右上角 **`⋮` →「加到主畫面」→「安裝」**，桌面上就會出現深色專屬 App 圖示，以後點開 **0.2 秒秒開、全螢幕像原生 App 一樣滑順**！

---

## 💡 小提醒
- **安全機制**：網址與暗號只存在你手機瀏覽器的本機 `localStorage`，不會寫死在網頁原始碼裡，即使 GitHub Repo 公開也完全安全。
- **離線記帳**：沒訊號或飛航模式時一樣能秒開記帳，紀錄會自動進入右上角 `⏳ 待傳` 佇列，連上網路後自動補傳試算表。
- **相容性**：原本的 Streamlit 網頁與 Android Tasker 自動記帳依然可以同時並存使用，共用同一份 Google 試算表。
