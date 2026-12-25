# Đánh giá: Thanh tiêu đề, trang giới thiệu, kết nối AI

- Người đánh giá: chưa có. Theo luật, Gemini hoặc ChatGPT đánh giá phần này.
- Lần soát trong lúc làm: một agent Claude riêng, chỉ đọc code, không phải người viết. Kết quả ở dưới. Lần soát này không thay cho đánh giá của AI khác.

## Nhận xét của lần soát trong lúc làm, ngày 2026-12-24

- [BLOCKER] `src-tauri/src/modules/ai/cli.rs`: Antigravity ở chế độ `request-review` vẫn chạy lệnh và đọc file nếu người dùng đã lưu luật `allow`. Đã thử thật và đúng là như vậy.
- [WARN] `src-tauri/src/modules/sync/service.rs`: đăng xuất giữa lúc đang đồng bộ thì máy lại thành đang đăng nhập.
- [WARN] `src-tauri/src/modules/ai/chatgpt.rs`, `src/core/ui/Connections.tsx`: phiên ChatGPT hết mà nút đăng nhập không hiện lại.
- [WARN] `src/modules/map/Composer.tsx`: AI trả lời chậm thì ô ghi bị khoá tới 150 giây, không bỏ được.
- [WARN] `src-tauri/src/modules/ai/service.rs`: AI trả lời trống mà app tính là thành công, không thử AI tiếp theo.
- [NIT] Bảy điểm nhỏ: tên model Gemini tự chọn không hiện, model đó bị Google bỏ thì không chọn lại, lời báo dùng gói ChatGPT có thể bị sót, người đã đăng nhập bị đẩy qua bước tài khoản, kéo thanh cuộn của ô tìm làm cửa sổ chạy theo, model thêm giữa lúc đăng nhập báo sai là chưa có key, đóng app giữa lúc hỏi thì chương trình AI còn chạy.

## Trả lời của người viết

- Đã sửa cả 12 điểm. Điểm đầu: chạy `agy` với `--settings` (chế độ `strict`, cấm lệnh, file, web, MCP) và chỉ gửi câu hỏi khi nó báo đúng `strict`. Thử lại với luật `allow` có sẵn thì cả lệnh và file đều bị từ chối.
- Còn để lại, ghi trong `_ai/PHAT-HANH.md`: key và token nằm dạng chữ thường trong SQLite, đổi tài khoản Supabase không đẩy lại mục cũ.
