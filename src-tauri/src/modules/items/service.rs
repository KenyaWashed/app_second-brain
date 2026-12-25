// Đọc và ghi bảng items. Mọi thay đổi đều đánh dấu dirty để lần đồng bộ sau đẩy lên.
// Ý nghĩa các cột nằm ở đầu file platform/db.rs.

use crate::platform::db::now_ms;
use rusqlite::{params, Connection, Transaction};
use serde::{Deserialize, Serialize};

/// Một dòng item gửi lên giao diện.
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct StoredItem {
    pub id: String,
    pub kind: String,
    pub data: serde_json::Value,
    pub updated_at: i64,
}

/// Item giao diện gửi xuống để lưu (chưa có updated_at).
#[derive(Deserialize, Debug)]
pub struct NewItem {
    pub id: String,
    pub kind: String,
    pub data: serde_json::Value,
}

/// Lấy mọi item chưa bị xoá.
pub fn list(conn: &Connection) -> rusqlite::Result<Vec<StoredItem>> {
    let mut stmt = conn.prepare("SELECT id, kind, data, updated_at FROM items WHERE deleted = 0 ORDER BY rowid")?;
    let rows = stmt.query_map([], |row| {
        let data_text: String = row.get(2)?;
        Ok(StoredItem {
            id: row.get(0)?,
            kind: row.get(1)?,
            data: serde_json::from_str(&data_text).unwrap_or(serde_json::Value::Null),
            updated_at: row.get(3)?,
        })
    })?;
    rows.collect()
}

/// Thêm hoặc sửa nhiều item trong một lần ghi, đánh dấu cần đẩy lên.
pub fn save(conn: &mut Connection, items: &[NewItem]) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    write_items(&tx, items, now_ms())?;
    tx.commit()
}

/// Đánh dấu xoá các item theo id.
pub fn delete(conn: &mut Connection, ids: &[String]) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    mark_deleted(&tx, ids, now_ms())?;
    tx.commit()
}

/// Thay toàn bộ: item không có trong danh sách mới thì đánh dấu xoá, còn lại thì lưu.
/// Cả hai bước nằm trong một transaction, để hỏng giữa chừng thì không mất item nào.
pub fn replace_all(conn: &mut Connection, items: &[NewItem]) -> rusqlite::Result<()> {
    let now = now_ms();
    let keep: std::collections::HashSet<&str> = items.iter().map(|i| i.id.as_str()).collect();
    let tx = conn.transaction()?;
    let existing: Vec<String> = {
        let mut stmt = tx.prepare("SELECT id FROM items WHERE deleted = 0")?;
        let ids = stmt.query_map([], |row| row.get::<_, String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
        ids
    };
    let to_delete: Vec<String> = existing.into_iter().filter(|id| !keep.contains(id.as_str())).collect();
    mark_deleted(&tx, &to_delete, now)?;
    write_items(&tx, items, now)?;
    tx.commit()
}

/// Nạp dữ liệu mẫu cho máy mới. Giờ sửa đặt ở mốc xa xưa, để lúc đăng nhập đồng bộ trên máy thứ hai,
/// dữ liệu thật từ máy thứ nhất luôn thắng dữ liệu mẫu thay vì bị nó đè lên.
pub fn fill_sample(conn: &mut Connection, items: &[NewItem]) -> rusqlite::Result<()> {
    let rows: i64 = conn.query_row("SELECT COUNT(*) FROM items", [], |r| r.get(0))?;
    if rows > 0 {
        return replace_all(conn, items); // máy đã từng có dữ liệu, chỉ là đã xoá hết
    }
    let tx = conn.transaction()?;
    write_items(&tx, items, SAMPLE_TIME)?;
    tx.commit()
}

const SAMPLE_TIME: i64 = 1;

/// Ghi từng item. Dòng không đổi gì thì để yên: đổi giờ sửa của nó
/// sẽ làm bản cũ ở máy này thắng bản mới hơn của máy khác khi đồng bộ.
fn write_items(tx: &Transaction, items: &[NewItem], now: i64) -> rusqlite::Result<()> {
    for item in items {
        tx.execute(
            "INSERT INTO items (id, kind, data, updated_at, deleted, dirty) VALUES (?1, ?2, ?3, ?4, 0, 1)
             ON CONFLICT(id) DO UPDATE SET kind = ?2, data = ?3, updated_at = ?4, deleted = 0, dirty = 1
             WHERE items.deleted = 1 OR items.kind <> ?2 OR items.data <> ?3",
            params![item.id, item.kind, item.data.to_string(), now],
        )?;
    }
    Ok(())
}

fn mark_deleted(tx: &Transaction, ids: &[String], now: i64) -> rusqlite::Result<()> {
    for id in ids {
        tx.execute("UPDATE items SET deleted = 1, dirty = 1, updated_at = ?2 WHERE id = ?1", params![id, now])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::db::open_in_memory;

    fn item(id: &str, text: &str) -> NewItem {
        NewItem { id: id.into(), kind: "node".into(), data: serde_json::json!({ "text": text }) }
    }

    fn ids(conn: &Connection) -> Vec<String> {
        list(conn).unwrap().into_iter().map(|i| i.id).collect()
    }

    /// Cờ (deleted, dirty) của một dòng.
    fn flags(conn: &Connection, id: &str) -> (i64, i64) {
        conn.query_row("SELECT deleted, dirty FROM items WHERE id = ?1", [id], |r| Ok((r.get(0)?, r.get(1)?))).unwrap()
    }

    /// Giả như mọi dòng đã được đẩy lên.
    fn mark_all_pushed(conn: &Connection) {
        conn.execute("UPDATE items SET dirty = 0", []).unwrap();
    }

    #[test]
    fn sample_rows_are_older_than_anything_real() {
        let mut conn = open_in_memory();
        fill_sample(&mut conn, &[item("a", "mẫu"), item("b", "mẫu")]).unwrap();
        assert!(list(&conn).unwrap().iter().all(|i| i.updated_at == SAMPLE_TIME));
        assert_eq!(flags(&conn, "a"), (0, 1));

        // Sửa một dòng mẫu thì nó thành dữ liệu thật. Nạp mẫu lần nữa trên máy đã có dữ liệu cũng vậy.
        save(&mut conn, &[item("a", "đã sửa")]).unwrap();
        assert!(list(&conn).unwrap().iter().any(|i| i.updated_at > 1_000_000));
        delete(&mut conn, &["a".into(), "b".into()]).unwrap();
        fill_sample(&mut conn, &[item("a", "mẫu")]).unwrap();
        assert!(list(&conn).unwrap()[0].updated_at > 1_000_000);
    }

    #[test]
    fn save_adds_then_edits_and_marks_dirty() {
        let mut conn = open_in_memory();
        save(&mut conn, &[item("a", "v1"), item("b", "v1")]).unwrap();
        mark_all_pushed(&conn);

        save(&mut conn, &[item("a", "v2")]).unwrap();
        let items = list(&conn).unwrap();
        assert_eq!(items.len(), 2);
        assert_eq!((items[0].id.as_str(), items[0].kind.as_str()), ("a", "node"));
        assert_eq!(items[0].data["text"], "v2");
        assert!(items[0].updated_at > 0);
        assert_eq!(flags(&conn, "a"), (0, 1));
        assert_eq!(flags(&conn, "b"), (0, 0));
    }

    #[test]
    fn delete_hides_item_but_keeps_marked_row() {
        let mut conn = open_in_memory();
        save(&mut conn, &[item("a", ""), item("b", "")]).unwrap();
        mark_all_pushed(&conn);

        delete(&mut conn, &["a".into(), "không có".into()]).unwrap();
        assert_eq!(ids(&conn), vec!["b"]);
        assert_eq!(flags(&conn, "a"), (1, 1));

        // Hoàn tác xoá: lưu lại thì item hiện lại.
        save(&mut conn, &[item("a", "")]).unwrap();
        assert_eq!(flags(&conn, "a"), (0, 1));
        assert_eq!(ids(&conn), vec!["a", "b"]);
    }

    #[test]
    fn delete_then_replace_all_keeps_only_new() {
        let mut conn = open_in_memory();
        save(&mut conn, &[item("a", ""), item("b", "")]).unwrap();
        replace_all(&mut conn, &[item("b", ""), item("c", "")]).unwrap();
        assert_eq!(ids(&conn), vec!["b", "c"]);
        // "a" vẫn còn dòng đánh dấu xoá để đồng bộ sang máy khác.
        assert_eq!(flags(&conn, "a"), (1, 1));
        let deleted: i64 = conn.query_row("SELECT COUNT(*) FROM items WHERE deleted = 1 AND dirty = 1", [], |r| r.get(0)).unwrap();
        assert_eq!(deleted, 1);
    }

    #[test]
    fn unchanged_rows_keep_their_time_and_stay_clean() {
        let mut conn = open_in_memory();
        save(&mut conn, &[item("a", "v1"), item("b", "v1")]).unwrap();
        mark_all_pushed(&conn);
        conn.execute("UPDATE items SET updated_at = 5", []).unwrap();

        replace_all(&mut conn, &[item("a", "v1"), item("b", "v2")]).unwrap();
        let items = list(&conn).unwrap();
        assert_eq!((items[0].updated_at, flags(&conn, "a")), (5, (0, 0)));
        assert!(items[1].updated_at > 5);
        assert_eq!(flags(&conn, "b"), (0, 1));
    }

    #[test]
    fn failed_replace_all_deletes_nothing() {
        let mut conn = open_in_memory();
        save(&mut conn, &[item("a", "v1")]).unwrap();
        // Giả lỗi ghi: chèn item "hỏng" thì SQLite từ chối.
        conn.execute_batch("CREATE TRIGGER fail BEFORE INSERT ON items WHEN NEW.id = 'hỏng' BEGIN SELECT RAISE(ABORT, 'đĩa đầy'); END;").unwrap();
        assert!(replace_all(&mut conn, &[item("hỏng", "")]).is_err());
        assert_eq!(ids(&conn), vec!["a"]);
    }
}
