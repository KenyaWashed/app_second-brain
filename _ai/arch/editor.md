# editor: trang Sửa

Thư mục `src/modules/editor/`. Class CSS có tiền tố `ed-`.

## File

- `EditView.tsx`: cây để chọn ở một bên, ô sửa ở bên kia, và phần xuất, nhập JSON (toàn bộ dữ liệu dạng chữ) ở cuối trang.
- `en.ts`: bản tiếng Anh cho chữ của trang, kể cả chữ trong hằng (`NO_NAME`, `LEAF_WORD`, `CORNER_WORD`) và câu báo lỗi của `readItems`.
- `editor.css`: toàn bộ CSS của trang.

## Cần nhớ

- Ô chữ lưu khi rời ô hoặc bấm Enter. Nút "Lưu và đóng" đợi ô lưu xong rồi mới đóng. Lưu hỏng thì ô sửa ở lại, chữ vừa gõ còn nguyên.
- Bấm nút khi đang gõ: `keepField` giữ con trỏ ở ô tới lúc nhấc chuột, rồi `saveField` lưu ô trước khi nút chạy. Lưu ngay lúc nhấn chuột thì tên dài làm tiêu đề xuống dòng, nút dời chỗ và cú bấm bị mất.
- Hỏi trước khi xoá nhánh, nhập JSON và về dữ liệu mẫu. Xoá nhóm, việc, tin thì không hỏi, dựa vào Hoàn tác.
- Xoá nhóm không xoá việc bên trong, các việc thành "chưa vào project".
- Nhóm và việc có nhánh không còn tồn tại nằm riêng ở cuối cây (`lost` trong `buildRows`), để không bị mất.
- `readItems` kiểm tra JSON rất chặt. Giữ như vậy: một item hỏng đã lưu có thể làm app không mở lại được.
- Ô sửa việc có ô Deadline (`DueField` của core). JSON nhập vào mà `due` không phải ngày thì `readItems` bỏ trường đó, việc vẫn được nhận.
- Lưu hỏng thì kho dữ liệu đã tự báo ở cuối trang. `track` chỉ chặn lỗi để nó không trôi ra ngoài. Thêm chỗ lưu mới thì cũng phải đi qua `track`.
- Giao diện gọi nhóm là project, việc là task. Giá trị lưu không đổi: ô "Loại" vẫn lưu `Việc` hoặc `Ý tưởng`, ô deploy vẫn lưu `đã deploy` hoặc `chưa deploy`, chỉ chữ hiện ra đi qua `typeLabel` và `t()`.
- Tên mặc định của thứ vừa thêm ("Project mới", "Task mới") lấy theo ngôn ngữ lúc thêm và được lưu như chữ người dùng gõ.
- Item đang chọn do `src/App.tsx` giữ (`editId`), vì ngăn đọc cũng mở trang này.
- Hẹp hơn 1000px thì chỉ hiện cây hoặc ô sửa, có nút "Về cây".

## Test

Chưa có test riêng.
