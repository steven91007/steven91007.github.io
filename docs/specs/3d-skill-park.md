# Amo’s AI Park｜3D 互動遊樂園個人網站規格

**狀態**　v0.1 提案，待確認視覺與玩法。這份文件定義第一版體驗與驗收條件，尚未實作。

**核心體驗**　訪客打開首頁就能俯瞰一座正在營運的迷你遊樂園。每座設施都有自己的動作，招牌直接寫出對應技能。選一座、動手玩一次，就能看到 Amo 在真實專案裡如何使用這項技能。

> 例如，訪客看到一座停在半空中的跳樓機，旁邊亮著「05 · Delivery」。點開後，座艙旁的燈號停在「Awaiting approval」。訪客按下「Approve release」，安全閘打開、座艙落下、終點亮起「Production」。同一張票卡上，訪客可以讀到 Amo 如何讓測試環境自動部署、正式環境保留人工核准，並直接開啟該專案。

## 1. 首頁與全站範圍

- **首頁 `/`** 以園區取代現有大頭照主視覺與四張專長卡。保留姓名、職稱、簡介、代表成果、技術清單、精選工作、個人專案與聯絡入口。沿用網站英文文案，以下中文設施名供設計溝通。
- **Projects、About** 沿用現有網址與內文，延伸園區配色、票券邊框、編號和指標樣式。Projects 的工作項目新增可直接定位的錨點。About 保留照片與履歷時間軸。
- **專案詳頁與 Impressum** 沿用共用導覽，維持閱讀版面與原有功能。保留 LINE 訂單專案的互動重播、舊網址轉址及頁尾連結。只有首頁載入 3D。
- **訪客可以直接查資料**。首屏提供 `View projects`、`Skills list`、`About`。不需按「入園」、等開場動畫、完成遊戲或集章。第一版不做角色走路、自由飛行、登入、排行榜或背景音樂。

## 2. 美術與空間配置

**黃昏的桌上模型遊樂園**。以略帶俯角的正交鏡頭看向一座有厚度的圓角小島。暖白步道從入口售票亭繞過六座設施，路燈沿著步道亮起。設施使用圓角積木、霧面烤漆、柔和接地陰影與少量發光燈泡。遠景從靛藍漸層到暮紫，讓橘紅軌道與薄荷綠車廂從背景中跳出來。

| 區域 | 畫面配置 |
| --- | --- |
| 後排 | 左側雲霄飛車拱起，中央摩天輪最高，右側跳樓機細長。三個輪廓錯開，保留天空給招牌。 |
| 前排 | 左側雙軌賽車場，中間是入口與較低的旋轉木馬，右側水道環繞小碼頭。高架軌道不穿越其他設施的點擊區。 |
| 首頁介面 | 深藍底 `#10172F`、暖白字 `#FFF4DA`、亮黃選取框 `#FFD15C`、薄荷綠完成記號 `#66E3C4`。沿用 Inter 與 JetBrains Mono。文字放在實色底牌上。 |

**桌面總覽草圖**（依視覺位置排列，編號為導覽順序）

```text
chi-yi.hsu                             Home    Projects    About
Chi-Yi (Amo) Hsu · Senior AI Engineer           [View projects]

Amo’s AI Park                    [Skills list]    [Pause motion]
┌───────────────────────────────────────────────────────────────┐
│     01 LLM & agents     03 MLOps & LLMOps      05 Delivery    │
│       Coaster                Wheel               Tower        │
│          ╲                     │                    ╱         │
│     02 Evaluation     06 Computer vision    04 Backend & data │
│        Racers              Carousel              Rapids       │
│                           Entrance                            │
└───────────────────────────────────────────────────────────────┘
Pick a ride to explore a skill.               Park pass  0 / 6

Selected results  ·  Tech stack  ·  Production work  ·  Side project
```

- **桌面** 在 1440 × 900 的總覽中，姓名、職稱、六面技能招牌與主要操作同時可見。點選後右側展開約 360 px 的票卡，鏡頭將目標移至剩餘空間中央。票卡內可換站，毋須先關閉。
- **窄螢幕** 低於 960 px 改用直向構圖，將六座設施排成兩欄三列。總覽以編號對應地圖下方的六個「編號＋技能名」按鈕。空間足夠時直接顯示全名，碰撞時保留編號與圖例，禁止截斷技能名。選取後在場景下緣展開票卡，上方仍能看到目標設施與操作結果。可自然向下捲動，不攔截整頁滑動或雙指縮放。

## 3. 六座設施與玩法

技能以 [profile.ts](../../src/data/profile.ts) 的 `skills` 六組為準。**總覽時六座同時運作**，每座都要有可辨識的機械運動。選取後，訪客的操作會實際改變該設施的動作，並同步顯示一句文字解釋。下列秒數為第一輪調校值。

| 編號、招牌與設施 | 總覽循環 | 訪客操作與可見結果 |
| --- | --- | --- |
| 01 · LLM & agents / Agent Coaster 雲霄飛車 | 小火車爬坡、俯衝、過彎、回站，約 12 秒一圈。 | 選 `Look up order` 或 `Find similar mail`，道岔轉向 SQL Server 或 Qdrant，車廂行經所選工具站再回主線。票卡解釋查訂單與找相似郵件需要不同工具。 |
| 02 · Evaluation / Replay Racers 雙軌賽車 | 兩輛車錯開起跑、過彎並返回起點，約 8 秒一圈。 | 按 `Replay test`，兩車同跑一筆範例。郵件「We’ll confirm on Friday.」的人工標記為待確認。把它判為已確認的車停在檢查點，保留待確認的車通過。顯示預期值和兩個判斷，說明如何發現回歸。 |
| 03 · MLOps & LLMOps / Ops Wheel 摩天輪 | 輪身約 36 秒一圈，吊艙隨重力保持直立。 | 選 `Model version` 或 `Agent trace`，對應吊艙轉到觀景台並短暫停靠，分別展開 MLflow 模型版本或 Langfuse 呼叫紀錄的示意。 |
| 04 · Backend & data / Data Rapids 漂漂河 | 船隻循水道漂行，過彎時船頭隨航向轉動，約 15 秒一圈。 | 按 `Send request`，載有文件的小船穿過 FastAPI 閘門。選 `Model offline` 再送一次，分流水閘改道到規則解析器，兩條路都送回結果。 |
| 05 · Delivery / Release Tower 跳樓機 | 座艙由地面升至測試平台，停靠後緩降，約 10 秒一輪。 | 進站後座艙升到 `Staging` 等待。按 `Approve release` 才開閘落至 `Production`，煞停後亮起完成燈。未按核准時不得自動放行。 |
| 06 · Computer vision / Vision Carousel 旋轉木馬 | 木馬隨轉盤繞行並交替升降，約 16 秒一圈。 | 選 `Detect objects` 或 `Read text`，轉盤送一匹木馬到掃描門，分別框出木馬輪廓或讀出鞍上的票號 `A06`。顯示物件偵測與 OCR 各自回答的問題。 |

所有遊戲素材與輸出皆為本機預設的教學範例，標為 `Illustration`。操作後 **立即** 亮起對應路線或站點，最遲 3 秒顯示結果，不必等待原循環跑完。可重玩、切換選項或離開。離站時取消未完成的動作，設施恢復總覽循環。遊戲不會呼叫模型、查公司資料或觸發部署。

## 4. 從設施讀到實績

每張票卡由上到下顯示設施名稱與技能分類、玩法按鈕及結果、完整技能標籤、`In production` 區塊與 `View project` 連結。**一開卡就能看實績**，示意結果和真實指標分區。每項指標旁要說明衡量的工作，避免將整體成果歸因於單一工具。多分支票卡預設顯示表列第一個案例。

| 票卡 | 代表技能（節選） | 真實專案與證據 | 新增的 `/projects/` 錨點 |
| --- | --- | --- | --- |
| 01 | LangGraph、tool calling、RAG | Procurement Mail Agent 讓 100+ 位使用者追蹤供應商交期。另提供 [訂單代理互動重播](../../src/pages/projects/ai-powered-order-automation-platform.astro) 入口。 | `#procurement-mail` |
| 02 | labelled test sets、regression replay | Procurement Mail Agent 用 100 串已標記郵件評估交期狀態，準確率從 89.5% 提升到 99%。 | `#procurement-mail` |
| 03 | MLflow、Langfuse、vLLM serving | Industrial Vision Inspection & ML Tooling 使用 MLflow 管理模型版本、以 vLLM 在地部署。選 Agent trace 時改連採購郵件專案的 Langfuse 追蹤案例。 | `#industrial-vision` 或 `#procurement-mail` |
| 04 | Python、FastAPI、SQL Server | Production AI Services & MLOps 每月約處理 100 份文件，規格擷取服務在模型無法使用時可切回規則解析。 | `#production-ai` |
| 05 | Docker、GitLab CI/CD、code review | Production AI Services & MLOps 在審查後部署到測試環境，正式發版需人工核准。 | `#production-ai` |
| 06 | YOLO、OCR、VLM inspection | Industrial Vision Inspection & ML Tooling 的檢測吞吐量提升至 10 倍。另連 Document AI for QA Sign-off，標示第一階段上線，每份文件審查由 30 分鐘縮至 5 分鐘。 | `#industrial-vision`、`#document-qa` |

**票卡文案示例**　05 選取後，畫面保留下列資訊，按下核准只更新示意區與場景。

> **05　Release Tower · Delivery**  
> The build passed staging. Who sends it to production?  
> **[Approve release]**　Awaiting approval  
> Docker · GitLab CI/CD · PyTest · code review · on-prem / air-gapped deployment  
> **In production**  
> Amo’s team deploys reviewed changes to staging with GitLab CI. A person approves each production release.  
> **[View project ↗]**　[Next ride →]　[Back to park]

## 5. 操作規則與遊園護照

1. **發現**　滑鼠移入或鍵盤聚焦招牌時，設施底座亮起描邊，招牌補上設施名與兩個技能例子。只預覽，不移動相機、不集章。手機點一次即可開卡。
2. **選取**　模型、招牌、圖例都開啟同一張票卡。鏡頭用約 450 ms 平滑靠近，其他設施保持低速運轉。焦點移到票卡標題。連續切換以最後選取為準，絕不疊開兩張卡。
3. **體驗**　完成一次操作就蓋上該站的圖案章，依序為車票、方格旗、吊艙、小船、閘門、木馬。護照顯示 `2 / 6 rides tried`，同站重玩不累加。點護照可選未玩過的設施。集滿後入口燈串依序亮一次並顯示 `Full park pass · 6 / 6`，可再次遊玩。沒有解鎖門檻。
4. **返回**　`Next ride` 按 01–06 循環切換。`Back to park`、關閉鈕或 Esc 恢復全景，焦點回到現選設施的按鈕。進入專案後按瀏覽器上一頁，恢復原票卡與已集的章。護照只保留於本分頁工作階段，儲存不可用時限本頁記憶體。
5. **直接閱讀**　`Skills list` 跳至場景下方的六組技能與案例連結，提供 `Back to park`。保留 `View projects`、GitHub、LinkedIn 與所有既有工作內容，包括未設獨立設施的 AI-Enabled Workflow Automation。

## 6. 實作邊界與效能目標

- **資料**　建議新增 `src/data/rides.ts`，每站記錄固定 ID、技能組、英文名稱、模型節點、招牌定位點、互動類型、示意文案與專案 ID。為 `profile.ts` 的 `work` 增加穩定 ID，供 [Projects](../../src/pages/projects/index.astro) 與票卡共用。技能、狀態與指標取自原資料，圖示沿用 [tech.ts](../../src/data/tech.ts)。只使用已公開的專案描述與確認過的數字。
- **場景**　維持 Astro 靜態輸出與 GitHub Pages。建議用 Three.js 延遲載入單一場景，先用簡單幾何建模，拆開軌道、車體、輪軸、吊艙等可動零件。使用共用時間軸、依經過時間更新位置。模型點擊以射線判斷，HTML 招牌隨 3D 定位點投影，在縮放或旋轉螢幕後重算。
- **文字與控制**　Astro 先輸出姓名、技能與案例連結，場景載入期間顯示同構圖靜態園區。畫布不承載唯一文字。按鈕至少 44 × 44 CSS px，提供清楚焦點框、Enter／空白鍵操作與文字結果通知。一般文字對比目標至少 4.5:1，完成狀態同時用圖示與文字表示。
- **動態控制**　`Pause motion` 停止全部園區循環和鏡頭移動，再按 `Resume motion` 恢復。若正在播放已觸發的操作，直接顯示結果並計章。尚在等候核准的座艙則保持等待。系統偏好減少動態時預設暫停。暫停時玩法立即切換前後狀態，集滿只顯示完成文字。頁面進入背景或場景離開可視範圍時停止繪製，回來時尊重原有暫停設定。
- **預算**　第一版目標為園區新增的初次傳輸量合計 ≤ 2 MB（含壓縮後 JS、模型、貼圖及預覽圖）。六站同時運作測 30 秒，桌面平均 ≥ 50 FPS、手機平均 ≥ 30 FPS。優先降低像素比、陰影及裝飾物數量，保留六種主要動作。記錄測試機型、瀏覽器與結果。
- **失敗處理**　WebGL 不可用、初始化失敗或資源載入錯誤時，顯示靜態園區，保留六站 HTML 操作與即時文字結果。停用 JS 時直接提供完整技能與專案連結，隱藏不可操作的遊戲控制。素材與字型由本站提供，沿用無追蹤設計。

## 7. 實作順序與驗收

**第一步**　先排出六座設施的簡模與招牌，完整做通 05 的選取、核准、集章、前往案例與返回。用桌面和手機確認構圖與操作手感。

**第二步**　補齊其餘五站的動態、玩法、實績連結與護照，再套用全站視覺、靜態替代方案與效能調校。

**交付前逐項驗收**

- [ ] 桌面 1440 × 900、手機 390 × 844 與 320 × 568 都能辨識六站對應技能。招牌、圖例、控制按鈕不互相遮擋，沒有橫向溢出。
- [ ] 正常動態模式下觀察 40 秒，六座設施各完成至少一輪可辨識的動作。逐站試完所有分支，動畫路徑、文字結果與上表相符。
- [ ] 依序點模型、招牌、圖例並快速切站，始終只有一張正確票卡。跳樓機等待核准時不會自行落下，離站不誤蓋章。
- [ ] 重玩一站只得一章，集滿六章只慶祝一次。逐一測試案例定位、訂單重播、返回園區與原有導覽。
- [ ] 全程僅用鍵盤可開卡、操作、換站、關閉及前往專案。一般暫停、減少動態和無 WebGL 三種情境仍可取得六章。無 JS 時仍能閱讀履歷並開啟案例。
- [ ] 實作後執行 `npm run build`，量測首頁傳輸量及桌機、手機幀率。確認其他頁面未載入園區 3D 資源，既有 [訂單重播規格](line-order-agent-demo.md) 的操作仍正常。
