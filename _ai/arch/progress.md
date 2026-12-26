# progress: trang Tiến độ

Thư mục `src/modules/progress/`. Class CSS có tiền tố `pg-`.

## File

- `ProgressView.tsx`: lịch tháng bên trái, danh sách việc theo deadline bên phải. Bấm một ngày thì bên phải chỉ còn việc của ngày đó và ô thêm việc cho ngày đó.
- `en.ts`: bản tiếng Anh cho chữ của trang, kể cả tên mục trong `GROUPS` và chữ trạng thái trong `KIND_WORD`.
- `progress.css`: toàn bộ CSS của trang.

Lịch và ô chọn ngày nằm ở core vì nhiều trang dùng: `src/core/ui/Month.tsx`, `src/core/ui/Due.tsx`, phần tính ở `src/core/dates.ts`.

## Cần nhớ

- Deadline là trường `due` của việc, dạng `2026-12-30`, chỉ có ngày, không có giờ. Luôn đọc qua `dueOf`, vì giá trị từ máy khác hoặc từ JSON nhập vào có thể hỏng.
- Các mục của danh sách do `groupByDue` chia: quá hạn, hôm nay, trong 7 ngày tới, sau đó, chưa có deadline, đã xong. Việc đã xong không bao giờ tính là quá hạn.
- Mọi thứ đã xong đều nằm ở mục "Đã xong", kể cả khi không có deadline (đứng cuối mục). Bỏ chúng ra thì bấm "Đánh dấu xong" là việc biến mất khỏi trang.
- Ý tưởng chưa có deadline và chưa bắt đầu thì không nằm trong danh sách. Ý tưởng đang làm, hoặc có deadline, thì có.
- "Hôm nay" lấy từ `useToday`, tự đổi lúc nửa đêm và khi cửa sổ được mở lại.
- Mục "Chưa có deadline" hiện 6 việc đầu, mục "Đã xong" gập sẵn. Có nút hiện thêm.
- Đổi deadline bằng bàn phím thì con trỏ đi theo việc đó sang mục mới (`focusNext`). Đánh dấu xong bằng bàn phím thì con trỏ sang việc nằm kề, vì việc vừa xong đã xuống mục "Đã xong" đang gập. Riêng khi đang xem một ngày, dòng đó vẫn còn trong danh sách của ngày (xuống cuối), nên con trỏ đi theo nó.
- Lịch (`Month.tsx`) chỉ hẹn đưa con trỏ vào ô ngày khi phải sang tháng khác. Ngày cần tới nằm trong tháng đang hiện thì nó gọi `focus` ngay. Đừng đổi về hẹn cho mọi trường hợp: hẹn mà không có lần vẽ nào thì lần vẽ sau đó lịch giật con trỏ khỏi ô đang gõ.
- Mỗi ô ngày hiện tối đa vài việc, phần còn lại là "+N task". Bấm ô ngày để xem hết.
- Hẹp hơn 1000px thì lịch đứng trên, danh sách đứng dưới. Trên điện thoại ô ngày chỉ còn dấu trạng thái.
- Quá hạn nhận ra bằng dấu tam giác cảnh báo và chữ "Quá N ngày", không bằng màu.

## Test

Chưa có test riêng. Phần tính ngày có test trong `tests/dates.test.ts`.
