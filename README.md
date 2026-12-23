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
| `docs/index.html`、`docs/demo/` | 不用登入的 demo 網站，資料只存在使用者的瀏覽器 |
| `site/build.py` | 由 `app/index.html` 產生 demo 網站，改完畫面要執行一次 |
| `site/test-demo.js` | demo 網站的測試 |
| `docs/architecture.html` | 初期架構討論稿，部分內容已調整 |

## Demo 網站
已用 GitHub Pages 上線（Branch `main`、資料夾 `/(root)`），根目錄的 `index.html` 會自動轉到 `docs/`：
- 老闆畫面：https://aimaster888.github.io/xinfuxing-dispatch/
- 領班畫面：https://aimaster888.github.io/xinfuxing-dispatch/?lead=cjj

demo 的資料不會在不同手機之間同步，領班連結也不是安全管控，正式版會由伺服器檢查權限。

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

## 目前還沒做
- **沒有登入和權限，不要直接放到公開網路上**
- 還沒接 Supabase 和 LINE

金鑰、密碼、真實照片和人員資料都不要放進這個儲存庫。
