# Các task đang chạy

Mỗi task một dòng. Chi tiết nằm trong `_ai/tasks/<mã>/`. Chỉ Claude thêm và xoá dòng.
Mã đặt theo việc, không đánh số, ví dụ `TASK-sua-toast`. Trạng thái dùng một trong: `chờ làm`, `đang làm`, `chờ đánh giá`, `đang sửa theo đánh giá`.
Task xong thì chuyển thư mục vào `_ai/archive/` và xoá dòng ở đây.

| Mã | Tên | Ai làm | Trạng thái |
|---|---|---|---|
| TASK-giao-dien-e6 | Giao diện E6, top bar, chia module. Spec gốc ở `docs/superpowers/specs/2026-12-23-giao-dien-e6-design.md` | Claude | chờ đánh giá |
| TASK-gioi-thieu-va-ket-noi-ai | Bỏ thanh tiêu đề trắng, trang giới thiệu, nối AI bằng tài khoản | Claude | chờ đánh giá |
| TASK-suy-nghi-token-va-nhom | Chọn mức suy nghĩ của AI, bớt token mỗi câu, xem chi tiết nhóm trên bản đồ | Claude | chờ đánh giá |
| TASK-tien-do | Trang Tiến độ: việc xếp theo deadline, lịch tháng, đặt và sửa deadline | Claude | chờ đánh giá |
| TASK-ban-do-an-viec-xong | Việc đã xong không hiện trên bản đồ | Claude | chờ đánh giá |
| TASK-news-paper-moi-ngay | News tự lấy paper mới mỗi ngày, có bộ lọc và tóm tắt tiếng Việt | Claude | chờ đánh giá |
| TASK-ban-do-noi-phan-dang-chon | Bản đồ: đứng ở một khung thì thứ phía sau mờ đi, phần đang chọn nổi lên | Claude | chờ đánh giá |
| TASK-ban-do-o-ghi-chu | Bản đồ: ô ghi chú bên phải, AI đọc và gợi ý chỗ xếp vào bộ não | Claude | chờ đánh giá |
| TASK-project-task-luu-tru-ngon-ngu | Nhóm thành Project, Việc thành Task, tự lưu trữ project đã xong, trang AI thành Cài đặt, thêm tiếng Anh | Claude | chờ đánh giá |
| TASK-hop-hoi-theo-kieu-app | Hộp hỏi lại (xoá, đăng xuất) theo kiểu của app thay cho hộp trắng của hệ thống | Claude | chờ đánh giá |
| TASK-khung-moi | Khung mới: năm tab, cột bên, Settings theo mục | Claude | chờ đánh giá |
| TASK-ten-va-bo-nao-mau | Tên bộ não và bộ não mẫu cho người mới | Claude | chờ đánh giá |
| TASK-tro-ly | Trợ lý bên trái Dashboard | Claude | chờ đánh giá |
| TASK-hoi-bo-nao | Thanh hỏi bộ não, thanh ghi chú nhận việc của ô ghi cũ | Claude | chờ đánh giá |
| TASK-thong-bao-windows | Thông báo Windows mỗi sáng | Claude | chờ đánh giá |
| TASK-ghi-chu-ra-lenh-va-nghi-cung | Ghi chú biết sửa bộ não theo lệnh và nghĩ cùng người dùng | Claude | chờ đánh giá |
| TASK-mot-cho-de-app | Một file app và một thư mục data ở thư mục gốc | Claude | chờ đánh giá |
