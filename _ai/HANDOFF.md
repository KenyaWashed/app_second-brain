# Tình hình lần làm gần nhất

- Ngày: 2026-12-28. Người làm: Claude.
- Nhánh git: `dashboard`, chủ app đã đẩy lên GitHub, chưa gộp vào `main`. Phần ghi chú ra lệnh chưa commit.
- Mười bảy task đang chờ Gemini hoặc ChatGPT đánh giá, xem `_ai/TASKS.md`. Năm task mới nhất làm theo `docs/superpowers/plans/2026-12-26-dashboard.md`.

## Đã xong lần này, đã có trong file .exe chủ app đang dùng

- Khung mới: năm tab, cột bên trong Dự án (Dự án, Cây, Sửa), Settings chia năm mục, có nút "Về trang đầu".
- Người mới đặt được tên bộ não và nhận bộ não mẫu tiếng Anh, mỗi lần một bộ khác, xoá được bằng một nút. Người đang dùng giữ tên và dữ liệu cũ.
- Dashboard: trợ lý ở cột trái (hôm nay, ngày mai, quá hạn, nhắc đặt vé), thanh hỏi bộ não ở dưới thay cho ô ghi, thanh ghi chú bên phải nhận hết việc của ô ghi.
- Thông báo Windows mỗi sáng, mặc định tắt, bật ở Settings, mục Trợ lý.

## Mới xong, đã có trong file .exe

- Ghi chú ra lệnh và nghĩ cùng, xem `_ai/tasks/TASK-ghi-chu-ra-lenh-va-nghi-cung/spec.md`. Đã thử trong Chrome ẩn với AI giả lập, và thử lời dặn với Claude Code thật trên dữ liệu bịa. Đã chạy trong app thật trên dữ liệu tạm với Claude Code: lệnh dời ngày đúng 4/4 lần, hoàn tác, hỏi trước khi xoá, nghĩ cùng. Chưa thử với AI khác. Một lần chạy thử, app thử đóng giữa chừng, không có bản ghi lỗi của Windows, các lần sau không lặp lại, chưa rõ vì sao.
- `setup.ps1`, `thay-exe.ps1` và tài liệu chỉ còn dùng `kenyawashed.exe` và `data/` ở thư mục gốc, xem `_ai/DECISIONS.md`. `KenyaWashed/` chờ chủ app xem ghi chú bên trong rồi mới chuyển vào backup.

## File .exe

- Bản đang dùng: build và thay ngày 2026-12-28, sha256 bắt đầu bằng `ffbe446006f62ca6`, ở `kenyawashed.exe`. Chưa ai mở bản này trên dữ liệu thật. `KenyaWashed/KenyaWashed.exe` vẫn là bản cũ, cố ý không thay.
- Bản ngay trước và bản chép `data`: `D:\kenyawashed\backup\2026-12-28-truoc-ghi-chu-ra-lenh`. Trong đó có ghi chú thật và key: không mở, không chép đi đâu.
- Thay app thì dùng `_ai/skills/kiem-tra-va-build/thay-exe.ps1`, app phải đang tắt, chủ app phải đồng ý trước.

## Đã kiểm tra

- `npx tsc --noEmit`: không lỗi. `npm test`: 481 test đạt. `cargo test`: 80 test đạt.
- App thật trên dữ liệu tạm: trang đầu, đặt tên, Dashboard có mẫu, hỏi khi chưa nối AI, xoá mẫu, tắt rồi mở lại vẫn trống. Thông báo Windows hiện sau khi bật, mở lại app không báo lần hai.
- Một agent phụ đã đánh giá cả nhánh, mọi nhận xét đã sửa, xem `review.md` của năm task. Phần sửa sau đánh giá đã thử lại trên app thật: thêm ghi chú, hoàn tác, xoá mẫu, mở lại.
- Ảnh Chrome ẩn ở 1440, 1360, 1100 và 390px, cả hai ngôn ngữ. Câu trả lời của AI trong ảnh là giả lập.

## Chưa kiểm tra

- Thanh hỏi và thanh ghi chú mới với AI thật.
- Tóm tắt paper và gợi ý ghi chú qua ChatGPT, Gemini, OpenRouter, model tự thêm. Mới thử Claude Code, ở bản trước.
- Thanh ngăn trong ô ghi chú chưa kéo bằng chuột thật. Số token mỗi paper (350) là ước chừng.
- Supabase thật, màn hình cảm ứng thật. File cài `KenyaWashed_0.1.2_x64-setup.exe` vẫn là bản cũ.

## Lỗi đã biết

- Tiếng Anh: câu AI trả lời, tóm tắt paper, lỗi từ Rust và ghi chú của bảng tin đã ghi trước lúc đổi ngôn ngữ vẫn là tiếng Việt. Số nhiều viết thẳng ("1 tasks").
- Đọc bảng `papers` hỏng thì bảng tin coi như trống (`loadFeed` trong `src/modules/news/feed.ts`).
- Đổi tài khoản Supabase thì mục đang có không tự đẩy lên. Key và token nằm dạng chữ thường trong SQLite, phải sửa trước khi phát hành, xem `_ai/PHAT-HANH.md`.

## Việc tiếp theo

- Gemini hoặc ChatGPT đánh giá các task. Hết `[BLOCKER]` thì Claude chuyển thư mục task vào `_ai/archive/`.
