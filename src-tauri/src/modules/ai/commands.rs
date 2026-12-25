// Lệnh giao diện gọi để nối AI và hỏi AI. Lỗi trả về là chuỗi tiếng Việt, giao diện hiện thẳng cho người dùng.

use super::connect::{self, Connected, ModelChoice, Status};
use super::oauth;
use super::service::{self, AiReply, AiRequest};
use crate::platform::state::AppState;
use tauri::State;

/// Hỏi AI. provider là "claude" (key riêng), tên một cách nối, hoặc id của một model tự gắn.
#[tauri::command]
pub async fn ai_chat(state: State<'_, AppState>, req: AiRequest) -> Result<AiReply, String> {
    service::chat(&state, &req).await
}

/// Tình trạng của các cách nối mà bản này có.
#[tauri::command]
pub fn ai_status(state: State<'_, AppState>) -> Result<Vec<Status>, String> {
    connect::status(&state)
}

/// Nối một AI. Với ChatGPT và OpenRouter thì chờ tới khi đăng nhập xong trên trình duyệt.
/// other = true là dùng tài khoản khác với tài khoản đã nhớ.
#[tauri::command]
pub async fn ai_connect(state: State<'_, AppState>, id: String, other: bool) -> Result<Connected, String> {
    connect::connect(&state, &id, other).await
}

/// Tắt các chương trình AI đang chạy dở. lib.rs gọi lúc đóng app.
pub fn stop_programs() {
    super::cli::stop_all();
}

/// Thôi chờ câu trả lời: tắt chương trình AI đang chạy trên máy, để nó không tốn thêm token và RAM.
#[tauri::command(async)]
pub fn ai_stop() {
    super::cli::stop_answers();
}

/// Thôi chờ đăng nhập.
#[tauri::command]
pub fn ai_connect_cancel() {
    oauth::cancel();
}

/// Mở cửa sổ đăng nhập của Claude Code hoặc Antigravity.
#[tauri::command]
pub fn ai_cli_login(id: String) -> Result<(), String> {
    connect::open_login(&id)
}

/// Ngắt nối. Trả về lời nhắc, trống nếu không còn gì phải làm.
#[tauri::command]
pub async fn ai_disconnect(state: State<'_, AppState>, id: String) -> Result<String, String> {
    connect::disconnect(&state, &id).await
}

/// Các model chọn được của một cách nối.
#[tauri::command]
pub async fn ai_models(state: State<'_, AppState>, id: String) -> Result<Vec<ModelChoice>, String> {
    connect::models(&state, &id).await
}
