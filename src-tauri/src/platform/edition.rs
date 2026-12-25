// Bản dùng riêng hay bản phát hành: đọc từ edition.json ở thư mục gốc, gắn thẳng vào app lúc build.
// Giao diện cũng đọc đúng file đó (src/core/connections.ts), nên hai bên luôn khớp nhau.

use serde::Deserialize;
use std::sync::OnceLock;

/// Nội dung edition.json. Chỉ có thứ công khai, không có key bí mật.
#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Edition {
    /// Máy chủ đồng bộ dùng chung. Trống nghĩa là mỗi người tự nhập máy chủ của mình.
    pub cloud_url: String,
    pub cloud_anon_key: String,
    /// Các cách nối AI được bật.
    pub connections: Vec<String>,
}

/// Bản đang chạy.
pub fn edition() -> &'static Edition {
    static EDITION: OnceLock<Edition> = OnceLock::new();
    EDITION.get_or_init(|| serde_json::from_str(include_str!("../../../edition.json")).expect("edition.json sai định dạng"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn edition_file_is_usable() {
        let e = edition();
        assert_eq!(e.cloud_url.is_empty(), e.cloud_anon_key.is_empty(), "phải điền cả địa chỉ và anon key, hoặc để trống cả hai");
        assert!(e.cloud_url.is_empty() || e.cloud_url.starts_with("https://"));
        for id in &e.connections {
            assert!(["chatgpt", "claude_code", "antigravity", "openrouter"].contains(&id.as_str()), "không có cách nối tên {id}");
        }
    }
}
