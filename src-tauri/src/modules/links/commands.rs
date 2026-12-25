// Lệnh giao diện gọi để đọc và mở link. Lỗi trả về là chuỗi tiếng Việt, giao diện hiện thẳng cho người dùng.

use super::service::{self, LinkInfo};
use crate::platform::state::AppState;
use tauri::State;

/// Tải một link và lấy tiêu đề, mô tả, đoạn chữ đầu trang.
#[tauri::command]
pub async fn link_read(state: State<'_, AppState>, url: String) -> Result<LinkInfo, String> {
    service::read(&state.http, &url).await
}

/// Mở link bằng trình duyệt mặc định. Chỉ nhận http và https.
#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    service::open_in_browser(url)
}
