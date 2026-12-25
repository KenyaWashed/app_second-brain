// Trạng thái dùng chung cho mọi lệnh, lib.rs tạo một lần lúc mở app.
// Không giữ khoá SQLite trong lúc chờ mạng: đọc xong thì nhả rồi mới gọi mạng.

use std::path::PathBuf;
use std::sync::Mutex;

/// Kết nối SQLite, thư mục dữ liệu và một HTTP client.
pub struct AppState {
    pub db: Mutex<rusqlite::Connection>,
    pub data_dir: PathBuf,
    pub http: reqwest::Client,
}

/// Đổi lỗi bất kỳ thành chuỗi để gửi lên giao diện.
pub fn to_text<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}
