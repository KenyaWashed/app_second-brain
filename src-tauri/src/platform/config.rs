// Đọc và ghi cài đặt (bảng settings) và key bí mật (bảng secrets).
// Nằm ở nền vì AI và đồng bộ cũng cần đọc cài đặt và key của mình.

use super::state::{to_text, AppState};
use rusqlite::{params, Connection, OptionalExtension};

/// Đọc một giá trị cài đặt dạng chuỗi.
pub fn get_setting(conn: &Connection, key: &str) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT value FROM settings WHERE key = ?1", params![key], |row| row.get(0)).optional()
}

/// Ghi một giá trị cài đặt dạng chuỗi.
pub fn set_setting(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2",
        params![key, value],
    )?;
    Ok(())
}

/// Đọc một key bí mật.
pub fn get_secret(conn: &Connection, name: &str) -> rusqlite::Result<Option<String>> {
    conn.query_row("SELECT value FROM secrets WHERE name = ?1", params![name], |row| row.get(0)).optional()
}

/// Ghi key bí mật; chuỗi rỗng nghĩa là xoá key.
pub fn set_secret(conn: &Connection, name: &str, value: &str) -> rusqlite::Result<()> {
    if value.is_empty() {
        conn.execute("DELETE FROM secrets WHERE name = ?1", params![name])?;
    } else {
        conn.execute(
            "INSERT INTO secrets (name, value) VALUES (?1, ?2) ON CONFLICT(name) DO UPDATE SET value = ?2",
            params![name, value],
        )?;
    }
    Ok(())
}

/// Đọc cài đặt app (JSON giao diện đã lưu) và chuyển sang kiểu Rust cần dùng.
/// Chưa có hoặc hỏng thì trả giá trị mặc định.
pub fn read_settings<T: serde::de::DeserializeOwned + Default>(state: &AppState) -> Result<T, String> {
    let conn = state.db.lock().map_err(to_text)?;
    let raw = get_setting(&conn, "app").map_err(to_text)?;
    Ok(raw.and_then(|text| serde_json::from_str(&text).ok()).unwrap_or_default())
}

/// Đọc một key bí mật (nhả khoá ngay sau khi đọc).
pub fn read_secret(state: &AppState, name: &str) -> Result<Option<String>, String> {
    let conn = state.db.lock().map_err(to_text)?;
    get_secret(&conn, name).map_err(to_text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::db::open_in_memory;

    #[test]
    fn setting_is_overwritten_not_duplicated() {
        let conn = open_in_memory();
        assert_eq!(get_setting(&conn, "app").unwrap(), None);
        set_setting(&conn, "app", "1").unwrap();
        set_setting(&conn, "app", "2").unwrap();
        assert_eq!(get_setting(&conn, "app").unwrap().as_deref(), Some("2"));
    }

    #[test]
    fn empty_secret_removes_it() {
        let conn = open_in_memory();
        set_secret(&conn, "claude", "k1").unwrap();
        assert_eq!(get_secret(&conn, "claude").unwrap().as_deref(), Some("k1"));
        set_secret(&conn, "claude", "").unwrap();
        assert_eq!(get_secret(&conn, "claude").unwrap(), None);
    }

    #[test]
    fn broken_settings_fall_back_to_default() {
        let conn = open_in_memory();
        set_setting(&conn, "app", "không phải JSON").unwrap();
        let state = AppState { db: conn.into(), data_dir: "".into(), http: reqwest::Client::new() };
        let settings: std::collections::HashMap<String, String> = read_settings(&state).unwrap();
        assert!(settings.is_empty());
    }
}
