// Lấy paper mới từ Hugging Face Daily Papers và arXiv, và giữ danh sách paper trong bảng papers.
// Mỗi lần gọi fetch là một câu hỏi tới một nguồn. Giao diện gọi lần lượt từng nguồn, tự nghỉ giữa các lần hỏi arXiv
// (arXiv xin mỗi 3 giây một câu hỏi), gộp kết quả, thêm tóm tắt tiếng Việt rồi gọi save.
// Chữ lấy về là dữ liệu từ ngoài: cắt độ dài, chỉ nhận mã arXiv đúng dạng, link code phải nằm ở github.com.
// Địa chỉ gọi đi do file này tự ghép từ vài giá trị đã kiểm tra, giao diện không đưa được địa chỉ tuỳ ý xuống đây.

use crate::platform::config;
use crate::platform::db::now_ms;
use crate::platform::state::to_text;
use regex::Regex;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

/// Giao diện muốn lấy gì.
#[derive(Deserialize, Debug, Clone, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Source {
    /// Danh sách Daily Papers của một ngày, dạng 2026-12-24.
    Daily { day: String },
    /// Các paper đang hot trên Hugging Face, hot nhất đứng đầu.
    Hot,
    /// Paper mới nhất trên arXiv về một chủ đề: "slm" hoặc "merge".
    Topic { topic: String },
    /// Ghi chú của tác giả trên arXiv cho các mã này, thường ghi hội nghị đã nhận bài.
    Notes { ids: Vec<String> },
}

/// Một paper đọc được từ nguồn. Giao diện thêm phần của nó (tóm tắt tiếng Việt, nhãn) rồi mới lưu.
#[derive(Serialize, Debug, Default, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Paper {
    /// Mã arXiv, ví dụ 2612.39604.
    pub id: String,
    pub title: String,
    /// Vài tác giả đầu. Tổng số nằm ở `author_count`.
    pub authors: Vec<String>,
    pub author_count: u32,
    /// Ngày đăng.
    pub published: String,
    /// Ngày lên Daily Papers. Paper lấy từ arXiv thì là ngày đăng.
    pub day: String,
    /// Tóm tắt tiếng Anh một câu của Hugging Face, có thể trống.
    pub summary: String,
    /// Phần đầu của abstract.
    #[serde(rename = "abstract")]
    pub abstract_text: String,
    pub keywords: Vec<String>,
    /// Nơi làm.
    pub org: String,
    pub upvotes: u32,
    /// Link code trên GitHub, có thể trống.
    pub github: String,
    /// Ghi chú của tác giả trên arXiv.
    pub note: String,
}

/// Những gì đang giữ trong máy.
#[derive(Serialize, Debug)]
pub struct Stored {
    pub papers: Vec<Value>,
    /// Lúc cập nhật xong gần nhất (mili giây), 0 là chưa lần nào.
    pub at: i64,
}

const HF: &str = "https://huggingface.co/api/daily_papers";
const ARXIV: &str = "https://export.arxiv.org/api/query";
const SLM_QUERY: &str = r#"(all:"small language model" OR all:"small language models" OR all:"tiny language model") AND (cat:cs.CL OR cat:cs.LG OR cat:cs.AI)"#;
const MERGE_QUERY: &str = r#"(all:"model merging" OR all:"merging models" OR all:"task arithmetic") AND (cat:cs.CL OR cat:cs.LG OR cat:cs.AI OR cat:cs.CV)"#;

const WAIT: Duration = Duration::from_secs(40);
const MAX_BYTES: usize = 4 * 1024 * 1024;
const HOT_COUNT: usize = 30;
const TOPIC_COUNT: usize = 25;
/// Số mã hỏi arXiv trong một lần. Nhiều hơn thì địa chỉ quá dài.
const MAX_NOTE_IDS: usize = 50;
const MAX_AUTHORS: usize = 8;
const MAX_KEYWORDS: usize = 10;
/// Một paper đã kèm tóm tắt tiếng Việt chỉ vài KB. Lớn hơn mức này là dữ liệu hỏng.
const MAX_PAPER_BYTES: usize = 16 * 1024;
const AT_KEY: &str = "papers_at";

/* ---------- Lấy từ mạng ---------- */

/// Hỏi một nguồn và đọc các paper trong câu trả lời.
pub async fn fetch(http: &reqwest::Client, what: &Source) -> Result<Vec<Paper>, String> {
    let url = request_url(what)?;
    let text = download(http, url).await?;
    match what {
        Source::Daily { day } => read_hf(&text, Some(day)),
        Source::Hot => read_hf(&text, None),
        Source::Topic { .. } | Source::Notes { .. } => read_arxiv_answer(&text),
    }
}

/// Địa chỉ cho một câu hỏi. Sai dạng thì từ chối, không gọi mạng.
fn request_url(what: &Source) -> Result<reqwest::Url, String> {
    let (base, query): (&str, Vec<(&str, String)>) = match what {
        Source::Daily { day } => {
            if !is_day(day) {
                return Err("ngày không đúng dạng".into());
            }
            (HF, vec![("date", day.clone()), ("limit", "100".into())])
        }
        Source::Hot => (HF, vec![("sort", "trending".into()), ("limit", HOT_COUNT.to_string())]),
        Source::Topic { topic } => {
            let query = match topic.as_str() {
                "slm" => SLM_QUERY,
                "merge" => MERGE_QUERY,
                _ => return Err("không có chủ đề này".into()),
            };
            (ARXIV, vec![("search_query", query.into()), ("sortBy", "submittedDate".into()), ("sortOrder", "descending".into()), ("max_results", TOPIC_COUNT.to_string())])
        }
        Source::Notes { ids } => {
            if ids.is_empty() || ids.len() > MAX_NOTE_IDS || !ids.iter().all(|id| is_id(id)) {
                return Err("danh sách mã paper không hợp lệ".into());
            }
            (ARXIV, vec![("id_list", ids.join(",")), ("max_results", ids.len().to_string())])
        }
    };
    reqwest::Url::parse_with_params(base, &query).map_err(to_text)
}

/// Tải câu trả lời về dạng chữ. Quá 4 MB hoặc quá 40 giây thì bỏ.
async fn download(http: &reqwest::Client, url: reqwest::Url) -> Result<String, String> {
    let site = url.host_str().unwrap_or("nguồn").to_string();
    let mut response = http.get(url).timeout(WAIT).send().await.map_err(|e| format!("không lấy được từ {site}: {}", reason(&e)))?;
    if !response.status().is_success() {
        return Err(format!("{site} trả về mã {}", response.status().as_u16()));
    }
    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| format!("đang tải từ {site} thì hỏng: {}", reason(&e)))? {
        bytes.extend_from_slice(&chunk);
        if bytes.len() > MAX_BYTES {
            return Err(format!("{site} trả về quá nhiều dữ liệu"));
        }
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

/// Lý do ngắn của một lỗi mạng. Không in cả lỗi gốc ra, vì nó kèm nguyên địa chỉ dài.
fn reason(err: &reqwest::Error) -> &'static str {
    if err.is_timeout() {
        "quá lâu không trả lời"
    } else if err.is_connect() {
        "không có mạng hoặc máy chủ không nhận"
    } else {
        "lỗi mạng"
    }
}

/* ---------- Đọc câu trả lời ---------- */

/// Mã arXiv kiểu mới: bốn số, dấu chấm, bốn hoặc năm số.
fn is_id(text: &str) -> bool {
    let b = text.as_bytes();
    (9..=10).contains(&b.len()) && b[4] == b'.' && b.iter().enumerate().all(|(i, c)| i == 4 || c.is_ascii_digit())
}

/// Ngày dạng 2026-12-24.
fn is_day(text: &str) -> bool {
    let b = text.as_bytes();
    let number = |from: usize, to: usize| text.get(from..to).and_then(|s| s.parse::<u32>().ok());
    b.len() == 10 && b[4] == b'-' && b[7] == b'-' && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit()) && matches!(number(5, 7), Some(1..=12)) && matches!(number(8, 10), Some(1..=31))
}

/// Gom khoảng trắng, bỏ ký tự điều khiển, cắt theo ký tự (không cắt giữa chữ có dấu). Bị cắt thì thêm dấu ba chấm.
fn clean(text: &str, max: usize) -> String {
    let flat: String = text.split_whitespace().collect::<Vec<_>>().join(" ").chars().filter(|c| !c.is_control()).collect();
    if flat.chars().count() <= max {
        return flat;
    }
    let cut: String = flat.chars().take(max.saturating_sub(1)).collect();
    format!("{}…", cut.trim_end())
}

/// Chữ của một giá trị JSON, không phải chuỗi thì trống.
fn text_of(value: &Value, max: usize) -> String {
    value.as_str().map(|s| clean(s, max)).unwrap_or_default()
}

/// Mười ký tự đầu của một mốc thời gian, nếu đó là ngày.
fn day_of(value: &Value) -> Option<String> {
    value.as_str().and_then(|s| s.get(..10)).filter(|d| is_day(d)).map(String::from)
}

/// Danh sách của Hugging Face. `asked_day` là ngày đã hỏi, dùng khi paper không ghi ngày lên Daily Papers.
fn read_hf(text: &str, asked_day: Option<&str>) -> Result<Vec<Paper>, String> {
    let unreadable = || "Hugging Face trả về dữ liệu không đọc được".to_string();
    let value: Value = serde_json::from_str(text).map_err(|_| unreadable())?;
    let list = value.as_array().ok_or_else(unreadable)?;
    Ok(list.iter().filter_map(|entry| hf_paper(entry, asked_day)).collect())
}

/// Một dòng của Hugging Face. Thiếu mã, tên hoặc ngày thì bỏ dòng đó.
fn hf_paper(entry: &Value, asked_day: Option<&str>) -> Option<Paper> {
    let paper = if entry["paper"].is_object() { &entry["paper"] } else { entry };
    let id = paper["id"].as_str().filter(|s| is_id(s))?.to_string();
    let title = [&paper["title"], &entry["title"]].into_iter().map(|v| text_of(v, 300)).find(|t| !t.is_empty())?;
    let published = day_of(&paper["publishedAt"]).or_else(|| day_of(&entry["publishedAt"]));
    let day = day_of(&paper["submittedOnDailyAt"]).or_else(|| asked_day.map(String::from)).or_else(|| published.clone())?;
    let names: Vec<String> = paper["authors"]
        .as_array()
        .map(|list| list.iter().filter(|a| a["hidden"] != true).map(|a| text_of(&a["name"], 80)).filter(|n| !n.is_empty()).collect())
        .unwrap_or_default();
    let org = [&paper["organization"], &entry["organization"]]
        .into_iter()
        .flat_map(|o| [text_of(&o["fullname"], 80), text_of(&o["name"], 80)])
        .find(|t| !t.is_empty())
        .unwrap_or_default();
    Some(Paper {
        id,
        title,
        author_count: names.len() as u32,
        authors: names.into_iter().take(MAX_AUTHORS).collect(),
        published: published.unwrap_or_else(|| day.clone()),
        day,
        summary: text_of(&paper["ai_summary"], 600),
        abstract_text: text_of(&paper["summary"], 900),
        keywords: keywords(&paper["ai_keywords"]),
        org,
        upvotes: paper["upvotes"].as_u64().unwrap_or(0).min(u32::MAX as u64) as u32,
        github: github(&paper["githubRepo"]),
        note: String::new(),
    })
}

/// Các từ khoá, bỏ từ trùng, tối đa MAX_KEYWORDS từ.
fn keywords(value: &Value) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for word in value.as_array().into_iter().flatten().map(|v| text_of(v, 40)) {
        if !word.is_empty() && !out.iter().any(|w| w.eq_ignore_ascii_case(&word)) {
            out.push(word);
        }
        if out.len() == MAX_KEYWORDS {
            break;
        }
    }
    out
}

/// Link code. Chỉ nhận link github.com gọn gàng, vì giao diện sẽ mở nó bằng trình duyệt.
fn github(value: &Value) -> String {
    value.as_str().map(str::trim).filter(|s| s.starts_with("https://github.com/") && s.len() <= 200 && !s.contains(char::is_whitespace)).unwrap_or_default().to_string()
}

/// Câu trả lời của arXiv. Không phải Atom (trang báo quá tải, trang bảo trì) thì là lỗi,
/// để giao diện không coi nhầm là "không có paper nào" rồi đánh dấu các mã đã hỏi là xong.
fn read_arxiv_answer(text: &str) -> Result<Vec<Paper>, String> {
    if !text.contains("<feed") {
        return Err("arXiv trả về dữ liệu không đọc được".into());
    }
    Ok(read_arxiv(text))
}

/// Các paper trong câu trả lời dạng Atom của arXiv.
fn read_arxiv(xml: &str) -> Vec<Paper> {
    let entry = Regex::new(r"(?s)<entry>(.*?)</entry>").unwrap();
    entry.captures_iter(xml).filter_map(|c| arxiv_paper(&c[1])).collect()
}

/// Một paper của arXiv. Mã kiểu cũ (cs/0112017), thiếu tên hoặc thiếu ngày thì bỏ.
fn arxiv_paper(entry: &str) -> Option<Paper> {
    let id = first(entry, r"<id>\s*https?://arxiv\.org/abs/(\d{4}\.\d{4,5})(?:v\d+)?\s*</id>")?;
    let title = Some(xml_text(&first(entry, r"(?s)<title[^>]*>(.*?)</title>")?, 300)).filter(|t| !t.is_empty())?;
    let published = first(entry, r"<published>\s*(\d{4}-\d{2}-\d{2})").filter(|d| is_day(d))?;
    let names: Vec<String> = all(entry, r"(?s)<author>\s*<name>(.*?)</name>").iter().map(|n| xml_text(n, 80)).filter(|n| !n.is_empty()).collect();
    Some(Paper {
        id,
        title,
        author_count: names.len() as u32,
        authors: names.into_iter().take(MAX_AUTHORS).collect(),
        day: published.clone(),
        published,
        abstract_text: xml_text(&first(entry, r"(?s)<summary[^>]*>(.*?)</summary>").unwrap_or_default(), 900),
        // Chưa có từ khoá thì tạm lấy vài mục phân loại của arXiv (cs.CL, cs.LG) làm tag.
        keywords: all(entry, r#"<category[^>]*\bterm="([A-Za-z0-9.\-]{1,20})""#).into_iter().take(3).collect(),
        note: xml_text(&first(entry, r"(?s)<arxiv:comment[^>]*>(.*?)</arxiv:comment>").unwrap_or_default(), 240),
        ..Default::default()
    })
}

/// Nhóm đầu tiên khớp biểu thức.
fn first(text: &str, pattern: &str) -> Option<String> {
    Regex::new(pattern).ok()?.captures(text).and_then(|c| c.get(1)).map(|m| m.as_str().to_string())
}

/// Nhóm đầu tiên của mọi chỗ khớp.
fn all(text: &str, pattern: &str) -> Vec<String> {
    Regex::new(pattern).map(|re| re.captures_iter(text).filter_map(|c| c.get(1)).map(|m| m.as_str().to_string()).collect()).unwrap_or_default()
}

/// Chữ trong một thẻ XML: đổi các ký tự viết dạng &...; rồi làm gọn.
fn xml_text(raw: &str, max: usize) -> String {
    let numbers = Regex::new(r"&#(x[0-9a-fA-F]{1,6}|[0-9]{1,7});").unwrap();
    let text = numbers.replace_all(raw, |c: &regex::Captures| {
        let code = &c[1];
        let number = match code.strip_prefix('x') {
            Some(hex) => u32::from_str_radix(hex, 16),
            None => code.parse(),
        };
        number.ok().and_then(char::from_u32).map(String::from).unwrap_or_default()
    });
    // &amp; đổi sau cùng, để "&amp;lt;" ra đúng chữ "&lt;" chứ không thành dấu "<".
    let text = text.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&");
    clean(&text, max)
}

/* ---------- Giữ trong máy ---------- */

/// Mọi paper đang giữ, ngày mới trước. Dòng hỏng thì bỏ qua: đây chỉ là bản chép, lần cập nhật sau sẽ lấy lại.
pub fn list(conn: &Connection) -> rusqlite::Result<Stored> {
    let mut statement = conn.prepare("SELECT data FROM papers ORDER BY day DESC, id DESC")?;
    let rows = statement.query_map([], |row| row.get::<_, String>(0))?;
    let mut papers = Vec::new();
    for row in rows {
        if let Ok(value) = serde_json::from_str::<Value>(&row?) {
            papers.push(value);
        }
    }
    let at = config::get_setting(conn, AT_KEY)?.and_then(|text| text.parse().ok()).unwrap_or(0);
    Ok(Stored { papers, at })
}

/// Lưu các paper (trùng mã thì thay), bỏ các mã trong `gone`, và ghi lúc cập nhật nếu có.
/// Kiểm tra hết trước rồi mới ghi, tất cả trong một giao dịch: một paper hỏng thì không đổi gì.
pub fn save(conn: &mut Connection, papers: &[Value], gone: &[String], at: Option<i64>) -> Result<(), String> {
    let mut rows: Vec<(&str, &str, String)> = Vec::with_capacity(papers.len());
    for paper in papers {
        let id = paper["id"].as_str().filter(|s| is_id(s)).ok_or("có paper thiếu mã arXiv đúng dạng")?;
        let day = paper["day"].as_str().filter(|s| is_day(s)).ok_or("có paper thiếu ngày đúng dạng")?;
        let data = paper.to_string();
        if data.len() > MAX_PAPER_BYTES {
            return Err(format!("paper {id} quá dài nên không lưu"));
        }
        rows.push((id, day, data));
    }
    let now = now_ms();
    let tx = conn.transaction().map_err(to_text)?;
    for (id, day, data) in &rows {
        tx.execute(
            "INSERT INTO papers (id, day, data, updated_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(id) DO UPDATE SET day = ?2, data = ?3, updated_at = ?4",
            params![id, day, data, now],
        )
        .map_err(to_text)?;
    }
    for id in gone {
        tx.execute("DELETE FROM papers WHERE id = ?1", params![id]).map_err(to_text)?;
    }
    if let Some(at) = at {
        config::set_setting(&tx, AT_KEY, &at.to_string()).map_err(to_text)?;
    }
    tx.commit().map_err(to_text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::platform::db::open_in_memory;
    use serde_json::json;

    #[test]
    fn reads_a_hugging_face_list() {
        let text = json!([
            {
                "paper": {
                    "id": "2612.39604",
                    "title": "Video  Editing is a\nCoding Problem",
                    "authors": [{ "name": "Zhengxuan Wei", "hidden": false }, { "name": "Ẩn Danh", "hidden": true }, { "name": " Lê Văn A " }],
                    "publishedAt": "2026-12-23T00:00:00.000Z",
                    "submittedOnDailyAt": "2026-12-24T00:00:00.000Z",
                    "summary": "Instruction-guided video\nediting requires   care.",
                    "upvotes": 4,
                    "ai_summary": "A two-loop agent workflow edits videos.",
                    "ai_keywords": ["video editing", "Video Editing", "", "3D geometry"],
                    "githubRepo": "https://github.com/a/b",
                    "organization": { "name": "NJU", "fullname": "Nanjing University" }
                },
                "title": "tên ở ngoài không dùng"
            },
            { "paper": { "id": "không phải mã", "title": "Bỏ" } },
            { "paper": { "id": "2612.00001", "title": "", "publishedAt": "2026-12-20T10:00:00.000Z" }, "title": "Tên nằm ở ngoài", "organization": { "name": "lab" } },
            { "paper": { "id": "2612.00002", "title": "Không có ngày nào" } }
        ])
        .to_string();

        let papers = read_hf(&text, None).unwrap();
        assert_eq!(papers.iter().map(|p| p.id.as_str()).collect::<Vec<_>>(), ["2612.39604", "2612.00001"]);
        let first = &papers[0];
        assert_eq!(first.title, "Video Editing is a Coding Problem");
        assert_eq!((first.authors.clone(), first.author_count), (vec!["Zhengxuan Wei".to_string(), "Lê Văn A".to_string()], 2));
        assert_eq!((first.published.as_str(), first.day.as_str()), ("2026-12-23", "2026-12-24"));
        assert_eq!(first.abstract_text, "Instruction-guided video editing requires care.");
        assert_eq!(first.keywords, ["video editing", "3D geometry"]);
        assert_eq!((first.org.as_str(), first.upvotes, first.github.as_str()), ("Nanjing University", 4, "https://github.com/a/b"));
        // Không ghi ngày lên Daily Papers thì lấy ngày đăng.
        assert_eq!((papers[1].title.as_str(), papers[1].day.as_str(), papers[1].org.as_str()), ("Tên nằm ở ngoài", "2026-12-20", "lab"));

        // Hỏi theo ngày thì paper thiếu ngày nhận ngày đã hỏi.
        let asked = read_hf(&text, Some("2026-12-24")).unwrap();
        assert_eq!(asked.iter().map(|p| (p.id.as_str(), p.day.as_str())).collect::<Vec<_>>(), [("2612.39604", "2026-12-24"), ("2612.00001", "2026-12-24"), ("2612.00002", "2026-12-24")]);
        assert_eq!(asked[2].published, "2026-12-24");
    }

    #[test]
    fn a_broken_answer_is_an_error_not_an_empty_list() {
        assert_eq!(read_hf("<html>bảo trì</html>", None).unwrap_err(), "Hugging Face trả về dữ liệu không đọc được");
        assert_eq!(read_hf(r#"{"error":"x"}"#, None).unwrap_err(), "Hugging Face trả về dữ liệu không đọc được");
        assert_eq!(read_hf("[]", None).unwrap(), vec![]);
    }

    #[test]
    fn long_text_is_cut_and_only_github_links_are_kept() {
        let long = "chữ ".repeat(400);
        let text = json!([{ "paper": {
            "id": "2612.12345", "title": "T", "publishedAt": "2026-12-01T00:00:00Z", "summary": long,
            "githubRepo": "https://evil.example/github.com/x", "upvotes": -3, "authors": (0..30).map(|i| json!({ "name": format!("A{i}") })).collect::<Vec<_>>(),
            "ai_keywords": (0..30).map(|i| json!(format!("k{i}"))).collect::<Vec<_>>()
        } }])
        .to_string();
        let paper = &read_hf(&text, None).unwrap()[0];
        assert_eq!(paper.abstract_text.chars().count(), 900);
        assert!(paper.abstract_text.ends_with('…'));
        assert_eq!((paper.github.as_str(), paper.upvotes), ("", 0));
        assert_eq!((paper.authors.len(), paper.author_count, paper.keywords.len()), (MAX_AUTHORS, 30, MAX_KEYWORDS));
    }

    #[test]
    fn reads_arxiv_entries() {
        let xml = r#"<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns:arxiv="http://arxiv.org/schemas/atom" xmlns="http://www.w3.org/2005/Atom">
  <title>arXiv Query: search_query=all:"model merging"&amp;id_list=</title>
  <entry>
    <id>http://arxiv.org/abs/2612.39741v2</id>
    <title>DESA: Spectral Allocation
  for Merging &amp; Experts &lt;v2&gt;</title>
    <updated>2026-12-23T18:53:21Z</updated>
    <link href="https://arxiv.org/pdf/2612.39741v2" rel="related" type="application/pdf" title="pdf"/>
    <summary>Model merging provides a practical way.
 It&#39;s cheap &#x2014; no retraining.</summary>
    <category term="cs.LG" scheme="http://arxiv.org/schemas/atom"/>
    <category term="cs.AI" scheme="http://arxiv.org/schemas/atom"/>
    <published>2026-12-23T18:53:21Z</published>
    <arxiv:comment>Accepted at ICLR 2027 (Oral)</arxiv:comment>
    <author><name>Hongbo Zhao</name></author>
    <author>
      <name>Trần Thị B</name>
    </author>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/cs/0112017v1</id>
    <title>Mã kiểu cũ thì bỏ</title>
    <published>2001-12-17T00:00:00Z</published>
  </entry>
  <entry>
    <id>http://arxiv.org/abs/2612.00009v1</id>
    <title>Không có ghi chú</title>
    <published>2026-12-01T00:00:00Z</published>
    <author><name>A</name></author>
  </entry>
</feed>"#;
        let papers = read_arxiv(xml);
        assert_eq!(papers.iter().map(|p| p.id.as_str()).collect::<Vec<_>>(), ["2612.39741", "2612.00009"]);
        let first = &papers[0];
        assert_eq!(first.title, "DESA: Spectral Allocation for Merging & Experts <v2>");
        assert_eq!(first.abstract_text, "Model merging provides a practical way. It's cheap — no retraining.");
        assert_eq!((first.published.as_str(), first.day.as_str(), first.note.as_str()), ("2026-12-23", "2026-12-23", "Accepted at ICLR 2027 (Oral)"));
        assert_eq!((first.authors.clone(), first.author_count, first.keywords.clone()), (vec!["Hongbo Zhao".to_string(), "Trần Thị B".to_string()], 2, vec!["cs.LG".to_string(), "cs.AI".to_string()]));
        assert_eq!((papers[1].note.as_str(), papers[1].abstract_text.as_str()), ("", ""));
        assert_eq!(read_arxiv("không phải XML"), vec![]);
        assert_eq!(read_arxiv_answer(xml).unwrap().len(), 2);
    }

    #[test]
    fn an_arxiv_answer_that_is_not_a_feed_is_an_error() {
        assert_eq!(read_arxiv_answer("<html><body>Rate exceeded.</body></html>").unwrap_err(), "arXiv trả về dữ liệu không đọc được");
        assert_eq!(read_arxiv_answer("").unwrap_err(), "arXiv trả về dữ liệu không đọc được");
        // Feed đúng dạng mà không có paper nào là chuyện bình thường (chủ đề chưa có bài mới), không phải lỗi.
        assert_eq!(read_arxiv_answer(r#"<feed xmlns="http://www.w3.org/2005/Atom"><title>arXiv Query</title></feed>"#).unwrap(), vec![]);
    }

    #[test]
    fn written_entities_are_decoded_once() {
        assert_eq!(xml_text("a &amp;lt; b &#38; c &#x110;&#9999999;", 100), "a &lt; b & c Đ");
    }

    #[test]
    fn only_safe_requests_are_built() {
        let url = |what: Source| request_url(&what).map(|u| u.to_string());
        assert_eq!(url(Source::Daily { day: "2026-12-24".into() }).unwrap(), "https://huggingface.co/api/daily_papers?date=2026-12-24&limit=100");
        assert_eq!(url(Source::Hot).unwrap(), "https://huggingface.co/api/daily_papers?sort=trending&limit=30");
        let topic = url(Source::Topic { topic: "merge".into() }).unwrap();
        assert!(topic.starts_with("https://export.arxiv.org/api/query?search_query=%28all%3A%22model+merging%22+OR+"), "{topic}");
        assert!(topic.ends_with("&sortBy=submittedDate&sortOrder=descending&max_results=25"), "{topic}");
        assert_eq!(url(Source::Notes { ids: vec!["2612.39604".into(), "2401.1234".into()] }).unwrap(), "https://export.arxiv.org/api/query?id_list=2612.39604%2C2401.1234&max_results=2");

        for day in ["2026-13-01", "2026-12-32", "2026-1-01", "24/12/2026", "2026-12-24&x=1", "", "２０２６-12-24"] {
            assert_eq!(url(Source::Daily { day: day.into() }).unwrap_err(), "ngày không đúng dạng", "{day}");
        }
        assert_eq!(url(Source::Topic { topic: "all:\"x\"".into() }).unwrap_err(), "không có chủ đề này");
        for ids in [vec![], vec!["2612.39604&search_query=x".to_string()], vec!["cs/0112017".to_string()], vec!["2612.396041".to_string()], vec!["2612.39604".to_string(); MAX_NOTE_IDS + 1]] {
            assert_eq!(url(Source::Notes { ids }).unwrap_err(), "danh sách mã paper không hợp lệ");
        }
    }

    #[test]
    fn the_source_is_read_from_what_the_page_sends() {
        let read = |value: Value| serde_json::from_value::<Source>(value);
        assert_eq!(read(json!({ "kind": "daily", "day": "2026-12-24" })).unwrap(), Source::Daily { day: "2026-12-24".into() });
        assert_eq!(read(json!({ "kind": "hot" })).unwrap(), Source::Hot);
        assert_eq!(read(json!({ "kind": "topic", "topic": "slm" })).unwrap(), Source::Topic { topic: "slm".into() });
        assert_eq!(read(json!({ "kind": "notes", "ids": ["2612.39604"] })).unwrap(), Source::Notes { ids: vec!["2612.39604".into()] });
        assert!(read(json!({ "kind": "link", "url": "https://example.com" })).is_err());
    }

    #[test]
    fn a_paper_goes_out_with_the_names_the_page_reads() {
        let paper = Paper { id: "2612.39604".into(), author_count: 3, abstract_text: "A".into(), ..Default::default() };
        let value = serde_json::to_value(paper).unwrap();
        assert_eq!((value["authorCount"].clone(), value["abstract"].clone()), (json!(3), json!("A")));
        assert!(value.get("abstract_text").is_none() && value.get("abstractText").is_none());
    }

    fn stored(conn: &Connection) -> (Vec<String>, i64) {
        let all = list(conn).unwrap();
        (all.papers.iter().map(|p| format!("{} {}", p["id"].as_str().unwrap(), p["vi"].as_str().unwrap_or("-"))).collect(), all.at)
    }

    #[test]
    fn saves_replaces_and_removes_papers() {
        let mut conn = open_in_memory();
        assert_eq!(stored(&conn), (vec![], 0));

        let old = json!({ "id": "2612.00001", "day": "2026-12-20", "title": "Cũ" });
        let new = json!({ "id": "2612.00002", "day": "2026-12-24", "title": "Mới" });
        save(&mut conn, &[old, new.clone()], &[], Some(1700)).unwrap();
        assert_eq!(stored(&conn), (vec!["2612.00002 -".to_string(), "2612.00001 -".to_string()], 1700)); // ngày mới đứng trước

        // Thêm tóm tắt tiếng Việt cho một paper, bỏ paper kia, không gửi mốc thời gian.
        let mut summed = new;
        summed["vi"] = json!("Tóm tắt");
        save(&mut conn, &[summed], &["2612.00001".into(), "mã lạ".into()], None).unwrap();
        assert_eq!(stored(&conn), (vec!["2612.00002 Tóm tắt".to_string()], 1700));
    }

    #[test]
    fn one_bad_paper_means_nothing_is_saved() {
        let mut conn = open_in_memory();
        let good = json!({ "id": "2612.00001", "day": "2026-12-20" });
        save(&mut conn, &[good.clone()], &[], Some(5)).unwrap();

        let try_save = |conn: &mut Connection, bad: Value| save(conn, &[json!({ "id": "2612.00009", "day": "2026-12-21" }), bad], &["2612.00001".into()], Some(9)).unwrap_err();
        assert_eq!(try_save(&mut conn, json!({ "id": "../x", "day": "2026-12-20" })), "có paper thiếu mã arXiv đúng dạng");
        assert_eq!(try_save(&mut conn, json!({ "id": "2612.00003" })), "có paper thiếu ngày đúng dạng");
        assert_eq!(try_save(&mut conn, json!({ "id": "2612.00003", "day": "2026-12-20", "vi": "x".repeat(MAX_PAPER_BYTES) })), "paper 2612.00003 quá dài nên không lưu");
        assert_eq!(try_save(&mut conn, json!("không phải paper")), "có paper thiếu mã arXiv đúng dạng");
        assert_eq!(stored(&conn), (vec!["2612.00001 -".to_string()], 5));
    }

    #[test]
    fn a_broken_row_is_skipped_when_listing() {
        let mut conn = open_in_memory();
        save(&mut conn, &[json!({ "id": "2612.00001", "day": "2026-12-20" })], &[], None).unwrap();
        conn.execute("INSERT INTO papers (id, day, data, updated_at) VALUES ('2612.00002', '2026-12-21', 'hỏng', 1)", []).unwrap();
        assert_eq!(stored(&conn).0, vec!["2612.00001 -".to_string()]);
    }
}
