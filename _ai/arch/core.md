# core: phần dùng chung của giao diện

Thư mục `src/core/`, cùng `src/App.tsx` và `src/main.tsx`. Mọi module đều dựa vào đây, nên sửa ở đây là ảnh hưởng mọi trang. Task phải ghi rõ file core trong Target Files.

## File

- `types.ts`: `Branch`, `Group`, `BrainNode`, `NewsItem` (gộp lại là `Item`), `Brain`, `Settings`, `RouteResult`. Bảng `BRANCH_SHAPES`, `STATUS_LABEL`, `TOPICS`. Thêm `Paper`, `PaperAsk`, `PaperPrefs` của bảng tin paper: paper không phải `Item`.
- `store.tsx`: `StoreProvider`, `useStore()`, `newId(prefix)`. Giữ dữ liệu trong bộ nhớ và nhớ đúng một bước hoàn tác. `createQueue` xếp các lần lưu theo thứ tự, `changesBetween` tìm phần khác nhau để hoàn tác và `rewrite` chỉ ghi đúng phần đó.
- `backend.ts`: mọi lệnh gọi xuống Rust. `isTauri()` cho biết đang chạy trong app hay trong trình duyệt. `loadPapers`, `fetchPapers`, `savePapers` là của bảng tin paper.
- `dates.ts`: mọi phép tính ngày của deadline và lịch: `dayKey`, `dueOf`, `addDays`, `monthWeeks` (tuần bắt đầu từ thứ Hai), `groupByDue`, `byDue`, `longDay`, `dayText`, `dueNotice`, `dueFromText` (ngày viết trong một dòng ghi chú). Ngày là chuỗi `2026-12-30` theo lịch của máy.
- `useToday.ts`: ngày hôm nay, tự đổi lúc nửa đêm và khi cửa sổ được mở lại.
- `connections.ts`: các cách nối AI mà bản này có (đọc `edition.json`), `providerOrder` (thứ tự hỏi), `readyProviders`, `hasAi`, `effortOf` (mức suy nghĩ đang dùng của một AI), `modelOf` (model đang chọn của một cách nối, đã bỏ đuôi mức suy nghĩ do bản cũ lưu).
- `routing.ts`: `routeByKeywords`, `guessFromLink`, `routeWithAi`, `settleRoute` (nhánh không còn thì đổi sang chỗ có thật), `askFirstWorking` (hỏi lần lượt từng AI), `errorText`.
- `search.ts`: `searchBrain` tìm theo chữ trong task, project, nhánh, News, ghi chú nháp và paper. Hỏi về ngày (hôm nay, mai, tuần này, trễ) thì task của ngày đó luôn đứng trước. `fitHits` chọn mục gửi cho AI (tối đa 12 mục, 3000 ký tự), `freshHits` đọc lại nguồn của câu trước theo dữ liệu bây giờ.
- `askBrain.ts`: dựng câu hỏi từ các mục tìm được, hỏi AI, đọc số nguồn `[1]` trong câu trả lời. `brainAsText`: tóm tắt cả bộ não, dùng khi không tìm được mục nào khớp rõ.
- `paper.ts`: đọc một paper đã lưu (`cleanPaper`) và link arXiv của nó. Module `news` và thanh hỏi cùng dùng.
- `brainName.ts`: tên bộ não. Hiện tên thì luôn qua `brainNameOf(settings)`.
- `seed.ts`: bộ não mẫu cho người mới. `buildSeedItems` dựng một bộ ngẫu nhiên, `shouldSeed` quyết định có tự nạp không, `clearSamples` xoá mẫu mà giữ mục của người dùng.
- `helpers.ts`: `branchShape`, `leafKind`, `branchPercent`, `branchProgress`, `itemsFromRoute`, `archivedGroupIds` (project đã đóng), `safeUrl`, `assistantPrefs`, `cut` (cắt chữ không để lại nửa ký tự)...
- `nav.ts`: năm tab của top bar (`NAV`: Dashboard, Dự án, Tiến độ, News, Settings) và ba trang trong tab Dự án (`PROJECT_PAGES`: Bảng, Cây, Sửa). `tabOf(view)` cho biết một trang thuộc tab nào. Mã trang không đổi theo tên: Dashboard là `map`, Settings là `ai`.
- `i18n.ts`: hai ngôn ngữ của giao diện. `t("chữ tiếng Việt", ...giá trị)`, `addWords`, `setLang`, `getLang`, `typeLabel`. `en.ts`: bản tiếng Anh của core.
- `layout/SideNav.tsx`: cột bên của Dự án và Settings (tiền tố `sn-`). Cửa sổ hẹp thì cột thành các hàng tab ngang.
- `layout/Topbar.tsx`: top bar và ô tìm nhanh (phím `/`). `layout/WindowButtons.tsx`: ba nút của cửa sổ, và `WindowBar` cho màn hình không có top bar.
- `ui/Marks.tsx`: `BranchMark`, `StatusMark`, `StrandFigure`, `Ridge`. `ui/Icon.tsx`: biểu tượng. `ui/Toast.tsx`: thông báo có nút Hoàn tác.
- `usage.ts`: sổ đếm token AI đã dùng. `aiChat` trong `backend.ts` ghi vào sau mỗi câu hỏi, `useUsage()` cho giao diện đọc, `inMillions` viết số theo M.
- `ui/Confirm.tsx`: hộp hỏi lại trước việc không hoàn tác được (tiền tố `ask`). Nơi cần hỏi gọi `await ask({ title, detail, ok })`, `App.tsx` gắn `ConfirmHost` một lần. Không dùng `confirm()` của trình duyệt: hộp đó màu trắng, lạc khỏi giao diện.
- `ui/Month.tsx`: lịch tháng tự vẽ (tiền tố `mo-`), đi được bằng phím mũi tên, Home, End, PageUp, PageDown. `ui/Due.tsx`: `DueTag` là chữ deadline ngắn, `DueField` là nút mở lịch để đặt, đổi, bỏ deadline (tiền tố `du-`).
- `ui/Form.tsx`: ô có nhãn và dòng báo kết quả (tiền tố `fm-`). `ui/Account.tsx`: tài khoản đồng bộ. `ui/Connections.tsx`: danh sách cách nối AI (tiền tố `cx-`), mỗi AI đã nối có dòng `cx-now` ghi model đang dùng và tài khoản. Trang Settings và trang giới thiệu dùng chung ba thứ này. `ui/Effort.tsx`: ô chọn mức suy nghĩ.
- `styles/`: `tokens.css` (màu), `base.css` (thẻ gốc), `components.css` (`.field`, `.tag`, `.card`, `.pct-bar`, `.page`, `.top`, `.empty`, `.icon-btn`, `button.pri`, `button.ghost`), `index.css` (gộp lại, khai báo Tailwind).

## Cách dùng

- Sửa dữ liệu: `await upsert([item], "Đã đổi ...")`. Có nhãn thì hiện nút Hoàn tác, không có nhãn thì sửa im lặng. Tham số thứ ba chạy sau khi hoàn tác xong, để trả lại thứ nơi gọi đã bỏ đi.
- Sửa cả danh sách theo một luật thì dùng `rewrite(luật, nhãn)`. `replaceAll` xoá mọi mục không có trong danh sách đưa vào, kể cả mục vừa đồng bộ về, nên chỉ dùng cho nhập JSON và về dữ liệu mẫu.
- `upsert` đổi màn hình trước rồi mới lưu. Lưu hỏng thì thông báo ở cuối trang tự báo và hàm ném lỗi. Trang bắt lỗi để trả lại chữ vừa gõ, không cần tự báo thêm.
- Thao tác lưu mới phải đi qua `inTurn` trong `store.tsx`, nếu không hai lần lưu gần nhau có thể đè nhau.
- Tạo item mới thì lấy id từ `newId`, để hai máy không tạo trùng id.
- Mở link ngoài: kiểm tra bằng `safeUrl` trước, rồi gọi `openExternal`.
- Phần trăm của nhánh chỉ tính việc, không tính ý tưởng: dùng `branchPercent`, đừng tự đếm.
- Việc đang làm và đã xong luôn hiện dấu của trạng thái, kể cả khi loại là "Ý tưởng": dùng `leafKind`.

## Hai ngôn ngữ

- Chữ tiếng Việt là khoá: `t("Thêm")` trả "Thêm" hoặc "Add". Thiếu bản dịch thì hiện chữ gốc.
- Khoá phải là chuỗi thường trong ngoặc kép, không phải template. Chỗ có biến thì viết `t("Đã thêm {0}", tên)`. `tests/i18n.test.ts` quét mã nguồn và đỏ khi một khoá chưa có bản tiếng Anh.
- Bản dịch nằm cạnh nơi dùng: `src/core/en.ts` và `src/modules/<tên>/en.ts`, file chính của module `import "./en"` một lần.
- Gọi `t()` lúc vẽ, không gọi ở đầu file: ngôn ngữ đổi được khi app đang chạy. Hằng số chứa chữ (`NAV`, `STATUS_LABEL`, `EFFORTS`...) giữ chữ tiếng Việt, nơi hiện mới gọi `t(hằng số)`. Test không tự tìm ra các chữ này, thêm hằng số thì thêm bản dịch bằng tay.
- Giá trị đã lưu hoặc đem so sánh không đổi theo ngôn ngữ: loại `"Việc"`, chủ đề `"Tin tức"`, `"đã deploy"`, `by: "từ khoá"`. Chỉ dịch lúc hiện. Loại của nút hiện qua `typeLabel`.
- `StoreProvider` gọi `setLang(settings.lang)` ngay trong lúc vẽ, trước mọi trang con. Đổi cài đặt là cả app vẽ lại bằng ngôn ngữ mới.
- Tên tháng và tên ngày bằng tiếng Anh do `toLocaleDateString("en-GB")` viết, xem `monthTitle` và `longDay` trong `dates.ts`.
- Lời dặn AI, câu AI trả lời, tóm tắt paper và lỗi từ lõi Rust không dịch.

## Cần nhớ

- Cửa sổ trên Windows và Linux không có thanh tiêu đề của hệ điều hành. Rust đặt `window.__KENYA_FRAME__`, rồi `WindowButtons.tsx` đặt `data-frame` trên thẻ `html`. Lúc đó `<main>` là chỗ cuộn, không phải cả cửa sổ, và ngăn bên phải bắt đầu dưới top bar (`--frame-top`).
- Màn hình nào phủ cả cửa sổ thì phải có `WindowBar`. Vùng kéo cửa sổ là `data-tauri-drag-region="deep"`, nút và ô nhập bên trong vẫn bấm được.
- Thứ tự hỏi AI chỉ tính ở `providerOrder`: gói trả tháng, key Claude, OpenRouter, rồi model dự phòng. `settings.aiFirst` đưa một AI lên đầu.
- Lời dặn AI ở `routing.ts` (`ROUTE_STYLE`) và `askBrain.ts` (`STYLE`, `WHOLE_STYLE`) viết tiếng Anh và rất ngắn để ít token. Thêm chữ vào đó là thêm tiền cho mọi câu hỏi. Tên trường viết tắt trong câu trả lời (`pid`, `sum`, `dep`...) phải khớp chỗ đọc ở cùng file.
- `routeWithAi` và `askAboutBrain` nhận thêm hàm `stopped`: người dùng thôi chờ rồi thì không hỏi AI kế tiếp nữa.
- `brainAsText` bỏ bớt việc đã xong khi danh sách quá dài, và phải ghi rõ đã bỏ bao nhiêu, nếu không AI trả lời như thể các việc đó không có.
- Thông báo ở cuối trang đọc biến `--side` trên thẻ `html`: bề rộng của bảng đang đứng bên phải. Trang nào có bảng như vậy thì tự đặt và tự bỏ.
- `updateSettings` lưu hỏng thì quay về bản đã lưu được gần nhất (`savedRef`), không phải bản ngay trước, vì bản ngay trước có thể cũng chưa lưu được.
- `Branch.color` là số thứ tự của hình trong `BRANCH_SHAPES`, không phải màu.
- `src/App.tsx` có một hàm `sync` dùng cho cả hai đồng hồ (5 phút, và 20 giây sau mỗi lần sửa). Kéo về được gì thì nó đọc lại dữ liệu.
- Thông báo lỗi (`is-error`) không tự biến mất khi dữ liệu được đọc lại.
- Khoá localStorage `kw-items-v1`, `kw-settings-v1`, `kw-papers-v1` chỉ dùng khi chạy trong trình duyệt. `kw-side-v1` nhớ cột bên đang mở hay thu gọn, dùng ở cả hai nơi: Cây nhớ riêng vì cần khung rộng.
- Deadline đọc qua `dueOf`, không đọc thẳng `node.due`: giá trị từ máy khác hoặc JSON nhập vào có thể không phải ngày.
- `ASK_STYLE` giải thích dấu `@` là deadline, và `askAboutBrain` chỉ kèm dòng "Today" khi có việc mang deadline, để câu hỏi thường không tốn thêm token.
- `Settings.papers` có thể thiếu ở bản cài đặt cũ. Đọc qua `paperPrefs` trong `src/modules/news/papers.ts`.
- `src/App.tsx` nghe phím Escape: đứng ở trang khác Dashboard thì về Dashboard. Không làm gì khi đang gõ trong ô, khi ngăn đọc, ngăn mục lục, hộp hỏi hay lịch đang mở (chúng dùng Escape để đóng).
- `src/App.tsx` gắn `PaperClock` của module news một lần, để lịch lấy paper chạy ở mọi trang.
- Ô chọn ngày nằm trong ngăn đọc phải có `data-keys`: `Drawer` của reader chặn mọi phím trừ Tab, trừ khi phím rơi vào thẻ có thuộc tính đó.
- `guessFromLink` ghi sẵn id nhánh của bộ não chủ app (`comp`, `personal`, `research`, `learn`, `notice`). Bộ não khác không có chúng, nên gọi qua `routeByKeywords`: hàm này kiểm tra rồi dò từ khoá của các nhánh đang có.
- Mục mẫu mang `sample: true`. `upsert` trong `store.tsx` là chỗ duy nhất bỏ dấu đó khi người dùng sửa mục. Dấu nằm trong dữ liệu của mục nên đồng bộ mang theo.
- Mẫu chỉ tự nạp khi kho trống và cả `seeded` lẫn `welcomed` đều chưa bật. Thêm điều kiện khác thì chạy lại `tests/seed.test.ts`: lỗi ở đây là mẫu quay lại sau khi xoá.
- Màu trong CSS phải lấy từ biến trong `tokens.css`, `tests/architecture.test.ts` kiểm tra. Cần màu trong suốt thì dùng `color-mix(in srgb, var(--bg) 60%, transparent)`.
- Tailwind chỉ quét `src/` và `index.html`. Màu Tailwind chỉ có các tên khai báo trong `styles/index.css`.

## Test

`tests/i18n.test.ts`, `tests/nav.test.ts`, `tests/store.test.ts`, `tests/connections.test.ts`, `tests/helpers.test.ts`, `tests/routing.test.ts`, `tests/brain-search.test.ts`, `tests/seed.test.ts`, `tests/brain-name.test.ts`, `tests/dates.test.ts`, `tests/architecture.test.ts`.
