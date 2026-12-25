// Phần nền mà mọi module đều được dùng. Module không gọi module khác, cần dùng chung thì đưa vào đây.
//   db.rs     - mở SQLite, tạo bảng, lấy giờ hiện tại
//   config.rs - đọc và ghi cài đặt, key bí mật
//   edition.rs - bản này nối sẵn máy chủ nào, bật cách nối AI nào (edition.json)
//   paths.rs  - chọn thư mục dữ liệu (ưu tiên cạnh file app, ví dụ ổ D:)
//   state.rs  - trạng thái dùng chung của app, đổi lỗi thành chữ

pub mod config;
pub mod db;
pub mod edition;
pub mod paths;
pub mod state;
