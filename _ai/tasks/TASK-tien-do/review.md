# Đánh giá: Trang Tiến độ và deadline

- Người đánh giá lượt 1: agent phụ của Claude, chỉ đọc code, không phải phiên đã viết code. Vẫn chờ Gemini hoặc ChatGPT đánh giá theo đúng luật.
- Đã chạy (người viết chạy): `npx tsc --noEmit` không lỗi, `npm test` 337 test đạt.
- Agent đã kiểm: phép tính ngày không trộn giờ máy với giờ quốc tế, giá trị deadline hỏng không làm sập trang, đồng hồ "hôm nay" không rò, lịch đi đúng bằng bàn phím qua ranh giới tháng, ngăn đọc vẫn giữ Tab và Escape.
- Chưa kiểm tra được trong lượt này: bố cục 390px và nền sáng, agent chỉ đọc CSS. Người viết đã xem các cỡ đó bằng ảnh.
- Số dòng là của bản trước khi sửa.

## Nhận xét, lượt 1

- [WARN] `src/core/ui/Month.tsx:49`: đứng ở thứ Hai bấm Home (hoặc Chủ nhật bấm End) thì cờ hẹn đưa con trỏ vào lịch cứ bật mãi. Lần vẽ lại sau đó lịch giật con trỏ khỏi ô đang gõ, ví dụ ô "Thêm việc" ở trang Tiến độ. Cách sửa: ngày cần tới đã có trên lưới thì gọi focus ngay, chỉ hẹn khi phải đổi tháng.
- [WARN] `src/modules/progress/ProgressView.tsx:159`: bấm "Tất cả việc" bằng bàn phím thì nút bị gỡ, bàn phím rơi về đầu trang. Cách sửa: đưa bàn phím về cột việc.
- [WARN] `src/core/dates.ts:142`: việc đã xong mà không có deadline bị bỏ khỏi mọi mục. Bấm "Đánh dấu xong" ở mục "Chưa có deadline" thì việc biến mất khỏi trang, số ở đầu trang không khớp mục "Đã xong". Cách sửa: cho chúng vào cuối mục "Đã xong".
- [NIT] `src/modules/reader/Reader.tsx:264`: đọc thẳng `item.due` để hiện chữ "Deadline", không qua `dueOf`. Giá trị hỏng thì vẫn hiện chữ đó.
- [NIT] `src/modules/reader/Reader.tsx:265`: đóng ngăn đọc khi lịch đang mở rồi mở lại đúng việc đó thì lịch vẫn mở sẵn.
- [NIT] `src/core/routing.ts:340`: dòng "Today" được gửi kèm cả khi chỉ việc đã xong có deadline, lúc đó dữ liệu không có dấu `@` nào, chỉ tốn token.
- [NIT] `_ai/arch/progress.md:19`: tài liệu lệch code ở hai chỗ: chỗ đứng của bàn phím sau khi đánh dấu xong, và ý tưởng đang làm chưa có deadline.

## Nhận xét của người viết khi thử app thật

- [WARN] `src/core/layout/topbar.css`: trong cửa sổ app (có ba nút cửa sổ ở cuối top bar), bề rộng từ 1010 tới 1100px thì bảy tên trang đè lên nhau. Bản trình duyệt không có ba nút đó nên chụp ảnh không thấy. Cách sửa: với `data-frame`, từ 1190px trở xuống thu khoảng cách và ô tìm lại một nấc.

## Trả lời của người viết, lượt 1

- Đã sửa tất cả 8 mục.
- Việc đã xong không có deadline: chốt cho vào cuối mục "Đã xong". Mục này gập sẵn nên trang không dài thêm. Test trong `tests/dates.test.ts` đã đổi theo.
- Đang xem một ngày mà đánh dấu xong bằng bàn phím thì con trỏ nay đứng lại ở chính việc đó, vì dòng vẫn ở nguyên chỗ.
- Top bar: số 1190 đo trên app thật ngày 2026-12-24. Thêm trang nữa thì phải đo lại.

## Nhận xét, lượt 2

Một agent phụ khác của Claude đọc lại code sau khi sửa. Bảy mục của lượt 1 đã sửa hẳn. Riêng top bar còn hai chỗ, tài liệu còn một câu:

- [WARN] `src/core/layout/topbar.css:200`: luật mới chỉ thu ô tìm khi không gõ. Lúc gõ, ô tìm nở từ 120 lên 280px, ăn gần hết chỗ vừa dành ra, nên ở cửa sổ 1001 tới 1160px tên trang lại bị ép vào nhau.
- [WARN] `src/core/layout/topbar.css:196`: lề của nút trang giảm còn 8px nhưng vạch vàng của trang đang mở vẫn lùi vào 14px mỗi bên, nên vạch ngắn hơn chữ, tên "AI" gần như mất vạch.
- [NIT] `_ai/arch/progress.md:20`: câu "dòng đó vẫn ở nguyên chỗ" không đúng, việc vừa xong xuống cuối danh sách của ngày. Con trỏ vẫn theo đúng việc đó nên hành vi không sai.

## Trả lời của người viết, lượt 2

- Đã sửa cả ba. Lúc gõ, ô tìm chỉ nở ra phần còn trống của cửa sổ (`clamp` theo bề rộng cửa sổ). Vạch vàng lùi vào 8px theo lề mới.
- Đo lại trên app thật sau khi sửa lượt 1: ở 1190, 1100, 1010 và 1001px các tên trang cách nhau ít nhất 19px và không chạm ô tìm. Dưới 1000px hàng tên trang ẩn như cũ.
