# Tình hình lần làm gần nhất

- Ngày: 2026-12-25. Người làm: Claude.
- Mười task đang chờ Gemini hoặc ChatGPT đánh giá, xem `_ai/TASKS.md`. Mới nhất: TASK-project-task-luu-tru-ngon-ngu.

## Đã xong lần này

- TASK-project-task-luu-tru-ngon-ngu, chưa có ai đánh giá, chưa có trong file .exe: giao diện gọi nhóm là project, việc là task (dữ liệu không đổi). Project xong hết tự đóng, rời bảng Dự án và bản đồ, nằm ở tab "Lưu trữ" của trang Dự án. Trang AI thành Cài đặt, có mục Ngôn ngữ và Nền. Tiếng Anh: `t()` trong `src/core/i18n.ts`, bản dịch ở các file `en.ts`, cách dùng ở `_ai/arch/core.md`.
- Thanh ghi chú, thêm sau: AI đọc cả loạt dòng trong một câu hỏi và gợi ý deadline (`notesAi.ts`), gợi ý được lưu lại. Ô đếm token ở góc dưới phải (`UsageBox.tsx`, `src/core/usage.ts`), `ai_chat` trả thêm `tokens`.
- Trang AI: mỗi AI đã nối có hai dòng "Model" và "Tài khoản" (`src/core/ui/Connections.tsx`). Model đã trả lời câu gần nhất được nhớ trong sổ token. Chưa có ai đánh giá phần này.
- Bản đồ: ô ghi to hơn (680 x 64px, chữ 15px), cùng thanh tên nhánh đứng giữa khoảng trống bên trái thanh ghi chú, ô token không còn che thanh tên nhánh. Chỉ sửa `map.css` và `COMPOSER_REST`. Chưa có ai đánh giá.
- Mọi trang khác Bản đồ: bấm Escape thì về Bản đồ (`src/App.tsx`), trừ lúc đang gõ hay đang mở ngăn, hộp hỏi, lịch. Chưa có ai đánh giá.
- News, sau lượt đánh giá 3: AI trả lời hỏng thì nghỉ 12 giờ chứ không gọi lại mỗi phút, paper vừa gửi hỏng chờ 2 giờ mới gửi lại, lưu hỏng thì lưu lại trước khi hỏi AI thêm.

## File .exe

- Bản đang dùng: build ngày 2026-12-25, sha256 bắt đầu bằng `a4bdef7e5518c176`, đã thay vào `KenyaWashed/KenyaWashed.exe` và `kenyawashed.exe`. Chưa có project, task, lưu trữ, tiếng Anh. Có đủ: mờ nền, thanh ghi chú có thanh ngăn kéo được, DL gợi ý sửa được bằng lịch, ô token, hộp hỏi mới.
- Bản ngay trước và bản chép hai thư mục `data`: `D:\kenyawashed\backup\2026-12-25-truoc-esc-ve-ban-do` (các bản trước nữa nằm cùng thư mục `backup`). Trong đó có ghi chú thật và key: không mở, không chép đi đâu.
- Lần sau thay app thì dùng `_ai/skills/kiem-tra-va-build/thay-exe.ps1`, app phải đang tắt.

## Đã kiểm tra

- `npx tsc --noEmit`: không lỗi. `npm test`: 403 test đạt (sau task ngôn ngữ). `cargo test`: 77 test đạt ở lần trước, lần này không đụng Rust nên không chạy.
- Task ngôn ngữ: ảnh bản trình duyệt ở 1440px, bảy trang tiếng Anh nền tối, trang Dự án, tab Lưu trữ và trang Cài đặt ở cả hai ngôn ngữ, tab Lưu trữ ở 390px. Chưa bấm đổi ngôn ngữ bằng tay, chưa chạy app thật.
- Ô ghi mới: ảnh ở 1360, 1100 và 1920px, thanh ghi chú mở và đóng, đang gõ, đang mở bảng nhóm.
- App thật, bản `16c77ed7`, dữ liệu tạm: 5 dòng ghi chú tốn 1 câu hỏi Claude Code, 2757 token (số AI báo), dòng tiêu đề bị bỏ qua, 3 việc có hạn gợi ý, mở lại trang không hỏi AI lại.
- Ảnh trang Bản đồ ở 1440, 1360, 1100, 720 và 390px, đứng yên và có chuyển động. Bấm và gõ thật trong Chrome ẩn.
- App thật trên dữ liệu tạm: bản đồ mờ nền đúng, 8 lệnh vẽ. Claude Code đọc 2 dòng ghi chú và gợi ý đúng nhánh, thêm được. Hộp hỏi mới hiện, Escape thì thôi. News tự tóm tắt 24 paper mà không bấm gì, bấm Dừng thì 85 giây sau không tự chạy lại.
- Ba task mới đã qua agent phụ đánh giá. Task bản đồ mờ nền và task ghi chú đã sửa theo, xem `review.md`.

## Chưa kiểm tra

- TASK-hop-hoi-theo-kieu-app chưa có ai đánh giá, `review.md` còn là mẫu trống.
- Phần deadline gợi ý, sổ token, ô token và thanh ngăn kéo được chưa có ai đánh giá. Thanh ngăn mới thử kéo bằng sự kiện giả trong Chrome ẩn và bằng phím, chưa kéo bằng chuột thật.
- Tóm tắt paper và gợi ý ghi chú qua ChatGPT, Gemini, OpenRouter, model tự thêm. Mới thử Claude Code.
- Số token mỗi paper (350) là ước chừng, chưa đo lại sau khi rút ngắn tóm tắt.
- Từ trước: Supabase thật, màn hình cảm ứng thật. File cài `KenyaWashed_0.1.2_x64-setup.exe` vẫn là bản cũ.

## Lỗi đã biết

- Tiếng Anh: câu AI trả lời, tóm tắt paper, lỗi từ Rust và ghi chú của bảng tin đã ghi trước lúc đổi ngôn ngữ vẫn là tiếng Việt. Số nhiều viết thẳng ("1 tasks").
- Thanh ghi chú: bấm "Hoàn tác" sau khi thêm thì mục rời bộ não nhưng dòng không trở lại thanh ghi chú. Luật bấm mới ở `scene/pick.ts`, phần đọc và phần thêm trong `NotesPanel.tsx` chưa có test đơn vị.
- `src/core/routing.ts` còn cắt chữ bằng `slice`, chữ có emoji đúng chỗ cắt thì lệnh hỏi AI bị lõi Rust từ chối. Nên chuyển `cut` vào `src/core/helpers.ts`.
- Đọc bảng `papers` hỏng thì bảng tin coi như trống (`loadFeed` trong `src/modules/news/feed.ts`).
- Từ trước: đổi tài khoản Supabase thì mục đang có không tự đẩy lên. Key và token nằm dạng chữ thường trong SQLite, phải sửa trước khi phát hành, xem `_ai/PHAT-HANH.md`.

## Việc tiếp theo

- Build file .exe mới và thay cho chủ app khi chủ app đồng ý.
- Gemini hoặc ChatGPT đánh giá mười task. Hết `[BLOCKER]` thì Claude chuyển thư mục task vào `_ai/archive/`.
