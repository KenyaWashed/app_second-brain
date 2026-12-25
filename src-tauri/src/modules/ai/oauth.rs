// Phần chung của các cách đăng nhập qua trình duyệt (OAuth): số ngẫu nhiên, mã PKCE
// và một cổng nhỏ trên máy này để trình duyệt báo kết quả về.
//
// Cổng chỉ nghe ở địa chỉ của chính máy này, chỉ mở trong lúc chờ đăng nhập, và chỉ nhận
// kết quả mang đúng mã `state` của lần đang chờ. Trang khác gọi bừa vào thì bị bỏ qua.

use crate::platform::state::to_text;
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ring::{digest, rand::{SecureRandom, SystemRandom}};
use std::collections::HashMap;
use std::io::{ErrorKind, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

const WAIT: Duration = Duration::from_secs(5 * 60);
const MAX_REQUEST: usize = 32 * 1024;

/// Số byte ngẫu nhiên dùng cho mã bí mật.
fn random_bytes<const N: usize>() -> Result<[u8; N], String> {
    let mut bytes = [0u8; N];
    SystemRandom::new().fill(&mut bytes).map_err(|_| "máy không tạo được số ngẫu nhiên".to_string())?;
    Ok(bytes)
}

/// Chuỗi ngẫu nhiên 256 bit, dùng được trong đường link.
pub fn random_token() -> Result<String, String> {
    Ok(URL_SAFE_NO_PAD.encode(random_bytes::<32>()?))
}

/// Mã UUID phiên bản 4.
pub fn uuid_v4() -> Result<String, String> {
    let mut b = random_bytes::<16>()?;
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    let hex: String = b.iter().map(|x| format!("{x:02x}")).collect();
    Ok(format!("{}-{}-{}-{}-{}", &hex[..8], &hex[8..12], &hex[12..16], &hex[16..20], &hex[20..]))
}

/// Phần gửi lên trình duyệt của mã PKCE. Phần gốc giữ lại để đổi lấy token.
pub fn challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(digest::digest(&digest::SHA256, verifier.as_bytes()))
}

/* ---------- Lần đăng nhập đang chờ ---------- */

static ATTEMPT: AtomicU64 = AtomicU64::new(0);

/// Bắt đầu một lần đăng nhập mới. Lần đang chờ trước đó (nếu có) tự dừng.
pub fn begin() -> u64 {
    ATTEMPT.fetch_add(1, Ordering::SeqCst) + 1
}

/// Dừng lần đăng nhập đang chờ.
pub fn cancel() {
    begin();
}

/* ---------- Cổng nhận kết quả ---------- */

/// Cổng tạm trên máy này. Cùng một số cổng cho cả IPv4 và IPv6, vì "localhost" có thể là một trong hai.
pub struct Loopback {
    listeners: Vec<TcpListener>,
    pub port: u16,
}

impl Loopback {
    pub fn open() -> Result<Self, String> {
        let v4 = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| format!("không mở được cổng chờ đăng nhập: {e}"))?;
        let port = v4.local_addr().map_err(to_text)?.port();
        let mut listeners = vec![v4];
        listeners.extend(TcpListener::bind(("::1", port)));
        for listener in &listeners {
            listener.set_nonblocking(true).map_err(to_text)?;
        }
        Ok(Self { listeners, port })
    }

    /// Chờ trình duyệt mở `path` với tham số hợp lệ, trả về các tham số. Hàm này chặn luồng đang chạy nó.
    pub fn wait(self, attempt: u64, path: &str, valid: impl Fn(&HashMap<String, String>) -> bool) -> Result<HashMap<String, String>, String> {
        let until = Instant::now() + WAIT;
        // Trình duyệt hay mở sẵn vài kết nối trống, nên đọc nhiều kết nối cùng lúc, không chờ từng cái.
        let mut open: Vec<(TcpStream, Vec<u8>, Instant)> = Vec::new();
        loop {
            if ATTEMPT.load(Ordering::SeqCst) != attempt {
                return Err("đã huỷ đăng nhập".into());
            }
            if Instant::now() > until {
                return Err("chờ đăng nhập quá 5 phút nên đã dừng, bạn bấm lại nhé".into());
            }
            for listener in &self.listeners {
                while let Ok((stream, _)) = listener.accept() {
                    if stream.set_nonblocking(true).is_ok() {
                        open.push((stream, Vec::new(), Instant::now()));
                    }
                }
            }
            let mut still_open = Vec::new();
            for (mut stream, mut bytes, since) in open {
                match read_head(&mut stream, &mut bytes) {
                    Head::More if since.elapsed() < Duration::from_secs(20) => still_open.push((stream, bytes, since)),
                    Head::More | Head::Closed => {}
                    Head::Done => match parse_target(&bytes) {
                        Some((got, params)) if got == path && valid(&params) => {
                            let ok = !params.contains_key("error");
                            reply(stream, 200, if ok { "Xong rồi" } else { "Chưa nối được" }, "Bạn đóng thẻ này và quay lại Kenyawashed.");
                            return Ok(params);
                        }
                        Some((got, _)) if got == path => reply(stream, 400, "Link này không còn dùng được", "Quay lại Kenyawashed và bấm nối lại."),
                        _ => reply(stream, 404, "Không có gì ở đây", ""),
                    },
                }
            }
            open = still_open;
            std::thread::sleep(Duration::from_millis(40));
        }
    }
}

enum Head {
    More,
    Done,
    Closed,
}

/// Đọc những gì đã tới, cho tới dòng trống kết thúc phần đầu của yêu cầu HTTP.
fn read_head(stream: &mut TcpStream, bytes: &mut Vec<u8>) -> Head {
    let mut chunk = [0u8; 4096];
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => return Head::Closed,
            Ok(n) => bytes.extend_from_slice(&chunk[..n]),
            Err(e) if e.kind() == ErrorKind::WouldBlock => return Head::More,
            Err(_) => return Head::Closed,
        }
        if bytes.windows(4).any(|w| w == b"\r\n\r\n") {
            return Head::Done;
        }
        if bytes.len() > MAX_REQUEST {
            return Head::Closed;
        }
    }
}

/// Lấy đường dẫn và tham số từ dòng đầu, ví dụ "GET /callback?code=a HTTP/1.1".
fn parse_target(bytes: &[u8]) -> Option<(String, HashMap<String, String>)> {
    let text = std::str::from_utf8(bytes).ok()?;
    let mut words = text.lines().next()?.split(' ');
    if words.next()? != "GET" {
        return None;
    }
    let url = reqwest::Url::parse("http://127.0.0.1").ok()?.join(words.next()?).ok()?;
    Some((url.path().to_string(), url.query_pairs().into_owned().collect()))
}

/// Trả một trang nhỏ cho trình duyệt rồi đóng kết nối.
fn reply(mut stream: TcpStream, status: u16, title: &str, text: &str) {
    let body = format!(
        "<!doctype html><html lang=vi><meta charset=utf-8><title>Kenyawashed</title>\
         <style>:root{{color-scheme:dark}}body{{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;background:#09090a;color:#f3f1ec;font:15px system-ui}}\
         h1{{margin:0;font-weight:300;font-size:40px}}p{{margin:0;color:#a5a29a}}</style><h1>{title}</h1><p>{text}</p>"
    );
    let _ = stream.set_nonblocking(false);
    let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));
    let _ = write!(
        stream,
        "HTTP/1.1 {status} OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = stream.flush();
}

/// Các bài test đăng nhập dùng chung một biến ATTEMPT, nên phải chạy lần lượt.
#[cfg(test)]
pub static TEST_TURN: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn challenge_matches_the_standard_example() {
        // Ví dụ trong phụ lục B của RFC 7636.
        assert_eq!(challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    }

    #[test]
    fn tokens_and_ids_are_fresh_and_well_formed() {
        assert_ne!(random_token().unwrap(), random_token().unwrap());
        assert_eq!(random_token().unwrap().len(), 43);
        let id = uuid_v4().unwrap();
        let shape = regex::Regex::new("^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$").unwrap();
        assert!(shape.is_match(&id), "{id}");
    }

    fn get(port: u16, target: &str) -> String {
        let mut stream = TcpStream::connect(("127.0.0.1", port)).unwrap();
        write!(stream, "GET {target} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").unwrap();
        let mut answer = String::new();
        stream.read_to_string(&mut answer).unwrap();
        answer
    }

    #[test]
    fn waits_for_the_right_state_and_ignores_the_rest() {
        let _turn = TEST_TURN.lock().unwrap_or_else(|e| e.into_inner());
        let gate = Loopback::open().unwrap();
        let port = gate.port;
        let attempt = begin();
        let waiting = std::thread::spawn(move || gate.wait(attempt, "/auth/callback", |p| p.get("state").map(String::as_str) == Some("đúng")));

        let _idle = TcpStream::connect(("127.0.0.1", port)).unwrap(); // kết nối trống không được làm kẹt
        assert!(get(port, "/favicon.ico").starts_with("HTTP/1.1 404"));
        assert!(get(port, "/auth/callback?code=x&state=sai").starts_with("HTTP/1.1 400"));
        assert!(get(port, "/auth/callback?code=a%2Bb&state=%C4%91%C3%BAng").starts_with("HTTP/1.1 200"));
        assert_eq!(waiting.join().unwrap().unwrap()["code"], "a+b");
    }

    #[test]
    fn a_new_attempt_stops_the_old_one() {
        let _turn = TEST_TURN.lock().unwrap_or_else(|e| e.into_inner());
        let gate = Loopback::open().unwrap();
        let attempt = begin();
        let waiting = std::thread::spawn(move || gate.wait(attempt, "/x", |_| true));
        cancel();
        assert_eq!(waiting.join().unwrap().unwrap_err(), "đã huỷ đăng nhập");
    }
}
