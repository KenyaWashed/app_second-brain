// Lệnh giao diện gọi để lấy paper mới và giữ danh sách paper. Lỗi trả về là chuỗi tiếng Việt, giao diện hiện thẳng cho người dùng.

use super::service::{self, Paper, Source, Stored};
use crate::platform::state::{to_text, AppState};
use serde_json::Value;
use tauri::State;

/// Các paper đang giữ trong máy và lúc cập nhật gần nhất.
#[tauri::command]
pub fn papers_list(state: State<'_, AppState>) -> Result<Stored, String> {
    let conn = state.db.lock().map_err(to_text)?;
    service::list(&conn).map_err(to_text)
}

/// Hỏi một nguồn và trả về các paper đọc được. Chỉ tải về, chưa lưu gì.
#[tauri::command]
pub async fn papers_fetch(state: State<'_, AppState>, what: Source) -> Result<Vec<Paper>, String> {
    service::fetch(&state.http, &what).await
}

/// Lưu các paper mới hoặc vừa đổi, bỏ các paper có mã trong `gone`.
/// `at` là lúc vừa cập nhật xong (mili giây). Không gửi thì giữ số cũ.
#[tauri::command]
pub fn papers_save(state: State<'_, AppState>, papers: Vec<Value>, gone: Vec<String>, at: Option<i64>) -> Result<(), String> {
    let mut conn = state.db.lock().map_err(to_text)?;
    service::save(&mut conn, &papers, &gone, at)
}
