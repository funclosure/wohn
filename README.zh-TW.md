<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/public/brand/wohn-wordmark-night.svg">
    <img src="web/public/brand/wohn-wordmark.svg" alt="wohn" width="220">
  </picture>
</p>

<p align="center"><a href="README.md">English</a> · 繁體中文</p>

<p align="center"><img src="docs/readme/wohn-room.png" alt="房間：靠著大窗的書桌，桌上擺著代表代理工作階段的毛氈方塊，牆上有看板，畫架上有白板，還有一座翻頁鐘"></p>
<p align="center"><img src="docs/readme/wohn-conversation.png" alt="全螢幕的工作階段：側邊列出所有工作階段（子工作階段排在啟動它的那個底下；分成工作中、桌上、托盤；Rex 標籤），右邊是與房間代理的對話，有工具步驟、編號清單和連結"></p>

https://github.com/user-attachments/assets/d03bfe66-d264-4194-8a5b-dadf094ce657

Wohn 是給你的程式代理工作階段（session）住的 3D 房間：Claude Code、Codex 和 Pi 都行。每個工作階段都是書桌上的一塊毛氈方塊，哪個在哪裡、誰挨著誰、哪個正在忙或在等你，一眼就看得出來。點一下方塊，它的視窗就會在房間上方打開；關掉，你又回到書桌前。

房間有自己的助手，也就是房間的助手（主工作階段）：在你幫它取名之前，它叫 Wohn。它預設在 Claude Code 上執行，也可以換成 Codex 或 Pi。在任何地方按 `/` 就能跟它說話：它可以幫你整理房間、開新的工作階段、在白板上貼便利貼和畫圖，並讓牆上的看板保持最新。

*Wohn* 是德文的「住所」（來自 *wohnen*「居住」、*Wohnung*「公寓」），唸作「vohn」。它也呼應中文的「窩」：一個小小的、溫暖的、屬於你的地方。


## 現在能做什麼

- **每個工作階段都是一塊方塊。** 還沒擺上桌的，會在桌邊的托盤裡等著。把它拖到桌上。要挪動方塊，按住它一下：它會抬起來跟著你走，並標出會落在哪裡（避開其他方塊、檯燈和鍵盤）；放在托盤上就回到托盤。方塊上的按鈕隔著桌子也看得出狀態：在忙時是金色、緩緩呼吸；在等你時是琥珀色、一閃一閃；閒著時不亮。滑鼠移到方塊上，會出現一張小卡片，寫著它現在在做什麼：最新的一步、做了多久、在哪個資料夾，在等你的話還有它問了什麼。工作階段也可以在自己的方塊上方掛一行字，說明正在做的事（`wohn doing`）。
- **打開工作階段。** 點一下方塊，就能看它的對話並傳訊息給它。背景工作階段（`claude --bg`）還附有即時終端機。你在終端機裡跑的互動式工作階段，也能讀取和傳訊息。
- **用 `/` 說話。** 預設傳給主工作階段，打 `@` 可以選任何其他的工作階段。背景工作階段也收得到圖片。
- **在房間裡回覆。** 工作階段要求權限或提問時，左下角會跳出一張小紙條，伴隨一聲輕柔的鈴聲，直接在那裡回答就好：點一個選項、勾選幾個再按 Submit，或自己打字回答（「Type something else」，或「No, and tell Claude what to do differently」）。Wohn 會在工作階段的畫面上按鍵，再讀回畫面確認；沒有成功就會告訴你，終端機也只差一下點擊。
- **工作階段給你看的東西。** 工作階段想讓你看的連結、頁面和檔案，也會以小紙條的形式出現。
- **白板。** 貼上便利貼。房間的助手也能貼自己的，還會在便利貼之間畫箭頭、框框和寫字。
- **牆上的看板。** 主工作階段會把你的 ticket 釘在上面。點一張卡片就能細讀，或把它帶進對話裡。
- **桌上的鍵盤。** 你打字時它會跟著一鍵一鍵地動。
- **窗外的光。** 跟著你選的城市的太陽變化：可搜尋約 1,400 座城市，附地球儀。牆上的翻頁鐘顯示那座城市的時間。
- **坐在桌前的你。** 一個可以換裝的毛氈小人（按 `E`）。可以用自己的眼睛看房間，也可以從肩膀後方看。
- **快速進入一個 session。** 按住 `⌥`，桌上每個方塊會從左到右顯示一個數字；`⌥` 加那個數字就打開它。`⌘K` 列出所有 session（桌上和托盤裡的，以及它們的狀態）：打幾個字篩選，↑↓ 選，Enter 打開（Shift+Enter 會把托盤裡的拿到桌上）。
- **Zen 模式。** 按 `⌘.`（或 `Z`），房間上方疊著的東西就都收起來：名牌、按鈕、小紙條、對話紀錄。再按一次或按 Esc 就回來。需要你的事還是會傳到：鈴聲、閃爍的按鈕，以及角落一個小標記，數著有幾件在等你。
- **截圖標註。** 按 `P`（或從選單點）：把你眼前看到的一切，房間和上面疊著的東西，拍成一張圖，直接用白板的麥克筆在上面畫：隨手畫、框、圈、箭頭、寫字，紅、藍、黑三色。按 Attach（或 Enter），它就像貼上的圖片一樣放進你的對話列（或正開著的對話框），在那裡打字送出。再按一次 P 可以多加一張。按 Esc 丟掉。
- **你的書架。** 左邊牆上：每個 app 或專案一塊小板子（圖示和名字），還有你放上去的書，沒有別的。指著板子會顯示名字；點一下就看到它是什麼、在哪個資料夾、有哪些 session（可以從托盤拿到桌上，或在那裡開一個新的）。指著一本書，它會轉過來露出封面；點一下就看到你寫的一句話和 More on Goodreads。點一下書架、按 `B`（或選單裡的「The shelf」）把書架拉近看，「Add a book」可以放上一本書（輸入 ISBN，書名、作者和封面會從 Open Library 自動帶入，或自己打），「Add a project」從你的資料夾放上一個專案。終端機裡：`wohn shelf add <資料夾>`、`wohn shelf book add <ISBN 或書名>`，兩者都可以用 `rm` 拿下來。
- **沙發。** 在後面的牆邊，你的背後。點一下（或按 `S`）坐上去；再點一下躺下來，仰躺，頭枕在枕頭上。按 `R`（或在沙發上點一下書架上你的書）讀一本書架上的書：你走過去拿下來，坐回沙發上讀；按 `Esc` 放回去。點一下椅子或按 `Esc` 回到桌前。鏡頭會從牆邊越過你的肩膀往下看，桌子和上面的方塊都看得到。
- **佈置房間。** 按 `D`：每個能換的地方都會出現一個小圓點。點一下，選它要變成什麼（木頭、牆、地板、桌子、椅子、桌燈和落地燈以及它們的光、窗外的季節、一盆植物、牆上的畫、門牌、時鐘、沙發），或從下方挑一套現成的風格，一共七套。

## 執行

你需要：

- [Bun](https://bun.sh) 1.4 以上（版本固定在 `mise.toml`）、Node 22 以上（Vite 用它建置頁面），以及 git。
- 已登入、並且執行過一次的 [Claude Code](https://claude.com/claude-code)（讓它第一次啟動時的問題先回答完）。房間的助手預設在它上面執行。
- 想用的話，再加上 [Codex](https://github.com/openai/codex) 或 [Pi](https://pi.dev)（見下面的「代理」）。

Wohn 目前在 macOS 上開發和使用，其他系統也許可以，但還沒試過。

```sh
git clone https://github.com/funclosure/wohn.git
cd wohn
bun install
bun run start        # 建置頁面，並在 http://localhost:5180 提供服務
```

打開 http://localhost:5180。第一次啟動時，Wohn 會建立你房間的資料夾 `~/.wohn`，並在那裡於背景開啟主工作階段。如果 Claude Code 還沒信任那個資料夾，房間裡會出現一張紙條問你（是或否）。啟動之後，主工作階段會跟你打招呼，說你可以請它做什麼。

第一次用？[docs/first-run.md](docs/first-run.md)（英文）帶你走過第一個小時：房間的資料夾、你的第一個代理，以及怎麼告訴房間你想改什麼。

## 代理

Wohn 把三種程式代理的工作階段並排放在一起。每一種都透過它自己的 CLI 找到；Wohn 不會幫你安裝任何東西，也不會幫你登入。

| 代理 | 需要什麼 | 能做什麼 |
|---|---|---|
| **Claude Code** | PATH 上有 `claude`，並且已登入 | 所有工作階段，背景的（`claude --bg`）或在終端機裡的都行。背景的有即時終端機、可以傳圖片，它們的提問也能在房間裡回答。 |
| **Codex** | PATH 上有 `codex`（`npm i -g @openai/codex` 或 `brew install --cask codex`），並用 `codex login` 登入。在 0.178 上確認過。 | Wohn 開的工作階段，透過 Codex 的 app-server（有 daemon 就用它，沒有就用 Wohn 自己的一個，沒人用時會自己結束）。它們要求的核准會以小紙條出現。你在終端機裡跑的工作階段只能讀。 |
| **Pi** | PATH 上有 `pi`（`npm i -g @earendil-works/pi-coding-agent`），並在 Pi 裡設定好模型。在 1.10 上確認過。 | Wohn 開的工作階段，每個都有一個小中繼，伺服器重啟後也還在。 |

- **在某個代理上開工作階段：** `wohn new <名稱> [資料夾] --agent codex`（或 `--agent pi`），或請房間的助手開。
- **換掉房間的助手：** `wohn setup agent codex`（或 `pi`、`claude`）。它會從自己的記憶（`~/.wohn/memory`）和房間在每次切換時寫的交接筆記接著做。如果切換前需要你先同意（例如 Pi 用的是 Claude Pro/Max 的登入），Wohn 會先顯示警告，等你加上 `--yes`。
- **`docs/48-agents.md`** 記錄了每一種怎麼接起來、確認過什麼。

## 你的房間

Wohn 的 repo 裝的是房間能做的事；你的房間是你的，放在 `~/.wohn`，從不放進 repo。更新 Wohn（`git pull`，再執行一次 `bun run start`）不會動到你的房間。

- **`~/.wohn` 是一個 git repository。** 你或主工作階段的每個改動都是一個 commit，訊息寫得很白（「Look: Cabin」、「Part: cat added」）。`wohn history` 列出它們，`wohn undo` 收回最後一個。你也可以直接手動改檔案：Wohn 會看到並 commit。
- **`room.json`**：房間怎麼佈置、你的名字和造型、座右銘、城市；也有房間本身（大小、窗戶、白板、看板、書架和門的位置）和你的設定（看板的卡片從哪來、你自己的快捷鍵）。
- **`rules.md`**：你和主工作階段怎麼合作：你是誰、你希望怎麼被詢問、看板顯示什麼、哪個工作階段做什麼。主工作階段每次啟動時，Wohn 都會把它接在說明最後；兩者不同時，以你的為準。新房間會先放好幾個標題讓你填。
- **`parts/`**：你自己的家具和東西，每個都是一小段 three.js 程式（`docs/29-writing-a-part.md`）。請主工作階段「把沙發換成皮的」，它會把 Wohn 的沙發複製成 `parts/sofa.ts` 再改；請它「在窗台上放一隻貓」，它就寫一個 `parts/cat.ts`。
- **看板**顯示你選的：一個 Linear 專案、GitHub issues、這個資料夾裡的 `board.md`，或什麼都不放（`wohn setup board …`）。
- **`shelf.json` 和 `books.json`**：你的書架。

主工作階段自己的說明（`~/.wohn/main/CLAUDE.md`）每次啟動時都由 Wohn 重新寫出。別在那裡改；你的規則寫在 `rules.md`。

開發時，執行 `bun run server -- --dev`（只有 API）和 `bun run web`（Vite，在 5173 port 熱重載）。`bun run typecheck` 會檢查前後兩端。

## `wohn` 指令

`bin/wohn` 可以從終端機查看和改變房間。主工作階段會用它，你也可以。每個改動都會立刻出現在房間裡。

```sh
wohn ls                       # 所有工作階段、狀態和位置
wohn view                     # 開著的頁面正在看什麼
wohn place <session> [x z]    # 把工作階段擺上桌
wohn tray <session>           # 放回托盤
wohn say <session> <text>     # 跟某個工作階段說話
wohn doing <text>             # 在主工作階段的方塊上方掛一行：正在做什麼
wohn new <name> [folder]      # 開一個背景工作階段
wohn room city Kyoto          # 用哪座城市的太陽照亮房間
wohn dress look cabin         # 佈置房間（不加參數：列出每個部分的選項）
wohn show <link or file>      # 在你面前放一張小紙條
wohn note <text>              # 在白板上貼一張便利貼
wohn draw arrow <from> <to>   # 在便利貼之間畫箭頭
wohn board                    # 把卡片釘到看板上（從 stdin 傳 JSON）
wohn setup                    # 看板的卡片從哪來、你的快捷鍵
wohn setup name <名字>        # 房間助手的名字（它會用新名字接著原本的對話）
wohn rename <session> <名字>  # 工作中 session 的名字（一樣：這輪做完後用新名字接著原本的對話）
wohn block <session> [#rrggbb] [字]   # 它那塊方塊的顏色和螢幕（一兩個字或一個 emoji）；own 換回 Wohn 原本的
wohn history · wohn undo      # 你房間的改動，以及收回最後一個
wohn parts · wohn own sofa    # 你自己的部件；把內建的家具變成你的再改
wohn room shape width 5       # 房間本身：大小、窗戶、東西放哪
wohn page · wohn see <thing>  # 一個沒人在看的頁面，以及裡面某個部件或東西的照片
```

不帶參數執行 `wohn`，可以看到完整清單。

## 怎麼做出來的

- **頁面：** TypeScript、[three.js](https://threejs.org) 和 [xterm.js](https://xtermjs.org)，用 Vite 建置。
- **伺服器：** 只用 Bun 內建的功能。它透過每個代理自己的 CLI（`claude agents`、Codex 的 app-server、Pi 的工作階段）找到你的工作階段，連上背景工作階段，並把你的房間存在 `~/.wohn`（見「你的房間」）。
- **從哪裡來：** 外觀和大部分的手感來自 Wayside，同一位作者做的 3D 小咖啡店。
- **城市資料：** 城市來自 [GeoNames](https://www.geonames.org/)（CC BY 4.0）；地球儀的地圖來自 [Natural Earth](https://www.naturalearthdata.com/)。
- **紀錄：** `docs/` 依序編號，保存了從第一張草圖以來的每個決定和研究。

## 授權

[MIT](LICENSE)。
