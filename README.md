# 智慧財產清冊

使用 Next.js App Router、Tailwind CSS、Supabase PostgreSQL 與 Gemini Developer API 的獨立繁中網站。設備和異動紀錄儲存在 Supabase，四個功能在同一個頁面切換。

## 部署到 Vercel

1. 建立 Supabase 專案。在 **SQL Editor → New query** 貼上 [schema.sql](supabase/schema.sql) 的完整內容並執行。腳本建立兩張表、RLS、交易函式與 Realtime publication。接著執行 [品牌與自動配號更新](supabase/migrations/202612020001_brand_and_asset_number.sql)。接著執行 [財產照片更新](supabase/migrations/202612020002_asset_photos.sql)。最後執行 [外觀與型號標籤照片更新](supabase/migrations/202612020003_asset_photo_slots.sql)。再執行 [十張照片更新](supabase/migrations/202612020004_asset_photo_gallery.sql)。已上線的專案只需執行尚未套用的更新。
2. 在 Supabase 專案的 **Connect** 或 API 設定頁取得 Project URL 與 Publishable key。既有專案也可使用 legacy anon key。
3. 在 Google AI Studio 建立 Gemini API Key。使用支援圖片輸入與結構化輸出的 Gemini 模型。照片辨識可使用免費 API 額度。
4. 將專案目錄上傳至自己的 Git 儲存庫，從 Vercel 匯入。Framework Preset 選 **Next.js**。若把它放進既有儲存庫的子目錄，將該子目錄設為 Root Directory。Node.js 版本可選 22.x 或 24.x。
5. 在 Vercel 專案的 **Settings → Environment Variables** 設定下表中的欄位，然後部署。調整環境變數之後，重新部署以套用變更。

| 環境變數 | 用途 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 專案 URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable 或 legacy anon key |
| `NEXT_PUBLIC_SITE_URL` | QR 標籤與員工開通連結採用的網站網址。測試站請填自己的網址，例如 `http://127.0.0.1:3000`。未設定時使用原正式站網址。 |
| `GEMINI_API_KEY` | 伺服器端 Gemini 金鑰 |
| `GEMINI_MODEL` | 可省略，預設為 `gemini-3.5-flash-lite` |
| `SUPABASE_SECRET_KEY` | 伺服器端 Supabase Secret key，用來開通帳號。也可使用既有的 service_role 金鑰。 |
| `EMPLOYEE_INVITE_SECRET` | 簽發員工開通連結的伺服器金鑰，至少 32 字元。 |
| `TAVILY_API_KEY` | 伺服器端 Tavily 金鑰。設定後，照片辨識可查同型號的原廠規格和台灣參考價。 |

免費 API 額度由 Google 依專案與模型提供。參考 [Gemini 定價](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite)。
照片辨識成功取得品牌和型號後，查詢原廠規格和台灣參考價各使用一次 Tavily 基礎搜尋。參考 [Tavily 免費額度](https://docs.tavily.com/documentation/api-credits)。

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
    ├── schema.sql
    └── migrations/
        └── 202612020001_brand_and_asset_number.sql
```

## 操作與資料流

- **財產清冊總覽**顯示四項即時統計，清冊依財產編號遞增排列，可跨欄位搜尋、篩選狀態、展開設備規格及建檔時間。CSV 與 Excel 分別輸出 `.csv` 和 `.xlsx`，範圍涵蓋目前篩選所符合的全部資料。未估價設備不計入總價值。
- **QR 標籤**在清冊每一列的右側。開啟後可用瀏覽器列印，標籤包含財產編號、設備名稱與穩定的資料連結。掃描後可查看及編輯該財產，更新直接寫入 Supabase 並同步到清冊。任何有連結的人可使用，沿用目前的公開讀寫權限。若更換正式網域，可用 `NEXT_PUBLIC_SITE_URL` 指定新標籤的網址。
- **AI 拍照建檔**可開啟手機後相機、選擇圖片或拖曳上傳。瀏覽器將照片長邊縮至 800 px 內並轉為 JPEG。照片處理後會自動辨識，並把查到的原廠規格與單件參考價帶入可編輯的表單。手動修改過的市價會保留。確認建檔時，資料庫按臺北年份從當年最大流水號接續配號，例如 `EQ-2026-001`，並建立設備和一筆「新增」紀錄。舊財產的編號和型號原文會保留，新增的品牌欄先留空。每件物品可儲存最多 10 張照片，包括外觀、型號標籤和 8 張補充照片。建檔和既有物品的詳細頁都可批次加入補充照片。有標籤照片時會優先用它辨識。既有物品可在詳細頁補上或更換照片，掃描原有 QR 標籤即可查看。
- **AI 智慧查詢**每次在伺服器讀取 Supabase 設備與統計，支援最多八則近期對話內容作為追問脈絡。超過 750 KB 的清冊脈絡會明確提示改用總覽搜尋。
- **領用與異動登記**可查看最新 50 筆紀錄。領用改為「使用中」，並將操作人設為保管人。歸還改為「閒置」並清空保管人。報修改為「維修中」並保留保管人。狀態和紀錄共用一筆資料庫交易。
- 本頁成功寫入後立即重讀資料。其他已開啟的頁面透過 Supabase Realtime 更新，並於視窗重新取得焦點及每 30 秒補查。使用同一請求 ID 重試可避免重複新增。

## API

| 路由 | POST 請求 | 成功回應 |
| --- | --- | --- |
| `/api/analyze-image` | `{ imageBase64, mimeType?: "image/jpeg" \| "image/png" }` | `{ name, brand, model }` |
| `/api/chat` | `{ question, history?: [{ role, text }] }` | `{ answer }` |

照片 API 使用一次 Gemini 圖片請求，回傳經伺服器驗證的結構化欄位。Chat API 從 Supabase 取得設備資料與統計，瀏覽器只送問題及對話脈絡。兩支 API 的 Gemini 金鑰均留在伺服器。照片辨識若遇到 Gemini 錯誤，畫面會顯示失敗階段、Gemini 的原始 HTTP 狀態與可用的錯誤代碼，並遮蔽回應中可能出現的金鑰。手機若無法讀取 HEIC 或 HEIF，頁面會提示先轉成 JPG 或 PNG。

## 員工登入

1. 在部署環境設定上表的兩個伺服器金鑰。網站會處理第一次登入的建立流程，Supabase 的直接註冊可保持關閉。
2. 部署登入版本並確認開通流程可用，接著在 Supabase SQL Editor 執行 [員工資料權限更新](supabase/migrations/202612030001_employee_access.sql)。這會關閉舊版的匿名資料表和寫入函式權限。新專案須先執行基礎架構與先前遷移。
3. 將與部署環境相同的 `EMPLOYEE_INVITE_SECRET` 放進管理員本機的 `.env.local`，再執行下列命令。將輸出的連結私下交給該員工。連結有效 48 小時。

```bash
node --env-file=.env.local scripts/employee-invite.mjs T0001
```

管理頁與上述指令預設都使用 `NEXT_PUBLIC_SITE_URL`。指令也可在員工代號後加上網址，僅覆寫該次產生的連結。

任何能開啟登入頁的人都可使用未被占用的員工代號和至少 8 個字元的密碼建立一般帳號。既有代號維持原密碼。T0001 為網站擁有者的保留代號，首次建立時須使用專用開通連結。掃既有 QR 碼時，登入後會返回原物品頁。網站、AI 路由及清冊資料需有員工登入資格。照片及智慧查詢使用的清冊內容會送往 Gemini。

## 員工帳號狀態

部署包含帳號管理的版本後，在同一個 Supabase 專案執行 [員工帳號狀態更新](supabase/migrations/202612030002_employee_lifecycle.sql)。這份更新也會關閉舊版匿名資料權限。套用前，網站可正常登入並暫停顯示狀態管理按鈕。

只有 T0001 能從「帳號管理」停用、重新啟用和刪除員工帳號。停用的帳號可重新啟用，原密碼可繼續使用。永久刪除須輸入員工代號確認。已刪除的員工代號會保留，清冊和異動紀錄仍可查閱。
