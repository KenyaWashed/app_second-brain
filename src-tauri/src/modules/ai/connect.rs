// Bốn cách nối AI bằng tài khoản thay vì dán key: chatgpt, claude_code, antigravity, openrouter.
// File này là chỗ chia việc: tên nào thì gọi file nấy. Đã nối hay chưa nằm trong bảng secrets, dưới đúng tên đó.

use super::cli::{self, Readiness, Tool};
use super::service::{AiReply, AiRequest};
use super::{chatgpt, openrouter};
use crate::platform::config::{read_secret, set_secret};
use crate::platform::edition::edition;
use crate::platform::state::{to_text, AppState};
use serde::Serialize;

/// Một model để chọn trong danh sách.
#[derive(Serialize, Debug, Clone, PartialEq)]
pub struct ModelChoice {
    pub id: String,
    pub name: String,
}

/// Tình trạng một cách nối, cho giao diện vẽ.
#[derive(Serialize, Debug, PartialEq)]
pub struct Status {
    id: String,
    connected: bool,
    /// Email hoặc tên gói đang dùng, trống nếu không biết.
    account: String,
    /// Tài khoản đã nhớ từ lần trước dù đang ngắt.
    remembered: String,
}

/// Kết quả sau khi bấm nối.
#[derive(Serialize, Debug, PartialEq)]
pub struct Connected {
    /// "connected", "missing" (chưa cài chương trình) hoặc "signed_out" (chương trình chưa đăng nhập).
    state: &'static str,
    account: String,
    /// Lần đầu tài khoản này nối với app.
    first: bool,
}

/// Giá trị ghi trong bảng secrets cho hai chương trình chạy trên máy. Không phải bí mật, chỉ là dấu "đã nối".
const MARK: &str = "đã nối";

fn tool_of(id: &str) -> Option<Tool> {
    match id {
        "claude_code" => Some(Tool::Claude),
        "antigravity" => Some(Tool::Antigravity),
        _ => None,
    }
}

/// Tên này có phải một cách nối không (nếu không thì là key Claude hoặc model tự gắn).
pub fn is_connection(id: &str) -> bool {
    matches!(id, "chatgpt" | "openrouter") || tool_of(id).is_some()
}

/// Bản đang chạy có bật cách nối này không, xem edition.json.
pub fn check_allowed(id: &str) -> Result<(), String> {
    if is_connection(id) && edition().connections.iter().any(|c| c == id) {
        Ok(())
    } else {
        Err("bản này không có cách nối đó".into())
    }
}

pub fn status(state: &AppState) -> Result<Vec<Status>, String> {
    let chatgpt = chatgpt::account(state)?.map(|a| a.email).unwrap_or_default();
    let mut all = Vec::new();
    for id in &edition().connections {
        let saved = read_secret(state, id)?;
        let connected = saved.is_some();
        let known = match id.as_str() {
            "chatgpt" => chatgpt.clone(),
            // Phần sau dấu "|" là tên gói hoặc model nhẹ, xem connect().
            "claude_code" => mark_detail(saved.as_deref()),
            "antigravity" => cli::without_level(&mark_detail(saved.as_deref())).to_string(),
            _ => String::new(),
        };
        let (account, remembered) = if connected { (known, String::new()) } else { (String::new(), known) };
        all.push(Status { id: id.clone(), connected, account, remembered });
    }
    Ok(all)
}

fn mark_detail(saved: Option<&str>) -> String {
    saved.and_then(|s| s.split_once('|')).map(|(_, detail)| detail.to_string()).unwrap_or_default()
}

/// Nối một AI. ChatGPT và OpenRouter mở trình duyệt; Claude Code và Antigravity thì kiểm tra chương trình trên máy.
pub async fn connect(state: &AppState, id: &str, other: bool) -> Result<Connected, String> {
    check_allowed(id)?;
    let Some(tool) = tool_of(id) else {
        if id == "openrouter" {
            openrouter::sign_in(state, open_browser).await?;
            return Ok(Connected { state: "connected", account: String::new(), first: false });
        }
        let done = chatgpt::sign_in(state, other, open_browser).await?;
        return Ok(Connected { state: "connected", account: done.email, first: done.first });
    };

    let folder = state.data_dir.clone();
    let (ready, detail) = blocking(move || {
        let ready = cli::check(tool, &folder)?;
        let detail = match &ready {
            Readiness::Ready(plan) if tool == Tool::Claude => plan.clone(),
            Readiness::Ready(_) => cli::light_model(&cli::models(tool, &folder)?),
            _ => String::new(),
        };
        Ok((ready, detail))
    })
    .await?;
    let plain = |state| Connected { state, account: String::new(), first: false };
    match ready {
        Readiness::Missing => Ok(plain("missing")),
        Readiness::SignedOut => Ok(plain("signed_out")),
        Readiness::Ready(plan) => {
            let conn = state.db.lock().map_err(to_text)?;
            set_secret(&conn, id, &format!("{MARK}|{detail}")).map_err(to_text)?;
            Ok(Connected { state: "connected", account: plan, first: false })
        }
    }
}

/// Mở cửa sổ đăng nhập của Claude Code hoặc Antigravity.
pub fn open_login(id: &str) -> Result<(), String> {
    check_allowed(id)?;
    cli::open_login(tool_of(id).ok_or("cách nối này đăng nhập trên trình duyệt")?)
}

/// Ngắt nối. Trả về lời nhắc nếu còn việc người dùng phải tự làm ở nơi khác.
pub async fn disconnect(state: &AppState, id: &str) -> Result<String, String> {
    if id == "chatgpt" {
        let confirmed = chatgpt::sign_out(state).await?;
        return Ok(if confirmed { "" } else { "Đã xoá trên máy này, nhưng OpenAI chưa xác nhận. Bạn ngắt thêm trong phần cài đặt của ChatGPT." }.into());
    }
    if !is_connection(id) {
        return Err("không có cách nối đó".into());
    }
    let conn = state.db.lock().map_err(to_text)?;
    set_secret(&conn, id, "").map_err(to_text)?;
    Ok(if id == "openrouter" { "Đã xoá key trên máy này. Muốn huỷ hẳn key thì xoá ở openrouter.ai/settings/keys." } else { "" }.into())
}

/// Danh sách model của một cách nối.
pub async fn models(state: &AppState, id: &str) -> Result<Vec<ModelChoice>, String> {
    check_allowed(id)?;
    match tool_of(id) {
        Some(tool) => {
            let folder = state.data_dir.clone();
            blocking(move || cli::models(tool, &folder)).await
        }
        None if id == "openrouter" => openrouter::models(&state.http).await,
        None => chatgpt::models(state).await,
    }
}

/// Hỏi qua ChatGPT, Claude Code hoặc Antigravity. OpenRouter đi đường chung với các model kiểu OpenAI.
pub async fn ask(state: &AppState, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    check_allowed(&req.provider)?;
    let Some(tool) = tool_of(&req.provider) else { return chatgpt::ask(state, model, req).await };
    let saved = read_secret(state, &req.provider)?.ok_or(format!("chưa nối {}, vào trang AI để nối", tool.name()))?;
    let auto = model.is_empty() && tool == Tool::Antigravity;
    let model = if auto { mark_detail(Some(&saved)) } else { model.to_string() };
    let (folder, id, req) = (state.data_dir.clone(), req.provider.clone(), req.clone());
    let stops = cli::stops();
    let (reply, newer) = blocking(move || match cli::ask(tool, &folder, &model, &req) {
        // Model app chọn lúc nối đã bị Google bỏ: chọn lại rồi hỏi lần nữa.
        Err(err) if auto && cli::is_unknown_model(&err) => {
            let newer = cli::light_model(&cli::models(tool, &folder)?);
            if cli::stops() != stops {
                return Err("đã thôi chờ".into());
            }
            Ok((cli::ask(tool, &folder, &newer, &req)?, Some(newer)))
        }
        reply => Ok((reply?, None)),
    })
    .await?;
    if let Some(newer) = newer {
        let conn = state.db.lock().map_err(to_text)?;
        set_secret(&conn, &id, &format!("{MARK}|{newer}")).map_err(to_text)?;
    }
    Ok(reply)
}

/// Chạy việc phải chờ lâu ở luồng riêng, để không giữ chân các lệnh khác.
async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(to_text)?
}

fn open_browser(url: &str) -> Result<(), String> {
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|_| "không mở được trình duyệt".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::db::open_in_memory;

    fn state_with(secrets: &[(&str, &str)]) -> AppState {
        let conn = open_in_memory();
        for (name, value) in secrets {
            set_secret(&conn, name, value).unwrap();
        }
        AppState { db: conn.into(), data_dir: "".into(), http: reqwest::Client::new() }
    }

    #[test]
    fn status_tells_what_is_connected_without_leaking_values() {
        let state = state_with(&[("openrouter", "sk-bí-mật"), ("claude_code", "đã nối|max"), ("antigravity", "đã nối|gemini-nhẹ-low")]);
        let all = status(&state).unwrap();
        let find = |id: &str| all.iter().find(|s| s.id == id).unwrap();
        assert!(find("openrouter").connected && find("claude_code").connected && !find("chatgpt").connected);
        assert_eq!(find("claude_code").account, "max");
        assert_eq!(find("antigravity").account, "gemini-nhẹ"); // giao diện hiện đây là model tự chọn
        assert!(!format!("{all:?}").contains("bí-mật"));
    }

    #[test]
    fn disconnecting_removes_only_that_one() {
        let state = state_with(&[("openrouter", "k1"), ("claude", "k2")]);
        let note = tauri::async_runtime::block_on(disconnect(&state, "openrouter")).unwrap();
        assert!(note.contains("openrouter.ai/settings/keys"));
        assert_eq!(read_secret(&state, "openrouter").unwrap(), None);
        assert!(tauri::async_runtime::block_on(disconnect(&state, "claude")).is_err());
        assert_eq!(read_secret(&state, "claude").unwrap().as_deref(), Some("k2"));
    }

    #[test]
    fn asking_before_connecting_explains_what_to_do() {
        let req = AiRequest { provider: "claude_code".into(), system: "".into(), prompt: "chào".into(), max_tokens: 10, effort: Default::default() };
        let err = tauri::async_runtime::block_on(ask(&state_with(&[]), "", &req)).unwrap_err();
        assert_eq!(err, "chưa nối Claude Code, vào trang AI để nối");
    }
}
