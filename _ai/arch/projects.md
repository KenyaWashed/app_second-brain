# projects: trang Dự án

Thư mục `src/modules/projects/`. Class CSS có tiền tố `pj-`.

## File

- `ProjectsView.tsx`: tên và phần trăm của một nhánh, hàng nút chọn nhánh, bảng ba cột: chưa làm, đang làm, xong.
- `projects.css`: toàn bộ CSS của trang.

## Cần nhớ

- Nhánh đang xem do `src/App.tsx` giữ (`selectedBranch`), dùng chung với Bản đồ. Đổi ở trang này thì ô ghi trên bản đồ cũng lấy nhánh đó làm chỗ mặc định.
- Chuyển cột bằng nút mũi tên. Không có kéo thả.
- Chuyển cột bằng bàn phím thì con trỏ đi theo việc sang cột mới (`focusAfterMove`).
- Phần trăm chỉ tính việc, ý tưởng đếm riêng.
- Phần đầu trang và hàng nút giống trang News, nhưng mỗi module có CSS riêng. Sửa một bên thì xem bên kia có cần sửa theo không.
- Việc thêm ở đây chưa có nhóm. Muốn đặt nhóm thì sang trang Sửa.
- Mỗi việc hiện deadline bằng `DueTag` của core. Đặt hay đổi deadline thì mở việc đó, hoặc sang trang Tiến độ.

## Test

Chưa có test riêng. Phần trăm có test trong `tests/helpers.test.ts`.
