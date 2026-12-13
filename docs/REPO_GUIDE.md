# Repo 整理指南：現行版與舊版的關係

這份文件說明 repo 裡為什麼同時存在「現行單檔版」與「舊版 v2.6.3 多檔架構」，各自的用途、保留原因、資料來源與更新方式，以及日後若要退役舊檔必須先確認的事項。給維護者看；使用者說明在根目錄 `README.md`。

## 一句話結論

- **現行網站 = `index.html`（與內容相同的 `courses.html`）單檔**，不載入 repo 內任何其他檔案。
- **`src/`、`styles*.css`、`data/`、`scripts/` 的舊檔是研究與對照資產，不是現行網站的相依套件**；保留它們是為了保存官方規則出處與核實狀態，不是因為網站需要。
- 兩者最容易出錯的地方是「改了一邊忘了另一邊」：改現行版要同步兩份入口；改舊版資料不會自動反映到現行單檔。

## 現行版（單檔）

| 項目 | 說明 |
|---|---|
| 入口 | `index.html`；`courses.html` 為 byte-for-byte 相同的副本（舊連結相容） |
| 規模 | 約 340 KB 單檔，HTML／CSS／JS／資料全內嵌 |
| 資料 | 檔案內 `var DATA = { courses, groups, progs, eemods, colleges }`：課程 1,740 門（課名去重、一門只出現一次）、groups 174（領域模組 93、學分學程 39、跨域專長 37、院學士 5）、五大學程 progs 5、電機模組 eemods 5；連同畢業基本條件與校學士，配對路徑共 186 條 |
| 行為 | 開頁全部空白、不預勾；勾課即時配對目前路徑、未來試算、有用／沒用標示；不儲存（無 localStorage）、不連校網帳號 |
| 外部引用 | 只有官方網站的超連結；無外部 JS／CSS／字型，離線存檔也能開 |

### 現行版的已知不一致（待下次改版順手修）

1. `manifest.webmanifest` 與 `assets/favicon.svg` 存在，但 `index.html`／`courses.html` 目前**沒有** `<link rel="manifest">`，favicon 用的是 `data:,` 空圖示。manifest 內容已對齊現行名稱與配色，但要真正生效，需在兩份入口的 `<head>` 同步加上 manifest 與 favicon 連結（小修，但必須兩檔一起改並跑驗證）。
2. 頁面 footer 有「你是 115 學年度入學」這類個人化敘述；公開網站建議改為通用敘述（例如「115 學年度入學者請注意……」），避免讀者誤以為是針對自己的判定。
3. repo 內**沒有產生單檔 `DATA` 的產生器**。目前單檔是資料的唯一來源，手改風險高；建議日後把產生器（由 `data/` 或官方清單產生 `DATA` 的腳本）納入 repo，並在 README 註明重建指令。

## 舊版（v2.6.3 多檔架構）

舊版入口同樣曾是 `index.html`／`courses.html`，由下列檔案組成，現已不被現行入口引用：

| 路徑 | 用途 | 保留原因 |
|---|---|---|
| `src/app.js`、`src/rules.js`、`src/data.js` | 四步驟互動判定、規則引擎 | 判定邏輯對照 |
| `src/course-map.js`、`src/course-catalog.js`、`src/catalog-data.js` | 課程×方案雙向工作台、目錄載入與正規化 | 課程分類與去重邏輯對照 |
| `src/graduation-audit.js` | 畢業條件總覽、雙狀態燈號 | 條件建模對照 |
| `src/ge-self-learning.js` | 通識自主學習點數紀錄 | 點數規則已逐條核實，含官方來源 |
| `src/course-import.js` | 官方課程查詢 Excel／CSV 匯入 | 日後若要重建全校開課資料可重用 |
| `styles.css`、`styles-catalog.css`、`styles-course-map.css`、`styles-header.css` | 舊版樣式 | 與舊版程式成套保留 |
| `data/school-wide-rules.md` | 校級共同規則整理（附官方來源與核實日期） | **規則出處的權威紀錄** |
| `data/departments/*.json` | 電機 114、資工 115 畢業條件結構化資料 | 系所條件對照 |
| `data/course-map/ee-undergraduate-114.json` | 電機課程地圖資料（必修 55、通識 28、五大學程核心等） | 現行單檔電機部分的整理依據之一 |
| `data/course-catalog/*.json` | 領域模組、跨域專長、學分學程、1151 電機開課 | 現行單檔外系課程的整理依據之一；含 `pending-verification` 標記 |
| `data/academic-units-115.json`、`data/academic-pathways-115.json` | 全校教學單位目錄、學位路徑資料 | 全校擴充的基礎 |
| `scripts/validate-*.js`、`scripts/test-*.js`（舊版部分） | 舊版資料與邏輯的驗證／測試 | 讓舊資料改動仍可被 CI 把關 |

舊版與現行版的資料**不是自動同步的**：`data/` 裡的 JSON 不會被現行頁面 fetch，改了 JSON 不會改變網站；反過來，改了單檔 `DATA` 也不會回寫 JSON。更新課程資料時要明確決定改哪一邊，並在 PR 說明另一邊是否需要跟進。

## 資料來源與核實原則

- 所有規則與課程清單整理自中興大學官方公開來源：電機系畢業條件明細表、教務處領域模組／跨域專長／學分學程專區、官方課程查詢系統、院學士與校學士官方網站。現行頁面 footer 與 `data/README.md`、`data/course-catalog/README.md` 有完整出處與欄位規格。
- 未逐筆核實的項目一律標示 `pending-verification`／「待人工確認」，不得自動認列畢業學分；開課事實（verified-offering）與畢業採計是兩件事。
- 學制、系所、入學年度不同，規定不可跨版本自動套用（例如電機 114 版明細表不可直接當 115 入學的正式規定）。
- 本 repo 不保存個人敏感資料；現行版勾選不儲存，舊版個人紀錄只存使用者瀏覽器 localStorage。

## Workflows 現況

### `deploy-pages.yml`（部署）

push 到 `main` 時把 **repo 根目錄全部**上傳為 Pages artifact。好處是簡單、舊資料檔也可透過 Pages 網址取得；代價是舊版程式與資料一併公開發布（本來就是公開 repo，無額外外洩問題），且 artifact 較大。目前**刻意維持不變**：在舊檔退役決策前，不縮小部署範圍，避免弄斷可能存在的 `data/...` 深連結。若日後要只發布現行版，需先確認無外部連結依賴舊路徑，再改為 staging 目錄只放 `index.html`、`courses.html`、`manifest.webmanifest`、`assets/`、`.nojekyll`。

### `validate.yml`（CI）

舊版 CI 只檢查舊檔（部分 `src/*.js` 語法、舊版測試、一個 JSON），**完全沒檢查現行單檔**，會給人「CI 綠燈＝網站沒壞」的錯誤信心；且語法檢查漏了 `src/catalog-data.js`、`src/data.js`、`src/graduation-audit.js`，也沒跑 `test-catalog-data.js` 與 `validate-ee-offerings-1151.js`。現已改為三段：

1. **現行單檔**：`node scripts/validate-current-site.js`（兩入口一致、關鍵文案、內嵌 JS 語法、`DATA` 筆數與課名去重、manifest 可解析、無本機外部引用）。
2. **舊版**：全部 `src/*.js` 與 `scripts/*.js` 語法檢查＋五支舊版驗證／測試，步驟名稱標明 legacy，失敗時能分辨是舊資料問題還是現行網站問題。
3. **JSON 格式**：`data/` 下全部 JSON 與 `manifest.webmanifest` 可解析。

舊版測試檢查的是舊資料與舊邏輯本身（它們不讀 `index.html`／`courses.html`），所以入口換成單檔後它們仍可執行；但它們通過**不代表**現行網站正確，反之亦然。

## 舊檔退役檢查清單（未來若要刪除或封存）

刪除 `src/`、`styles*.css`、`data/`、`scripts/` 舊檔前，逐項確認：

- [ ] 現行單檔 `DATA` 的產生方式已納入 repo（產生器＋重建指令），不再依賴舊 JSON 人工對照。
- [ ] `data/school-wide-rules.md` 等規則出處已另行保存或併入文件，且官方來源連結不遺失。
- [ ] 無外部連結／書籤依賴 Pages 上的舊路徑（`data/...`、`src/...`）。
- [ ] CI 已移除或改寫對應的 legacy 步驟，`validate-current-site.js` 仍通過。
- [ ] README 與本文件已更新，不再引用已刪除路徑。
- [ ] 以獨立 PR 進行，PR 說明刪除清單與理由；不要與功能改版混在同一個 PR。

在以上完成前，舊檔一律保留、不刪除、不改名。
