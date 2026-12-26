# news: trang News

Thư mục `src/modules/news/`. Class CSS có tiền tố `nw-`.

Trang có ba phần: "Paper mới" là bảng tin paper tự cập nhật, "Cần đọc" và "Đã đọc" là bài của bộ não.
Paper trong bảng tin không phải item: không lên bản đồ, không đồng bộ. Bấm "Lưu để đọc" thì nó mới thành một bài cần đọc.

## File

- `NewsView.tsx`: khung trang, ba phần, dòng lịch, hàng nút lọc, ô sắp xếp, danh sách paper theo ngày, và ô sửa hướng nghiên cứu (`Focus`).
- `PaperRow.tsx`: một paper: tên, tác giả, tóm tắt, tag, số upvote, nút "Lưu để đọc".
- `ReadingList.tsx`: bài cần đọc và bài đã đọc: thêm bằng link hoặc tên, lọc theo chủ đề, đánh dấu đã đọc.
- `papers.ts`: phần tính, không gọi mạng. Gộp paper vừa lấy (`mergeFetched`, `markNoted`), dọn paper cũ (`prunePapers`), chọn ngày cần hỏi (`daysToAsk`), phân loại (`filtersOf`, `venueOf`), sắp xếp, câu gửi AI (`DIGEST_STYLE`, `digestPrompt`) và cách đọc câu trả lời (`readDigest`). Phần đọc một paper đã lưu nằm ở `src/core/paper.ts`.
- `feed.ts`: kho của bảng tin, nằm ngoài React. `refreshFeed` hỏi từng nguồn rồi lưu, `digestFeed` nhờ AI tóm tắt khi người dùng bấm nút, `digestMore` tự tóm tắt tiếp một lượt, `stopFeed` dừng, `useFeed` cho trang đọc.
- `PaperClock.tsx`: lịch tự cập nhật. `src/App.tsx` gắn nó một lần, nên lịch chạy ở mọi trang. Mỗi phút xem một lần: tới giờ thì lấy paper mới, chưa tới giờ thì gọi `digestMore`.
- `en.ts`: bản tiếng Anh cho chữ của trang, kể cả chữ nằm trong hằng (`FILTERS`, `SORTS`, `MARKS`). `NewsView.tsx`, `PaperClock.tsx`, `feed.ts` và `papers.ts` đều nạp nó.
- `news.css`: toàn bộ CSS của trang.

## Paper đi thế nào

- Lõi Rust (`src-tauri/src/modules/papers/`) hỏi nguồn và giữ bảng `papers`. Giao diện gọi qua `fetchPapers`, `loadPapers`, `savePapers` trong `src/core/backend.ts`.
- Một lần cập nhật hỏi lần lượt: Daily Papers của Hugging Face theo từng ngày, danh sách đang hot, paper mới về SLM và về model merging trên arXiv, rồi ghi chú của tác giả trên arXiv (để biết hội nghị).
- Daily Papers là nguồn chính: không lấy được ngày nào thì cả lần cập nhật tính là hỏng. Nguồn khác hỏng thì chỉ có một dòng ghi chú.
- Lấy trọn vẹn thì `prunePapers` bỏ paper đã quá 30 ngày không nguồn nào còn trả về (tính theo `seen`, không theo ngày đăng), rồi lưu một lần. Lần cập nhật hỏng hoặc bị dừng thì không dọn gì: mở app lúc mất mạng sau một tháng mà dọn là mất sạch paper và tóm tắt.
- Sau đó `digest` gửi từng lô 8 paper cho AI đang nối, nhận về tóm tắt tiếng Việt ngắn (một hai câu, tối đa 45 từ), nhãn (`slm`, `merge`, `mine`) và từ khoá cho paper chưa có. Xong lô nào lưu lô đó.
- Một lượt tóm tắt tối đa 48 paper. Còn paper chưa có tóm tắt thì một phút sau `PaperClock` gọi `digestMore` chạy lượt kế, cứ thế tới khi hết. Mở lại app thì làm nốt phần dở.

## Cần nhớ

- Lịch: 8 giây sau khi mở app, rồi mỗi phút xem một lần. Tới giờ là khi đã quá 3 giờ từ lần xong gần nhất (`EVERY_MS`), hoặc 20 phút từ lần hỏng (`RETRY_MS`). Mốc lần xong lưu ở Rust, nên mở app lại trong vòng 3 giờ thì không lấy lại.
- arXiv xin mỗi 3 giây một câu hỏi: mọi lần hỏi arXiv phải đi qua `askArxiv` trong `feed.ts`.
- Hugging Face xếp Daily Papers theo ngày UTC, nên ngày cần hỏi tính bằng `utcDay`, không phải ngày của máy.
- Lần đầu chỉ lấy hai ngày gần nhất có paper (`FIRST_DAYS`). Các lần sau luôn hỏi lại ba ngày gần nhất (`RECENT_DAYS`), cộng các ngày từ ngày mới nhất đang có trở đi, cộng mọi ngày nằm giữa các ngày đang có mà chưa có paper nào, tất cả trong 6 ngày gần đây. Ngày lấy hỏng, hoặc chưa kịp hỏi vì người dùng bấm Dừng, nhờ đó được hỏi lại mà app không phải nhớ gì, tắt app rồi mở lại vẫn vậy. Hai ngày cuối tuần vì thế bị hỏi lại mỗi lần, câu trả lời chỉ là danh sách trống.
- Lưu hỏng thì phần chưa ghi được nằm lại trong `unsaved`, `unsavedGone` (ở `feed.ts`) và được gửi kèm lần lưu kế tiếp. Mọi lần ghi phải đi qua `store`, đừng gọi thẳng `savePapers`.
- arXiv trả về trang không phải Atom thì Rust báo lỗi. arXiv trả về feed mà không có mã nào trong số đã hỏi thì `markNoted` không đánh dấu gì, để lần sau hỏi lại.
- `DIGEST_PER_RUN` (48) chỉ là cỡ một lượt, không còn là trần của một lần cập nhật: mọi paper chưa có tóm tắt đều được gửi dần. Thứ giữ cho token không tốn vô hạn là các giới hạn ở các dòng dưới (`tries`, `failed`, `tried`, `pausedAt`) và nút "Dừng".
- Bấm "Dừng" (lúc đang tóm tắt hay đang lấy paper) thì `hold` thành `stop`: việc tự tóm tắt đứng yên tới lần cập nhật sau, hoặc tới khi người dùng bấm "Tóm tắt tiếp".
- Paper vừa gửi mà không có tóm tắt thì lượt tự động chờ 2 giờ mới gửi lại (`tried`, `COOL_MS`). Lượt kế tới sau một phút, không chờ thì AI trục trặc vài phút là paper đã bị gửi đủ số lần.
- AI trả lời mà không có tóm tắt nào dùng được thì tính như AI báo lỗi: hỏi AI kế tiếp cho lô đó. Hai lô liền không được gì và cả lượt không được paper nào thì là AI đang hỏng: lượt tự động nghỉ 12 giờ, không lô nào bị tính là hỏng, không paper nào bị ghi lần thử.
- `tries` (ghi xuống máy, đủ 3 thì thôi gửi hẳn) chỉ tăng khi có cớ để nghĩ là tại paper: AI tóm tắt các paper khác trong lô mà bỏ nó, hoặc nó từng bị bỏ như vậy và nay nằm trong một lô AI trả lời mà không có tóm tắt nào.
- Lưu tóm tắt hỏng thì lượt sau thử lưu lại trước, chưa lưu được thì chưa hỏi AI thêm.
- Ghi chú trên trang gồm ba phần: của lần cập nhật gần nhất (`fetchNotes`), của lượt tóm tắt gần nhất (`digestNote`), và câu báo đang nghỉ. Mọi chỗ đổi `hold` hay ghi chú phải đi qua `notesFor`.
- Dòng nhắc "N paper chưa có tóm tắt" và chữ trên nút do `waitLine` trong `papers.ts` viết, có test. `digestReady` cho biết lượt tự động kế tiếp còn bao nhiêu paper gửi được. `nextRunShown` tính giờ "lần tới" ghi trên trang.
- Mỗi paper tốn ước chừng 350 token (`TOKENS_PER_PAPER`, trang News ghi số này cho người dùng). Số đo ngày 2026-12-24 qua Claude Code là khoảng 500, lúc tóm tắt còn dài hai tới bốn câu. Chưa đo lại sau khi rút ngắn.
- Paper AI không trả lại tóm tắt thì được ghi một lần thử (`tries`). Đủ 3 lần thì không gửi nữa, nếu không một paper AI luôn từ chối sẽ tốn token ở mọi lượt.
- Mỗi lô, từng AI được hỏi một lần. AI báo lỗi bị đẩy xuống cuối, lỗi hai lô liền thì bỏ nó tới hết lượt. Lô mà không AI nào trả lời thì bỏ qua để đi tiếp, hai lô như vậy liền nhau thì dừng cả lượt.
- Paper nằm trong hai lô hỏng thì lượt tự động không gửi nữa cho tới khi mở lại app (`failed`). Lượt tự động dừng vì hai lô liền không AI nào trả lời thì việc tự tóm tắt nghỉ 12 giờ (`pausedAt`, `PAUSE_MS`), hoặc tới khi người dùng bấm "Tóm tắt tiếp" và được ít nhất một paper. Một lô hỏng lẻ loi thì không nghỉ: đó thường là tại paper, hoặc tại người dùng vừa bấm "Thôi chờ" ở thanh hỏi. Hai thứ này chỉ nằm trong bộ nhớ.
- Chữ gửi xuống Rust không được có nửa ký tự (emoji hay ký hiệu toán bị cắt đôi), nếu không Tauri từ chối cả lệnh. Cắt chữ thì dùng `cut`, đừng dùng thẳng `slice`.
- Paper có `seen` là ngày gần nhất (theo UTC) một nguồn còn trả về nó. Paper cũ vừa rời danh sách hot nhờ đó ở lại thêm 30 ngày, không phải nhờ AI tóm tắt lại khi nó hot trở lại.
- Lệnh `ai_stop` tắt mọi chương trình AI đang trả lời, không phân biệt của ai. Bấm "Thôi chờ" ở thanh hỏi trên bản đồ thì lô đang tóm tắt cũng bị tắt: lô đó tính là một lô hỏng, AI kế tiếp (nếu có) được hỏi, không thì lô bị bỏ qua và lượt chạy tiếp lô sau. Ngược lại, bấm "Dừng" ở trang News cũng tắt câu hỏi đang chờ ở ô ghi.
- Chữ của paper là dữ liệu từ ngoài, có thể chứa lời dụ AI. `DIGEST_STYLE` dặn AI coi đó là dữ liệu, và `readDigest` chỉ nhận mã có trong lô đã hỏi, mỗi mã một lần.
- Lời dặn AI viết tiếng Anh và ngắn để ít token, câu trả lời vẫn là tiếng Việt. Tên trường trong câu trả lời (`vi`, `labels`, `why`, `keys`) phải khớp `readDigest`.
- Mục "Cho nghiên cứu của mình" chỉ có paper AI gắn nhãn `mine`. Hướng nghiên cứu lấy từ `settings.papers.focus`, trống thì `focusFromBrain` đoán từ các nhóm của nhánh có chữ "research" hoặc "nghiên cứu".
- Mục "Hội nghị lớn" dựa vào ghi chú của tác giả (`venueOf`). Tác giả có khi ghi tên hội nghị lúc mới nộp, nên đây không phải danh sách bài đã nhận.
- Mục SLM và Model merging gồm paper tìm theo chủ đề trên arXiv, paper AI gắn nhãn, và paper có chữ khớp `SLM_RE`, `MERGE_RE`.
- Paper lấy từ arXiv tạm có tag là mục phân loại (`cs.LG`, `cs.CL`). `needsKeys` coi đó là chưa có từ khoá, nên AI được nhờ đặt từ khoá thật.
- Mốc cập nhật nằm ở tương lai (đồng hồ máy bị chỉnh lùi) thì `nextRun` coi như chưa có, lịch chạy ngay rồi ghi lại mốc đúng.
- Paper đã lưu vào bài cần đọc được nhận ra bằng link arXiv của nó (`arxivUrl`), không có trường riêng.
- `mergeFetched` giữ nguyên object của paper không đổi. `PaperRow` dùng `memo` dựa vào điều đó, để lúc AI đang tóm tắt chỉ vài dòng phải vẽ lại.
- Bản mở bằng trình duyệt không lấy paper được (phần đó ở Rust). Nó chỉ hiện những gì có trong khoá localStorage `kw-papers-v1`, dùng khi chụp ảnh thử.
- App không tải ảnh thu nhỏ của paper: cửa sổ không được tải nội dung từ máy chủ ngoài (xem `csp` trong `tauri.conf.json`).
- Chữ trong hằng (`FILTERS`, `SORTS`) giữ tiếng Việt, trang gọi `t()` lúc hiện. Thêm hằng có chữ thì thêm bản tiếng Anh vào `en.ts`, vì `tests/i18n.test.ts` không thấy chúng.
- Bước đang chạy, câu lỗi và ghi chú của `feed.ts` được viết bằng ngôn ngữ lúc chúng xảy ra. Đổi ngôn ngữ thì các câu đang hiện giữ nguyên tới lần cập nhật hoặc lượt tóm tắt sau.
- `digestUnsaved` trong `feed.ts` nhớ ghi chú hiện tại có phải câu "chưa lưu được" không. Đừng dò lại bằng chữ của câu, vì chữ đổi theo ngôn ngữ.
- `PaperRow` nhận `lang` chỉ để `memo` vẽ lại dòng khi đổi ngôn ngữ.
- Phần đang xem, mục lọc và cách sắp xếp nằm ngoài component (`kept` trong `NewsView.tsx`), nên sang trang khác rồi quay lại vẫn còn.
- Dán link vào ô thêm bài thì `buildNews` đoán chủ đề từ đường link. Trong app thật, Rust đọc thêm tiêu đề và mô tả của trang.
- Bài đã đọc rời khỏi bản đồ và cây, nhưng vẫn còn ở phần "Đã đọc". Trang này không có nút xoá bài, xoá ở trang Sửa.

## Test

- `tests/papers.test.ts` cho `papers.ts`.
- `tests/paper-feed.test.ts` cho `feed.ts`: mạng, nơi lưu và AI đều là giả, đồng hồ cũng là giả.
- Phần đoán link của ô thêm bài có test trong `tests/routing.test.ts`.
- Phần Rust có test ngay trong `src-tauri/src/modules/papers/service.rs`.
