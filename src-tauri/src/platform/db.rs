// Mở file SQLite và tạo bảng. Câu lệnh đọc ghi của từng bảng nằm ở nơi dùng nó.
// Bảng items: mỗi nhánh, nhóm, việc, tin là một dòng, cột data giữ JSON.
//   updated_at: lúc sửa (mili giây), dùng để biết bản nào mới hơn khi đồng bộ.
//   deleted:    1 = đã xoá (giữ dòng lại để máy khác cũng biết mà xoá).
//   dirty:      1 = có thay đổi chưa đẩy lên Supabase.
// Bảng settings: cài đặt app và trạng thái đồng bộ.
// Bảng secrets: key API, token đồng bộ. Chỉ nằm trên máy này, không bao giờ đồng bộ.
// Bảng papers: paper lấy về cho trang News, cột data giữ JSON, day là ngày để xếp. Chỉ là bản chép
//   của thứ có sẵn trên mạng, nên không đồng bộ và mất cũng lấy lại được.

use rusqlite::Connection;
use std::path::Path;

/// Mở (hoặc tạo) file SQLite và tạo bảng nếu chưa có.
pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    // WAL giúp ghi nhanh và an toàn hơn khi app tắt đột ngột.
    conn.pragma_update(None, "journal_mode", "WAL")?;
    create_tables(&conn)?;
    Ok(conn)
}

/// Tạo các bảng còn thiếu, bảng đã có thì giữ nguyên.
fn create_tables(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS items (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            data TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted INTEGER NOT NULL DEFAULT 0,
            dirty INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS papers (
            id TEXT PRIMARY KEY,
            day TEXT NOT NULL,
            data TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        );",
    )
}

/// Thời điểm hiện tại tính bằng mili giây.
pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// SQLite trong bộ nhớ cho test của mọi module, dùng đúng bảng của bản thật.
#[cfg(test)]
pub fn open_in_memory() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    create_tables(&conn).unwrap();
    conn
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creating_tables_again_keeps_data() {
        let conn = open_in_memory();
        conn.execute("INSERT INTO settings (key, value) VALUES ('app', '{}')", []).unwrap();
        create_tables(&conn).unwrap();
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM settings", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 1);
    }
}
