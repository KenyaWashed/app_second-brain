# projects: trang Dự án

Thư mục `src/modules/projects/`. Class CSS có tiền tố `pj-`.

## File

- `ProjectsView.tsx`: tên và phần trăm của một nhánh, hàng nút chọn nhánh, bảng ba cột: chưa làm, đang làm, xong. Cuối hàng nút là tab "Lưu trữ".
- `en.ts`: bản tiếng Anh của trang.
- `projects.css`: toàn bộ CSS của trang.

## Cần nhớ

- Nhánh đang xem do `src/App.tsx` giữ (`selectedBranch`), dùng chung với Bản đồ. Đổi ở trang này thì ô ghi trên bản đồ cũng lấy nhánh đó làm chỗ mặc định.
- Chuyển cột bằng nút mũi tên. Không có kéo thả.
- Chuyển cột bằng bàn phím thì con trỏ đi theo task sang cột mới (`focusAfterMove`).
- Trên giao diện, nhóm gọi là project và việc gọi là task. Trong code và dữ liệu vẫn là `Group` và loại `"Việc"`.
- Project đã đóng là project có nút và mọi nút đã xong (`archivedGroupIds` trong `src/core/helpers.ts`). Task của nó rời bảng ba cột và hiện ở tab "Lưu trữ", gom từ mọi nhánh. Không lưu trạng thái này ở đâu: một task chưa xong là project tự mở lại.
- Tab "Lưu trữ" là trạng thái riêng của trang (`archive`), không phải một nhánh. Bảng ba cột lúc đó chỉ ẩn bằng `hidden`, vì `boardRef` còn dùng.
- Phần trăm chỉ tính task, ý tưởng đếm riêng. Con số ở đầu trang tính cả task của project đã đóng.
- Phần đầu trang và hàng nút giống trang News, nhưng mỗi module có CSS riêng. Sửa một bên thì xem bên kia có cần sửa theo không.
- Task thêm ở đây chưa có project. Muốn đặt project thì sang trang Sửa.
- Mỗi task hiện deadline bằng `DueTag` của core. Đặt hay đổi deadline thì mở task đó, hoặc sang trang Tiến độ.

## Test

Chưa có test riêng. Phần trăm và luật đóng project có test trong `tests/helpers.test.ts`.
