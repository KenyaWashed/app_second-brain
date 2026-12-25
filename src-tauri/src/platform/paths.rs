// Chọn chỗ lưu dữ liệu app (SQLite, dữ liệu WebView, log).
// Thứ tự ưu tiên:
//   1. Biến môi trường KENYA_DATA_DIR nếu có.
//   2. Máy tính: thư mục "data" cạnh file .exe, nếu ghi được.
//      Bạn để app ở D:\kenyawashed\app_secondbrain\KenyaWashed thì dữ liệu cũng nằm trên D:.
//   3. Thư mục dữ liệu mặc định của hệ điều hành (điện thoại luôn dùng cái này).

use std::path::{Path, PathBuf};
use tauri::Manager;

/// Trả về thư mục dữ liệu đã tạo sẵn và ghi được.
pub fn resolve_data_dir(app: &tauri::AppHandle) -> PathBuf {
    if let Ok(custom) = std::env::var("KENYA_DATA_DIR") {
        let dir = PathBuf::from(custom);
        if is_writable(&dir) {
            return dir;
        }
        eprintln!("[paths] KENYA_DATA_DIR không ghi được, bỏ qua: {}", dir.display());
    }

    #[cfg(desktop)]
    if let Some(dir) = portable_dir() {
        return dir;
    }

    let fallback = app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("data"));
    let _ = std::fs::create_dir_all(&fallback);
    fallback
}

/// Thư mục "data" cạnh file chạy, chỉ dùng khi tạo và ghi được (cài vào Program Files thì không).
#[cfg(desktop)]
fn portable_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let dir = exe.parent()?.join("data");
    if is_writable(&dir) {
        Some(dir)
    } else {
        None
    }
}

/// Thử tạo thư mục và ghi một file nhỏ để chắc chắn ghi được.
fn is_writable(dir: &Path) -> bool {
    if std::fs::create_dir_all(dir).is_err() {
        return false;
    }
    let probe = dir.join(".write-test");
    let ok = std::fs::write(&probe, b"ok").is_ok();
    let _ = std::fs::remove_file(&probe);
    ok
}
