# News tự lấy paper mới mỗi ngày

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app muốn: trang News có lịch tự cập nhật paper mới nhất theo ngày, bộ lọc giống trang News của kenyawashed (hai ảnh chủ app gửi), mỗi paper có tên, tác giả, tag và tóm tắt bằng tiếng Việt.

- Mở app thì app tự lấy paper mới, nếu lần cập nhật gần nhất đã quá 3 giờ. App đang mở thì cứ 3 giờ lấy lại một lần, đang ở trang nào cũng vậy. Có nút "Cập nhật ngay", có chỗ tắt lịch tự cập nhật, và luôn thấy lần cập nhật gần nhất là lúc nào, lần tới khoảng mấy giờ.
- Paper xếp theo ngày, ngày mới ở trên, mỗi ngày có dòng tên ngày và số paper.
- Bộ lọc: Tất cả, SLM, Model merging, Mỗi ngày, Hội nghị lớn, Hot trên Hugging Face, Cho nghiên cứu của mình. Mỗi nút có số paper. Chọn một mục thì có vài dòng nói mục đó là gì.
- Có ô sắp xếp: mặc định, mới đăng nhất, nhiều upvote nhất.
- Mỗi paper có: tên (bấm để mở bản gốc trên arXiv), tác giả (ba người đầu rồi "+N tác giả"), ngày đăng, nơi làm, tóm tắt tiếng Việt, các tag, số upvote.
- Tóm tắt tiếng Việt do AI đang nối viết, ngắn một hai câu. Chưa nối AI thì hiện tóm tắt tiếng Anh của nguồn, có dấu EN, kèm lời nhắc nối AI. Có chỗ tắt việc tự tóm tắt, có nút dừng khi đang tóm tắt.
- Mọi paper chưa có tóm tắt tiếng Việt đều được tóm tắt dần: mỗi lượt 48 paper, còn thì một phút sau app tự chạy lượt kế, không cần bấm gì. Mở lại app thì làm nốt phần dở. (Sửa ngày 2026-12-24 theo lời chủ app, trước đó mỗi lần cập nhật chỉ tóm tắt 48 paper.)
- Việc tóm tắt không tốn token vô hạn: paper AI bỏ qua 3 lần thì thôi, AI lỗi cả lượt thì việc tự tóm tắt nghỉ 12 giờ hoặc tới khi người dùng bấm thử lại, bấm "Dừng" thì đứng yên tới lần cập nhật sau hoặc tới khi bấm "Tóm tắt tiếp".
- "Cho nghiên cứu của mình" dựa trên hướng nghiên cứu của chủ app. Mặc định lấy từ nhánh Research, sửa được ngay trên trang.
- Bấm "Lưu để đọc" thì paper vào danh sách bài cần đọc và lên bản đồ như bài tự thêm. Danh sách bài cần đọc và bài đã đọc vẫn còn, là hai phần "Cần đọc" và "Đã đọc" cạnh phần "Paper mới".
- Mất mạng hay nguồn lỗi thì giữ danh sách cũ và báo một dòng, không chặn app.
- Paper đã quá 30 ngày không nguồn nào còn trả về thì tự được dọn. Lần cập nhật hỏng thì không dọn gì.
- Dùng được hết bằng bàn phím. Đọc được ở nền tối, nền sáng, từ 390px trở lên.

## Target Files

- `src-tauri/src/modules/papers/` (mới: `mod.rs`, `commands.rs`, `service.rs`)
- `src-tauri/src/modules/mod.rs`, `src-tauri/src/lib.rs`, `src-tauri/src/platform/db.rs`
- `src/core/types.ts`, `src/core/backend.ts`, `src/core/nav.ts`
- `src/modules/news/` (`NewsView.tsx`, `news.css`, và mới: `papers.ts`, `feed.ts`, `PaperClock.tsx`, `PaperRow.tsx`, `ReadingList.tsx`)
- `src/App.tsx`
- `tests/papers.test.ts`, `tests/paper-feed.test.ts` (mới)
- `_ai/arch/news.md`, `_ai/arch/rust.md`, `_ai/arch/core.md`, `_ai/ARCHITECTURE.md`, `_ai/DECISIONS.md`, `_ai/skills/chup-man-hinh/SKILL.md`

## Out of Scope

- Cập nhật khi app đang tắt (tác vụ nền của Windows).
- Ảnh thu nhỏ của paper: app không tải nội dung từ máy chủ ngoài vào cửa sổ.
- Đồng bộ danh sách paper giữa các máy. Paper đã "Lưu để đọc" thì đồng bộ như mọi bài khác.
- Lấy paper trong bản trình duyệt và bản PWA: phần lấy paper nằm trong lõi Rust.
- Danh sách giải thưởng hội nghị chọn bằng tay.
- Đọc toàn văn PDF.

## Required Skills

- `them-module`
- `kiem-tra-va-build`
- `chup-man-hinh`
