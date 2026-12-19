# 猛健樂紀錄（個人用 GLP-1 追蹤 App）

純前端 PWA，放在 GitHub Pages 上就能用，手機可「加入主畫面」當 App 使用。
登入與雲端備份使用 Firebase（Google 登入 + Firestore），免費方案就夠個人使用。

## 功能

- **施打紀錄**：時間、劑量（2.5–15 mg 或自訂）、施打部位、批號、副作用標籤、食慾／精神／心情 1–5 分、備註
- **部位輪替建議**：自動建議最久沒打的部位
- **本週施打卡**：上次／下次施打日、倒數或逾期天數
- **體重與體態**：體重、體脂、肌肉量、內臟脂肪、腰圍、臀圍，自動算 BMI、腰臀比
- **目標進度**：起始／目前／目標體重、進度條、本週變化、距目標日天數
- **趨勢圖**：劑量×體重、體重×體脂（30 天／90 天／全部）
- **估計體內藥量**：依半衰期約 5 天的藥動模型粗估（僅供參考）
- **提醒**：產生每週重複的行事曆檔（.ics），加入手機行事曆即可提醒
- **雲端備份與同步**：Google 登入後自動備份，手機、電腦即時同步；離線也能記錄
- **匯出／匯入 JSON 備份**

## 一、啟用 GitHub Pages

Repo → **Settings → Pages** → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)` → Save。
約一分鐘後網址是 `https://<你的帳號>.github.io/<repo 名稱>/`。

> 沒設定 Firebase 前，App 以「僅本機」模式運作，資料只存在該瀏覽器。

## 二、設定 Firebase（登入 + 雲端備份）

1. 到 <https://console.firebase.google.com> → **新增專案**（Google Analytics 可關閉）。
2. 專案首頁按 **</>（網頁）** 新增 Web App，複製畫面上的 `firebaseConfig`，
   貼到本 repo 的 [`firebase-config.js`](firebase-config.js)。
3. 左側 **Build → Authentication → 開始使用 → Sign-in method → Google → 啟用**。
4. Authentication → **Settings → Authorized domains → Add domain**，加入 `<你的帳號>.github.io`。
5. 左側 **Build → Firestore Database → 建立資料庫**（位置可選 `asia-east1` 台灣），以「正式版模式」建立。
6. Firestore → **規則 (Rules)**，把 [`firestore.rules`](firestore.rules) 的內容貼上並**發布**。
   想限定只有自己的 Gmail 能用，照檔案內註解加上 email 條件。
7. 把修改後的 `firebase-config.js` commit / push，重新整理網頁 → 設定 → **使用 Google 登入**。

`firebaseConfig` 裡的 apiKey 不是密碼，放在公開 repo 是正常做法；資料安全由 Firestore 規則保護（每個帳號只能讀寫自己的資料）。

## 三、裝到手機

- **iPhone**：用 Safari 開網址 → 分享 → **加入主畫面**
- **Android**：用 Chrome 開網址 → 選單 → **安裝應用程式**

## 本機預覽

需要用 http 伺服器開（不能直接雙擊 index.html），例如：

```powershell
python -m http.server 8000
```

然後開 <http://localhost:8000>。

## 資料結構

Firestore：`users/{uid}` 一份文件，`payload` 欄位是整份資料的 JSON。
每筆紀錄有 `id` 與 `updatedAt`，多裝置同時修改時以較新者為準；刪除會留下墓碑記錄以便同步。

---

僅供個人紀錄參考，非醫療器材；劑量與用藥請遵照醫師指示。
