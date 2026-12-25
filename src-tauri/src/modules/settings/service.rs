// Cài đặt app là một khối JSON của giao diện, lưu nguyên dưới tên "app".
// Lõi Rust không kiểm tra từng trường, để giao diện thêm trường mới mà không phải sửa ở đây.

use crate::platform::config;
use rusqlite::Connection;
use std::collections::HashMap;

/// Đọc cài đặt app. Chưa có hoặc hỏng thì trả None.
pub fn load(conn: &Connection) -> rusqlite::Result<Option<serde_json::Value>> {
    let raw = config::get_setting(conn, "app")?;
    Ok(raw.and_then(|text| serde_json::from_str(&text).ok()))
}

/// Lưu cài đặt app.
pub fn save(conn: &Connection, settings: &serde_json::Value) -> rusqlite::Result<()> {
    config::set_setting(conn, "app", &settings.to_string())
}

/// Lưu key bí mật đã bỏ khoảng trắng hai đầu; rỗng nghĩa là xoá key.
pub fn save_secret(conn: &Connection, name: &str, value: &str) -> rusqlite::Result<()> {
    config::set_secret(conn, name, value.trim())
}

/// Với mỗi tên, cho biết key đã lưu chưa.
pub fn secret_status(conn: &Connection, names: Vec<String>) -> rusqlite::Result<HashMap<String, bool>> {
    let mut result = HashMap::new();
    for name in names {
        let has = config::get_secret(conn, &name)?.is_some();
        result.insert(name, has);
    }
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::db::open_in_memory;
    use serde_json::json;

    #[test]
    fn settings_round_trip() {
        let conn = open_in_memory();
        assert_eq!(load(&conn).unwrap(), None);
        let settings = json!({ "theme": "dark", "maxTokens": 600, "models": [{ "id": "m1", "name": "Máy nhà" }] });
        save(&conn, &json!({ "theme": "light" })).unwrap();
        save(&conn, &settings).unwrap();
        assert_eq!(load(&conn).unwrap(), Some(settings));
    }

    #[test]
    fn secret_is_trimmed_and_blank_removes_it() {
        let conn = open_in_memory();
        let status = |conn: &Connection| secret_status(conn, vec!["claude".into(), "khác".into()]).unwrap();

        save_secret(&conn, "claude", "  k1 \n").unwrap();
        assert_eq!(config::get_secret(&conn, "claude").unwrap().as_deref(), Some("k1"));
        assert_eq!(status(&conn), HashMap::from([("claude".into(), true), ("khác".into(), false)]));

        save_secret(&conn, "claude", "   ").unwrap();
        assert_eq!(status(&conn), HashMap::from([("claude".into(), false), ("khác".into(), false)]));
    }
}
