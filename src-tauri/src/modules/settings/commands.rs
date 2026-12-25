// Lệnh giao diện gọi để đọc và lưu cài đặt, key bí mật. Lỗi trả về là chuỗi, giao diện hiện thẳng cho người dùng.

use super::service;
use crate::platform::state::{to_text, AppState};
use std::collections::HashMap;
use tauri::State;

/// Đọc cài đặt app, chưa có thì trả null.
#[tauri::command]
pub fn settings_get(state: State<'_, AppState>) -> Result<Option<serde_json::Value>, String> {
    let conn = state.db.lock().map_err(to_text)?;
    service::load(&conn).map_err(to_text)
}

/// Lưu cài đặt app.
#[tauri::command]
pub fn settings_save(state: State<'_, AppState>, settings: serde_json::Value) -> Result<(), String> {
    let conn = state.db.lock().map_err(to_text)?;
    service::save(&conn, &settings).map_err(to_text)
}

/// Lưu hoặc xoá (giá trị rỗng) một key bí mật.
#[tauri::command]
pub fn secret_set(state: State<'_, AppState>, name: String, value: String) -> Result<(), String> {
    let conn = state.db.lock().map_err(to_text)?;
    service::save_secret(&conn, &name, &value).map_err(to_text)
}

/// Cho biết các key nào đã lưu. Không bao giờ trả về giá trị key.
#[tauri::command]
pub fn secret_status(state: State<'_, AppState>, names: Vec<String>) -> Result<HashMap<String, bool>, String> {
    let conn = state.db.lock().map_err(to_text)?;
    service::secret_status(&conn, names).map_err(to_text)
}

/// Đường dẫn thư mục dữ liệu, để hiện trong Cài đặt.
#[tauri::command]
pub fn data_dir(state: State<'_, AppState>) -> String {
    state.data_dir.display().to_string()
}
