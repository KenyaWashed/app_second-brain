// Một lần đồng bộ, làm đơn giản cho dễ debug:
//   1. Làm mới token đăng nhập.
//   2. Kéo về các dòng máy khác đã đẩy kể từ lần kéo trước, bản nào mới hơn thì thắng.
//   3. Đẩy lên các dòng trên máy có thay đổi (dirty).
// Module này tự đọc ghi bảng items bằng câu SQL riêng, không nhờ module items.
// Bảng trên Supabase tạo bằng file supabase/schema.sql.

use crate::platform::config::{get_setting, read_secret, read_settings, set_secret, set_setting};
use crate::platform::db::now_ms;
use crate::platform::edition::edition;
use crate::platform::state::{to_text, AppState};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::async_runtime::Mutex;

/// Phần cài đặt mà đồng bộ cần.
#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
struct SyncSettings {
    supabase_url: String,
    supabase_anon_key: String,
}

/// Bản phát hành có máy chủ sẵn thì dùng máy chủ đó, không thì dùng địa chỉ người dùng tự nhập.
fn load_settings(state: &AppState) -> Result<SyncSettings, String> {
    let ready = edition();
    if !ready.cloud_url.is_empty() {
        return Ok(SyncSettings { supabase_url: ready.cloud_url.clone(), supabase_anon_key: ready.cloud_anon_key.clone() });
    }
    read_settings(state)
}

/// Kết quả một lần đồng bộ, gửi lên giao diện.
#[derive(Serialize, Debug)]
pub struct SyncReport {
    pub pushed: usize,
    pub pulled: usize,
    pub at: i64,
}

/// Token nhận được sau khi đăng nhập hoặc làm mới.
#[derive(Debug)]
struct Session {
    access_token: String,
    refresh_token: String,
    user_id: String,
}

/// Một dòng dùng khi đồng bộ, có cả cờ deleted.
#[derive(Debug)]
struct SyncRow {
    id: String,
    kind: String,
    data: Value,
    updated_at: i64,
    deleted: bool,
}

/// Một dòng trên bảng brain_items của Supabase.
#[derive(Deserialize, Debug)]
struct RemoteRow {
    id: String,
    kind: String,
    data: Value,
    updated_at: i64,
    deleted: bool,
    synced_at: String,
}

const PAGE_SIZE: usize = 500;

/// Đăng nhập, đăng xuất và đồng bộ chạy lần lượt. Đăng xuất giữa lúc đang đồng bộ thì lần đồng bộ đó
/// ghi lại token mới, và máy lại thành đang đăng nhập.
static TURN: Mutex<()> = Mutex::const_new(());

/// Đăng nhập Supabase, lưu refresh token và id người dùng (không lưu mật khẩu).
pub async fn login(state: &AppState, email: &str, password: &str) -> Result<(), String> {
    let _turn = TURN.lock().await;
    let settings = load_settings(state)?;
    let session = sign_in(&state.http, &settings, email.trim(), password).await?;
    let conn = state.db.lock().map_err(to_text)?;
    store_login(&conn, &session).map_err(to_text)
}

/// Tạo tài khoản. Trả về true nếu đăng nhập luôn được, false nếu Supabase đòi xác nhận email trước.
pub async fn register(state: &AppState, email: &str, password: &str) -> Result<bool, String> {
    let _turn = TURN.lock().await;
    let settings = load_settings(state)?;
    let url = check_settings(&settings)?;
    let body = json!({ "email": email.trim(), "password": password });
    let answer = call_auth(&state.http, &format!("{url}/auth/v1/signup"), &settings.supabase_anon_key, body).await?;
    match read_signup(&answer)? {
        Some(session) => {
            let conn = state.db.lock().map_err(to_text)?;
            store_login(&conn, &session).map_err(to_text)?;
            Ok(true)
        }
        None => Ok(false),
    }
}

/// Đăng xuất: xoá phiên trên máy, rồi báo Supabase huỷ phiên đó. Mất mạng thì máy này vẫn đăng xuất.
pub async fn logout(state: &AppState) -> Result<(), String> {
    let _turn = TURN.lock().await;
    let settings = load_settings(state)?;
    let Some(token) = read_secret(state, "sync_refresh")? else { return Ok(()) };
    {
        let conn = state.db.lock().map_err(to_text)?;
        forget_login(&conn).map_err(to_text)?;
    }
    if let Ok(session) = refresh(&state.http, &settings, &token).await {
        let url = check_settings(&settings)?;
        let call = state.http.post(format!("{url}/auth/v1/logout?scope=local")).header("apikey", &settings.supabase_anon_key).bearer_auth(session.access_token);
        let _ = call.send().await;
    }
    Ok(())
}

fn forget_login(conn: &Connection) -> rusqlite::Result<()> {
    set_secret(conn, "sync_refresh", "")?;
    set_setting(conn, "sync_user", "")?;
    set_setting(conn, "sync_since", "")
}

/// Ghi nhớ lần đăng nhập mới. Tài khoản mới thì kéo lại từ đầu.
fn store_login(conn: &Connection, session: &Session) -> rusqlite::Result<()> {
    set_secret(conn, "sync_refresh", &session.refresh_token)?;
    set_setting(conn, "sync_user", &session.user_id)?;
    set_setting(conn, "sync_since", "")
}

/// Một lần đồng bộ: làm mới token, kéo về, rồi đẩy lên.
pub async fn run(state: &AppState) -> Result<SyncReport, String> {
    let _turn = TURN.lock().await;
    let settings = load_settings(state)?;
    let refresh_token = read_secret(state, "sync_refresh")?.ok_or("chưa đăng nhập đồng bộ")?;
    let since = {
        let conn = state.db.lock().map_err(to_text)?;
        get_setting(&conn, "sync_since").map_err(to_text)?.unwrap_or_default()
    };

    // 1. Làm mới token và lưu refresh token mới ngay (token cũ hết hiệu lực sau khi dùng).
    let session = refresh(&state.http, &settings, &refresh_token).await?;
    {
        let conn = state.db.lock().map_err(to_text)?;
        set_secret(&conn, "sync_refresh", &session.refresh_token).map_err(to_text)?;
    }

    // 2. Kéo về trước, để thay đổi mới hơn từ máy khác không bị máy này ghi đè.
    let (remote_rows, newest) = pull(&state.http, &settings, &session, &since).await?;
    let pulled = {
        let conn = state.db.lock().map_err(to_text)?;
        let mut changed = apply_pulled(&conn, &remote_rows).map_err(to_text)?;
        if since.is_empty() {
            changed += drop_untouched_samples(&conn, &remote_rows).map_err(to_text)?;
        }
        set_setting(&conn, "sync_since", &newest).map_err(to_text)?;
        changed
    };

    // 3. Đẩy lên những gì máy này đã sửa.
    let dirty = {
        let conn = state.db.lock().map_err(to_text)?;
        dirty_rows(&conn).map_err(to_text)?
    };
    push(&state.http, &settings, &session, &dirty).await?;
    {
        let mut conn = state.db.lock().map_err(to_text)?;
        mark_clean(&mut conn, &dirty).map_err(to_text)?;
    }

    println!("[sync] kéo về {pulled}, đẩy lên {}", dirty.len());
    Ok(SyncReport { pushed: dirty.len(), pulled, at: now_ms() })
}

/// Kiểm tra cài đặt đủ chưa, trả về địa chỉ đã bỏ dấu "/" cuối.
fn check_settings(s: &SyncSettings) -> Result<String, String> {
    let url = s.supabase_url.trim().trim_end_matches('/').to_string();
    if !url.starts_with("https://") {
        return Err("chưa nhập Project URL của Supabase (bắt đầu bằng https://)".into());
    }
    if s.supabase_anon_key.trim().is_empty() {
        return Err("chưa nhập anon key của Supabase".into());
    }
    Ok(url)
}

/// Đăng nhập bằng email và mật khẩu.
async fn sign_in(http: &reqwest::Client, s: &SyncSettings, email: &str, password: &str) -> Result<Session, String> {
    let url = check_settings(s)?;
    let body = json!({ "email": email, "password": password });
    request_token(http, &format!("{url}/auth/v1/token?grant_type=password"), &s.supabase_anon_key, body).await
}

/// Đổi refresh token cũ lấy token mới (Supabase cấp refresh token mới mỗi lần).
async fn refresh(http: &reqwest::Client, s: &SyncSettings, refresh_token: &str) -> Result<Session, String> {
    let url = check_settings(s)?;
    let body = json!({ "refresh_token": refresh_token });
    request_token(http, &format!("{url}/auth/v1/token?grant_type=refresh_token"), &s.supabase_anon_key, body).await
}

/// Lấy token từ API đăng nhập của Supabase.
async fn request_token(http: &reqwest::Client, endpoint: &str, anon_key: &str, body: Value) -> Result<Session, String> {
    read_session(&call_auth(http, endpoint, anon_key, body).await?).ok_or_else(|| "Supabase không trả token, thử lại sau".into())
}

/// Gọi API tài khoản của Supabase, đổi lỗi thành câu dễ hiểu.
async fn call_auth(http: &reqwest::Client, endpoint: &str, anon_key: &str, body: Value) -> Result<Value, String> {
    let response = http
        .post(endpoint)
        .header("apikey", anon_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("không kết nối được Supabase: {e}"))?;
    let status = response.status();
    let value: Value = response.json().await.map_err(|e| format!("Supabase trả về dữ liệu lạ: {e}"))?;
    if !status.is_success() {
        return Err(explain_auth(status.as_u16(), &value));
    }
    Ok(value)
}

fn read_session(value: &Value) -> Option<Session> {
    Some(Session {
        access_token: value["access_token"].as_str()?.to_string(),
        refresh_token: value["refresh_token"].as_str()?.to_string(),
        user_id: value["user"]["id"].as_str()?.to_string(),
    })
}

/// Đọc kết quả tạo tài khoản. None là tài khoản đã tạo nhưng còn chờ xác nhận email.
/// Email đã có người dùng thì Supabase không báo lỗi mà trả danh sách identities trống.
fn read_signup(value: &Value) -> Result<Option<Session>, String> {
    let user = if value["user"].is_object() { &value["user"] } else { value };
    if user["identities"].as_array().is_some_and(|all| all.is_empty()) {
        return Err("email này đã có tài khoản, bạn bấm Đăng nhập nhé".into());
    }
    Ok(read_session(value))
}

fn explain_auth(status: u16, value: &Value) -> String {
    match value["error_code"].as_str().unwrap_or("") {
        "invalid_credentials" => "email hoặc mật khẩu không đúng".into(),
        "email_not_confirmed" => "bạn chưa xác nhận email, mở hộp thư và bấm vào link trước nhé".into(),
        "user_already_exists" | "email_exists" => "email này đã có tài khoản, bạn bấm Đăng nhập nhé".into(),
        "weak_password" => "mật khẩu này dễ đoán quá, đặt dài hơn hoặc thêm số nhé".into(),
        "email_address_invalid" | "validation_failed" => "email chưa đúng, bạn xem lại nhé".into(),
        "signup_disabled" => "máy chủ này đang tắt việc tạo tài khoản mới".into(),
        "over_email_send_rate_limit" | "over_request_rate_limit" => "thử nhiều lần quá, chờ vài phút rồi làm lại nhé".into(),
        _ => {
            let msg = value["error_description"].as_str().or_else(|| value["msg"].as_str()).unwrap_or("đăng nhập thất bại");
            format!("Supabase: {msg} (mã {status})")
        }
    }
}

/// Kéo các dòng có synced_at mới hơn `since`, theo từng trang 500 dòng.
/// Trả về các dòng và synced_at lớn nhất đã thấy.
async fn pull(http: &reqwest::Client, s: &SyncSettings, session: &Session, since: &str) -> Result<(Vec<SyncRow>, String), String> {
    let url = check_settings(s)?;
    let mut rows = Vec::new();
    let mut newest = since.to_string();
    let mut offset = 0;
    loop {
        let mut request = http
            .get(format!("{url}/rest/v1/brain_items"))
            .header("apikey", &s.supabase_anon_key)
            .bearer_auth(&session.access_token)
            .query(&[
                ("select", "id,kind,data,updated_at,deleted,synced_at"),
                ("order", "synced_at.asc,id.asc"),
                ("limit", &PAGE_SIZE.to_string()),
                ("offset", &offset.to_string()),
            ]);
        if !since.is_empty() {
            request = request.query(&[("synced_at", format!("gt.{since}"))]);
        }
        let response = request.send().await.map_err(|e| format!("không kéo được dữ liệu: {e}"))?;
        let status = response.status();
        if !status.is_success() {
            let text = response.text().await.unwrap_or_default();
            return Err(format!("Supabase từ chối kéo dữ liệu (mã {}): {text}", status.as_u16()));
        }
        let page: Vec<RemoteRow> = response.json().await.map_err(|e| format!("dữ liệu kéo về bị lỗi: {e}"))?;
        let count = page.len();
        for r in page {
            if r.synced_at > newest {
                newest = r.synced_at.clone();
            }
            rows.push(SyncRow { id: r.id, kind: r.kind, data: r.data, updated_at: r.updated_at, deleted: r.deleted });
        }
        if count < PAGE_SIZE {
            break;
        }
        offset += PAGE_SIZE;
    }
    Ok((rows, newest))
}

/// Đẩy các dòng có thay đổi lên, ghi đè dòng trùng id (upsert).
async fn push(http: &reqwest::Client, s: &SyncSettings, session: &Session, rows: &[SyncRow]) -> Result<(), String> {
    if rows.is_empty() {
        return Ok(());
    }
    let url = check_settings(s)?;
    for chunk in rows.chunks(PAGE_SIZE) {
        let body: Vec<Value> = chunk
            .iter()
            .map(|r| json!({ "user_id": session.user_id, "id": r.id, "kind": r.kind, "data": r.data, "updated_at": r.updated_at, "deleted": r.deleted }))
            .collect();
        let response = http
            .post(format!("{url}/rest/v1/brain_items?on_conflict=user_id,id"))
            .header("apikey", &s.supabase_anon_key)
            .header("Prefer", "resolution=merge-duplicates,return=minimal")
            .bearer_auth(&session.access_token)
            .json(&body)
            .send()
            .await
            .map_err(|e| format!("không đẩy được dữ liệu: {e}"))?;
        if !response.status().is_success() {
            let code = response.status().as_u16();
            let text = response.text().await.unwrap_or_default();
            return Err(format!("Supabase từ chối đẩy dữ liệu (mã {code}): {text}"));
        }
    }
    Ok(())
}

/// Áp các dòng kéo về vào SQLite, trả về số dòng thực sự thay đổi.
fn apply_pulled(conn: &Connection, rows: &[SyncRow]) -> rusqlite::Result<usize> {
    let mut changed = 0;
    for row in rows {
        if apply_remote(conn, row)? {
            changed += 1;
        }
    }
    Ok(changed)
}

/// Lần đồng bộ đầu sau khi đăng nhập: tài khoản đã có dữ liệu thì bỏ bộ não mẫu của máy này, để nó không trộn vào
/// dữ liệu thật. Nhánh và nhóm mẫu đang chứa mục của người dùng thì giữ lại và bỏ dấu mẫu. Trả về số dòng đã đổi.
fn drop_untouched_samples(conn: &Connection, remote: &[SyncRow]) -> rusqlite::Result<usize> {
    if remote.iter().all(|row| row.deleted) {
        return Ok(0);
    }
    let mut changed = 0;
    // Nhóm trước, nhánh sau: nhóm được giữ thì nhánh của nó cũng phải còn.
    for parent in ["$.groupId", "$.branchId"] {
        changed += conn.execute(
            "UPDATE items SET data = json_remove(data, '$.sample'), updated_at = ?2
             WHERE deleted = 0 AND json_extract(data, '$.sample') = 1 AND id IN (
                 SELECT json_extract(data, ?1) FROM items WHERE deleted = 0 AND json_extract(data, '$.sample') IS NULL)",
            params![parent, now_ms()],
        )?;
    }
    changed += conn.execute("DELETE FROM items WHERE dirty = 1 AND json_extract(data, '$.sample') = 1", [])?;
    Ok(changed)
}

/// Lấy các dòng có thay đổi chưa đẩy lên (kể cả dòng đã xoá).
fn dirty_rows(conn: &Connection) -> rusqlite::Result<Vec<SyncRow>> {
    let mut stmt = conn.prepare("SELECT id, kind, data, updated_at, deleted FROM items WHERE dirty = 1")?;
    let rows = stmt.query_map([], |row| {
        let data_text: String = row.get(2)?;
        Ok(SyncRow {
            id: row.get(0)?,
            kind: row.get(1)?,
            data: serde_json::from_str(&data_text).unwrap_or(Value::Null),
            updated_at: row.get(3)?,
            deleted: row.get::<_, i64>(4)? == 1,
        })
    })?;
    rows.collect()
}

/// Bỏ cờ dirty cho các dòng đã đẩy, nhưng chỉ khi chưa bị sửa thêm trong lúc đang đẩy.
fn mark_clean(conn: &mut Connection, pushed: &[SyncRow]) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    for row in pushed {
        tx.execute("UPDATE items SET dirty = 0 WHERE id = ?1 AND updated_at = ?2", params![row.id, row.updated_at])?;
    }
    tx.commit()
}

/// Áp một dòng từ máy khác: chỉ ghi đè nếu bản kéo về mới hơn bản trên máy.
/// Trả về true nếu có thay đổi.
fn apply_remote(conn: &Connection, row: &SyncRow) -> rusqlite::Result<bool> {
    let local: Option<i64> = conn
        .query_row("SELECT updated_at FROM items WHERE id = ?1", params![row.id], |r| r.get(0))
        .optional()?;
    if let Some(local_time) = local {
        if local_time >= row.updated_at {
            return Ok(false);
        }
    }
    conn.execute(
        "INSERT INTO items (id, kind, data, updated_at, deleted, dirty) VALUES (?1, ?2, ?3, ?4, ?5, 0)
         ON CONFLICT(id) DO UPDATE SET kind = ?2, data = ?3, updated_at = ?4, deleted = ?5, dirty = 0",
        params![row.id, row.kind, row.data.to_string(), row.updated_at, row.deleted as i64],
    )?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::db::open_in_memory;

    fn row(id: &str, text: &str, at: i64) -> SyncRow {
        SyncRow { id: id.into(), kind: "node".into(), data: json!({ "text": text }), updated_at: at, deleted: false }
    }

    /// Giả một lần sửa trên máy này: dòng có cờ dirty.
    fn edit_here(conn: &Connection, id: &str, text: &str, at: i64) {
        conn.execute(
            "INSERT INTO items (id, kind, data, updated_at) VALUES (?1, 'node', ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET data = ?2, updated_at = ?3, dirty = 1",
            params![id, json!({ "text": text }).to_string(), at],
        )
        .unwrap();
    }

    fn text_of(conn: &Connection, id: &str) -> String {
        let data: String = conn.query_row("SELECT data FROM items WHERE id = ?1", [id], |r| r.get(0)).unwrap();
        serde_json::from_str::<Value>(&data).unwrap()["text"].as_str().unwrap().to_string()
    }

    fn dirty_ids(conn: &Connection) -> Vec<String> {
        dirty_rows(conn).unwrap().into_iter().map(|r| r.id).collect()
    }

    #[test]
    fn newer_remote_wins_older_is_ignored() {
        let conn = open_in_memory();
        assert!(apply_remote(&conn, &row("a", "v1", 100)).unwrap());
        assert!(!apply_remote(&conn, &row("a", "cũ", 50)).unwrap());
        assert!(!apply_remote(&conn, &row("a", "cùng lúc", 100)).unwrap());
        assert!(apply_remote(&conn, &row("a", "v2", 200)).unwrap());
        assert_eq!(text_of(&conn, "a"), "v2");
        // Dòng kéo về không bị đẩy ngược lên lại.
        assert!(dirty_ids(&conn).is_empty());
    }

    #[test]
    fn pulled_rows_only_replace_older_local_edits() {
        let conn = open_in_memory();
        edit_here(&conn, "a", "máy này mới hơn", 300);
        edit_here(&conn, "b", "máy này cũ hơn", 100);
        let mut removed = row("b", "máy khác xoá", 200);
        removed.deleted = true;

        let changed = apply_pulled(&conn, &[row("a", "máy khác", 200), removed, row("c", "mới", 200)]).unwrap();
        assert_eq!(changed, 2);
        assert_eq!(text_of(&conn, "a"), "máy này mới hơn");
        assert_eq!(dirty_ids(&conn), vec!["a"]);
        let deleted: i64 = conn.query_row("SELECT deleted FROM items WHERE id = 'b'", [], |r| r.get(0)).unwrap();
        assert_eq!(deleted, 1);
    }

    /// Bộ não mẫu của máy mới: nhánh b1 (nhóm g1, task n1, n2) và nhánh b2 (task n3).
    fn fill_samples(conn: &Connection) {
        let rows = [
            ("b1", "branch", json!({ "sample": true })),
            ("g1", "group", json!({ "branchId": "b1", "sample": true })),
            ("n1", "node", json!({ "branchId": "b1", "groupId": "g1", "sample": true })),
            ("n2", "node", json!({ "branchId": "b1", "groupId": "g1", "sample": true })),
            ("b2", "branch", json!({ "sample": true })),
            ("n3", "node", json!({ "branchId": "b2", "groupId": null, "sample": true })),
        ];
        for (id, kind, data) in rows {
            conn.execute("INSERT INTO items (id, kind, data, updated_at) VALUES (?1, ?2, ?3, 1)", params![id, kind, data.to_string()]).unwrap();
        }
    }

    fn all_ids(conn: &Connection) -> Vec<String> {
        let mut stmt = conn.prepare("SELECT id FROM items ORDER BY id").unwrap();
        let ids = stmt.query_map([], |r| r.get(0)).unwrap().collect::<rusqlite::Result<_>>().unwrap();
        ids
    }

    #[test]
    fn first_sync_drops_samples_when_the_account_has_data() {
        let conn = open_in_memory();
        fill_samples(&conn);
        let remote = [row("thật", "ghi chú", 200)];
        apply_pulled(&conn, &remote).unwrap();
        assert_eq!(drop_untouched_samples(&conn, &remote).unwrap(), 6);
        assert_eq!(all_ids(&conn), vec!["thật"]);
    }

    #[test]
    fn first_sync_keeps_samples_that_hold_real_items() {
        let conn = open_in_memory();
        fill_samples(&conn);
        // Người dùng đã sửa n1, nên n1, nhóm g1 và nhánh b1 là của họ.
        conn.execute("UPDATE items SET data = json_remove(data, '$.sample'), updated_at = 100 WHERE id = 'n1'", []).unwrap();
        drop_untouched_samples(&conn, &[row("thật", "ghi chú", 200)]).unwrap();
        assert_eq!(all_ids(&conn), vec!["b1", "g1", "n1"]);
        let marked: i64 = conn.query_row("SELECT COUNT(*) FROM items WHERE json_extract(data, '$.sample') = 1", [], |r| r.get(0)).unwrap();
        assert_eq!(marked, 0);
        assert_eq!(dirty_ids(&conn).len(), 3);
    }

    #[test]
    fn first_sync_to_an_empty_account_keeps_samples() {
        let conn = open_in_memory();
        fill_samples(&conn);
        let mut removed = row("cũ", "đã xoá", 200);
        removed.deleted = true;
        assert_eq!(drop_untouched_samples(&conn, &[]).unwrap(), 0);
        assert_eq!(drop_untouched_samples(&conn, &[removed]).unwrap(), 0);
        assert_eq!(all_ids(&conn).len(), 6);
    }

    #[test]
    fn edit_during_push_stays_dirty() {
        let mut conn = open_in_memory();
        edit_here(&conn, "a", "v1", 100);
        edit_here(&conn, "b", "v1", 100);
        let pushed = dirty_rows(&conn).unwrap();
        assert_eq!(pushed.len(), 2);

        edit_here(&conn, "b", "v2", 150);
        mark_clean(&mut conn, &pushed).unwrap();
        assert_eq!(dirty_ids(&conn), vec!["b"]);
    }

    #[test]
    fn new_login_pulls_from_the_start() {
        let conn = open_in_memory();
        set_setting(&conn, "sync_since", "2026-12-01T00:00:00Z").unwrap();
        let session = Session { access_token: "a".into(), refresh_token: "r".into(), user_id: "u".into() };
        store_login(&conn, &session).unwrap();
        assert_eq!(get_setting(&conn, "sync_since").unwrap().as_deref(), Some(""));
        assert_eq!(get_setting(&conn, "sync_user").unwrap().as_deref(), Some("u"));
    }

    #[test]
    fn signup_tells_apart_ready_waiting_and_taken() {
        let ready = json!({ "access_token": "a", "refresh_token": "r", "user": { "id": "u", "identities": [{}] } });
        assert_eq!(read_signup(&ready).unwrap().unwrap().user_id, "u");
        assert!(read_signup(&json!({ "id": "u", "identities": [{}] })).unwrap().is_none());
        assert_eq!(read_signup(&json!({ "id": "u", "identities": [] })).unwrap_err(), "email này đã có tài khoản, bạn bấm Đăng nhập nhé");
    }

    #[test]
    fn auth_errors_are_readable() {
        let body = json!({ "code": 400, "error_code": "invalid_credentials", "msg": "Invalid login credentials" });
        assert_eq!(explain_auth(400, &body), "email hoặc mật khẩu không đúng");
        assert_eq!(explain_auth(500, &json!({ "msg": "boom" })), "Supabase: boom (mã 500)");
    }

    #[test]
    fn signing_out_clears_the_session_but_keeps_notes() {
        let state = AppState { db: open_in_memory().into(), data_dir: "".into(), http: reqwest::Client::new() };
        {
            let conn = state.db.lock().unwrap();
            edit_here(&conn, "a", "ghi chú", 100);
            let session = Session { access_token: "a".into(), refresh_token: "r".into(), user_id: "u".into() };
            store_login(&conn, &session).unwrap();
        }
        // Chưa nhập địa chỉ Supabase nên không có gì được gửi ra mạng.
        tauri::async_runtime::block_on(logout(&state)).unwrap();
        assert_eq!(read_secret(&state, "sync_refresh").unwrap(), None);
        let conn = state.db.lock().unwrap();
        assert_eq!(get_setting(&conn, "sync_user").unwrap().as_deref(), Some(""));
        assert_eq!(text_of(&conn, "a"), "ghi chú");
    }

    #[test]
    fn missing_setup_is_reported_before_network() {
        let state = AppState { db: open_in_memory().into(), data_dir: "".into(), http: reqwest::Client::new() };
        let run_error = || tauri::async_runtime::block_on(run(&state)).unwrap_err();
        assert_eq!(run_error(), "chưa đăng nhập đồng bộ");

        set_secret(&state.db.lock().unwrap(), "sync_refresh", "r").unwrap();
        assert_eq!(run_error(), "chưa nhập Project URL của Supabase (bắt đầu bằng https://)");

        set_setting(&state.db.lock().unwrap(), "app", r#"{"supabaseUrl":"https://x.supabase.co/"}"#).unwrap();
        assert_eq!(run_error(), "chưa nhập anon key của Supabase");
    }
}
