# Star Rewarding · 星賞

糖果色學生獎勵測試系統，GitHub Pages 前端 + Supabase Postgres / Edge Function 後台。訪客不需要 ChatGPT、Vercel 或 GitHub 帳戶。

公開測試網址：https://yuetki1999.github.io/Star-Rewarding-/ 。本 repository 已設定由 main 的 /docs 發佈。

## 使用

- 老師選「老師登入」，以 8 位個人 PIN 登入。劉悅琪老師：可掃 QR code 或選擇學生，按「學科／行為／活動」自訂加減 1–1000 整數分，選原因並輸入備註。
- 已建立班別：1A、1B、2A、3B、5A、5B、5C、5Blue、7A。在「學生名單」按班別篩選；未加入學生的班別仍會顯示。
- 「列印 QR code」只列印目前班別及搜尋結果。新增學生資料儲存在雲端，不必將名單放進公開程式碼。
- 三位虛構測試學生均屬 7A：林子晴 Chloe Lam（01）、陳浩然 Ethan Chan（02）、黃樂瑤 Sophie Wong（03）。起始積分 120 / 85 / 65；進行測試後數值會改變。
- 學生以班別／組別 → 姓名 → 個人 6 位 PIN 登入；或掃自己的 QR code，直接輸入同一個 PIN。現有 QR code 繼續有效，不會免 PIN 登入。登入後可看自己的 QR code、積分紀錄、禮物商店，並用積分兌換禮物及預約領取。
- 未領取前可取消，自動退回積分及庫存；老師可確認領取。
- 中英文切換、列印學生卡、下載 QR、CSV 紀錄及 JSON 備份。
- 老師手機相機掃 QR，連結直接選取學生；相機需要 HTTPS 及授權，也可上傳 QR 圖片。
- 老師掃學生 QR 後，按「老師登入後加減分」，以老師平台相同的 8 位 PIN 登入，再為該學生記錄表現。後台對 `points` 及舊版 `scan_points` 均檢查有效老師 session；未登入回應 401，學生 session 回應 403。流水記錄實際登入的老師；舊有 `qr_scan` 紀錄只作歷史保留，相同 request id 重試不會重複入帳。
- 老師登入可自行勾選「維持登入（30 天）」，預設不勾選。不勾選只儲存於目前分頁的 sessionStorage、伺服器最長 8 小時；勾選才存 localStorage、最長 30 天。登出即時撤銷該 session。舊版未選擇維持登入的老師 session 會轉為目前分頁使用，不會自動延長。

## 第一次開啟 GitHub Pages

程式已附預先建好的 `docs/`，不必安裝任何開發工具：

1. 開啟此 repository 的 **Settings → Pages**。
2. Source 選 **Deploy from a branch**。
3. Branch 選 **main**，Folder 選 **/docs**，按 **Save**。
4. 等候 GitHub Pages build 完成，再開啟 `https://yuetki1999.github.io/Star-Rewarding-/`。

請以 GitHub Pages 回報的網址為準。資料庫已接駁真實雲端測試專案，並非瀏覽器假資料；毋須填 API key。GitHub Pages 只提供靜態網頁，所有寫入由 Supabase API 驗證及執行。

官方說明：https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## 功能與規則

### My Restaurant、學生提示與聖誕主題

- 五年級學生在「自學園地」按「進入餐廳」。可選擇 P5 的測試班也能使用。餐具小詞典提供 11 種餐具的英文錄音、圖示及單複數。
- 小侍應快手賽限時 90 秒，逐件拖到桌上，或先點餐具再點桌面。送齊才完成一張訂單。餐廚尋寶可重播及慢速聆聽。重組練習可選排句子或拼生字，完成後再選圖。情境題要根據顧客的食物、飲品及需要挑選餐具。
- 第 2 至 4 款每局 11 題，首次答對才得分，使用尋寶提示後該題不計分。完成後可重溫答錯的詞語。最佳成績按學生分開儲存在該瀏覽器，清除網站資料會移除。餐廳是自由練習，不會改變積分、雲端報告或錯題簿。
- 學生首頁每日首次開啟顯示「今日提示」。新練習、當日校內加減分或賽週有變動時會再提示。可按首頁鈴鐺重看。系統按學生可以使用的練習清單識別新增項目，只有開放動詞對對碰的學生會收到參賽邀請。每天按香港時間分開計算老師給予的學科、行為及活動加分和扣分。
- 「今日提示」會在學生首次看到 My Pet Garden 時置頂介紹寵物花園。即使當天已看過舊提示，仍會收到開放通知。同一瀏覽器按學生記錄，關閉後不再為花園自動彈出，仍可按鈴鐺重看。已領養可直接進入花園，未領養可先看看寵物。
- 2026 年聖誕外觀會在香港時間 12 月 30 日 00:00 自動還原，保留新遊戲和學生提示。裝置休眠後返回頁面亦會重新檢查時間。
- 本次更新只須更新前端。執行 `npm run test:restaurant` 可測試遊戲規則、發音檔、年級、校內分數及聖誕日期。

### 5Blue 動詞對對碰與每週爭霸戰

只供已登入的 5Blue 學生使用，自學園地上方新增入口。按用戶提供的 P5 動詞表收錄 45 個動詞（30 個不規則、15 個規則），保留 `be → was / were → been`、`get → got → got` 及英式 `practise`。兩款模式分別配對原形與 past tense、past participle；亦可展開完整詞表溫習。

| 難度 | 時限 | 完成對數 |
| --- | --- | --- |
| Level 1 | 1:30 | 20 |
| Level 2 | 1:10 | 30 |
| Level 3 | 1:00 | 35 |
| Level 4 | 0:40 | 40 |

每次挑戰固定由 Level 1 開始，學生只能按「開始挑戰」，不能選級或跳關；通過後伺服器自動開啟下一級，四級各有獨立時限，詞語會重新隨機抽選、級內不重複。兩欄各顯示五個詞語並分別洗牌，完成一組即補上下一組。同一次挑戰最少完成 Level 2 才一次獲得 +1 分：只完成 Level 1 沒有積分，再完成 Level 3、4 也不重複加分；之後未能通過高級別，已在 Level 2 取得的 1 分仍保留。兩款共用每週最多 5 分，達上限仍可無限挑戰刷新名次；重新挑戰仍從 Level 1 開始。本活動完成分及名次獎勵獨立計算，不消耗一般自學練習每日 10 分額度。原有一般練習維持每組每日最多 2 分，沒有恢復已取消的「每組每週 2 分」規則。

每週按香港時間星期一 00:00 開始，星期日 **23:59:00** 截止並結算；23:59 至翌日 00:00 暫停新局。跨截止的遊戲會截短至截止時間。兩款共用一個排行榜，每位學生只取最高已完成 Level，再按較短伺服器完成時間、較早達成時間排名；完全相同才以學生 ID 穩定排序。未完成不計名次。第一、二名必須達 Level 3 或 4，資格不足的名次留空；其餘學生由第三名起排。第一至第四名分別獲 40、30、20、10 分，每人每週只領一次名次獎勵。畫面提供即時榜及上週已結算榜。

資料庫每分鐘以 `spark-verb-weekly-settlement` 檢查到期週次，星期日 23:59 自動凍結結果及入帳；開啟遊戲時亦會補處理到期但未結算的週次。結算採共同交易鎖及固定流水 ID，重試不會重複派獎。`spark_verbs`、`spark_verb_runs`、`spark_verb_weeks` 啟用 RLS 並撤銷公共權限；受驗證的 API 只允許真正所屬班別為 5Blue 的學生操作。伺服器生成及保存隨機題序、目前關卡、答案與截止時間，核對每組五個配對，不接受客戶端自報分數／用時；重新整理、續玩不會延長時限，重試不會重複入帳。老師 JSON 備份 schemaVersion 11 包含 `verbRuns` 及 `verbWeeks`。安全檢查只有 19 個刻意不設公開政策的私有表 INFO，沒有新增安全警告。

驗證：`tests/verb-match.sql` 以全程回滾的學生、成績及帳目測試兩模式、四級自動進級、禁止跳關、Level 2 起每次挑戰只加 1 分、班級／身份限制、錯配／重播／逾時、每週五分、排名、時間平手、冠亞資格、凍結及重複結算；`tests/verb-match-api.mjs` 以指定的 `TEST_VERB_CREDENTIALS_FILE` 臨時 `__verb_` 帳號，透過真實 HTTP 完成六次 Level 1→4，核對每級答案及時間、升級重試不新增重複級別、Level 1 不加分及同次挑戰只加 1 分；拒絕使用正式學生帳號。瀏覽器實測電腦及手機配對、自動升級、錯配、重新整理續玩、逾時不發分、390px 排版及獎勵同步。臨時測試帳號及其全部成績、積分、session 在驗證後移除。

學生可在「我的 Avatar」選男生／女生造型、預覽及儲存。每位學生預設都有中性校服 Avatar；未選造型前不推斷學生性別。學校校服及體育服永久免費，顏色參考用戶提供的校服相片，以通用卡通 SVG 繪製，不儲存或展示學生原相。

服飾商店提供星際探險裝、彩虹休閒裝及小小藝術家，每套 50 分。確認購買後會原子扣分、永久解鎖並穿上；重試及重複購買不會再次扣分。已購服飾可免費換穿，未購買及餘額不足會由後台拒絕，支出列入「造型購買」積分紀錄。

髮型工作室提供女生免費的辮子、馬尾、雙馬尾，以及每款 10 分的波浪長髮、波波頭、雙丸子頭、齊蔭丸子頭。男生免費款為剃短髮、平頭、短刺髮；兩側漸層、刺蝟頭、Afro、頂髻、鬈髮、髒辮各 10 分。另保留原有免費髮型，未推斷任何學生性別。付費款只購一次，之後可永久換用；切換男女造型會保留全部擁有權。髮色可免費任意選擇，提供色板、顏色選擇器及 #RRGGBB 輸入。儲存後所有 Avatar 位置及掃 QR 頁同步更新。參考照片僅用於卡通設計，不會上傳或作學生頭像。

「12 月聖誕限定」另提供聖誕格紋裙、聖誕老人裝、馴鹿裝、雪人服裝、Christmas Elf 及 Christmas Fairy，每套 50 分。服飾為參考造型繪製的 Avatar 插圖，男女造型皆可穿著；不使用參考照片中的人物。按香港時間，每年 12 月 1 日至 31 日接受新購買，已購入則全年可免費換穿。後台 `sale_month` 與 `spark_outfit_on_sale` 共同決定購買資格；修改手機日期或請求內的價格／月份不會繞過檢查。介面顯示後台提供的 `availableToBuy`，非售賣月份仍顯示已擁有的服飾。

學生帳戶、自己的 QR 頁、老師學生名單及掃碼頁均顯示雲端保存的 Avatar。每次開啟掃碼連結均重新讀取，已開啟的掃碼頁在可見時每 10 秒更新，切回頁面亦刷新；更新不會清空正在輸入的 PIN。登入帳戶每 15 秒刷新，老師掃碼視窗使用該學生的最新資料。現有 QR 不需重印。

學生側邊欄新增「我的同學 / My classmates」。以糖果色卡片顯示整班（包括自己）的姓名、班別、學號及最新完整 Avatar，支援姓名／學號搜尋、手動更新及中英文介面。開啟同學頁、切回瀏覽器或重新顯示分頁時會讀取雲端；頁面可見時沿用每 15 秒自動更新，髮型、髮色、服飾及 Avatar 版本均同步。手機以兩欄顯示，底部選單可橫向滑動。

學生可到「給劉老師的訊息 / Message Miss Lau」傳送私人文字訊息；劉悅琪老師登入後到「學生訊息 / Student messages」閱讀及回覆。每位學生有獨立對話，老師可搜尋姓名／班別切換對話。提供未讀角標、已傳送／已讀狀態、換行文字、每則最多 2000 字、手動更新及每 10 秒在可見對話自動更新。舊訊息以每頁 50 則載入，可按「載入較舊訊息」查看永久保存的歷史；只讀取對話不會標為已讀，畫面實際載入後才按已收到的訊息界線更新已讀，後來的新訊息不會被一併標記。

訊息保存在 `spark_messages`，啟用 RLS，公共 Data API 及一般 authenticated 角色均無讀寫權限，只由既有的登入驗證 API 操作。伺服器固定學生只能讀寫自己的對話、回覆者只能是劉老師 `teacher-01`；偽造 senderId／studentId、別人的訊息 ID 或翻頁游標均不能越權。一般重新整理只回傳自己可見的收件匣摘要；完整對話按需載入。重試沿用同一 UUID，避免重複傳送；訊息以純文字呈現，不執行 HTML。訊息不影響學生積分。只有劉老師的 JSON 備份含 `privateMessages`，備份格式為 schemaVersion 11。

`npm run test:messages` 的 17 項 HTTP 檢查不傳送任何測試訊息，核對收件匣隔離、未登入、偽造身份、格式驗證及備份權限。`tests/messages-transactions.sql` 在交易內以臨時學生驗證完整傳送／回覆、未讀／已讀、重試、分頁及後台存取權限，結束時所有訊息回滾。

API 的 `classmates` 欄位使用獨立允許欄位清單，只包含 id、姓名、班別、學號及 Avatar 設定；不含 QR token、積分、PIN、購買或兌換紀錄。班別由登入身份對應的學生資料決定，忽略客戶端傳入的 class／classId／studentId。原有 `students` 私人資料欄位仍只回傳登入學生本人；老師名單保持原有功能。轉班後下一次讀取即改用新班別。所有表的既有 RLS 和存取權限保持原樣。

`npm run test:classmates` 有 27 項 API 檢查，涵蓋 3B／5Blue／7A 的班級隔離、欄位隱私、排序、未登入、造型即時讀取及原有餘額。只短暫更改虛構測試學生的免費造型，之後恢復；真實學生帳戶只讀取。`tests/classmates-transactions.sql` 有 9 項斷言，驗證轉班與最新造型讀取，所有異動回滾。

Avatar 設定儲存在 spark_students，服飾與擁有權儲存在 spark_outfits / spark_avatar_items，髮型及擁有權儲存在 spark_hairstyles / spark_hair_items。相關表均啟用 RLS、撤銷公共權限，只由受驗證的 API 操作。JSON 備份 schemaVersion 11 包含髮型與髮色、hairItems、服飾、擁有權、購買流水、5 題時態與 10 題詞彙／文法練習、已下架禮物及午餐朋友加購紀錄。

學生登入後可到「自學園地」進入所屬年級的英文時態練習。P3 提供 Simple present、Present continuous、Simple past 三組，使用較短句子及日常詞彙；P5 提供這三種時態，加上 Future tense（will）、Present perfect、Mixed tenses，共六組。合計九組，每組五題。每題須選對動詞並點選圈出正確時間提示詞，才算答對一題。Look! / Listen! 亦作為現在進行式的情境提示。練習及積分紀錄均標示級別，只有 7A 虛構測試班可切換兩級。

每組答對 0–2 題得 0 分，3–4 題（60%–80%）得 1 分，全對得 2 分。同一組每日最多 2 分，重做只補進步差額；P3 與 P5 全部自學練習共用每日合計最多 10 分，按香港時間午夜重設。切換級別不會重設額度。達上限仍可練習及查看逐題解說，但不再加分。跨午夜交卷按交卷當日計算，未交卷內容不發分。

P5「BK 5A · Ch.5 Cooking Lab」另提供圖片配對、看圖串字、圖片提示填空、聆聽句子填詞四款練習，每款 10 題均涵蓋 boil、fry、steam、chop、slice、peel、beat、mix、pour、sprinkle。配對採先選單字再選相片；串字用照片及字數作提示；填空有圖片、句子與單字提示；聆聽有 10 段英語句子錄音、重播及 0.75× 慢速，交卷前不顯示逐字稿。每次開新練習會打亂題序，未完成則恢復原次序。

詞彙練習 0–5 題正確得 0 分、6–9 題得 1 分、10 題全對得 2 分，亦共用每組每日 2 分及全園地每日 10 分上限。伺服器按正確題數及實際總題數判定 60%，忽略客戶端分數；答案忽略大小寫及首尾空格。原有五題時態練習保持相同評分。P3 沒有此詞彙單元，也不能以練習編號直接開啟。

圖片是以內置 image_gen 產生的原創攝影圖集，保存在 `public/cooking/photos.png`；以 CSS 分格展示，不包含課本標籤。10 段錄音為 Windows Microsoft Zira Desktop 英語合成，保存在同資料夾的 sentence-01.wav 至 sentence-10.wav，學生不需要 API key 或瀏覽器語音。完整圖片提示詞與錄音來源見 `public/cooking/asset-notes.txt`。

P5「BK 5A · Grammar Kitchen」有兩組各 10 題的文法練習。Set 1 練習 a few／a little／a lot of，每題明確交代少量或大量，配以數量圖示。Set 2 依水果沙律及芝士三文治兩份原創五步食譜，練習 First／Then／Next／After that／Finally。First 用於首步，Finally 用於尾步；中間步驟接受 Then、Next、After that 任一答案，並明示可以重用，不會因同義詞而扣分。兩組有可展開的中英文文法提示、逐題選擇、上／下一題、交卷及逐題解說。食譜保留原次序；兩組共用詞彙練習的 60%、全對及每日上限規則，只向 P5（及 7A 虛構測試班）開放。

只有 P3 自學園地提供校園活動、序數／日曆及日期介詞三組練習，共用每日 10 分上限（與時態、烹飪詞彙及文法合計，不是每組 10 分）。每組練習獨立計分：全對 2 分，達 60% 但未全對 1 分，低於 60% 0 分；同一練習每日最多 2 分，重做只補進步差額，達上限仍可練習。

「校園活動 School Events」有 5 種練習，每種 8 題，涵蓋 Sports Day（2nd Mar）、Open Day（31st May）、the school picnic（17th Nov）、Parents' Day（30th Sept）、Exam Week（25th–29th Jan，考試 9:00a.m.–10:00a.m.）、Test Week（23rd–27th Oct，測驗 10:00a.m.–11:00a.m.）、English Week（4th–8th Dec）及 Summer Camp（9th–11th Jul）：圖片配對、看圖串字、圖片提示填空、聽句子選詞、讀提示串字。8 題全對 2 分，答對 5–7 題（62.5% 或以上）1 分，4 題或以下 0 分。圖片為原創插圖（`public/school-events/photos.jpg`），並非課本插圖；8 段英語錄音為 en-GB 合成語音，見 `public/school-events/asset-notes.txt`。Parents' Day 須使用撇號寫法為標準答案，亦接受常見大小寫及「school picnic」等空格差異。

「序數詞 Ordinal Numbers」有 4 種練習，每種 10 題，教授 1st–31st（first 至 thirty-first）：阿拉伯數字配對英文、看日曆選擇、看日曆串字、聽句子選序數詞。特別練習 first、second、third、fifth、eighth、ninth、twelfth、twentieth、twenty-second、twenty-third、twenty-fifth、thirtieth、thirty-first 等容易錯的拼法。日曆題包含 Fun Day（21st November）及校園活動日期。串字只接受英文序數詞，不接受 21st 這種寫法；連字號與大小寫（twenty-first / Twenty-first / twenty first）可接受。聽力錄音見 `public/ordinals/`。

「日期介詞」為一組 10 題選擇題，練習 on / from / to / of。教導日期前用 on（Fun Day is on the twenty-first of November）、月份前用 of，以及一段日期或時間用 from … to …。其中一題以 English Camp（from the seventh of May to the eighth of May）作為 from … to 的範例，並說明開始日的第一個 of May 在月份已清楚時可以省略；其他題目連結 Exam Week、考試時間、英語週、運動會、學校野餐及 18th November。有些題目有兩個空格，兩個都要答對才算該題正確。

題目及答案快照存於受保護的 spark_study_exercises / spark_study_attempts。API 依登入學生身份批改，忽略用戶傳入的分數或學生 id；時態選項及詞彙題序每次新練習會打亂。交卷前不下發答案、可接受答案清單及提示詞位置，交卷後才回傳逐題答案及中英文解說。重試同一份交卷只回傳既有結果，改答案須重新練習。每日上限與積分流水在同一交易及寫入鎖內核算，避免並行交卷重複或超額加分；不合格及零分重做亦永久保留練習紀錄。老師可在積分紀錄篩選「自學園地」，JSON 備份包含全部練習快照。

學科加分：Good participation、Outstanding academic、Great improvement、Homework on time。

行為加分：Helpful、Kindness、Responsibility。活動加分：ECA、Good performance、Award。

三大類亦有減分原因，例如欠交或遲交功課、擾亂、待人不善、遲到、無故缺席和違反活動規則。減分可令餘額為負；餘額不足不能換禮物。

目前商店有 11 款獎勵，測試版全部不限量（資料庫 stock 為 NULL，前端顯示「不限量」）：紫菜1包 10 分、小包零食 30 分、果汁 50 分、精美筆記簿 100 分、小籠包盲盒 100 分、水豚捏捏 100 分、iPhone間尺 50 分、原子筆 50 分、老師請食小食 200 分、與老師合照一張 200 分、老師請你食lunch 400 分。

午餐可勾選加 150 分帶多 1 位朋友，合共 550 分，由兌換學生的帳戶扣除；確認頁顯示總價及兌換後餘額，預約記錄顯示朋友人數。只限午餐、最多 1 位朋友，後台核算價錢及核對重試的選項；取消時連加購分數全數退回。帶朋友的午餐仍算一項獎勵預約。其他禮物不接受此選項。

原本四款虛構禮物已下架，不能建立新兌換；資料庫保留其名稱及關聯，舊積分及預約仍可查閱，原有待領取預約仍可取消退款或確認領取。商店和首頁推薦只顯示仍上架的禮物。數字庫存仍受後台檢查，不限量獎勵不會被當作零庫存或負庫存。

預約時段：往後 21 日的星期一至五 12:30 / 15:30 / 16:00，每時段 3 項預約，全部香港時間。測試領取地點為學校獎勵站，尚未加入學校假期。

加減分及兌換均使用 UUID 防止一般重試重複入帳。資料庫交易同時檢查餘額、庫存及預約名額；取消只退款一次，已領取不可退款。所有加減分及退款保留流水紀錄和時間。

## 測試版帳戶及資料界線

原有的一按即登入身份選擇器已停用，首次切換時已撤銷原有 sessions。全部學生及老師均需個人 PIN，沒有預設公開 PIN。初始 PIN 名冊只存本機另行交付，不上傳 GitHub 或 Pages。

spark_credentials 只保存 bcrypt（cost 10）雜湊，不保存明文 PIN。連續輸錯 5 次會鎖定該帳戶登入 15 分鐘。老師可在學生名單按「重設學生 PIN」產生新的 6 位 PIN、解除鎖定並撤銷該學生的所有 sessions。新 PIN 只在該次視窗顯示；老師應同步更新私下保存的名冊。

登入前只按所選班別提供姓名、編號及識別碼，或按個人 QR 找出單一學生，不提供積分、流水、QR token 或 PIN。姓名選單是此登入方法的一部分；班別及 QR 參數亦會在後台核對，不能只傳學生 id 跳過 PIN。學校正式部署仍需按自己的帳戶管理及資料規則驗收。

後台會驗證每次 API 的 opaque session，只有已登入老師可加減分，學生身份不能任意加減分或讀取其他學生紀錄，自學獎勵只由後台批改後發放。學生 session 使用 localStorage、8 小時到期；老師 session 按上述維持登入選項儲存及到期。資料庫只存 SHA-256 hash，登出會即時撤銷 session。QR token 是學生識別碼，不是登入或加分憑證。

資料表啟用 RLS，撤銷 `anon` / `authenticated` 表及 RPC 權限，只允許 Edge Function 的 server-side service role 呼叫交易函式。程式碼及 GitHub Pages 不含 service role key；此 key 使用 Supabase 內建環境變數。RLS 的「enabled, no policy」資訊提示是本設計的刻意封鎖，不能加開公共讀寫 policies。

Edge Function `verify_jwt=false` 是因為使用獨立的 opaque session 驗證，並非免除 API 角色檢查。CORS 只接受正式 GitHub Pages origin 及本機開發網址；CORS 不是身份驗證。

## 長期資料及備份

分數、流水和預約儲存在獨立 Supabase Postgres，無學年自動清除，亦不因 GitHub 重新部署而重置。語言偏好和 session 存瀏覽器，但業務紀錄不靠 localStorage 保存。

老師可手動匯出 JSON 全部紀錄及 CSV 積分紀錄。多年正式運作仍需學校帳戶、按學校／班別授權、管理後台、伺服器分頁、定期異地備份及還原演練；此版本未設定自動備份，不代表終身儲存保證。Supabase 免費測試服務的可用性、配額與停用規則依其方案為準。

原來 ChatGPT Sites 測試版與此版本使用不同後台，沒有自動匯入舊測試流水。

## P5 · Ch.6 Healthy Eating

P5 學生在自學園地可做四款新練習；7A 虛構測試班亦可測試，P3 不開放。圖片中的印刷及手寫補充詞彙共 24 個：papaya, melon, rice, cereal, pasta, cheese, yoghurt, corn, pumpkin, lettuce, beef, pork, banana, grapes, dragon fruit, biscuits, bread, milk, carrot, mushrooms, chicken, fish, lamb, spinach。每次新練習從 24 個詞彙抽 10 題，只洗牌一次；返回同一待交練習會保留題序。

1. **Food from the sky**：60 秒、10 輪，每輪 6 秒。看上方英文，拖住左右搖桿，或使用鍵盤左右鍵移動籃子。每輪三張食物圖，只計一次接取；未接到或接錯當錯誤。開始時間及每輪接取保存於後台，60 秒前不能交成績。離開頁面計時繼續；返回會接續餘下時間，遺漏的輪次不計分，完成後可開新一局再洗牌。
2. **Look, record & say**：看圖、聽詞彙示範，按錄音讀出英文，可重聽自己的錄音。伺服器核對語音辨識文字，答對才解鎖下一題；錯誤可重試，沒有文字輸入解鎖途徑。已答對進度存於後台，全部十題完成可交卷取得 2 分（受每日額度及進步補差額限制）。
3. **Picture sentence blanks**：有圖片及詞彙提示，在句子中輸入食物詞彙。
4. **Listen & spell**：播放完整英語句子，串出句中缺少的食物詞彙；可重播及慢速播放，交卷後顯示答案及完整句子。

十題全對 2 分，答對 6–9 題 1 分，少於 6 題 0 分；同一練習每日最多 2 分，只補進步差額。全部時態、詞彙、文法及遊戲共用香港日期每日 10 分上限。

朗讀功能使用 [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)，需要支援此功能的瀏覽器、網絡及麥克風權限，建議用 Chrome／Edge 測試。這是辨識詞彙的核對，並非音素或口音評分；不支援、權限拒絕或服務不可用時會清楚提示，不會當作答對。語音可能傳送至瀏覽器供應商的辨識服務。本系統只保存通過核對的詞彙及成績，不上傳或保存學生錄音；重聽錄音只暫存本頁，切題或離開即清除。

新增媒體：原創 24 格食物圖片、24 段單字及 24 段句子 WAV。來源及 image_gen 最終 prompt 在 public/healthy-eating/ASSET-NOTES.md。題庫、示範句及音訊索引在 scripts/healthy-eating-bank.mjs，不在瀏覽器匯入答案題庫。

npm run test:study:healthy 驗證媒體、碰撞、計時邊界；加上私密 TEST_CREDENTIALS_FILE 可跑 122 項 HTTP／媒體檢查。只為 7A 的虛構學生新增練習；真實 3B／5Blue 只讀清單及拒絕跨級請求。tests/healthy-eating-transactions.sql 以可回滾測試驗證 0／1／2 分、進步補差額、十題抽選、恢復題序、朗讀逐題解鎖、60 秒及每輪時間、記錄防覆寫、重試、身份隔離及全園地每日上限；全部測試資料回滾。瀏覽器測試涵蓋遊戲、鍵盤／搖桿、圖片填空、聽句子播放及手機排版；真人聲音辨識仍需在使用者的 Chrome／Edge 和麥克風上驗收。

## P3 · BK3A Ch.6 Animal World

新增四組各 10 題的動物詞彙練習：圖片配對、動物捕捉遊戲、看圖句子填空、聽句子串字。題庫共 13 個動物：turtle、shark、giraffe、dolphin、flamingo、gorilla、rhino、giant panda、peacock、camel，以及手寫補充的 woodpecker、llama、whale。每次新練習從 13 題抽選 10 題，並打亂次序；未完成的練習保持原有題目及選項。串字忽略大小寫和首尾空格，rhino 亦接受 rhinoceros；giant panda 須輸入兩個字。

捕捉遊戲每題顯示一個英文目標及五隻動物，動物在全場高速上下左右隨機穿梭，每 0.18–0.55 秒改變方向及速度，碰到邊界反彈。桌面 1 倍速度為每秒 360–600 像素，手機按場地縮放；可即時選擇 0.5、1、1.5 或 2 倍，預設 1 倍，同一次練習切題保留所選速度，切換時不重置動物位置或捕捉進度。逐幀使用 transform 移動，點按即捕捉。沒有時間限制，可暫停移動、使用 Tab／Enter 或略過；尊重瀏覽器減少動畫設定。伺服器只保存每題第一次捕捉，拒絕跳題、改選或越權操作，離開後可續做。交卷只根據已儲存的捕捉結果批改，忽略客戶端答案和分數；答案在交卷後公布。

13 段英語句子錄音支援重播和 0.75× 慢速。動物插圖為內置 image_gen 生成的原創圖集，錄音由 Windows Microsoft Zira Desktop 合成，完整提示詞及來源見 `public/animal-world/ASSET-NOTES.md`。媒體在網站內提供，學生不用 ChatGPT 帳戶或 API key。

每組 0–5 題正確得 0 分，6–9 題得 1 分，全對得 2 分；同一練習每日只補進步差額，與全園地共用香港時間每日 10 分上限。只向 P3 及虛構 7A 測試班開放，P5 即使直接傳入練習 ID 亦被後台拒絕。

`npm run test:study:animals` 有 116 項離線題庫／媒體檢查；設定私密 TEST_CREDENTIALS_FILE 可加上唯讀／拒絕跨級 API 檢查。`tests/animal-world-transactions.sql` 使用臨時學生完整驗證四種模式、抽題恢復、答案隱藏、0／1／2 分、遊戲進度不可改寫、年級及身份隔離、重試及每日上限，全部回滾。

升級時先套用 `20261202145737_animal_world_vocabulary.sql`（新題庫暫為 inactive），待相容的 `/docs` 前端部署完成後，執行 `UPDATE public.spark_study_exercises SET active=true WHERE profile->>'unitId'='animal-world';`。此分段步驟避免已開啟的舊版載入尚未支援的遊戲。全新安裝的 `supabase/schema.sql` 已含啟用的題庫。

## P5 · Ch.6 Healthy Eating · Should / shouldn’t

新增三組文法練習，每組 10 題，僅向 P5 及原有 7A 虛構測試班開放：

1. **看圖選 should / shouldn’t**：閱讀情境及句子，選出正確建議。
2. **Should / shouldn’t + verb**：看圖，在句子空格輸入 should / shouldn’t 及括號動詞的原形，例如 should drink、shouldn’t add。he、she 或人名之後也不能加 -s、to、-ing 或改成過去式。
3. **Should I…? 對話**：閱讀三段對話，由朋友提出 Should I…?；學生可輸入或錄音回答。語音先轉為文字，可修改再交卷；完整建議及相符的 Yes, you should. / No, you shouldn’t. 簡答均接受。錯誤的肯定／否定方向不接受。另有十段完整對話示範錄音。

批改接受 should not、shouldn’t、大小寫、彎引號及常見標點差異；不接受 should eats、should to eat、should eating 或 should ate。三組各含五題肯定及五題否定情境，每次開始洗牌一次，待交練習恢復原題序。十題全對 2 分、6–9 題 1 分、少於 6 題 0 分，同一練習每日只補進步差額，與其餘自學練習共用每日 10 分。

語音與原有詞彙朗讀共用麥克風管理，開始錄音會暫停示範音訊；停止、切題或離開會停止麥克風及清除暫存錄音。對話錄音期間會暫停切題及交卷，避免把尚未完成的語音誤交。此功能核對文字內容，不是發音評分。無語音辨識／未允許麥克風時，對話題仍可打字作答；原有詞彙朗讀的「答對才解鎖」維持不變。真人聲音需在使用者的 Chrome／Edge 及麥克風實機驗收。

圖片由 image_gen 原創生成，沒有使用真實學生照片；檔案及最終 prompt 見 public/healthy-grammar/ASSET-NOTES.md。題庫為 scripts/healthy-grammar-bank.mjs，不在瀏覽器匯入答案。

npm run test:study:should 有 76 項離線題庫／批改／媒體檢查；設定私密 TEST_CREDENTIALS_FILE 可加上 API 檢查，共 105 項。HTTP 只為 7A 的虛構學生交卷；真實班級只讀清單及拒絕跨級請求。tests/should-grammar-transactions.sql 以完整回滾驗證門檻、動詞原形、回答變體、洗牌恢復、答案隱藏、身份及年級隔離、重試和共享每日上限。

此版本的新增 migration 先將新三組設為 inactive，待前端發佈及驗證後才在後台執行以下啟用動作，以免舊版前端先顯示尚未支援的格式。fresh schema.sql 已包含啟用的完整版本。

```sql
UPDATE public.spark_study_exercises
SET active=true WHERE profile->>'unitId'='healthy-grammar';
```

## 老師平台 · 練習分析

老師登入後選「練習分析」，可按班別、學生、單元及香港交卷日期篩選，預設最近 30 日、每位學生每組練習最新一份，並排除 7A 虛構測試班。可切換全部已交練習（包括重做）、全部時間，或明確選取 7A。按「更新分析」讀取最新交卷；按學生「查看分析」可閱讀個人的強弱項及建議，亦可匯出學生摘要 CSV。

答對率採總答對題數 ÷ 總題數，並非各份百分比的平均。所有已交練習均保留，包括不合格、每日已達上限或重做未獲加分；未完成的練習不納入，沒有作答紀錄的學生顯示未有資料。期內進步只比較同一學生、同一練習有至少兩份紀錄的首份與最新份，以百分點顯示，不混合不同練習作比較。

強項為已做學科練習中答對率達 80% 的前三項，優先改善項目為低於 80% 的前三項，並列題數及小樣本提示。建議依已存答案與題型規則整理，涵蓋詞彙辨認、聆聽、拼寫、數量詞、步驟連接詞、should 及時態。遊戲成績同時受操作影響；朗讀必須答對才前進，不能用提交後的 100% 推論首次發音正確率。這兩類在能力表中單獨標示，不用作學科強弱項判斷。

老師跟進清單顯示錯誤次數、受影響學生人數、標準答案、最多三個錯答例子及可用的解說；時態另分動詞／時間提示詞錯誤。預設展開六項，可查看按錯誤次數排序的前 30 項，並透過單元／學生篩選查看其他問題。三位或以上學生出錯時建議小組重教，其餘建議個別確認。歷史答案按交卷時儲存的題目快照分析。

`study_analytics` 由伺服器驗證現有老師身份；學生及匿名不能取得報告。回應不含 PIN、QR token、結餘或未完成題目的答案。使用原有八小時登入 session，沒有加入第三方 AI 服務，分析只讀取資料。兩個 helper function 禁止 anon／authenticated 直接執行。

升級套用 `supabase/migrations/20261208134456_teacher_practice_analytics.sql`；不需重部署 Edge Function。`npm run test:analytics` 有 16 項離線規則檢查，設定私密 TEST_CREDENTIALS_FILE 可加入 HTTP 權限、篩選、比例對帳及不改分驗證。`tests/teacher-analytics-transactions.sql` 驗證加權百分比、重做模式、進步、香港午夜邊界、零分／未交紀錄、錯題組件、範圍及全部歷史批改一致性，臨時資料全部回滾。

## 開發

Node.js 24：

```sh
npm ci
npm run dev
```

開啟 http://127.0.0.1:5175/。開發代理亦連至這個專用 Supabase 測試資料庫，因此測試會留下紀錄。

```sh
npm run build
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm test
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:login
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:study
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:study:p3
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:gifts
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:christmas
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:hair
TEST_CREDENTIALS_FILE=/absolute/private/credentials.json npm run test:study:cooking
```

另有 21 項 PIN 測試涵蓋兩種登入、全部學生身份隔離、錯誤班別／QR、登入鎖定、重設及 session 撤銷。`tests/qr-points.mjs` 的 10 項檢查確認匿名／學生加減分均被拒絕及無扣分副作用；`tests/teacher-points-auth.sql` 完整回滾測試老師 PIN、8 小時／30 天到期、偽造身份、過期／登出 session、老師實際加減分及重試流水。升級先套用 `20261209135659_require_teacher_points_login.sql` 封鎖舊入口，再部署前端。測試須提供本機私密 credential JSON（id、role、class、pin），請勿加入 Git。28 項 API 測試涵蓋輸入驗證、角色權限、重試、退款、已領取狀態、並行名額與庫存模式、流水對帳、登出撤銷。25 項禮物測試核對 11 款名稱、價格、不限量、下架保護、兌換與全數退款，以及午餐 400 + 朋友 150 分的後台核算和重試保護。`tests/gift-transactions.sql` 以完整回滾測試下架禮物退款、有限庫存售罄及只有 450 分時可換 400 分午餐、但不可換 550 分朋友方案。測試只用原有 7A 虛構學生，勿改為真實學生資料庫。

12 月聖誕限定服飾共六款：聖誕格紋裙、聖誕老人裝、馴鹿裝，以及新增的雪人服裝、Christmas Elf（聖誕精靈裝）、Christmas Fairy（聖誕仙子裝）。每套 50 分，按香港時間只限 12 月購買，永久擁有及全年換穿，男女造型均可使用。新服裝使用原有 SVG Avatar 共用元件，保留髮型和任意髮色，並同步顯示於學生帳戶、同學頁及老師 QR 預覽。

新增款式的升級順序：先部署支援新服裝的前端，再套用 `20261208141649_december_snowman_elf_fairy_outfits.sql`，避免舊版先顯示未能繪製的服裝。動漫專區五款為竈門禰豆子、竈門炭治郎、我妻善逸、煉獄杏壽郎及胡蝶忍，每套 70 分，12 月限定購買，永久擁有及全年換穿。部署前端後再套用 `20261208145042_december_demon_slayer_outfits.sql`，用 `collection` 欄位獨立分類。新資料庫的 `supabase/schema.sql` 已包含全部十一款 12 月服飾。無須更改 Edge Function。

聖誕服飾 API 測試在 12 月執行 21 項檢查，包括六款價格、永久擁有、並行重複購買與老師 QR 最新造型；只用 7A 的 student-02，會留下有效購買流水。`tests/christmas-transactions.sql` 另以完整回滾執行 17 項月份邊界、非售賣月份拒絕扣分、偽造日期、跨月份換穿及重試檢查。`tests/christmas-new-outfits.sql` 使用臨時帳戶驗證三款新聖誕服裝 50 分與五款動漫服飾 70 分的後台價格、少 1 分不足、重試只扣一次、男女穿著、保留髮色、全年換穿、QR／同學頁最新造型及身份隔離，全部測試資料均回滾。

髮型 API 測試有 34 項檢查，涵蓋全部免費及付費款、任意髮色、非法輸入、10 分後台價格、並行重試、永久擁有、身份隔離、舊客戶端相容、QR 最新髮色及最新格式備份。只使用原有 7A 虛構學生，會留下 10 款髮型有效購買流水。`tests/hair-transactions.sql` 的 12 項回滾檢查驗證不足 10 分、未解鎖髮型／服飾組合不會先扣分及私密表權限。

自學的 25 項 API 測試涵蓋九組題庫、動詞與時間提示詞雙重批改、0 / 1 / 2 分門檻、香港日期、進步補差額、交卷重試、並行每日上限、達上限繼續練習、身份隔離及流水對帳。另有 12 項 P3 測試核對三組批改、級別紀錄、進步補差額及跨 P3／P5 共用每日額度。只使用原有 7A 虛構學生。`scripts/english-tense-bank.mjs` 及 `scripts/p3-tense-bank.mjs` 是資料庫種子及測試參照，不可在瀏覽器程式中匯入。

練習按後台儲存的班級開放：3B 可見及提交 P3 三組時態、四組 Animal World、五組校園活動、四組序數／日曆及一組日期介詞，共 17 組；5A／5B／5C／5Blue 可見及提交 P5 六組時態、四組烹飪詞彙及兩組 BK5A 文法，及四組 Ch.6 Healthy Eating 詞彙、三組 should / shouldn’t 文法，共 19 組。Animal World、School Events、Ordinal Numbers／Calendar 及 Prepositions 不向 P5 開放。其他年級暫未開放；7A 虛構測試班保留兩級測試權限，共 36 組。已下架的 P5 題庫及歷史保留，舊待交及已交卷重試均由伺服器拒絕，無法再加分。`spark_study_levels` 為清單、開題及交卷提供同一個權限判定，請求內偽造 classId／level／studentId 不會改變資格。轉班後舊的跨級待交練習及已交卷重試亦會被拒絕，已存的歷史及分數維持不變。

`npm run test:study:grades` 需設定同一私密 credentials 檔，10 項 API 檢查使用 3B／5Blue 的唯讀清單及被拒絕的跨級請求，不新增真實學生練習。`tests/study-grade-access.sql` 只暫時調整虛構學生 student-02，32 項檢查涵蓋全部班級、轉班待交、跨級重試、後台權限及無副作用；全部異動回滾。

`npm run test:study:cooking` 的 35 項檢查涵蓋四種格式、完整十詞、隱藏答案／逐字稿、保存題序、10 題批改、並行重試、大小寫、年級限制、備份、音訊完整性與圖片格數。只會為 7A 虛構學生新增練習；3B／5Blue 帳號只讀清單及執行被拒絕的跨級請求。`tests/cooking-transactions.sql` 的 23 項回滾測試以暫時虛構學生驗證 5／6／9／10 題門檻、進步補差額及與時態共用每日 10 分。

`npm run test:study:grammar` 的 28 項 API 檢查涵蓋兩組題目、P5 限制、隱藏可接受答案、保留食譜次序、錯誤格式、批改與同義詞、回應重試及分數流水。只有 7A 虛構學生交卷；真實班級只讀清單及執行被拒絕的跨級請求。`tests/grammar-transactions.sql` 的 20 項斷言以暫時測試學生驗證 5／6／9／10 題門檻、三種中間連接詞、First 的位置、重做補差額及與詞彙／時態共用每日 10 分；所有測試資料回滾。

更新靜態網站後把新 `dist/` 內容同步到 `docs/`，保留 `docs/.nojekyll`，再推上 main。前端沒有伺服器執行需求。

```sh
node scripts/export-qr.mjs /absolute/output/path https://yuetki1999.github.io/Star-Rewarding-/
```

匯出指定班級可在最後加上本機學生 JSON 陣列路徑，欄位為 `id`, `zh`, `en`, `class`, `no`, `token`。工具會輸出可列印 HTML、個人 PNG / SVG 及 CSV 名冊，並逐一驗證 QR 解碼。

腳本產生三個 PNG、三個 SVG 及可列印 HTML，並用 ZXing 解碼核對每個 QR 連結。換 domain 或 repository 名稱後需重新列印 QR。

## 學生首頁和學習紀錄

學生從首頁開始今日任務，或回到最近未交卷的練習。手機底部提供首頁、我的碼、自學、錯題簿和更多。老師版的前四項是首頁、名單、掃碼和分析。自學園地可以按章節或能力篩選。

- 每個年級每天安排三份五題任務，另有一份輪替聆聽及到期重溫。每個課題按最近三個學習日的首份答卷計算答對率，當天重做不改當天的難度。低於 40% 先看圖和示範，40–59% 二選一，60–79% 鞏固，80–99% 換情境。首次 100% 先試應用題，連續兩個學習日全對解鎖進階題。沒有紀錄的課題由五題探索開始。
- 錯題簿按學生和學習項目合併錯題。當日看解說，第 1、3、7、14 天配對、填空、聆聽拼寫和應用。遲了完成按實際成功日順延，重溫答錯翌日重試原階段。四次成功後畢業，普通練習再出錯會重新開始。不另加分。已交卷的舊練習已補收，動詞配錯和朗讀未通過的項目從功能啟用時開始記錄。朗讀不保存音檔或原始辨識文字。
- 個人報告用最近 28 天每份練習每日首次答卷的答對題數除以題數。聆聽及拼寫可同時屬於詞彙等課題。遊戲、重溫和朗讀不計入能力百分比。週一至週日按香港時間計，每週都有成績才比較百分點變化。完成練習、重溫或動詞配對過關均計一個學習日，同日只算一次。
- 願望清單可收藏禮物、服飾和寵物，首頁顯示首選可用商品的儲分差額。禮物按基本價格計，不含額外同行費用。領養寵物會扣除相應積分。夥伴由 1 級開始，每個學習日升 1 級。十二個徽章按學習天數、練習量、全對、聆聽和答對題數解鎖。
- 雲端記住最近未交卷的練習。一般題目的未交答案和題號只在同一瀏覽器分頁內按練習編號暫存，換裝置需要重新填寫。遊戲和朗讀沿用原有雲端進度。跨日不再續做昨天的個人化任務。

舊系統依序套用 `20261212152959_personalised_daily_learning.sql`、`20261213160730_personal_mistake_book.sql`、`20261213160904_student_learning_home.sql` 及 `20261213161020_resume_learning.sql`，已套用的版本請略過。沿用現有登入及 Edge Function。新資料表只透過後台存取。用 `tests/learning-review.sql` 在測試交易檢查任務、權限、重溫、願望和領養，測試會回滾。

題庫變更時，先用 `tests/review-sentences.sql` 取得教材句子和識別碼。錄音為 22.05 kHz 單聲道 MP3，按識別碼前兩位十六進位除以 4 取整數分成 64 組，在 `public/review-audio` 以識別碼對應 Base64 內容，保留舊錄音供已收錄的錯題使用。更新清單雜湊後執行 `npm run test:learning`。

## 老師預覽和批量加減分

- 登入老師帳戶，開啟「學生名單」，在所選學生的卡片按「預覽學生版」。頁頂會顯示班別、學號和姓名，按「結束預覽」返回之前的搜尋結果。此功能讀取開啟時的資料，重新進入可看最新內容。學生無法使用這個功能。
- 預覽不會簽發學生登入憑證、開啟私人對話、改動已讀狀態或開始寵物照顧計時。可瀏覽學習報告、練習目錄、錯題簿、花園和積分等頁面。開始練習、交卷、買賣、改名和換裝等操作停用。
- 老師在「總覽」或「學生名單」按「批量加／減分」，選班別、搜尋姓名或學號，逐一勾選或全選目前結果。轉換篩選條件會保留先前選擇。填寫每人分數及原因後，核對所有姓名及餘額再確認。每批一同入帳，網絡中斷請在原確認頁重試。

## My Pet Garden 寵物花園

學生從首頁的寵物按鈕或「更多」進入。未領養前只開放領養中心。星星雞、月亮兔、小狐狸、小熊貓分別需 10、20、40、60 分，每種可養一隻。先前已領養的寵物不補扣分，照顧時間由更新後學生首次連線起算。原本顯示的預設小雞不算領養。

- 點房間內的寵物選取牠，可以改名、聊天、摸摸、跑跳、添水、一起玩。打牠會失去 30% 快樂並生氣一小時，可道歉。兩隻打架時按「分開牠們」。
- 再點選中的健康寵物可摸摸牠。生病時牠會低頭、發抖、冒汗，積分足夠時，點牠便可開啟買藥確認。把食物、水杯或藥匙拖到嘴邊，或用按鈕逐口餵牠，看看牠吃飽或康復的反應。
- 按「追球跑」或「一起玩」來拋球，也可以購買拔河繩或探險隧道。確認後照顧效果即時生效，關閉動畫會保留效果，互動和「再玩一次」不會額外扣分。
- 糧食 1／3／8 分，玩具 2／4／9 分，分別供應半天、一天及三天。自動餵食機、飲水機、發球機有 3、7、14 天三款。確認購買會立即使用，時間累加，快樂上限 100%。缺糧或缺水滿 24 小時會生病，買藥 3 分可立即康復。
- 食物、飲水或玩耍任一項到期超過 72 小時，寵物便會離家。首兩次由離家時間起完成 10 份已提交的自學練習便可回家，完成的動詞對對碰亦計算。純本機小遊戲及錯題重溫不計。第三次離家由愛護動物機構接走，再養需重新付分領養。

## 後台部署

在上述學習紀錄更新後依序套用 `20261223170404_pet_garden.sql`、`20261223170406_teacher_batch_points.sql`、`20261223170407_teacher_student_preview.sql`、`20261223170600_preview_message_privacy.sql`。老師匯出備份格式 11 新增寵物、購買和批量加減分紀錄。`tests/garden-batch.sql` 以臨時帳戶驗證預覽權限、照顧及離家、付費重試和批量入帳，測試結束會回滾。

`supabase/migrations/20261130082450_initial_student_spark.sql` 是已部署的初始 migration；不要重播或修改，後續變更新增 migration。`supabase/schema.sql` / `scripts/build-migration.mjs` 是初始建構來源。

`supabase/functions/spark-system/index.ts` 為已部署 Edge Function；`lib/api.ts` 指向其公開 URL。更換 Pages owner 時，需要一併更新該函式的 CORS allowlist。新的資料庫須另外建立個人 PIN credential，不能開放免 PIN 的身份選擇器。

相機功能有圖片解碼及 QR 連結測試；仍需在實際 iPhone / Android 上驗收鏡頭、權限和列印卡掃描距離。
