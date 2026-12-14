# 旺福接魚 🦭

拖動灰色胖海豹「旺福」，接住從天上掉下來的魚！這是一個 PWA（漸進式網頁應用程式）：不用上架 App 商店，把網頁加到手機主畫面或安裝到電腦桌面，就能像 App 一樣全螢幕遊玩，安裝後還可以**離線玩**。

## 怎麼玩

- 🐟 普通魚 **+10 分**，✨ 金魚 **+30 分**
- 🔥 連續接魚會累積**連擊加倍**（最高 x4）；漏接一條魚，連擊就中斷
- 🪼 粉紅水母不要碰，會扣 **一顆愛心**（共 3 顆）
- ⏱ 一局 **45 秒**，越到後面魚掉得越快、越密
- 最高分、玩過幾局、累計接了幾條魚會存在裝置的瀏覽器裡（localStorage），下次打開還在

### 操作方式

| 裝置 | 移動旺福 | 其他 |
| --- | --- | --- |
| 手機 / 平板 | 手指拖動 | 右上角按鈕可暫停、開關音效 |
| 電腦 | 滑鼠拖動，或鍵盤 ← → / A、D 鍵 | 空白鍵：開始 / 暫停 / 繼續；P 或 Esc：暫停 |

## 安裝到手機主畫面

先用手機瀏覽器打開遊戲網址（例如部署在 GitHub Pages 的連結），然後：

### Android（Chrome）

1. 用 Chrome 打開遊戲網址
2. 如果畫面出現「安裝到手機主畫面」按鈕，直接點它；或點右上角「⋮」選單 →「安裝應用程式」（或「加到主畫面」）
3. 確認安裝後，主畫面會出現「旺福接魚」圖示，點開就是全螢幕遊戲

### iPhone / iPad（Safari）

1. 用 Safari 打開遊戲網址（iOS 必須用 Safari，其他瀏覽器沒有這個功能）
2. 點下方工具列的「分享」按鈕（方框加箭頭）
3. 往下滑，點「加入主畫面」
4. 點右上角「新增」，主畫面就會出現「旺福接魚」圖示

> 安裝完成後第一次開啟會把遊戲檔案存到裝置裡，之後沒有網路也能玩。

## 安裝到電腦桌面（Chrome / Edge）

1. 用 Chrome 或 Edge 打開遊戲網址
2. 點網址列右邊的**安裝圖示**（螢幕加向下箭頭的圖案）；如果遊戲開始畫面有出現「安裝到手機主畫面」按鈕，點它也可以
3. 跳出確認視窗後點「安裝」
4. 之後可以從桌面、開始選單或應用程式列表直接開啟，會以獨立視窗全螢幕（無網址列）執行，離線也能玩

桌機版面會自動置中成直式遊戲區，不會被寬螢幕拉寬變形。

## 部署（GitHub Pages）

這個專案是純靜態網站，不需要建置步驟。Repository 是
[blackma55/wang-fu-game](https://github.com/blackma55/wang-fu-game)，
遊戲網址是 **https://blackma55.github.io/wang-fu-game/** 。

有一個小地方要注意：PWA 需要的 PNG 圖示（`icons/` 裡的三個檔案）是
二進位檔案，沒辦法跟其他文字檔案一起直接推送。所以專案附了一個
GitHub Actions workflow（`.github/workflows/generate-icons.yml`）：

1. 第一次把專案檔案推上 `main` 分支後，workflow 會自動執行，
   用 `tools/generate_icons.py` 畫出旺福圖示，產生
   `icons/icon-192.png`、`icons/icon-512.png` 和
   `icons/icon-maskable-512.png`，並自動 commit 回 repository
   （圖示沒變時不會產生多餘的 commit，也不會無限循環觸發）。
2. 等 workflow 跑完（在 repository 的 **Actions** 分頁可以看到），
   到 **Settings → Pages** 開啟 GitHub Pages：
   Source 選 **Deploy from a branch**，Branch 選 `main`、
   資料夾選 `/ (root)`，按存檔。
3. 等一兩分鐘後，打開 https://blackma55.github.io/wang-fu-game/
   就能玩了。把這個網址傳到手機或電腦，照上面的步驟安裝即可。

> PWA 的離線與安裝功能需要 HTTPS（GitHub Pages 本身就是 HTTPS）或本機 `localhost` 才會啟用；直接用 `file://` 開啟檔案可以玩，但不能安裝、也不能離線快取。

## 本機開發

不需要安裝任何套件，用 Python 起一個本機伺服器即可：

```bash
cd wang-fu-game
python3 -m http.server 8000
# 瀏覽器打開 http://localhost:8000
```

改完 `game.js` / `style.css` / `index.html` 後，如果發現瀏覽器還在用舊版，把 `sw.js` 裡的 `CACHE_NAME` 版本號往上加（例如 `wangfu-fish-game-v2`），重新部署後使用者就會拿到新版。

想在本機重新產生圖示（需要 Pillow：`pip install Pillow`）：

```bash
python3 tools/generate_icons.py
```

## 檔案結構

```
wang-fu-game/
├── index.html              # 遊戲頁面（HUD、開始/暫停/結束畫面）
├── style.css               # 版面樣式（手機優先，桌機置中）
├── game.js                 # 遊戲邏輯（Canvas 繪製海豹、魚、水母，無外部素材）
├── manifest.webmanifest    # PWA 資訊（名稱、圖示、顯示模式）
├── sw.js                   # Service Worker（離線快取）
├── tools/
│   └── generate_icons.py   # 用 Pillow 畫旺福圖示，產生下面三個 PNG
├── .github/workflows/
│   └── generate-icons.yml  # 推送後自動產生圖示並 commit 回來
├── icons/                  # 由上面的 workflow 自動產生，不用手動推送
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon-maskable-512.png
└── README.md
```

## 小提醒

- 分數記錄存在**每台裝置自己的瀏覽器**裡，換裝置或清除瀏覽器資料就會重置，不會同步。
- 音效是即時合成的，不需要音檔；右上角喇叭按鈕可以開關，設定也會被記住。
