// Lõi Rust của app Kenyawashed second brain. File này chỉ ghép các phần lại, không chứa logic:
//   platform/ - phần nền dùng chung: SQLite, cài đặt, đường dẫn, trạng thái app
//   modules/  - mỗi thư mục một tính năng, trong đó:
//                 commands.rs là các lệnh giao diện gọi qua invoke()
//                 service.rs  là phần xử lý, test được mà không cần mở app
// Thêm lệnh mới thì viết trong commands.rs của module rồi đăng ký ở dưới.

mod modules;
mod platform;

use modules::{ai, items, links, papers, settings, sync};
use platform::{db, paths, state::AppState};
use std::sync::Mutex;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

/// Khởi động app: mở cơ sở dữ liệu, tạo cửa sổ chính, đăng ký các lệnh.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let data_dir = paths::resolve_data_dir(app.handle());
            println!("[app] thư mục dữ liệu: {}", data_dir.display());

            let conn = db::open(&data_dir.join("brain.sqlite"))?;
            let http = reqwest::Client::builder()
                .user_agent(concat!("KenyawashedSecondBrain/", env!("CARGO_PKG_VERSION")))
                .timeout(std::time::Duration::from_secs(60))
                .build()?;
            app.manage(AppState { db: Mutex::new(conn), data_dir: data_dir.clone(), http });

            create_main_window(app, &data_dir)?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            items::commands::items_list,
            items::commands::items_save,
            items::commands::items_delete,
            items::commands::items_replace_all,
            settings::commands::settings_get,
            settings::commands::settings_save,
            settings::commands::secret_set,
            settings::commands::secret_status,
            settings::commands::data_dir,
            ai::commands::ai_chat,
            ai::commands::ai_stop,
            ai::commands::ai_status,
            ai::commands::ai_connect,
            ai::commands::ai_connect_cancel,
            ai::commands::ai_cli_login,
            ai::commands::ai_disconnect,
            ai::commands::ai_models,
            links::commands::link_read,
            links::commands::open_url,
            papers::commands::papers_list,
            papers::commands::papers_fetch,
            papers::commands::papers_save,
            sync::commands::sync_sign_in,
            sync::commands::sync_sign_up,
            sync::commands::sync_sign_out,
            sync::commands::sync_now,
        ])
        .build(tauri::generate_context!())
        .expect("không khởi động được app")
        .run(|_, event| {
            if let tauri::RunEvent::Exit = event {
                ai::commands::stop_programs();
            }
        });
}

/// Tạo cửa sổ chính bằng code (không khai báo trong tauri.conf.json) để chỉ định
/// thư mục dữ liệu của WebView2 nằm cạnh dữ liệu app, không rơi vào ổ C:.
fn create_main_window(app: &mut tauri::App, data_dir: &std::path::Path) -> tauri::Result<()> {
    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::default());

    #[cfg(desktop)]
    let builder = builder
        .title("Kenyawashed")
        .inner_size(1360.0, 860.0)
        .min_inner_size(900.0, 600.0)
        .data_directory(data_dir.join("webview"));

    // Trên Windows và Linux, thanh trên cùng của app tự làm thanh tiêu đề (kéo, thu nhỏ, phóng to, đóng),
    // nên bỏ thanh trắng của hệ điều hành. macOS giữ khung gốc vì ba nút của nó nằm bên trái.
    // Biến __KENYA_FRAME__ báo cho giao diện biết mà vẽ các nút, xem src/core/layout/WindowButtons.tsx.
    #[cfg(any(windows, target_os = "linux"))]
    let builder = builder.decorations(false).shadow(false).initialization_script("window.__KENYA_FRAME__ = true;");

    #[cfg(mobile)]
    let _ = data_dir;

    builder.build()?;
    Ok(())
}
