# 工地派工系統

老闆把工作派給領班，領班回報到場工人數並上傳施工前、完工後照片，老闆在今日儀表板用紅黃綠燈看哪個工地有問題。

## 功能
- 今日儀表板：有問題、等回報、正常三區，領班逾時沒回報就亮紅燈
- 派工：表單或文字（語音）輸入，照片可畫圈、寫字標註
- 領班回報：一次只問一件事的大按鈕畫面，回覆派工、人數、施工前照片、完工後照片、未完成原因
- 老闆提問、領班回覆，可直接打電話
- 工地介紹：營造廠、工期、成員、簡介
- 搜尋派工紀錄、複製上一次派工日

## 檔案
| 路徑 | 內容 |
|---|---|
| `app/index.html` | 系統畫面 |
| `site/server.py` | 本機測試網站（SQLite 加照片資料夾） |
| `site/test.js` | 老闆和領班同時操作的完整測試 |
| `cf/worker.js`、`cf/client.js.txt` | 正式版的伺服器程式和資料連線（Cloudflare） |
| `wrangler.jsonc` | Cloudflare 部署設定 |
| `cf/test.mjs` | 正式版的權限和流程測試 |
| `app/extra.js.txt` | 口述整理和語音輸入，demo 和正式版共用 |
| `docs/index.html`、`docs/demo/` | 不用登入的 demo 網站，資料只存在使用者的瀏覽器 |
| `site/build.py` | 由 `app/index.html` 產生 demo 網站，改完畫面要執行一次 |
| `site/test-demo.js` | demo 網站的測試 |
| `docs/architecture.html` | 初期架構討論稿，部分內容已調整 |

## Demo 網站
已用 GitHub Pages 上線（Branch `main`、資料夾 `/(root)`），根目錄的 `index.html` 會自動轉到 `docs/`：
- 老闆畫面：https://aimaster888.github.io/xinfuxing-dispatch/
- 領班畫面：https://aimaster888.github.io/xinfuxing-dispatch/?lead=cjj

demo 的資料不會在不同手機之間同步，領班連結也不是安全管控，正式版會由伺服器檢查權限。

## 正式版（Cloudflare）
文字資料放 D1，照片放 KV（免費 1 GB，不用綁信用卡），程式跑在 Workers。空間不夠時可改用 R2，做法寫在 `wrangler.jsonc`。

第一次部署：
1. Workers & Pages → Create → 連接 GitHub，選這個儲存庫，專案名稱填 `dispatch`，Deploy command 用 `npx wrangler deploy`
2. D1（`dispatch`）和 KV（`dispatch-photos`）都已建立，資料表在第一次開啟時自動建立。換帳號部署時要把 `wrangler.jsonc` 的兩個編號換成自己的
3. **部署好馬上開啟網址，按「建立老闆連結」**。這個按鈕只能用一次，第一個按的人就是老闆

之後推送到 `main` 就會自動更新。

權限：
- 老闆連結可以派工和看所有資料，領班連結只看得到自己 45 天內的單，也只能回報
- 停用領班或按「換新連結」，舊連結馬上失效
- 老闆連結弄丟：到 Cloudflare 的 D1 主控台執行 `delete from links where who='admin'`，再開首頁重建
- 照片總量到 0.9 GB 會停止上傳，避免超過 KV 免費的 1 GB

## 在自己的電腦試跑
需要 Python 3：

```bash
python3 site/server.py 8080
```

再用瀏覽器開 http://127.0.0.1:8080 。AI 自動填表在本機版不能用。

## 測試
需要 Node.js、Playwright 和 Pillow：

```bash
python3 site/make_photos.py /tmp/photos
```

```bash
node site/test.js /tmp/photos /tmp
```

```bash
npm install
```

```bash
node cf/test.mjs /tmp/photos /tmp
```

## 目前還沒做
- LINE 自動發送和逾時提醒（現在是按「用 LINE 傳」，再自己選領班送出）
- 帳號登入（現在靠專屬連結，拿到連結的人就能用）

金鑰、密碼、真實照片和人員資料都不要放進這個儲存庫。
