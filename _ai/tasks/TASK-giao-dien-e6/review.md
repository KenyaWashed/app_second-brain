# Đánh giá: Giao diện E6, top bar, chia module

- Người đánh giá: bốn agent Claude riêng, không viết code của task. Gemini và ChatGPT chưa xem.
- Phạm vi: core và kho dữ liệu, các trang, form và Rust, trang Bản đồ. Tổng cộng 49 nhận xét, có vài cái trùng nhau.
- Đã chạy: lệnh kiểm tra và ảnh chụp ghi trong `_ai/HANDOFF.md`.
- Chưa kiểm tra được: đồng bộ với Supabase thật, gọi AI bằng key thật, màn hình cảm ứng thật.

## Nhận xét nặng, đã sửa

- [BLOCKER] `src/core/store.tsx`: mở app mà không đọc được dữ liệu thì hiện bộ não trống, thêm một việc rồi hoàn tác là xoá hết. Nay app dừng ở màn hình báo lỗi.
- [BLOCKER] `src/core/store.tsx`: hoàn tác ghi lại cả kho nên đè bản mới hơn ở máy khác. Nay chỉ ghi phần khác nhau.
- [BLOCKER] `src/App.tsx`: đồng bộ sau khi sửa kéo dữ liệu về nhưng màn hình không đọc lại, lần sửa sau xoá mất phần vừa kéo.
- [BLOCKER] `src/core/layout/topbar.css`: trên điện thoại, kết quả tìm tràn ra ngoài mép trái.
- [BLOCKER] `src/modules/map/map.css`: trên điện thoại, dán link dài thì nút "Thêm vào bộ não" nằm ngoài màn hình.
- [BLOCKER] `src/modules/map/MapView.tsx`: mở thẻ nháp ở cửa sổ hẹp thì cảnh 3D nhảy lên dưới top bar và mất hết tên.
- [BLOCKER] CSS và shader viết màu thẳng, trái luật. Nay nằm trong `tokens.css` và `shaders.ts`, có test giữ luật cho CSS.

Các nhận xét [WARN] và [NIT] cũng đã sửa.

## Để lại

- [WARN] Đổi tài khoản Supabase thì mục đang có không tự đẩy lên tài khoản mới. Lỗi có từ trước, xem `_ai/HANDOFF.md`.
- [WARN] Dòng JSON hỏng trong SQLite được đọc thành `null`. Lỗi có từ trước, xem `_ai/HANDOFF.md`.
