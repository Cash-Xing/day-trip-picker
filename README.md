# 今天去哪玩

> 選一個景點，就幫你排好附近 2～3 站的一日遊，並結合 7 天天氣預報。

- **線上網址**：https://cash-xing.github.io/day-trip-picker/

### 畫面預覽

**首頁（電腦版）**

![電腦版首頁：選擇日期、地區和交通方式，或按「幫我決定」](./images/preview.jpg)

**一日遊面板（電腦版）**

![一日遊面板：依序列出各站的天氣、照片、介紹和車程](./images/preview-trip.jpg)

**首頁（手機版）**

<img src="./images/preview-mobile.jpg" alt="手機版首頁" width="300" />

## 一、專案簡介與動機（WHAT & WHY）

- **目標使用者**：從雙北、基隆出發，喜歡一日輕旅行，但常想不到要去哪裡的人。
- **解決的問題**：
  - 景點太多，很難選。
  - 選好一個景點，也不知道附近還能去哪裡。
  - 出發後才發現下雨，或景點當天沒開。
- **帶來的幫助**：縮小選擇範圍，自動排出順路的一天，避開不適合的天氣和公休日，還能把行程存起來。

## 二、核心功能（MVP）

- [x] **景點列表與篩選**：共 3,205 個景點，可以用關鍵字、地區和類型篩選。每次顯示 12 個，按「載入更多」繼續看。
- [x] **精選輪播**：依出發日期和地區挑出最多 12 個精選景點，可以左右滑動或按箭頭。
- [x] **排一日遊**：選一個景點，推薦附近 1～2 個不同類型的景點，可以更換、刪除或加一站。
  - 依當天的開放時間排順序，每一站都標示建議時段；夜市和夜景固定排在最後一站。
  - 開車時顯示各站之間的車程，並排成較省時的順序；大眾運輸時顯示直線距離。
  - 兩種交通方式都能開啟 Google 地圖路線。
  - 推薦第 2 站 3 公里內的餐廳，得獎、老字號和排隊人氣的店排在前面。
- [x] **天氣推薦**：選擇 7 天內的日期，依降雨機率標示並排序景點。

  | 當日最高降雨機率 | 戶外景點 | 室內景點 |
  | --- | --- | --- |
  | 低於 30% | 推薦 | 可前往 |
  | 30%～59% | 可前往，記得帶傘 | 推薦，適合雨天 |
  | 60% 以上 | 不建議 | 推薦，適合雨天 |

- [x] **開放時間**：依選擇的日期顯示當天的開放時段或公休。公休和需要預約的景點不會主動推薦，也抽不到；自己選到公休的景點時會提醒。
- [x] **幫我決定**：從目前的篩選結果隨機抽出一個景點，播放抽籤動畫後直接排好一天。
- [x] **我的行程**：儲存整天的行程，可以寫備註、標記去過和刪除。資料存在 `localStorage`，重新整理後不會消失。
- [x] **狀態提示**：載入中、查無資料和連線失敗都有提示。天氣、車程或餐廳讀取失敗時，其他功能仍可使用。
- [x] **RWD**：手機、平板和電腦都能操作。

## 三、資料來源與 API 說明

所有資料都用 Axios（`async / await` ＋ `try / catch`）非同步讀取，再渲染到畫面。以下來源都不需要金鑰。

| 資料 | 來源 | 用途 |
| --- | --- | --- |
| 景點 | 自建 JSON `./data/spots.json`，整理自交通部觀光署[「景點－觀光資訊資料庫」](https://data.gov.tw/dataset/7777) | 列表、篩選、排一日遊、抽籤 |
| 餐廳 | 自建 JSON `./data/restaurants.json`，整理自交通部觀光署[「餐飲－觀光資訊資料庫」](https://data.gov.tw/dataset/7779) | 附近餐廳 |
| 天氣 | 公開 API [Open-Meteo](https://open-meteo.com/)：`https://api.open-meteo.com/v1/forecast` | 天氣推薦 |
| 車程 | 公開 API [OSRM](https://project-osrm.org/)：`https://router.project-osrm.org/table/v1/driving/` | 開車時間與順序 |

### 使用到的資料欄位

- **景點**：名稱（`name`）、地區（`region`）、縣市與鄉鎮（`city`、`town`）、類型（`type`）、是否室內（`indoor`）、是否精選（`featured`）、介紹（`description`）、公告（`notice`）、照片網址（`image`）、經緯度（`lat`、`lon`）、每週各天的開放時段（`open`）、官方的開放時間原文（`hours`）、是否需預約（`booking`）、是否適合傍晚後再去（`night`）
- **餐廳**：店名（`name`）、類型（`type`）、介紹（`intro`）、地址（`address`）、營業時間（`hours`）、熱門標籤（`tags`）、照片網址（`image`）、經緯度（`lat`、`lon`）
- **天氣**：日期（`time`）、最高溫（`temperature_2m_max`）、最高降雨機率（`precipitation_probability_max`）
- **車程**：開車秒數（`durations`）、距離公尺數（`distances`）、離道路多遠（`sources[].distance`）

### 資料範圍與限制

- 景點和餐廳涵蓋臺北、新北、基隆、宜蘭、桃園、新竹、苗栗、臺中、彰化和南投，景點使用 2026-12-24、餐廳使用 2026-12-22 下載的官方資料。
- 官方沒有提供臺北市的餐廳資料，新北市和宜蘭縣也很少，所以另外附上「在 Google 地圖找附近餐廳」的連結。
- 景點類型、室內外和餐廳標籤是依名稱、官方分類與介紹判斷的，少數可能不準。
- 約 20% 的景點（654 個）有可以判斷的開放時段，其中 19 個常去但官方資料沒寫或漏寫的（例如故宮），改用 2026-12-24 從各館官網等來源查到的時間。另外 268 個直接顯示官方原文，其餘會提醒出發前先確認。
- 開放時間只看每週固定的時段，國定假日、寒暑假和臨時公休可能不同，請以官方網站為準。
- 車程不含即時路況，也沒有提供票價。

### 資料授權

- 景點與餐廳資料：交通部觀光署，政府資料開放授權條款第 1 版，經本專案篩選、分類與節錄。照片直接連到官方網站，沒有另外下載。
- 天氣資料：Open-Meteo（CC BY 4.0）。
- 地圖資料：© OpenStreetMap contributors（ODbL）。

## 四、使用技術與工具

- **前端技術**：HTML5、CSS3、JavaScript（ES6+）、Bootstrap 5、Bootstrap Icons、Axios
- **進階技術**：
  - **GSAP**：用在首頁標題「去哪玩」下方的筆刷動畫，以及「幫我決定」按鈕的抽籤動畫。
  - **Swiper**：用在「精選景點」輪播，不自動播放。
  - 系統設定「減少動態效果」時不播放動畫。GSAP 或 Swiper 載入失敗時，其他功能仍可使用。
- **資料整理**：Node.js，只用來把官方資料整理成 JSON，網站本身不需要。
- **開發與除錯工具**：VS Code（Live Server）、Claude Code、Chrome DevTools（F12）
- **版本控制與部署**：Git、GitHub、GitHub Pages

## 五、專案目錄結構

```text
day-trip-picker/
├── index.html                 # 主頁面
├── css/
│   └── style.css              # 自訂樣式
├── js/                        # 依下列順序載入
│   ├── hours.js               # 開放時間：當天有沒有開、適合哪個時段
│   ├── weather.js             # 天氣：日期範圍、推薦規則與排序
│   ├── api.js                 # 資料：Axios 請求與 localStorage 存檔
│   ├── trip.js                # 計算：距離、附近景點與餐廳、一日遊順序
│   ├── ui.js                  # 畫面：渲染卡片、行程與狀態提示
│   ├── carousel.js            # 輪播：Swiper 精選景點
│   ├── animation.js           # 動畫：GSAP 標題筆刷與抽籤
│   └── main.js                # 入口：開頁流程與按鈕事件
├── data/
│   ├── spots.json             # 景點資料
│   └── restaurants.json       # 餐廳資料
├── images/                    # 主視覺、分頁圖示與 README 截圖
├── tools/                     # 整理官方資料的程式，網站不會載入
│   ├── build-spots.js
│   ├── parse-hours.js         # 把官方的開放時間文字整理成每天的時段
│   └── build-restaurants.js
└── README.md                  # 專案說明文件
```

## 六、本機啟動方式

1. 下載或 Clone 本專案：`git clone https://github.com/Cash-Xing/day-trip-picker.git`
2. 使用 VS Code 開啟專案資料夾
3. 右鍵點選 `index.html` ➔ 選擇 **Open with Live Server** 即可瀏覽

> 直接點兩下開啟 `index.html` 會讀不到資料，因為瀏覽器不允許 `file://` 網頁用 Axios 讀取 JSON，所以要用 Live Server。

不需要安裝套件，也不需要設定金鑰。

**更新景點與餐廳資料（選用）**：先安裝 Node.js，從上方的官方頁面下載 JSON 檔，再執行：

```bash
node tools/build-spots.js <AttractionList.json 的路徑>
node tools/build-restaurants.js <RestaurantList.json 的路徑>
```

景點的 `AttractionServiceTimeList.json`（開放時間）要和 `AttractionList.json` 放在同一個資料夾，兩個檔案都在下載的壓縮檔裡。

## 七、回答以下問題

### 1. 什麼是 CORS（跨來源資源共用）？遇到時該如何處理？

（撰寫中）

### 2. 什麼是同步與非同步？在 Axios 串接資料時有什麼差別？

（撰寫中）

### 3. 為什麼 API Key／Bearer Token 不能寫在前端程式碼或上傳到 GitHub？

（撰寫中）

### 4. 什麼是職責分離？為什麼要把 JS 拆成多個檔案？

（撰寫中）

### 5. 資料、資料處理與資訊之間有什麼關係？請以你的作品為例說明。

（撰寫中）

### 6. 在這次與 AI 協作的過程中，你把哪些事交給 AI？哪些決定與檢查是由你自己完成的？

（撰寫中）
