# 智慧財產清冊

使用 Next.js App Router、Tailwind CSS、Supabase PostgreSQL 與 Gemini Developer API 的獨立繁中網站。設備和異動紀錄儲存在 Supabase，四個功能在同一個頁面切換。

## 部署到 Vercel

1. 建立 Supabase 專案。在 **SQL Editor → New query** 貼上 [schema.sql](supabase/schema.sql) 的完整內容並執行。腳本建立兩張表、RLS、交易函式與 Realtime publication。
2. 在 Supabase 專案的 **Connect** 或 API 設定頁取得 Project URL 與 Publishable key。既有專案也可使用 legacy anon key。
3. 在 Google AI Studio 建立 Gemini API Key。Google Search 查價需要模型和專案具備 Grounding 權限，並依 Google 目前的定價使用已啟用帳單的專案。
4. 將專案目錄上傳至自己的 Git 儲存庫，從 Vercel 匯入。Framework Preset 選 **Next.js**。若把它放進既有儲存庫的子目錄，將該子目錄設為 Root Directory。Node.js 版本可選 22.x 或 24.x。
5. 在 Vercel 專案的 **Settings → Environment Variables** 設定下表中的欄位，然後部署。調整環境變數之後，重新部署以套用變更。

| 環境變數 | 用途 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 專案 URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable 或 legacy anon key |
| `GEMINI_API_KEY` | 伺服器端 Gemini 金鑰 |
| `GEMINI_MODEL` | 可省略，程式預設為 `gemini-2.5-flash`，正式部署建議指定 `gemini-3.5-flash-lite` |

Google 自 2026 年 12 月 1 日起將 `gemini-2.5-flash` 的請求自動轉送到 `gemini-3.5-flash-lite`。建議在 Vercel Production 環境將 `GEMINI_MODEL` 設為 `gemini-3.5-flash-lite` 後重新部署。此模型的 Google Search Grounding 需要已啟用帳單的 Gemini 專案。參考 [Gemini 更新紀錄](https://aistudio.google.com/docs/changelog#12-01-2026)及 [Gemini 定價](https://aistudio.google.com/docs/pricing)。

## 本機啟動

使用 Node.js 22 以上與 pnpm 10。在解壓縮後的專案目錄執行下列指令，複製環境範本後填入自己的設定。

```sh
cp .env.local.example .env.local
pnpm install --frozen-lockfile
pnpm dev
```

開啟 `http://localhost:3000`。未設定 Supabase 時會顯示標示清楚的示範畫面，可試用搜尋、建檔、異動、匯出，重新載入即重設。智慧查詢需連接實際 Supabase。啟用正式設定後，網站以 Supabase 資料為準。

```sh
pnpm typecheck
pnpm build
pnpm start
```

## 完整檔案目錄

```text
asset-register/
├── .env.local.example
├── .gitignore
├── README.md
├── next-env.d.ts
├── next.config.ts
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── postcss.config.mjs
├── tsconfig.json
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── page.tsx
│   └── api/
│       ├── analyze-image/route.ts
│       └── chat/route.ts
├── components/
│   ├── asset-chat.tsx
│   ├── asset-workspace.tsx
│   ├── capture.tsx
│   ├── inventory.tsx
│   └── movements.tsx
├── lib/
│   ├── assets.ts
│   ├── browser.ts
│   ├── demo.ts
│   ├── export-assets.ts
│   ├── gemini.ts
│   └── supabase.ts
└── supabase/
    └── schema.sql
```

## 操作與資料流

- **財產清冊總覽**顯示四項即時統計，可跨欄位搜尋、篩選狀態、展開設備規格及建檔時間。CSV 與 Excel 分別輸出 `.csv` 和 `.xlsx`，範圍涵蓋目前篩選所符合的全部資料。未估價設備不計入總價值。
- **AI 拍照建檔**可開啟手機後相機、選擇圖片或拖曳上傳。瀏覽器將照片長邊縮至 800 px 內並轉為 JPEG。辨識結果會填入可編輯的表單，側邊顯示來源。若缺乏同款臺灣價格依據，估價留空。確認建檔後會建立設備和一筆「新增」紀錄。原始照片不會存入 Supabase。
- **AI 智慧查詢**每次在伺服器讀取 Supabase 設備與統計，支援最多八則近期對話內容作為追問脈絡。超過 750 KB 的清冊脈絡會明確提示改用總覽搜尋。
- **領用與異動登記**可查看最新 50 筆紀錄。領用改為「使用中」，並將操作人設為保管人。歸還改為「閒置」並清空保管人。報修改為「維修中」並保留保管人。狀態和紀錄共用一筆資料庫交易。
- 本頁成功寫入後立即重讀資料。其他已開啟的頁面透過 Supabase Realtime 更新，並於視窗重新取得焦點及每 30 秒補查。使用同一請求 ID 重試可避免重複新增。

## API

| 路由 | POST 請求 | 成功回應 |
| --- | --- | --- |
| `/api/analyze-image` | `{ imageBase64, mimeType?: "image/jpeg" \| "image/png" }` | `{ name, model, specs, price, sources, searchSuggestions }` |
| `/api/chat` | `{ question, history?: [{ role, text }] }` | `{ answer }` |

照片 API 先以 `tools: [{ googleSearch: {} }]` 查證，接著以 JSON Schema 整理成固定欄位，並在伺服器驗證。Chat API 從 Supabase 取得設備資料與統計，瀏覽器只送問題及對話脈絡。兩支 API 的 Gemini 金鑰均留在伺服器。照片辨識若遇到 Gemini 錯誤，畫面會顯示失敗階段、Gemini 的原始 HTTP 狀態與可用的錯誤代碼，並遮蔽回應中可能出現的金鑰。手機若無法讀取 HEIC 或 HEIF，頁面會提示先轉成 JPG 或 PNG。

## 內部測試權限

SQL 依需求啟用 RLS，允許匿名與已登入角色讀取、新增和修改這兩張表。這代表知道 Supabase 連線資訊的訪客可以直接使用資料 API 檢視或修改測試資料，操作人欄位也是自行填寫。兩支 AI 路由在此版本可匿名呼叫，並會使用部署者的 Gemini 配額。請使用測試資料，正式使用前應改為公司登入、依成員身分設定 RLS，以及替 API 加上授權和用量限制。上傳照片及查詢所需的清冊欄位會送往 Gemini。
