// Lệnh giao diện gọi để đăng nhập và đồng bộ. Lỗi trả về là chuỗi, giao diện hiện thẳng cho người dùng.

use super::service::{self, SyncReport};
use crate::platform::state::AppState;
use tauri::State;

/// Đăng nhập Supabase, lưu refresh token và id người dùng (không lưu mật khẩu).
#[tauri::command]
pub async fn sync_sign_in(state: State<'_, AppState>, email: String, password: String) -> Result<(), String> {
    service::login(&state, &email, &password).await
}

/// Tạo tài khoản. Trả về true nếu vào được ngay, false nếu phải bấm link trong email trước.
#[tauri::command]
pub async fn sync_sign_up(state: State<'_, AppState>, email: String, password: String) -> Result<bool, String> {
    service::register(&state, &email, &password).await
}

/// Đăng xuất trên máy này. Ghi chú trên máy vẫn còn nguyên.
#[tauri::command]
pub async fn sync_sign_out(state: State<'_, AppState>) -> Result<(), String> {
    service::logout(&state).await
}

/// Một lần đồng bộ: làm mới token, kéo về, rồi đẩy lên.
#[tauri::command]
pub async fn sync_now(state: State<'_, AppState>) -> Result<SyncReport, String> {
    service::run(&state).await
}
