// Lệnh giao diện gọi để đọc và ghi item. Lỗi trả về là chuỗi, giao diện hiện thẳng cho người dùng.

use super::service::{self, NewItem, StoredItem};
use crate::platform::state::{to_text, AppState};
use tauri::State;

/// Danh sách mọi item chưa xoá.
#[tauri::command]
pub fn items_list(state: State<'_, AppState>) -> Result<Vec<StoredItem>, String> {
    let conn = state.db.lock().map_err(to_text)?;
    service::list(&conn).map_err(to_text)
}

/// Thêm hoặc sửa item.
#[tauri::command]
pub fn items_save(state: State<'_, AppState>, items: Vec<NewItem>) -> Result<(), String> {
    let mut conn = state.db.lock().map_err(to_text)?;
    service::save(&mut conn, &items).map_err(to_text)
}

/// Xoá item theo id.
#[tauri::command]
pub fn items_delete(state: State<'_, AppState>, ids: Vec<String>) -> Result<(), String> {
    let mut conn = state.db.lock().map_err(to_text)?;
    service::delete(&mut conn, &ids).map_err(to_text)
}

/// Thay toàn bộ dữ liệu (nhập JSON, dữ liệu mẫu). sample = true là dữ liệu mẫu của lần mở đầu.
#[tauri::command]
pub fn items_replace_all(state: State<'_, AppState>, items: Vec<NewItem>, sample: Option<bool>) -> Result<(), String> {
    let mut conn = state.db.lock().map_err(to_text)?;
    if sample == Some(true) {
        return service::fill_sample(&mut conn, &items).map_err(to_text);
    }
    service::replace_all(&mut conn, &items).map_err(to_text)
}
