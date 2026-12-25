// Máy chủ HTTP giả cho test: trả lời theo một hàm và nhớ lại các yêu cầu đã nhận. Chỉ có khi chạy cargo test.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{Arc, Mutex};

pub struct FakeServer {
    pub url: String,
    seen: Arc<Mutex<Vec<(String, String)>>>,
}

impl FakeServer {
    /// `answer` nhận đường dẫn và nội dung gửi lên, trả về mã HTTP và nội dung trả lời.
    pub fn start(answer: impl Fn(&str, &str) -> (u16, String) + Send + 'static) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let mut stream = stream.unwrap();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut first = String::new();
                reader.read_line(&mut first).unwrap();
                let mut length = 0;
                loop {
                    let mut line = String::new();
                    if reader.read_line(&mut line).unwrap() <= 2 {
                        break;
                    }
                    if let Some(n) = line.to_lowercase().strip_prefix("content-length:") {
                        length = n.trim().parse().unwrap();
                    }
                }
                let mut body = vec![0; length];
                reader.read_exact(&mut body).unwrap();
                let (path, body) = (first.split(' ').nth(1).unwrap_or("").to_string(), String::from_utf8(body).unwrap());
                let (status, text) = answer(&path, &body);
                log.lock().unwrap().push((path, body));
                let _ = write!(stream, "HTTP/1.1 {status} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len());
            }
        });
        Self { url, seen }
    }

    pub fn requests(&self) -> Vec<(String, String)> {
        self.seen.lock().unwrap().clone()
    }
}

/// Mở một link ở luồng khác, giống như trình duyệt quay về app sau khi đăng nhập.
pub fn visit(url: String) {
    std::thread::spawn(move || {
        tauri::async_runtime::block_on(reqwest::Client::new().get(url).send()).unwrap();
    });
}
