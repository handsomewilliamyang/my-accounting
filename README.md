# 💰 我是有錢人 · 極速深色 PWA 記帳系統

🌐 **正式使用網址**：https://handsomewilliamyang.github.io/my-accounting/

> ⚠️ **重要提醒**：本專案已精簡為正式環境必備檔案，**請勿刪除本 Repository 或 `docs/` 資料夾**，否則上方的記帳網址會無法開啟。

---

## 📂 目前專案檔案清單（全部皆為使用中）

| 檔案／資料夾 | 用途說明 |
| :--- | :--- |
| **`docs/`** | **網站本體（GitHub Pages 託管）**：包含深色極速 PWA 主程式 `index.html`、`manifest.json`、`sw.js`、`icon.svg`、`.nojekyll` |
| **`gas_api_v2.gs`** | Google Apps Script 雲端 API 程式碼備份（不含個人暗號，支援 PWA 讀寫與 Tasker 自動記帳） |
| **`DEPLOY_PWA.md`** | 部署與換機操作手冊 |
| **`README.md`** | 本說明頁 |

---

## 🔄 系統架構備忘
- **資料存放**：你的個人 **Google 試算表**（所有帳本、預算、固定支出、分類規則都在裡面）。
- **手機自動記帳**：Android **Tasker** → Google **Apps Script（`/exec`）** → **Google 試算表**。
- **換手機／換電腦**：在已綁定的網頁點右上角 **⚙️ 設定 → 複製「一鍵換機同步連結」**，傳給自己在新裝置點開一次即可自動同步。
