# reader: ngăn đọc và ngăn mục lục

Thư mục `src/modules/reader/`. Class CSS có tiền tố `rd-`. Đây là hai ngăn trượt ra từ bên phải, mở được ở mọi trang.

## File

- `Reader.tsx`: ngăn đọc một nhánh, nhóm, việc hoặc tin. File này cũng có khung `Drawer` và các dòng `TaskRow`, `NewsRow` mà mục lục dùng chung.
- `Contents.tsx`: ngăn mục lục: danh sách trang khi cửa sổ hẹp, và cả bộ não dạng danh sách gập mở.
- `reader.css`: CSS của cả hai ngăn.
- `en.ts`: bản tiếng Anh cho chữ của hai ngăn. `Reader.tsx` và `Contents.tsx` nạp nó.

## Cần nhớ

- Trong cửa sổ tự vẽ thanh tiêu đề, hai ngăn bắt đầu dưới top bar để không che ba nút của cửa sổ.
- Cuối ngăn mục lục có nút mở lại trang giới thiệu (`onWelcome`).
- Mở và đóng do `src/App.tsx` quyết định (`readerId`, `contentsOpen`). Ngăn đang mở thì bản đồ chạy chậm lại.
- `Drawer` giữ phím Tab ở trong ngăn, Escape để đóng, và trả con trỏ về chỗ cũ khi đóng.
- Item đang đọc bị xoá ở nơi khác thì ngăn tự đóng.
- Ngăn đọc sửa được trạng thái việc, deadline của việc, xoá việc và đánh dấu bài đã đọc. Các sửa khác thì mở trang Sửa.
- `Drawer` nghe phím ở cửa sổ và chặn mọi phím trừ Tab. Thẻ có thuộc tính `data-keys` (lịch chọn deadline) thì được nhận phím: mũi tên để đi trong lịch, Escape chỉ đóng lịch, Escape lần nữa mới đóng ngăn.
- Thứ tự Tab chỉ tính thẻ có `tabIndex >= 0`, vì lịch dùng `tabIndex = -1` cho các ô ngày không phải ô đang đứng.
- Link chỉ hiện khi là http hoặc https.
- Hai ngăn theo nền của app, kể cả khi mở trên Bản đồ luôn tối.

## Test

Chưa có test riêng.
