// ChatGPT: đăng nhập bằng tài khoản ChatGPT rồi hỏi bằng gói của chính người dùng ("Sign in with ChatGPT").
// Tài liệu gốc: https://developers.openai.com/siwc, phần cho app mã nguồn mở và app chạy tại máy.
//
// Lần đầu: OpenAI cấp cho máy này một mã app riêng (client_id). Mã đó và email nằm trong bảng settings
// để lần sau đăng nhập lại đúng tài khoản. Token nằm trong bảng secrets, đăng xuất thì xoá.

use super::connect::ModelChoice;
use super::effort::{self, Way};
use super::oauth::{self, Loopback};
use super::service::{AiReply, AiRequest};
use crate::platform::config::{get_setting, read_secret, set_secret, set_setting};
use crate::platform::db::now_ms;
use crate::platform::state::{to_text, AppState};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ring::signature::{RsaPublicKeyComponents, RSA_PKCS1_2048_8192_SHA256};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::Duration;
use tauri::async_runtime::Mutex;

const SECRET: &str = "chatgpt";
const HOST_SETTING: &str = "chatgpt_host";
const ACCOUNT_SETTING: &str = "chatgpt_account";

const ISSUER: &str = "https://auth.openai.com";
const RESOURCE: &str = "https://api.openai.com/v1";
const REGISTER: &str = "dynamic_agent_client"; // chỉ dùng cho lần đăng ký đầu tiên
const PLAN_SCOPE: &str = "chatgpt.tokens.use.direct";
const SCOPES: &str = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const CALLBACK: &str = "/auth/callback";
const REFRESH_EARLY_MS: i64 = 2 * 60 * 1000;

const RECONNECT: &str = "phiên ChatGPT đã hết, vào trang AI bấm Continue with ChatGPT lần nữa";

/// Địa chỉ của OpenAI. Test thay bằng máy chủ giả.
pub struct Servers {
    auth: String,
    api: String,
}

impl Servers {
    pub fn real() -> Self {
        Self { auth: ISSUER.into(), api: RESOURCE.into() }
    }
}

/// Tài khoản đã đăng ký trên máy này. Không có token.
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    client_id: String,
    sub: String,
    pub email: String,
    /// Đã đăng nhập nhưng chưa cho dùng gói ChatGPT, lần sau phải hỏi lại.
    #[serde(default)]
    needs_consent: bool,
}

/// Token của tài khoản đang nối.
#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
struct Tokens {
    client_id: String,
    access: String,
    refresh: String,
    expires_at: i64,
}

/// Các mã dùng một lần của một lần đăng nhập.
struct Codes {
    state: String,
    nonce: String,
    verifier: String,
}

impl Codes {
    fn fresh() -> Result<Self, String> {
        Ok(Self { state: oauth::random_token()?, nonce: oauth::random_token()?, verifier: oauth::random_token()? })
    }
}

/// Kết quả đăng nhập. `first` là lần đầu tài khoản này nối với app, khi đó giao diện phải nói rõ là đang dùng gói ChatGPT.
#[derive(Debug, PartialEq)]
pub struct SignedIn {
    pub email: String,
    pub first: bool,
}

/* ---------- Đăng nhập ---------- */

/// Tài khoản máy này đã đăng ký, dù đang nối hay đã đăng xuất.
pub fn account(state: &AppState) -> Result<Option<Account>, String> {
    let conn = state.db.lock().map_err(to_text)?;
    let raw = get_setting(&conn, ACCOUNT_SETTING).map_err(to_text)?;
    Ok(raw.and_then(|text| serde_json::from_str(&text).ok()))
}

/// Mở trình duyệt để đăng nhập và chờ kết quả. `other` là dùng tài khoản khác thay vì tài khoản đã nhớ.
pub async fn sign_in(state: &AppState, other: bool, open: impl FnOnce(&str) -> Result<(), String>) -> Result<SignedIn, String> {
    sign_in_with(state, &Servers::real(), Codes::fresh()?, other, open).await
}

async fn sign_in_with(state: &AppState, servers: &Servers, codes: Codes, other: bool, open: impl FnOnce(&str) -> Result<(), String>) -> Result<SignedIn, String> {
    let known = if other { None } else { account(state)? };
    let gate = Loopback::open()?;
    let redirect = format!("http://127.0.0.1:{}{CALLBACK}", gate.port);
    let attempt = oauth::begin();
    open(&authorize_url(servers, &host_id(state)?, known.as_ref(), &codes, &redirect)?)?;

    let expected = codes.state.clone();
    let back = tauri::async_runtime::spawn_blocking(move || gate.wait(attempt, CALLBACK, |p| p.get("state") == Some(&expected)))
        .await
        .map_err(to_text)??;

    match back.get("error").map(String::as_str) {
        None => {}
        Some("access_denied") => return Err("bạn chưa cho phép nên ChatGPT chưa được nối".into()),
        Some(code) => return Err(format!("ChatGPT không cho đăng nhập ({code})")),
    }
    let code = back.get("code").ok_or("ChatGPT không trả mã đăng nhập, bạn thử lại nhé")?;
    let returned = back.get("client_id").map(String::as_str);
    let client_id = match &known {
        Some(old) if returned.is_none_or(|id| id == old.client_id) => old.client_id.clone(),
        Some(_) => return Err("ChatGPT trả về một đăng ký khác với tài khoản đã nhớ, bạn chọn Tài khoản khác".into()),
        None => returned.filter(|id| !id.is_empty() && *id != REGISTER).ok_or("ChatGPT chưa đăng ký xong app này, bạn thử lại nhé")?.to_string(),
    };

    let form = [("grant_type", "authorization_code"), ("client_id", &client_id), ("code", code), ("code_verifier", &codes.verifier), ("redirect_uri", &redirect), ("resource", RESOURCE)];
    let (status, answer) = post_form(state, &format!("{}/api/accounts/oauth/token", servers.auth), &form).await?;
    if status != 200 {
        return Err(format!("ChatGPT không đổi được mã đăng nhập ({})", error_code(&answer).unwrap_or("lỗi không rõ")));
    }

    let keys: Value = state.http.get(format!("{}/.well-known/jwks.json", servers.auth)).send().await.map_err(network)?.json().await.map_err(network)?;
    let who = check_id_token(answer["id_token"].as_str().unwrap_or(""), &keys, &client_id, &codes.nonce, now_ms() / 1000)?;
    if known.as_ref().is_some_and(|old| old.sub != who.sub) {
        return Err("bạn vừa chọn tài khoản ChatGPT khác với tài khoản đã nhớ. Muốn đổi thì bấm Tài khoản khác".into());
    }

    let allowed = answer["scope"].as_str().unwrap_or("").split_whitespace().any(|s| s == PLAN_SCOPE);
    let tokens = read_tokens_from(&answer, &client_id, None);
    let account = Account { client_id, sub: who.sub, email: who.email, needs_consent: !allowed };
    {
        let conn = state.db.lock().map_err(to_text)?;
        set_setting(&conn, ACCOUNT_SETTING, &serde_json::to_string(&account).map_err(to_text)?).map_err(to_text)?;
    }
    if !allowed {
        return Err("bạn đã đăng nhập nhưng chưa cho app dùng gói ChatGPT. Bấm lại và đồng ý mục đó để nối".into());
    }
    save_tokens(state, &tokens.ok_or("ChatGPT không trả đủ token, bạn thử lại nhé")?)?;
    // Lần trước đăng nhập mà chưa cho dùng gói thì lời báo "đang dùng gói" cũng chưa hiện, nên vẫn tính là lần đầu.
    Ok(SignedIn { email: account.email, first: known.is_none_or(|old| old.needs_consent) })
}

/// Địa chỉ trang đăng nhập với đủ tham số OpenAI yêu cầu.
fn authorize_url(servers: &Servers, host: &str, known: Option<&Account>, codes: &Codes, redirect: &str) -> Result<String, String> {
    let mut query = vec![
        ("client_id", known.map_or(REGISTER, |a| a.client_id.as_str())),
        ("ext_agent_host_id", host),
        ("response_type", "code"),
        ("redirect_uri", redirect),
        ("scope", SCOPES),
        ("resource", RESOURCE),
        ("state", codes.state.as_str()),
        ("nonce", codes.nonce.as_str()),
        ("code_challenge_method", "S256"),
    ];
    match known {
        None => query.push(("agent_name_hint", "Kenyawashed")),
        Some(a) => {
            if !a.email.is_empty() {
                query.push(("login_hint", &a.email));
            }
            if a.needs_consent {
                query.push(("prompt", "consent"));
            }
        }
    }
    let challenge = oauth::challenge(&codes.verifier);
    query.push(("code_challenge", &challenge));
    reqwest::Url::parse_with_params(&format!("{}/api/accounts/authorize", servers.auth), query).map(String::from).map_err(to_text)
}

/// Mã của máy này, tạo một lần rồi dùng mãi. Chỉ là số ngẫu nhiên, không nói lên điều gì về người dùng.
fn host_id(state: &AppState) -> Result<String, String> {
    let conn = state.db.lock().map_err(to_text)?;
    if let Some(id) = get_setting(&conn, HOST_SETTING).map_err(to_text)? {
        return Ok(id);
    }
    let id = format!("urn:uuid:{}", oauth::uuid_v4()?);
    set_setting(&conn, HOST_SETTING, &id).map_err(to_text)?;
    Ok(id)
}

/// Người vừa đăng nhập, lấy từ ID token đã kiểm tra.
#[derive(Debug, PartialEq)]
struct Identity {
    sub: String,
    email: String,
}

/// Kiểm chữ ký, nơi cấp, app nhận, hạn dùng và nonce của ID token. Sai một thứ là bỏ.
fn check_id_token(token: &str, keys: &Value, client_id: &str, nonce: &str, now: i64) -> Result<Identity, String> {
    const BAD: &str = "không xác minh được tài khoản ChatGPT, bạn thử đăng nhập lại";
    let decode = |part: &str| URL_SAFE_NO_PAD.decode(part).map_err(|_| BAD.to_string());
    let parts: Vec<&str> = token.split('.').collect();
    let [head, body, signature] = parts[..] else { return Err(BAD.into()) };
    let header: Value = serde_json::from_slice(&decode(head)?).map_err(|_| BAD)?;
    if header["alg"] != "RS256" {
        return Err(BAD.into());
    }
    let key = keys["keys"].as_array().and_then(|all| all.iter().find(|k| k["kty"] == "RSA" && k["kid"] == header["kid"])).ok_or(BAD)?;
    let (n, e) = (decode(key["n"].as_str().unwrap_or(""))?, decode(key["e"].as_str().unwrap_or(""))?);
    RsaPublicKeyComponents { n: &n, e: &e }
        .verify(&RSA_PKCS1_2048_8192_SHA256, format!("{head}.{body}").as_bytes(), &decode(signature)?)
        .map_err(|_| BAD)?;

    let claims: Value = serde_json::from_slice(&decode(body)?).map_err(|_| BAD)?;
    let for_us = claims["aud"] == client_id || claims["aud"].as_array().is_some_and(|all| all.iter().any(|a| a == client_id));
    let fresh = claims["exp"].as_i64().is_some_and(|exp| exp > now - 60);
    let sub = claims["sub"].as_str().unwrap_or("");
    if claims["iss"] != ISSUER || !for_us || !fresh || claims["nonce"] != nonce || sub.is_empty() {
        return Err(BAD.into());
    }
    Ok(Identity { sub: sub.into(), email: claims["email"].as_str().unwrap_or("").into() })
}

/* ---------- Token ---------- */

/// OpenAI đổi token làm mới sau mỗi lần dùng. Hai nơi cùng làm mới một lúc là mất phiên, nên phải xếp hàng.
static TURN: Mutex<()> = Mutex::const_new(());

fn read_tokens_from(answer: &Value, client_id: &str, old_refresh: Option<&str>) -> Option<Tokens> {
    Some(Tokens {
        client_id: client_id.into(),
        access: answer["access_token"].as_str()?.into(),
        refresh: answer["refresh_token"].as_str().or(old_refresh)?.into(),
        expires_at: now_ms() + answer["expires_in"].as_i64().unwrap_or(3600) * 1000,
    })
}

fn load_tokens(state: &AppState) -> Result<Option<Tokens>, String> {
    Ok(read_secret(state, SECRET)?.and_then(|text| serde_json::from_str(&text).ok()))
}

fn save_tokens(state: &AppState, tokens: &Tokens) -> Result<(), String> {
    let text = serde_json::to_string(tokens).map_err(to_text)?;
    let conn = state.db.lock().map_err(to_text)?;
    set_secret(&conn, SECRET, &text).map_err(to_text)
}

fn forget_tokens(state: &AppState) -> Result<(), String> {
    let conn = state.db.lock().map_err(to_text)?;
    set_secret(&conn, SECRET, "").map_err(to_text)
}

/// Token còn hạn để gọi API. `refused` là token vừa bị từ chối, gặp đúng nó thì làm mới dù chưa hết hạn.
async fn access_token(state: &AppState, servers: &Servers, refused: Option<&str>) -> Result<String, String> {
    let _turn = TURN.lock().await;
    let saved = load_tokens(state)?.ok_or("chưa nối ChatGPT, vào trang AI để nối")?;
    if now_ms() + REFRESH_EARLY_MS < saved.expires_at && refused != Some(saved.access.as_str()) {
        return Ok(saved.access);
    }
    let form = [("grant_type", "refresh_token"), ("client_id", saved.client_id.as_str()), ("refresh_token", &saved.refresh), ("resource", RESOURCE)];
    let (status, answer) = post_form(state, &format!("{}/api/accounts/oauth/token", servers.auth), &form).await?;
    if status == 200 {
        let next = read_tokens_from(&answer, &saved.client_id, Some(&saved.refresh)).ok_or("ChatGPT trả token không đọc được, thử lại sau")?;
        save_tokens(state, &next)?;
        return Ok(next.access);
    }
    let code = error_code(&answer).unwrap_or("");
    let over = ["invalid_grant", "invalid_refresh_token", "token_expired", "refresh_token_expired", "refresh_token_invalidated", "refresh_token_reused"];
    if over.contains(&code) {
        forget_tokens(state)?;
        return Err(RECONNECT.into());
    }
    // Lỗi tạm thời (mạng, máy chủ bận) thì giữ token để thử lại sau.
    Err(format!("chưa làm mới được phiên ChatGPT (mã {status}), thử lại sau ít phút"))
}

/// Đăng xuất: báo OpenAI huỷ phiên rồi xoá token trên máy. Trả về false nếu OpenAI chưa xác nhận.
pub async fn sign_out(state: &AppState) -> Result<bool, String> {
    sign_out_with(state, &Servers::real()).await
}

async fn sign_out_with(state: &AppState, servers: &Servers) -> Result<bool, String> {
    let _turn = TURN.lock().await;
    let Some(saved) = load_tokens(state)? else { return Ok(true) };
    let form = [("token", saved.refresh.as_str()), ("token_type_hint", "refresh_token"), ("client_id", &saved.client_id)];
    let sent = state.http.post(format!("{}/api/accounts/oauth/revoke", servers.auth)).timeout(Duration::from_secs(10)).form(&form).send().await;
    forget_tokens(state)?;
    Ok(sent.is_ok_and(|r| r.status().is_success()))
}

/* ---------- Hỏi ---------- */

/// Các model tài khoản này được dùng, đúng thứ tự OpenAI đưa.
pub async fn models(state: &AppState) -> Result<Vec<ModelChoice>, String> {
    models_with(state, &Servers::real()).await
}

async fn models_with(state: &AppState, servers: &Servers) -> Result<Vec<ModelChoice>, String> {
    let mut refused: Option<String> = None;
    let value = loop {
        let token = access_token(state, servers, refused.as_deref()).await?;
        let response = state.http.get(format!("{}/models", servers.api)).bearer_auth(&token).send().await.map_err(network)?;
        let status = response.status().as_u16();
        let value: Value = response.json().await.unwrap_or_default();
        if status == 200 {
            break value;
        }
        if status == 401 && refused.is_none() {
            refused = Some(token); // token có thể vừa bị thu hồi: làm mới một lần rồi thử lại
            continue;
        }
        return Err(turned_away(state, &token, status, &value).await?);
    };
    let list = value["models"].as_array().cloned().unwrap_or_default();
    Ok(list
        .iter()
        .filter(|m| m["visibility"] == "list")
        .filter_map(|m| m["slug"].as_str().map(|id| ModelChoice { id: id.into(), name: m["display_name"].as_str().unwrap_or(id).into() }))
        .collect())
}

/// Hỏi một câu. `model` trống thì dùng model đầu tiên trong danh sách của tài khoản.
pub async fn ask(state: &AppState, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    ask_with(state, &Servers::real(), model, req).await
}

async fn ask_with(state: &AppState, servers: &Servers, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    let model = match model {
        "" => models_with(state, servers).await?.into_iter().next().ok_or("tài khoản ChatGPT này chưa có model nào dùng được")?.id,
        chosen => chosen.to_string(),
    };
    // Đường này không nhận giới hạn token và nhiệt độ, chỉ gửi đúng những trường được phép.
    let mut body = json!({
        "model": model,
        "instructions": req.system,
        "input": [{ "role": "user", "content": req.prompt }],
        "store": false,
        "stream": true,
    });
    // Tài liệu không nói mức suy nghĩ có được nhận hay không. Bị từ chối thì bỏ ra và gửi lại.
    let place = format!("{} {model} {}", servers.api, req.effort.name());
    if effort::first_way(&place, 0) == Way::Full {
        body["reasoning"] = json!({ "effort": req.effort.name() });
    }
    let mut dropped = false;
    let mut refused: Option<String> = None;
    loop {
        let token = access_token(state, servers, refused.as_deref()).await?;
        let response = state
            .http
            .post(format!("{}/responses", servers.api))
            .timeout(Duration::from_secs(150))
            .bearer_auth(&token)
            .json(&body)
            .send()
            .await
            .map_err(network)?;
        let status = response.status().as_u16();
        let text = response.text().await.map_err(network)?;
        if status == 200 {
            let (text, used) = read_stream(&text)?;
            if dropped {
                effort::remember(&place, Way::NoEffort, 0);
            }
            return Ok(AiReply { text, model: used.unwrap_or(model), tokens: None });
        }
        if status == 401 && refused.is_none() {
            refused = Some(token);
            continue;
        }
        let why: Value = serde_json::from_str(&text).unwrap_or_default();
        let maybe_effort = matches!(status, 400 | 422) || error_code(&why) == Some("subscription_sharing_unsupported_capability");
        if maybe_effort && body["reasoning"].is_object() {
            body.as_object_mut().map(|fields| fields.remove("reasoning"));
            dropped = true;
            continue;
        }
        return Err(turned_away(state, &token, status, &why).await?);
    }
}

/// Câu lỗi khi ChatGPT từ chối. Token vừa làm mới mà vẫn bị từ chối thì bỏ hẳn, để trang AI hiện lại nút đăng nhập.
/// Người dùng vừa đăng nhập lại trong lúc chờ thì giữ token mới.
async fn turned_away(state: &AppState, access: &str, status: u16, body: &Value) -> Result<String, String> {
    let why = explain(status, body);
    if why == RECONNECT {
        let _turn = TURN.lock().await;
        if load_tokens(state)?.is_some_and(|saved| saved.access == access) {
            forget_tokens(state)?;
        }
    }
    Ok(why)
}

/// Ghép các mẩu chữ trong luồng trả lời. Chỉ tính là xong khi có "response.completed".
fn read_stream(stream: &str) -> Result<(String, Option<String>), String> {
    let mut text = String::new();
    for line in stream.lines() {
        let Some(data) = line.strip_prefix("data:") else { continue };
        let Ok(event) = serde_json::from_str::<Value>(data.trim()) else { continue };
        match event["type"].as_str().unwrap_or("") {
            "response.output_text.delta" => text.push_str(event["delta"].as_str().unwrap_or("")),
            "response.completed" => return Ok((text, event["response"]["model"].as_str().map(String::from))),
            "response.failed" => return Err(explain(200, &event["response"])),
            "error" => return Err(explain(200, &event)),
            "response.incomplete" => return Err("ChatGPT dừng giữa chừng, bạn thử lại nhé".into()),
            _ => {}
        }
    }
    Err("ChatGPT ngắt kết nối giữa chừng, bạn thử lại nhé".into())
}

/* ---------- Lỗi ---------- */

fn network(err: reqwest::Error) -> String {
    // Bỏ địa chỉ khỏi câu lỗi, vì địa chỉ đăng nhập có mã dùng một lần.
    format!("không kết nối được ChatGPT: {}", err.without_url())
}

async fn post_form(state: &AppState, url: &str, form: &[(&str, &str)]) -> Result<(u16, Value), String> {
    let response = state.http.post(url).form(form).send().await.map_err(network)?;
    let status = response.status().as_u16();
    Ok((status, response.json().await.unwrap_or_default()))
}

/// Mã lỗi máy đọc được. OpenAI để ở `error` (chuỗi) hoặc `error.code`.
fn error_code(body: &Value) -> Option<&str> {
    body["error"]["code"].as_str().or_else(|| body["error"].as_str()).or_else(|| body["code"].as_str())
}

fn explain(status: u16, body: &Value) -> String {
    match (error_code(body).unwrap_or(""), status) {
        ("subscription_sharing_usage_limit_exceeded", _) => "gói ChatGPT đã chạm giới hạn, xem ở chatgpt.com/settings/usage".into(),
        ("subscription_sharing_user_not_eligible", _) => "tài khoản ChatGPT này không được dùng gói trong app khác, do loại gói hoặc do nơi quản lý tài khoản".into(),
        ("subscription_sharing_usage_unavailable" | "subscription_sharing_user_unavailable", _) => "ChatGPT chưa kiểm tra được gói của bạn, thử lại sau ít phút".into(),
        ("subscription_sharing_unsupported_capability", _) => "model ChatGPT này không nhận câu hỏi của app, chọn model khác ở trang AI".into(),
        ("subscription_sharing_invalid_user", _) | (_, 401) => RECONNECT.into(),
        (code, _) => {
            let detail = body["error"]["message"].as_str().or_else(|| body["detail"].as_str()).or_else(|| body["message"].as_str()).unwrap_or(code);
            format!("ChatGPT từ chối yêu cầu (mã {status}) {detail}").trim().to_string()
        }
    }
}

#[cfg(test)]
#[path = "chatgpt_tests.rs"]
mod tests;
