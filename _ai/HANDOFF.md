# Tình hình lần làm gần nhất

- Ngày: 2026-12-27. Người làm: Claude.
- Nhánh git: `dashboard`, chưa đẩy lên, chưa gộp vào `main`.
- Mười sáu task đang chờ Gemini hoặc ChatGPT đánh giá, xem `_ai/TASKS.md`. Năm task mới nhất làm theo `docs/superpowers/plans/2026-12-26-dashboard.md`.

## Đã xong lần này, đã có trong file .exe chủ app đang dùng

- Khung mới: năm tab, cột bên trong Dự án (Dự án, Cây, Sửa), Settings chia năm mục, có nút "Về trang đầu".
- Người mới đặt được tên bộ não và nhận bộ não mẫu tiếng Anh, mỗi lần một bộ khác, xoá được bằng một nút. Người đang dùng giữ tên và dữ liệu cũ.
- Dashboard: trợ lý ở cột trái (hôm nay, ngày mai, quá hạn, nhắc đặt vé), thanh hỏi bộ não ở dưới thay cho ô ghi, thanh ghi chú bên phải nhận hết việc của ô ghi.
- Thông báo Windows mỗi sáng, mặc định tắt, bật ở Settings, mục Trợ lý.

## Dọn chỗ để app, chưa commit

- `setup.ps1`, `thay-exe.ps1` và tài liệu chỉ còn dùng `kenyawashed.exe` và `data/` ở thư mục gốc, xem `_ai/DECISIONS.md`. `KenyaWashed/` chờ chủ app xem ghi chú bên trong rồi mới chuyển vào backup.

## File .exe

- Bản đang dùng: build ngày 2026-12-27, thay cùng ngày, sha256 bắt đầu bằng `d2a7a15cce964565`, ở `KenyaWashed/KenyaWashed.exe` và `kenyawashed.exe`. Chưa ai mở bản này trên dữ liệu thật.
- Bản ngay trước và bản chép hai thư mục `data`: `D:\kenyawashed\backup\2026-12-27-truoc-dashboard`. Trong đó có ghi chú thật và key: không mở, không chép đi đâu.
- Thay app thì dùng `_ai/skills/kiem-tra-va-build/thay-exe.ps1`, app phải đang tắt, chủ app phải đồng ý trước.

## Đã kiểm tra

- `npx tsc --noEmit`: không lỗi. `npm test`: 465 test đạt. `cargo test`: 80 test đạt.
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
