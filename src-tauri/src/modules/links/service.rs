// Đọc một trang web để AI tóm tắt đúng: lấy tiêu đề, mô tả và một đoạn chữ đầu trang.
// Chỉ tải tối đa 2 MB, hết 15 giây thì bỏ, để link nặng không làm treo app.

use crate::platform::state::to_text;
use regex::Regex;
use serde::Serialize;

/// Thông tin lấy được từ trang.
#[derive(Serialize, Debug, Default)]
pub struct LinkInfo {
    pub url: String,
    pub title: String,
    pub description: String,
    pub site: String,
    pub snippet: String,
}

const MAX_BYTES: usize = 2 * 1024 * 1024;

/// Tải trang và rút thông tin. Chỉ nhận link http hoặc https.
pub async fn read(http: &reqwest::Client, url: &str) -> Result<LinkInfo, String> {
    let parsed = reqwest::Url::parse(url).map_err(|_| "link không hợp lệ".to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("chỉ đọc được link http hoặc https".into());
    }
    let site = parsed.host_str().unwrap_or("").trim_start_matches("www.").to_string();

    let mut response = http
        .get(parsed.clone())
        .timeout(std::time::Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("không tải được trang: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("trang trả về mã {}", response.status().as_u16()));
    }

    // File PDF (ví dụ paper) thì không đọc nội dung, chỉ lấy tên file.
    let content_type = response.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("").to_lowercase();
    if content_type.contains("pdf") {
        let name = parsed.path_segments().and_then(|mut s| s.next_back()).unwrap_or("").to_string();
        return Ok(LinkInfo { url: url.into(), title: name, site, ..Default::default() });
    }

    // Đọc từng phần, dừng khi đủ 2 MB.
    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("lỗi khi tải trang: {e}"))? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() >= MAX_BYTES {
            break;
        }
    }
    let html = String::from_utf8_lossy(&bytes);
    Ok(parse_html(url, &site, &html))
}

/// Mở link bằng trình duyệt mặc định. Chỉ nhận http và https.
pub fn open_in_browser(url: String) -> Result<(), String> {
    // Url::parse đổi phần đầu thành chữ thường, nên "Https://..." gõ từ điện thoại cũng mở được.
    let parsed = reqwest::Url::parse(url.trim()).map_err(|_| "link không hợp lệ".to_string())?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("chỉ mở được link http hoặc https".into());
    }
    tauri_plugin_opener::open_url(parsed.as_str(), None::<&str>).map_err(to_text)
}

/// Rút tiêu đề, mô tả và đoạn chữ từ HTML. Tách riêng để dễ test không cần mạng.
fn parse_html(url: &str, site: &str, html: &str) -> LinkInfo {
    let title = meta_content(html, "og:title")
        .or_else(|| first_capture(html, r"(?is)<title[^>]*>(.*?)</title>"))
        .unwrap_or_default();
    let description = meta_content(html, "og:description").or_else(|| meta_content(html, "description")).unwrap_or_default();
    let site_name = meta_content(html, "og:site_name").unwrap_or_else(|| site.to_string());
    LinkInfo {
        url: url.into(),
        title: clean_text(&title, 200),
        description: clean_text(&description, 500),
        site: site_name,
        snippet: page_text(html, 3000),
    }
}

/// Lấy nội dung thẻ <meta property="..."> hoặc <meta name="...">, thứ tự thuộc tính nào cũng được.
/// Dấu đóng phải cùng loại với dấu mở, nếu không tiêu đề bị cắt ở dấu nháy trong chữ như What's.
fn meta_content(html: &str, name: &str) -> Option<String> {
    let escaped = regex::escape(name);
    let before = format!(r#"(?is)<meta[^>]+(?:property|name)\s*=\s*["']{escaped}["'][^>]*content\s*=\s*(?:"([^"]*)"|'([^']*)')"#);
    let after = format!(r#"(?is)<meta[^>]+content\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*(?:property|name)\s*=\s*["']{escaped}["']"#);
    first_capture(html, &before).or_else(|| first_capture(html, &after)).filter(|s| !s.trim().is_empty())
}

/// Trả về nhóm đầu tiên có chữ khớp trong biểu thức chính quy.
fn first_capture(text: &str, pattern: &str) -> Option<String> {
    let re = Regex::new(pattern).ok()?;
    re.captures(text).and_then(|c| c.iter().skip(1).flatten().next().map(|m| m.as_str().to_string()))
}

/// Bỏ thẻ HTML, script, style và gom khoảng trắng, lấy tối đa `max` ký tự.
/// \b để "head" không khớp nhầm thẻ <header> rồi xoá mất phần đầu bài.
fn page_text(html: &str, max: usize) -> String {
    let no_scripts = Regex::new(r"(?is)<(script|style|noscript|svg|head)\b[^>]*>.*?</(script|style|noscript|svg|head)>").unwrap().replace_all(html, " ");
    let no_tags = Regex::new(r"(?s)<[^>]+>").unwrap().replace_all(&no_scripts, " ");
    clean_text(&no_tags, max)
}

/// Giải mã vài ký tự HTML hay gặp, gom khoảng trắng và cắt độ dài theo ký tự (không cắt giữa chữ có dấu).
fn clean_text(text: &str, max: usize) -> String {
    let decoded = text
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&nbsp;", " ");
    let collapsed = decoded.split_whitespace().collect::<Vec<_>>().join(" ");
    collapsed.chars().take(max).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_title_and_description() {
        let html = r#"<html><head><title>Bài viết &amp; ví dụ</title>
            <meta content="Mô tả ngắn" name="description"></head>
            <body><script>var x=1</script><p>Xin   chào</p></body></html>"#;
        let info = parse_html("https://a.com/x", "a.com", html);
        assert_eq!(info.title, "Bài viết & ví dụ");
        assert_eq!(info.description, "Mô tả ngắn");
        assert_eq!(info.snippet, "Xin chào");
    }

    #[test]
    fn og_title_wins() {
        let html = r#"<meta property="og:title" content="OG"><title>T</title>"#;
        assert_eq!(parse_html("u", "s", html).title, "OG");
    }

    #[test]
    fn quotes_inside_a_title_are_kept() {
        let double = r#"<meta property="og:title" content="What's new"><meta content="Don't miss it" name="description">"#;
        let info = parse_html("u", "s", double);
        assert_eq!((info.title.as_str(), info.description.as_str()), ("What's new", "Don't miss it"));
        assert_eq!(parse_html("u", "s", r#"<meta property='og:title' content='Bài "hay"'>"#).title, "Bài \"hay\"");
    }

    #[test]
    fn page_header_does_not_swallow_the_article() {
        let html = r#"<html><head><title>T</title></head><body><header>Đầu trang</header>
            <p>Bài chính</p><script>var x=1</script><p>Cuối bài</p></body></html>"#;
        assert_eq!(parse_html("u", "s", html).snippet, "Đầu trang Bài chính Cuối bài");
    }

    #[test]
    fn only_web_links_are_accepted() {
        assert_eq!(open_in_browser("file:///D:/a.exe".into()).unwrap_err(), "chỉ mở được link http hoặc https");
        let http = reqwest::Client::new();
        let read_error = |url: &str| tauri::async_runtime::block_on(read(&http, url)).unwrap_err();
        assert_eq!(read_error("ftp://a.com/x"), "chỉ đọc được link http hoặc https");
        assert_eq!(read_error("không phải link"), "link không hợp lệ");
    }
}
