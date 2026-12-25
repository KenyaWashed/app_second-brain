// Test của chatgpt.rs, chạy với máy chủ giả. Không gọi ra mạng.
// Hai ID token ở dưới ký một lần bằng khoá RSA đã bỏ đi. Người và email trong đó đều bịa.

use super::*;
use crate::modules::ai::fake_server::{visit, FakeServer};
use crate::platform::db::open_in_memory;
use std::collections::HashMap;

const KEY_N: &str = "lqUyjWn3iz91V77fV-SLM3iorrEcYfwYUB08x_M9pnvhtmrFoIg19QKY1kS4DIPII0rOw2Z5xWVPdY6ui_7vYCp9TUxfei_5zselhK5wof67nI8Glxnb0PpcCo3eBIDc_UOHkviEfKF_fL7lQb-AhI32OjzVRqqXkvJSUiXUJo1mUm0QksgLS5W8T9MF4IvxPGtEvY7xlATrOPpTeL7MlAKoGc0FKikmsP9Rea6kh1NzasefYPXhRSCYE01hG5Dhd2SBHHLPu_T9bFEOePrwCnjUlM-wAIgrkNF3FA10n4O21is7BUCYfOnqcBdm0TjSMMckERSVMoVE4mntfdmjtQ";
const TOKEN_AN: &str = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL2F1dGgub3BlbmFpLmNvbSIsImF1ZCI6ImFwcC0xIiwic3ViIjoidXNlci0xIiwiZW1haWwiOiJhbkBleGFtcGxlLmNvbSIsIm5vbmNlIjoibm9uY2UtMSIsImV4cCI6NDEwMjQ0NDgwMH0.HSoDard8MiDbER_fVCjYNP30VfV-sj1kPrtUJZSJ9zLjntsnQGpyRLEO0dFeCM78aGCBOyxWaMOLEZcJ3Ufm2JpTQtlIgAnuTx8h0HoLunpxBxXL9_469UF5mM_4ZrOLBc5DCb8xahq84-pYMh9Bdrtdys0UIMFqusJKJ_KX9t5ZvUdimp2LAT9gMyL7_-o8EogW44NXZ-7GWq4HA9NuNTi5v2FZtjn4WRcwL9Gu8Ze3pCKlLBK_CshMFzsoqHkSiii42621WeNcjS64L8GDSDJgjbvaPNLURlF2xdNs6bIRGFEpxKjn-qeoxnH_ckikLn0cE90etPoWh10U8TPQGg";
const TOKEN_BINH: &str = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImsxIiwidHlwIjoiSldUIn0.eyJpc3MiOiJodHRwczovL2F1dGgub3BlbmFpLmNvbSIsImF1ZCI6ImFwcC0xIiwic3ViIjoidXNlci0yIiwiZW1haWwiOiJiaW5oQGV4YW1wbGUuY29tIiwibm9uY2UiOiJub25jZS0xIiwiZXhwIjo0MTAyNDQ0ODAwfQ.SaZySlmJsUs7-pJ1Luj6pOwjgfUZQO_Ot7iso-Orf-Uwzr_a5cowQmXEKSgl0x30CqOiEhkTQnmeNAIBQH9R-t0Z6ChwToqB6THJ8N3kDuEB7mjoqU1mVYG3zLSTrkrucPdlBZbYQmLkNr-c0aweeeGAYBV18jsNSK4fHfvlVfF3sijeH8AnqkxV8MMuSYhJYfpGb2IbqIlLzCxz6DqTY4Tk9ZmtpahcyZStiIkfK0GGdUAMigo7W4nJIYMYhSNYubX2hu2TaLDWz-2BmLrcwbXKSnct4RpIjAJqbvZNWuOZHbiXaR0pU4S2shQxRq-oettgKH-ZO2f1ikqQRgZdUQ";
const FULL_SCOPE: &str = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";

fn keys() -> Value {
    json!({ "keys": [{ "kty": "RSA", "kid": "k1", "alg": "RS256", "n": KEY_N, "e": "AQAB" }] })
}

fn new_state() -> AppState {
    AppState { db: open_in_memory().into(), data_dir: "".into(), http: reqwest::Client::new() }
}

fn codes() -> Codes {
    Codes { state: "state-1".into(), nonce: "nonce-1".into(), verifier: "verifier-1".into() }
}

/// Máy chủ giả: cấp token, đưa khoá công khai. Phiên mới tên a2, r2.
fn auth_server(id_token: &'static str, scope: &'static str) -> FakeServer {
    FakeServer::start(move |path, _| match path {
        "/.well-known/jwks.json" => (200, keys().to_string()),
        "/api/accounts/oauth/token" => (200, json!({ "access_token": "a2", "refresh_token": "r2", "expires_in": 3600, "id_token": id_token, "scope": scope }).to_string()),
        _ => (404, String::new()),
    })
}

fn servers(fake: &FakeServer) -> Servers {
    Servers { auth: fake.url.clone(), api: fake.url.clone() }
}

/// Đăng nhập trọn một lượt, trả về kết quả và các tham số đã gửi lên trang đăng nhập.
fn go_through(state: &AppState, fake: &FakeServer, other: bool, answer: &str) -> (Result<SignedIn, String>, HashMap<String, String>) {
    let mut sent = HashMap::new();
    let result = tauri::async_runtime::block_on(sign_in_with(state, &servers(fake), codes(), other, |page| {
        sent = reqwest::Url::parse(page).unwrap().query_pairs().into_owned().collect();
        visit(format!("{}?{answer}", sent["redirect_uri"]));
        Ok(())
    }));
    (result, sent)
}

#[test]
fn id_token_must_match_every_check() {
    let check = |token: &str, aud: &str, nonce: &str, now: i64| check_id_token(token, &keys(), aud, nonce, now);
    let now = 1_790_000_000;
    assert_eq!(check(TOKEN_AN, "app-1", "nonce-1", now).unwrap(), Identity { sub: "user-1".into(), email: "an@example.com".into() });
    assert!(check(TOKEN_AN, "app-2", "nonce-1", now).is_err(), "cấp cho app khác");
    assert!(check(TOKEN_AN, "app-1", "nonce-2", now).is_err(), "của lần đăng nhập khác");
    assert!(check(TOKEN_AN, "app-1", "nonce-1", 4_102_444_800 + 61).is_err(), "hết hạn");

    // Ghép phần nội dung của người này với chữ ký của người kia.
    let (a, b): (Vec<&str>, Vec<&str>) = (TOKEN_AN.split('.').collect(), TOKEN_BINH.split('.').collect());
    assert!(check(&format!("{}.{}.{}", a[0], b[1], a[2]), "app-1", "nonce-1", now).is_err(), "nội dung bị sửa");
    let none = URL_SAFE_NO_PAD.encode(r#"{"alg":"none","kid":"k1"}"#);
    assert!(check(&format!("{none}.{}.", a[1]), "app-1", "nonce-1", now).is_err(), "không có chữ ký");
    assert!(check("", "app-1", "nonce-1", now).is_err());
}

#[test]
fn first_sign_in_registers_then_later_ones_reuse_it() {
    let _turn = oauth::TEST_TURN.lock().unwrap_or_else(|e| e.into_inner());
    let (state, fake) = (new_state(), auth_server(TOKEN_AN, FULL_SCOPE));

    let (result, sent) = go_through(&state, &fake, false, "code=c1&state=state-1&client_id=app-1");
    assert_eq!(result.unwrap(), SignedIn { email: "an@example.com".into(), first: true });
    assert_eq!(sent["client_id"], REGISTER);
    assert_eq!(sent["code_challenge"], oauth::challenge("verifier-1"));
    assert!(sent["redirect_uri"].starts_with("http://127.0.0.1:"));
    let form = &fake.requests()[0].1;
    assert!(form.contains("client_id=app-1") && form.contains("code=c1") && form.contains("code_verifier=verifier-1"), "{form}");
    assert_eq!(load_tokens(&state).unwrap().unwrap().refresh, "r2");

    // Lần sau dùng lại mã app và gợi ý đúng tài khoản cũ, trên cùng một máy.
    let (result, again) = go_through(&state, &fake, false, "code=c2&state=state-1");
    assert!(!result.unwrap().first);
    assert_eq!((again["client_id"].as_str(), again["login_hint"].as_str()), ("app-1", "an@example.com"));
    assert_eq!(again["ext_agent_host_id"], sent["ext_agent_host_id"]);

    // Chọn nhầm người khác thì không đổi gì.
    let binh = auth_server(TOKEN_BINH, FULL_SCOPE);
    let (result, _) = go_through(&state, &binh, false, "code=c3&state=state-1");
    assert!(result.unwrap_err().contains("Tài khoản khác"));
    assert_eq!(account(&state).unwrap().unwrap().email, "an@example.com");

    // Bấm "Tài khoản khác" thì đăng ký lại từ đầu.
    let (result, fresh) = go_through(&state, &binh, true, "code=c4&state=state-1&client_id=app-1");
    assert_eq!(result.unwrap().email, "binh@example.com");
    assert_eq!(fresh["client_id"], REGISTER);
}

#[test]
fn no_plan_permission_means_not_connected() {
    let _turn = oauth::TEST_TURN.lock().unwrap_or_else(|e| e.into_inner());
    let (state, fake) = (new_state(), auth_server(TOKEN_AN, "openid profile email"));
    let (result, _) = go_through(&state, &fake, false, "code=c&state=state-1&client_id=app-1");
    assert!(result.unwrap_err().contains("chưa cho app dùng gói ChatGPT"));
    assert!(load_tokens(&state).unwrap().is_none());

    let (_, again) = go_through(&state, &fake, false, "code=c&state=state-1");
    assert_eq!(again["prompt"], "consent");
    let (result, _) = go_through(&state, &auth_server(TOKEN_AN, FULL_SCOPE), false, "code=c&state=state-1");
    assert!(result.unwrap().first, "lần đầu dùng được gói thì vẫn phải báo");

    let (result, _) = go_through(&state, &fake, false, "error=access_denied&state=state-1");
    assert_eq!(result.unwrap_err(), "bạn chưa cho phép nên ChatGPT chưa được nối");
}

fn signed_in(expires_at: i64) -> AppState {
    let state = new_state();
    save_tokens(&state, &Tokens { client_id: "app-1".into(), access: "a1".into(), refresh: "r1".into(), expires_at }).unwrap();
    state
}

fn question() -> AiRequest {
    AiRequest { provider: "chatgpt".into(), system: "ngắn gọn".into(), prompt: "chào".into(), max_tokens: 100, effort: Default::default() }
}

const ANSWER: &str = "event: response.output_text.delta\ndata: {\"type\":\"response.output_text.delta\",\"delta\":\"xin \"}\n\ndata: {\"type\":\"response.output_text.delta\",\"delta\":\"chào\"}\n\ndata: {\"type\":\"response.completed\",\"response\":{\"model\":\"gpt-x\"}}\n\n";

#[test]
fn asks_with_the_first_model_and_only_allowed_fields() {
    let state = signed_in(now_ms() + 3_600_000);
    let fake = FakeServer::start(|path, _| match path {
        "/models" => (200, json!({ "models": [{ "slug": "ẩn", "visibility": "hide" }, { "slug": "gpt-x", "display_name": "GPT X", "visibility": "list" }] }).to_string()),
        _ => (200, ANSWER.into()),
    });
    let reply = tauri::async_runtime::block_on(ask_with(&state, &servers(&fake), "", &question())).unwrap();
    assert_eq!((reply.text.as_str(), reply.model.as_str()), ("xin chào", "gpt-x"));
    let body: Value = serde_json::from_str(&fake.requests()[1].1).unwrap();
    let mut fields: Vec<&str> = body.as_object().unwrap().keys().map(String::as_str).collect();
    fields.sort();
    assert_eq!(fields, ["input", "instructions", "model", "reasoning", "store", "stream"]);
    assert_eq!(body["reasoning"], json!({ "effort": "medium" }));
}

#[test]
fn a_refused_effort_is_dropped_and_not_sent_again() {
    let state = signed_in(now_ms() + 3_600_000);
    let fake = FakeServer::start(|_, body| match body.contains("reasoning") {
        true => (400, json!({ "error": { "message": "Unsupported parameter: reasoning" } }).to_string()),
        false => (200, ANSWER.into()),
    });
    for _ in 0..2 {
        assert_eq!(tauri::async_runtime::block_on(ask_with(&state, &servers(&fake), "gpt-x", &question())).unwrap().text, "xin chào");
    }
    let with_effort: Vec<bool> = fake.requests().iter().map(|(_, body)| body.contains("reasoning")).collect();
    assert_eq!(with_effort, [true, false, false]);
}

#[test]
fn a_refused_token_is_renewed_once() {
    let state = signed_in(now_ms() + 3_600_000);
    let tries = std::sync::atomic::AtomicUsize::new(0);
    let fake = FakeServer::start(move |path, _| match path {
        "/responses" if tries.fetch_add(1, std::sync::atomic::Ordering::SeqCst) == 0 => (401, "{}".into()),
        "/responses" => (200, ANSWER.into()),
        _ => (200, json!({ "access_token": "a2", "refresh_token": "r2", "expires_in": 3600 }).to_string()),
    });
    let reply = tauri::async_runtime::block_on(ask_with(&state, &servers(&fake), "gpt-x", &question())).unwrap();
    assert_eq!(reply.text, "xin chào");
    let saved = load_tokens(&state).unwrap().unwrap();
    assert_eq!((saved.access.as_str(), saved.refresh.as_str()), ("a2", "r2"));
}

#[test]
fn a_session_refused_twice_is_forgotten() {
    for model in ["", "gpt-x"] {
        let state = signed_in(now_ms() + 3_600_000);
        let fake = FakeServer::start(|path, _| match path {
            "/responses" | "/models" => (401, "{}".into()),
            _ => (200, json!({ "access_token": "a2", "refresh_token": "r2", "expires_in": 3600 }).to_string()),
        });
        let error = tauri::async_runtime::block_on(ask_with(&state, &servers(&fake), model, &question())).unwrap_err();
        assert_eq!((error.as_str(), load_tokens(&state).unwrap().is_none()), (RECONNECT, true));
    }
}

#[test]
fn a_dead_session_is_forgotten_but_a_busy_server_is_not() {
    let ask_error = |status: u16, body: &'static str| {
        let state = signed_in(now_ms() - 1);
        let fake = FakeServer::start(move |_, _| (status, body.into()));
        let error = tauri::async_runtime::block_on(ask_with(&state, &servers(&fake), "gpt-x", &question())).unwrap_err();
        (error, load_tokens(&state).unwrap().is_some())
    };
    assert_eq!(ask_error(400, r#"{"error":"invalid_grant"}"#), (RECONNECT.into(), false));
    let (error, kept) = ask_error(503, "");
    assert!(error.contains("thử lại sau") && kept, "{error}");
}

#[test]
fn signing_out_always_clears_this_machine() {
    for (status, confirmed) in [(200, true), (500, false)] {
        let state = signed_in(0);
        let fake = FakeServer::start(move |_, _| (status, String::new()));
        assert_eq!(tauri::async_runtime::block_on(sign_out_with(&state, &servers(&fake))), Ok(confirmed));
        assert!(load_tokens(&state).unwrap().is_none());
        assert!(fake.requests()[0].1.contains("token=r1"));
    }
}

#[test]
fn a_cut_or_failed_stream_is_an_error() {
    assert!(read_stream("data: {\"type\":\"response.output_text.delta\",\"delta\":\"nửa câu\"}\n").is_err());
    let limit = r#"data: {"type":"response.failed","response":{"error":{"code":"subscription_sharing_usage_limit_exceeded"}}}"#;
    assert_eq!(read_stream(limit).unwrap_err(), "gói ChatGPT đã chạm giới hạn, xem ở chatgpt.com/settings/usage");
}
