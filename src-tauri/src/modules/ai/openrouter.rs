// OpenRouter: người dùng đăng nhập trên trình duyệt, OpenRouter cấp cho app một key tính tiền vào tài khoản của họ.
// Tài liệu gốc: https://openrouter.ai/docs/guides/overview/auth/oauth
// Có key rồi thì hỏi như mọi model kiểu OpenAI khác, xem service.rs.

use super::connect::ModelChoice;
use super::oauth::{self, Loopback};
use crate::platform::config::set_secret;
use crate::platform::state::{to_text, AppState};
use serde_json::{json, Value};

pub const SECRET: &str = "openrouter";
pub const API: &str = "https://openrouter.ai/api/v1";
/// OpenRouter tự chọn model hợp với câu hỏi.
pub const DEFAULT_MODEL: &str = "openrouter/auto";

/// Mở trình duyệt để đăng nhập, chờ mã, đổi lấy key rồi lưu.
pub async fn sign_in(state: &AppState, open: impl FnOnce(&str) -> Result<(), String>) -> Result<(), String> {
    sign_in_with(state, "https://openrouter.ai/auth", API, open).await
}

async fn sign_in_with(state: &AppState, auth_page: &str, api: &str, open: impl FnOnce(&str) -> Result<(), String>) -> Result<(), String> {
    let verifier = oauth::random_token()?;
    // OpenRouter không có tham số `state`, nên đường dẫn nhận kết quả là một chuỗi ngẫu nhiên.
    let path = format!("/{}", oauth::random_token()?);
    let gate = Loopback::open()?;
    let attempt = oauth::begin();
    let callback = format!("http://localhost:{}{path}", gate.port);
    let page = reqwest::Url::parse_with_params(auth_page, [("callback_url", callback.as_str()), ("code_challenge", &oauth::challenge(&verifier)), ("code_challenge_method", "S256")]);
    open(page.map_err(to_text)?.as_str())?;

    let back = tauri::async_runtime::spawn_blocking(move || gate.wait(attempt, &path, |p| p.contains_key("code") || p.contains_key("error")))
        .await
        .map_err(to_text)??;
    let code = back.get("code").ok_or("bạn chưa cho phép nên OpenRouter chưa được nối")?;

    let body = json!({ "code": code, "code_verifier": verifier, "code_challenge_method": "S256" });
    let response = state.http.post(format!("{api}/auth/keys")).json(&body).send().await.map_err(network)?;
    let status = response.status().as_u16();
    let answer: Value = response.json().await.unwrap_or_default();
    let key = answer["key"].as_str().filter(|k| !k.is_empty()).ok_or(format!("OpenRouter không cấp key (mã {status}), bạn thử lại nhé"))?;
    let conn = state.db.lock().map_err(to_text)?;
    set_secret(&conn, SECRET, key).map_err(to_text)
}

/// Mọi model đang có trên OpenRouter. Danh sách này công khai, không cần key.
pub async fn models(http: &reqwest::Client) -> Result<Vec<ModelChoice>, String> {
    let value: Value = http.get(format!("{API}/models")).send().await.map_err(network)?.json().await.map_err(network)?;
    let list = value["data"].as_array().cloned().unwrap_or_default();
    Ok(list.iter().filter_map(|m| m["id"].as_str().map(|id| ModelChoice { id: id.into(), name: m["name"].as_str().unwrap_or(id).into() })).collect())
}

fn network(err: reqwest::Error) -> String {
    format!("không kết nối được OpenRouter: {}", err.without_url())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::ai::fake_server::FakeServer;
    use crate::platform::config::read_secret;
    use crate::platform::db::open_in_memory;

    #[test]
    fn exchanges_the_code_with_the_matching_verifier() {
        let _turn = oauth::TEST_TURN.lock().unwrap_or_else(|e| e.into_inner());
        let server = FakeServer::start(|_, _| (200, json!({ "key": "khoá-mới" }).to_string()));
        let state = AppState { db: open_in_memory().into(), data_dir: "".into(), http: reqwest::Client::new() };

        let mut challenge = String::new();
        let done = tauri::async_runtime::block_on(sign_in_with(&state, "https://openrouter.ai/auth", &server.url, |page| {
            let page = reqwest::Url::parse(page).unwrap();
            let query: std::collections::HashMap<_, _> = page.query_pairs().into_owned().collect();
            assert_eq!(query["code_challenge_method"], "S256");
            challenge = query["code_challenge"].clone();
            crate::modules::ai::fake_server::visit(format!("{}?code=mã-1", query["callback_url"]));
            Ok(())
        }));

        assert_eq!(done, Ok(()));
        assert_eq!(read_secret(&state, SECRET).unwrap().as_deref(), Some("khoá-mới"));
        let (path, body) = server.requests().remove(0);
        let body: Value = serde_json::from_str(&body).unwrap();
        assert_eq!((path.as_str(), body["code"].as_str()), ("/auth/keys", Some("mã-1")));
        assert_eq!(oauth::challenge(body["code_verifier"].as_str().unwrap()), challenge);
    }
}
