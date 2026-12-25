// Chọn model, gửi câu hỏi và đọc câu trả lời.
//   Claude: API Messages của Anthropic, dùng key riêng.
//   ChatGPT, Claude Code, Antigravity: xem connect.rs.
//   Model khác: API kiểu OpenAI (/chat/completions), dùng được cho OpenRouter,
//   DeepSeek, OpenAI, Gemini (chế độ OpenAI), Groq, Ollama chạy trên máy...

use super::effort::{self, Effort, Way};
use super::{connect, openrouter};
use crate::platform::config::{read_secret, read_settings};
use crate::platform::state::AppState;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::time::Duration;

/// Câu hỏi giao diện gửi xuống.
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct AiRequest {
    pub provider: String,
    pub system: String,
    pub prompt: String,
    pub max_tokens: u32,
    /// Giao diện không gửi trường này, send() điền từ cài đặt.
    #[serde(skip)]
    pub effort: Effort,
}

/// Câu trả lời gửi lên giao diện.
#[derive(Serialize, Debug)]
pub struct AiReply {
    pub text: String,
    pub model: String,
    /// Số token câu hỏi này đã tốn (cả gửi lẫn nhận), khi nhà cung cấp có báo. Không báo thì giao diện tự ước chừng.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tokens: Option<u64>,
}

/// Cộng các số token có trong phần `usage` của câu trả lời. Không có số nào thì là không biết.
pub fn count_tokens(usage: &Value, keys: &[&str]) -> Option<u64> {
    let found: Vec<u64> = keys.iter().filter_map(|k| usage[*k].as_u64()).collect();
    if found.is_empty() { None } else { Some(found.iter().sum()) }
}

/// Cấu hình một model tự gắn (đọc từ cài đặt của giao diện).
#[derive(Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
struct ModelConfig {
    id: String,
    name: String,
    base_url: String,
    model: String,
}

/// Phần cài đặt mà lõi Rust cần đọc. Thiếu trường nào thì lấy mặc định.
#[derive(Deserialize, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
struct AiSettings {
    claude_model: String,
    /// Model đã chọn cho từng cách nối. Không có hoặc trống là để app tự chọn.
    connection_models: HashMap<String, String>,
    /// Mức suy nghĩ theo từng AI, cùng tên với `AiRequest::provider`.
    efforts: HashMap<String, String>,
    models: Vec<ModelConfig>,
}

const ANTHROPIC_URL: &str = "https://api.anthropic.com/v1/messages";
const DEFAULT_CLAUDE_MODEL: &str = "claude-sonnet-5-5";
/// Nghĩ kỹ thì có câu mất hơn một phút, lâu hơn giới hạn chung của app.
const ANSWER_TIME: Duration = Duration::from_secs(150);

/// Hỏi AI. provider là "claude", tên một cách nối, hoặc id của một model tự gắn.
pub async fn chat(state: &AppState, req: &AiRequest) -> Result<AiReply, String> {
    not_blank(send(state, req).await?)
}

/// Trả lời trống tính là lỗi, để giao diện thử AI tiếp theo. Hay gặp ở model suy nghĩ lâu: hết số token trước khi viết ra chữ nào.
fn not_blank(reply: AiReply) -> Result<AiReply, String> {
    if reply.text.trim().is_empty() {
        return Err(format!("{} trả lời trống, thử giảm mức suy nghĩ hoặc tăng số token trả lời tối đa ở trang AI", reply.model));
    }
    Ok(reply)
}

async fn send(state: &AppState, req: &AiRequest) -> Result<AiReply, String> {
    let settings: AiSettings = read_settings(state)?;
    let req = &AiRequest { effort: Effort::read(settings.efforts.get(&req.provider)), ..req.clone() };
    let chosen = settings.connection_models.get(&req.provider).map(|m| m.trim()).unwrap_or("");
    if connect::is_connection(&req.provider) && req.provider != openrouter::SECRET {
        return connect::ask(state, chosen, req).await;
    }

    let key = read_secret(state, &req.provider)?;
    if req.provider == openrouter::SECRET {
        connect::check_allowed(&req.provider)?;
        let key = key.ok_or("chưa nối OpenRouter, vào trang AI để nối")?;
        let model = if chosen.is_empty() { openrouter::DEFAULT_MODEL } else { chosen };
        let config = ModelConfig { id: req.provider.clone(), name: "OpenRouter".into(), base_url: openrouter::API.into(), model: model.into() };
        return ask_openai_compatible(&state.http, &config, Some(&key), req).await;
    }

    if req.provider == "claude" {
        let key = key.ok_or("chưa lưu key Claude trong Cài đặt AI")?;
        return ask_claude(&state.http, ANTHROPIC_URL, &key, &settings.claude_model, req).await;
    }
    let config = settings
        .models
        .iter()
        .find(|m| m.id == req.provider)
        .ok_or("không tìm thấy model này trong cài đặt")?;
    ask_openai_compatible(&state.http, config, key.as_deref(), req).await
}

/// Gửi câu hỏi tới Claude. Trả lỗi dễ hiểu khi hết lượt hoặc key sai.
async fn ask_claude(http: &reqwest::Client, url: &str, key: &str, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    let model = if model.is_empty() { DEFAULT_CLAUDE_MODEL } else { model };
    let body = json!({
        "model": model,
        "max_tokens": req.max_tokens.clamp(16, 4000),
        "system": req.system,
        "messages": [{ "role": "user", "content": req.prompt }],
    });
    let thinking = json!({ "output_config": { "effort": req.effort.name() } });
    let request = http.post(url).header("x-api-key", key).header("anthropic-version", "2023-06-01");
    let value = post(request, "Claude", &format!("{url} {model}"), body, "max_tokens", thinking, req.effort).await?;

    // Câu trả lời là danh sách khối nội dung; ghép các khối chữ lại.
    let text = value["content"]
        .as_array()
        .map(|blocks| blocks.iter().filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join(""))
        .unwrap_or_default();
    let used_model = value["model"].as_str().unwrap_or(model).to_string();
    let tokens = count_tokens(&value["usage"], &["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"]);
    Ok(AiReply { text, model: used_model, tokens })
}

/// Gửi câu hỏi kèm mức suy nghĩ rồi đọc JSON trả về. Có model không nhận mức suy nghĩ, hoặc không nhận trần token cao,
/// và trả mã 400 hoặc 422: khi đó bớt dần từng thứ (xem `Way`) rồi gửi lại, chạy được thì nhớ để lần sau gửi thẳng.
/// `limit` là tên trường trần token của nơi này.
async fn post(request: reqwest::RequestBuilder, name: &str, place: &str, plain: Value, limit: &str, thinking: Value, effort: Effort) -> Result<Value, String> {
    let mut roomy = plain.clone();
    roomy[limit] = json!(effort.ceiling(plain[limit].as_u64().unwrap_or(0) as u32));
    let mut full = roomy.clone();
    for (field, value) in thinking.as_object().into_iter().flatten() {
        full[field] = value.clone();
    }
    let place = format!("{place} {}", effort.name());
    let size = plain.to_string().len();
    let first = effort::first_way(&place, size);
    let mut way = first;
    let mut short_of_money = false;
    loop {
        let body = match way {
            Way::Full => &full,
            Way::NoEffort => &roomy,
            Way::Plain => &plain,
        };
        let request = request.try_clone().ok_or("không gửi lại được câu hỏi")?.timeout(ANSWER_TIME);
        let response = request.json(body).send().await.map_err(|e| format!("không kết nối được {name}: {e}"))?;
        let status = response.status().as_u16();
        let value = response.json::<Value>().await;
        if let (400 | 422, Some(simpler)) = (status, way.next()) {
            way = simpler;
            continue;
        }
        // OpenRouter tính tiền trước theo trần token. Tài khoản còn ít tiền thì hỏi lại với trần thấp, nhưng không nhớ vì có thể vừa nạp thêm.
        if status == 402 && way != Way::Plain {
            way = Way::Plain;
            short_of_money = true;
            continue;
        }
        // Trang lỗi có thể không phải JSON, nên xét mã trước.
        if !(200..300).contains(&status) {
            return Err(explain_error(name, status, &value.unwrap_or_default()));
        }
        let value = value.map_err(|e| format!("{name} trả về dữ liệu lạ: {e}"))?;
        // OpenRouter đã nhận câu hỏi rồi model phía sau mới hỏng thì vẫn trả mã 200, lỗi nằm trong nội dung.
        if let Some(problem) = [&value["error"], &value["choices"][0]["error"]].into_iter().find(|e| e.is_object()) {
            let code = problem["code"].as_u64().filter(|c| (400..600).contains(c)).map_or(status, |c| c as u16);
            return Err(explain_error(name, code, &json!({ "error": problem })));
        }
        if way != first && !short_of_money {
            effort::remember(&place, way, size);
        }
        return Ok(value);
    }
}

/// Gửi câu hỏi tới một model kiểu OpenAI. Key có thể trống (Ollama trên máy không cần key).
async fn ask_openai_compatible(http: &reqwest::Client, config: &ModelConfig, key: Option<&str>, req: &AiRequest) -> Result<AiReply, String> {
    let url = format!("{}/chat/completions", config.base_url.trim_end_matches('/'));
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err(format!("địa chỉ API của {} không hợp lệ", config.name));
    }
    // OpenAI đã đổi tên trường này, và các model suy nghĩ của họ từ chối tên cũ. Những nơi khác vẫn dùng tên cũ.
    let limit = if config.base_url.starts_with("https://api.openai.com/") { "max_completion_tokens" } else { "max_tokens" };
    let mut body = json!({
        "model": config.model,
        "messages": [
            { "role": "system", "content": req.system },
            { "role": "user", "content": req.prompt },
        ],
    });
    body[limit] = json!(req.max_tokens.clamp(16, 4000));
    // OpenRouter có cách ghi riêng, kèm được yêu cầu đừng gửi phần suy nghĩ về.
    let thinking = if config.base_url.starts_with(openrouter::API) {
        json!({ "reasoning": { "effort": req.effort.name(), "exclude": true } })
    } else {
        json!({ "reasoning_effort": req.effort.name() })
    };
    let mut request = http.post(&url);
    if let Some(k) = key.filter(|k| !k.is_empty()) {
        request = request.bearer_auth(k);
    }
    let value = post(request, &config.name, &format!("{url} {}", config.model), body, limit, thinking, req.effort).await?;
    let text = value["choices"][0]["message"]["content"].as_str().unwrap_or_default().to_string();
    let used_model = value["model"].as_str().unwrap_or(&config.model).to_string();
    let tokens = value["usage"]["total_tokens"].as_u64().or_else(|| count_tokens(&value["usage"], &["prompt_tokens", "completion_tokens"]));
    Ok(AiReply { text, model: used_model, tokens })
}

/// Đổi mã lỗi HTTP thành câu tiếng Việt, kèm thông báo gốc của nhà cung cấp.
fn explain_error(provider: &str, status: u16, body: &Value) -> String {
    let detail = body["error"]["message"].as_str().or_else(|| body["message"].as_str()).unwrap_or("");
    let reason = match status {
        401 | 403 => "key sai hoặc không có quyền",
        402 => "tài khoản không đủ tiền",
        404 => "không tìm thấy model hoặc địa chỉ API",
        429 => "đang hết lượt hoặc bị giới hạn tốc độ",
        500..=599 => "máy chủ đang lỗi",
        _ => "yêu cầu bị từ chối",
    };
    format!("{provider} {reason} (mã {status}) {detail}").trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::modules::ai::fake_server::FakeServer;
    use crate::platform::config::set_setting;
    use crate::platform::db::open_in_memory;

    /// Lỗi khi gọi chat với cài đặt cho trước. Chỉ dùng cho trường hợp dừng lại trước khi ra mạng.
    fn chat_error(settings: &Value, provider: &str) -> String {
        let conn = open_in_memory();
        set_setting(&conn, "app", &settings.to_string()).unwrap();
        let state = AppState { db: conn.into(), data_dir: "".into(), http: reqwest::Client::new() };
        let req = AiRequest { provider: provider.into(), system: "".into(), prompt: "chào".into(), max_tokens: 100, effort: Effort::default() };
        tauri::async_runtime::block_on(chat(&state, &req)).unwrap_err()
    }

    #[test]
    fn stops_early_with_clear_message() {
        let settings = json!({ "models": [{ "id": "m1", "name": "Máy nhà", "baseUrl": "localhost:11434/v1", "model": "qwen" }] });
        assert_eq!(chat_error(&settings, "claude"), "chưa lưu key Claude trong Cài đặt AI");
        assert_eq!(chat_error(&settings, "m2"), "không tìm thấy model này trong cài đặt");
        assert_eq!(chat_error(&settings, "m1"), "địa chỉ API của Máy nhà không hợp lệ");
        assert_eq!(chat_error(&settings, "openrouter"), "chưa nối OpenRouter, vào trang AI để nối");
        assert_eq!(chat_error(&settings, "chatgpt"), "chưa nối ChatGPT, vào trang AI để nối");
    }

    #[test]
    fn tokens_are_summed_only_when_reported() {
        let usage = json!({ "input_tokens": 10, "cache_read_input_tokens": 300, "output_tokens": 25, "other": "x" });
        assert_eq!(count_tokens(&usage, &["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"]), Some(335));
        assert_eq!(count_tokens(&json!({}), &["input_tokens"]), None);
        assert_eq!(count_tokens(&Value::Null, &["input_tokens"]), None);
    }

    #[test]
    fn a_blank_answer_is_an_error() {
        let reply = |text: &str| AiReply { text: text.into(), model: "m".into(), tokens: None };
        assert!(not_blank(reply(" \n")).unwrap_err().starts_with("m trả lời trống"));
        assert_eq!(not_blank(reply("ok")).unwrap().text, "ok");
    }

    /// Hỏi máy chủ giả với cài đặt cho trước, máy chủ đó đóng vai một model tự gắn tên "m1".
    fn chat_with(fake: &FakeServer, efforts: Value) -> Result<AiReply, String> {
        let conn = open_in_memory();
        let settings = json!({ "models": [{ "id": "m1", "name": "Máy nhà", "baseUrl": fake.url, "model": "qwen" }], "efforts": efforts });
        set_setting(&conn, "app", &settings.to_string()).unwrap();
        let state = AppState { db: conn.into(), data_dir: "".into(), http: reqwest::Client::new() };
        let req = serde_json::from_value(json!({ "provider": "m1", "system": "s", "prompt": "chào", "maxTokens": 600 })).unwrap();
        tauri::async_runtime::block_on(chat(&state, &req))
    }

    fn bodies(fake: &FakeServer) -> Vec<Value> {
        fake.requests().iter().map(|(_, body)| serde_json::from_str(body).unwrap()).collect()
    }

    #[test]
    fn sends_the_chosen_effort_and_leaves_room_for_it() {
        let fake = FakeServer::start(|_, _| (200, json!({ "choices": [{ "message": { "content": "ok" } }] }).to_string()));
        assert_eq!(chat_with(&fake, json!({ "m1": "high" })).unwrap().text, "ok");
        assert_eq!(chat_with(&fake, json!({ "claude": "low" })).unwrap().text, "ok");
        let sent = bodies(&fake);
        assert_eq!([&sent[0]["reasoning_effort"], &sent[1]["reasoning_effort"]], ["high", "medium"]);
        assert!(sent[0]["max_tokens"].as_u64() > sent[1]["max_tokens"].as_u64() && sent[1]["max_tokens"].as_u64() > Some(600));
    }

    #[test]
    fn a_model_without_effort_still_answers_and_is_asked_once_next_time() {
        let fake = FakeServer::start(|_, body| match body.contains("reasoning_effort") {
            true => (400, "không phải JSON".into()),
            false => (200, json!({ "choices": [{ "message": { "content": "ok" } }] }).to_string()),
        });
        assert_eq!(chat_with(&fake, json!({})).unwrap().text, "ok");
        assert_eq!(bodies(&fake).len(), 2);
        assert_eq!(bodies(&fake)[1]["max_tokens"], bodies(&fake)[0]["max_tokens"]); // model vẫn có thể tự suy nghĩ, nên còn chừa chỗ
        assert_eq!(chat_with(&fake, json!({})).unwrap().text, "ok");
        assert_eq!(bodies(&fake).len(), 3);
        // Mới biết là không nhận Medium, mức khác thì phải hỏi mới biết.
        assert_eq!(chat_with(&fake, json!({ "m1": "low" })).unwrap().text, "ok");
        assert_eq!(bodies(&fake)[3]["reasoning_effort"], "low");
    }

    #[test]
    fn a_model_with_a_low_limit_gets_the_plain_question() {
        let fake = FakeServer::start(|_, body| match serde_json::from_str::<Value>(body).unwrap()["max_tokens"].as_u64() {
            Some(600) => (200, json!({ "choices": [{ "message": { "content": "ok" } }] }).to_string()),
            _ => (400, json!({ "error": { "message": "max_tokens is too large" } }).to_string()),
        });
        for sent in [3, 4] {
            assert_eq!(chat_with(&fake, json!({})).unwrap().text, "ok");
            assert_eq!(bodies(&fake).len(), sent);
        }
        assert!(bodies(&fake)[3]["reasoning_effort"].is_null());
    }

    #[test]
    fn an_almost_empty_account_still_gets_an_answer_and_effort_comes_back_later() {
        let fake = FakeServer::start(|_, body| match serde_json::from_str::<Value>(body).unwrap()["max_tokens"].as_u64() {
            Some(600) => (200, json!({ "choices": [{ "message": { "content": "ok" } }] }).to_string()),
            _ => (402, json!({ "error": { "message": "can only afford 700" } }).to_string()),
        });
        for sent in [2, 4] {
            assert_eq!(chat_with(&fake, json!({})).unwrap().text, "ok");
            assert_eq!(bodies(&fake).len(), sent);
        }
        assert_eq!(bodies(&fake)[2]["reasoning_effort"], "medium");
    }

    #[test]
    fn a_bad_question_is_reported_and_not_blamed_on_effort() {
        let fake = FakeServer::start(|_, _| (400, json!({ "error": { "message": "sai model" } }).to_string()));
        for _ in 0..2 {
            assert_eq!(chat_with(&fake, json!({})).unwrap_err(), "Máy nhà yêu cầu bị từ chối (mã 400) sai model");
        }
        assert_eq!(bodies(&fake).len(), 6);
    }

    #[test]
    fn a_failure_hidden_in_a_good_status_is_reported_with_its_reason() {
        for body in [json!({ "error": { "code": 429, "message": "chậm lại" } }), json!({ "choices": [{ "error": { "code": 429, "message": "chậm lại" } }] })] {
            let fake = FakeServer::start(move |_, _| (200, body.to_string()));
            assert_eq!(chat_with(&fake, json!({})).unwrap_err(), "Máy nhà đang hết lượt hoặc bị giới hạn tốc độ (mã 429) chậm lại");
        }
    }

    #[test]
    fn an_error_page_that_is_not_json_keeps_its_reason() {
        let fake = FakeServer::start(|_, _| (404, "404 page not found".into()));
        assert_eq!(chat_with(&fake, json!({})).unwrap_err(), "Máy nhà không tìm thấy model hoặc địa chỉ API (mã 404)");
    }

    #[test]
    fn claude_gets_effort_in_its_own_place() {
        let fake = FakeServer::start(|_, _| (200, json!({ "content": [{ "type": "thinking" }, { "type": "text", "text": "ok" }] }).to_string()));
        let req = AiRequest { provider: "claude".into(), system: "s".into(), prompt: "chào".into(), max_tokens: 600, effort: Effort::Low };
        let reply = tauri::async_runtime::block_on(ask_claude(&reqwest::Client::new(), &fake.url, "k", "", &req)).unwrap();
        assert_eq!(reply.text, "ok");
        assert_eq!(bodies(&fake)[0]["output_config"], json!({ "effort": "low" }));
    }

    #[test]
    fn explains_http_errors() {
        let body = json!({ "error": { "message": "invalid x-api-key" } });
        assert_eq!(explain_error("Claude", 401, &body), "Claude key sai hoặc không có quyền (mã 401) invalid x-api-key");
        assert_eq!(explain_error("Groq", 429, &json!({})), "Groq đang hết lượt hoặc bị giới hạn tốc độ (mã 429)");
    }
}
