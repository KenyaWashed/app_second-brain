// Hỏi AI qua chương trình người dùng đã cài và đã đăng nhập trên máy:
//   Claude Code (claude) dùng gói Claude, Antigravity CLI (agy) dùng tài khoản Google.
// App không đụng tới tài khoản hay token của hai chương trình đó, chỉ gửi câu hỏi và đọc câu trả lời.
//
// An toàn: câu hỏi có thể kèm chữ lấy từ trang web lạ, nên AI ở đây không được đọc file hay chạy lệnh.
//   claude: --tools "" tắt hết công cụ, --safe-mode bỏ qua hook, plugin và CLAUDE.md của người dùng.
//   agy:    không có cờ tắt công cụ, nên app gửi kèm SAFE_SETTINGS cho riêng lần chạy đó: cấm lệnh, file, web và MCP.
//           Chế độ "request-review" không đủ: luật "allow" người dùng lưu sẵn vẫn cho chạy lệnh mà không hỏi.
//           App chờ agy báo đúng SAFE_MODE rồi mới gửi câu hỏi.
//
// Ít token: hai chương trình này làm ra để viết code nên tự gửi kèm nhiều thứ.
//   agy: mặc định gửi hơn 31 nghìn token (hướng dẫn, công cụ, plugin của người dùng) cho mỗi câu. AGENT bỏ hết phần đó, còn vài trăm.
//   claude: còn khoảng 950 token app không bỏ được. Tắt cache vì mỗi câu đứng riêng, ghi cache chỉ tốn thêm.

use super::connect::ModelChoice;
use super::service::{AiReply, AiRequest};
use crate::platform::state::to_text;
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Tool {
    Claude,
    Antigravity,
}

/// Chương trình đang ở tình trạng nào.
#[derive(Debug, PartialEq)]
pub enum Readiness {
    Missing,
    SignedOut,
    /// Kèm tên gói nếu chương trình cho biết, ví dụ "max".
    Ready(String),
}

const CHECK_TIME: Duration = Duration::from_secs(40);
const ANSWER_TIME: Duration = Duration::from_secs(150);
/// Agent riêng của app cho agy: không công cụ, không plugin, không hướng dẫn có sẵn. Danh sách nào không ghi trống thì agy tự điền đồ của người dùng vào.
const AGENT: &str = "kenyawashed-answer";
const AGENT_FILE: &str = "---\nname: kenyawashed-answer\ndescription: Answers one question as text, without any tool.\nexcludeDefaultComponents: true\nsubagent: false\ntools: []\nmcpServers: []\nskills: []\nplugins: []\nrules: []\nagents: []\nhooks: []\n---\nAnswer the message directly. You have no tools.\n";
/// Đuôi mức suy nghĩ trong mã model của agy, ví dụ "gemini-4-neon-low".
const LEVELS: [&str; 6] = ["-none", "-low", "-medium", "-high", "-xhigh", "-max"];
const SAFE_MODE: &str = "strict";
/// Luật "deny" thắng mọi luật "allow" đã lưu. "strict" thì mọi thứ còn lại đều phải hỏi, mà ở đây không có ai để hỏi nên bị từ chối.
const SAFE_SETTINGS: &str = r#"{"agentMode":"","toolPermission":"strict","permissions":{"deny":["command(*)","read_file(*)","write_file(*)","read_url(*)","execute_url(*)","mcp(*)"]}}"#;

impl Tool {
    fn program(self) -> &'static str {
        match self {
            Tool::Claude => "claude",
            Tool::Antigravity => "agy",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Tool::Claude => "Claude Code",
            Tool::Antigravity => "Antigravity CLI",
        }
    }
}

/* ---------- Tìm và kiểm tra chương trình ---------- */

/// Tìm chương trình trong PATH, rồi trong thư mục cài mặc định của từng người dùng.
fn find(tool: Tool) -> Option<PathBuf> {
    let endings: &[&str] = if cfg!(windows) { &[".exe", ".cmd"] } else { &[""] };
    let mut folders: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    let home = std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" });
    folders.extend(home.map(|h| Path::new(&h).join(".local").join("bin")));
    folders.iter().filter(|f| f.is_absolute()).flat_map(|f| endings.iter().map(move |end| f.join(format!("{}{end}", tool.program())))).find(|p| p.is_file())
}

/// Chuẩn bị chạy: thư mục trống làm nơi đứng, không hiện cửa sổ đen, không lấy key API có sẵn trong máy.
fn command(program: &Path, folder: &Path) -> Command {
    let mut command = Command::new(program);
    command.current_dir(folder);
    // Có key trong biến môi trường thì Claude Code tính tiền vào key đó thay vì dùng gói của người dùng.
    // CLAUDE_CODE_EFFORT_LEVEL thì thắng cờ --effort, nên mức chọn trong app sẽ không có tác dụng.
    for name in ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDECODE", "CLAUDE_CODE_EFFORT_LEVEL"] {
        command.env_remove(name);
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    command
}

/// Thư mục riêng cho hai chương trình đứng, để chúng không thấy file nào của người dùng.
fn empty_folder(data_dir: &Path) -> Result<PathBuf, String> {
    let folder = data_dir.join("ai-trong");
    std::fs::create_dir_all(&folder).map_err(to_text)?;
    Ok(folder)
}

/// Đã cài chưa, đã đăng nhập chưa. Hàm này chặn luồng đang chạy nó.
pub fn check(tool: Tool, data_dir: &Path) -> Result<Readiness, String> {
    let Some(program) = find(tool) else { return Ok(Readiness::Missing) };
    let folder = empty_folder(data_dir)?;
    match tool {
        Tool::Claude => {
            let done = Running::start(command(&program, &folder).args(["auth", "status"]), Work::Check)?.finish(CHECK_TIME)?;
            let status: Value = serde_json::from_str(&done.out).unwrap_or_default();
            Ok(match status["loggedIn"].as_bool() {
                Some(true) => Readiness::Ready(claude_account(&status)),
                _ => Readiness::SignedOut,
            })
        }
        Tool::Antigravity => {
            let done = Running::start(command(&program, &folder).args(["login", "--status"]), Work::Check)?.finish(CHECK_TIME)?;
            Ok(if done.ok { Readiness::Ready(String::new()) } else { Readiness::SignedOut })
        }
    }
}

/// Tên gói và email đang đăng nhập trong Claude Code, để trang AI ghi rõ app đang dùng tài khoản nào: "max · ten@vidu.com".
/// Chỉ để hiện cho chính người dùng, không gửi đi đâu.
fn claude_account(status: &Value) -> String {
    let plan = status["subscriptionType"].as_str().unwrap_or("").trim();
    let email = status["email"].as_str().unwrap_or("").trim();
    [plan, email].iter().filter(|s| !s.is_empty()).copied().collect::<Vec<_>>().join(" · ")
}

/// Mở cửa sổ đăng nhập của chính chương trình đó. App không tham gia vào việc đăng nhập.
pub fn open_login(tool: Tool) -> Result<(), String> {
    let program = find(tool).ok_or(format!("chưa thấy {} trên máy này", tool.name()))?;
    let args: &[&str] = if tool == Tool::Claude { &["auth", "login"] } else { &["login"] };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut command = Command::new(program);
        command.args(args).env_remove("CLAUDECODE").creation_flags(0x0000_0010); // CREATE_NEW_CONSOLE
        command.spawn().map(|_| ()).map_err(|e| format!("không mở được cửa sổ đăng nhập: {e}"))
    }
    #[cfg(not(windows))]
    {
        let _ = program;
        Err(format!("bạn mở Terminal, gõ `{} {}` rồi quay lại đây", tool.program(), args.join(" ")))
    }
}

/* ---------- Hỏi ---------- */

/// Các model chọn được. Claude Code dùng tên ngắn, tự trỏ tới bản mới nhất.
pub fn models(tool: Tool, data_dir: &Path) -> Result<Vec<ModelChoice>, String> {
    if tool == Tool::Claude {
        let list = [("haiku", "Haiku (nhanh, ít tốn lượt)"), ("sonnet", "Sonnet (cân bằng)"), ("opus", "Opus (mạnh, tốn lượt hơn)")];
        return Ok(list.map(|(id, name)| ModelChoice { id: id.into(), name: name.into() }).into());
    }
    let program = find(tool).ok_or("chưa thấy Antigravity CLI trên máy này")?;
    let done = Running::start(command(&program, &empty_folder(data_dir)?).arg("models"), Work::Check)?.finish(CHECK_TIME)?;
    // Hỏng mà vẫn nhận danh sách trống thì app sẽ lưu "không có model", rồi ô chọn mức suy nghĩ của Gemini mất tác dụng.
    if !done.ok {
        return Err(format!("Antigravity CLI chưa đưa được danh sách model: {}", short(&done.err)));
    }
    Ok(read_model_list(&done.out))
}

/// Mỗi dòng của `agy models` là mã model, dấu tab, rồi tên. Một model hiện nhiều dòng, mỗi dòng một mức suy nghĩ: gộp lại còn một,
/// vì mức suy nghĩ có ô chọn riêng. Chỉ lấy model Gemini, vì trong app cách nối này mang tên Gemini.
fn read_model_list(out: &str) -> Vec<ModelChoice> {
    let mut list: Vec<ModelChoice> = Vec::new();
    for (full, name) in out.lines().filter_map(|line| line.split_once('\t')) {
        let id = without_level(full.trim());
        let usable = id != full.trim() && id.starts_with("gemini") && !id.contains(' ');
        if usable && !list.iter().any(|m| m.id == id) {
            list.push(ModelChoice { id: id.into(), name: name.split(" (").next().unwrap_or(name).trim().into() });
        }
    }
    list
}

/// Bỏ đuôi mức suy nghĩ. Bản trước của app lưu cả đuôi, mà agy không nhận đuôi cùng lúc với --effort.
pub fn without_level(id: &str) -> &str {
    LEVELS.iter().find_map(|level| id.strip_suffix(level)).unwrap_or(id)
}

/// Model dùng khi người dùng để "Tự chọn": Google xếp bản nhẹ lên đầu, đủ để xếp chỗ một ghi chú.
pub fn light_model(list: &[ModelChoice]) -> String {
    list.first().map(|m| m.id.clone()).unwrap_or_default()
}

/// Google đã bỏ model này. Khi app tự chọn model thì gặp lỗi này là lúc chọn lại.
pub fn is_unknown_model(err: &str) -> bool {
    err.contains("invalid model selection")
}

/// Hỏi một câu. Hàm này chặn luồng đang chạy nó.
pub fn ask(tool: Tool, data_dir: &Path, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    let program = find(tool).ok_or(format!("không thấy {} trên máy này nữa, vào trang AI để nối lại", tool.name()))?;
    let folder = empty_folder(data_dir)?;
    match tool {
        Tool::Claude => ask_claude(&program, &folder, model, req),
        Tool::Antigravity => ask_antigravity(&program, &folder, model, req),
    }
}

fn ask_claude(program: &Path, folder: &Path, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    let model = if model.is_empty() { "haiku" } else { model };
    let system = req.system.replace(['\r', '\n'], " ");
    let mut running = Running::start(command(program, folder).env("DISABLE_PROMPT_CACHING", "1").args([
        "-p", "--safe-mode", "--tools", "", "--no-session-persistence", "--output-format", "json", "--model", model, "--effort", req.effort.name(), "--system-prompt", &system,
    ]), Work::Answer)?;
    running.send(&req.prompt)?;
    let done = running.finish(ANSWER_TIME)?;
    read_claude(&done.out, &done.err, model)
}

fn read_claude(out: &str, err: &str, model: &str) -> Result<AiReply, String> {
    let result: Value = out.lines().rev().find_map(|line| serde_json::from_str(line).ok()).unwrap_or_default();
    let text = result["result"].as_str().unwrap_or("").trim();
    if result["is_error"] == false && !text.is_empty() {
        let used = result["modelUsage"].as_object().and_then(|all| all.keys().next().cloned());
        let tokens = super::service::count_tokens(&result["usage"], &["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens"]);
        return Ok(AiReply { text: text.into(), model: used.unwrap_or_else(|| model.into()), tokens });
    }
    let why = if text.is_empty() { err.trim() } else { text };
    Err(format!("Claude Code không trả lời được: {}", short(why)))
}

fn ask_antigravity(program: &Path, folder: &Path, model: &str, req: &AiRequest) -> Result<AiReply, String> {
    let agents = folder.join(".agents").join("agents");
    std::fs::create_dir_all(&agents).and_then(|_| std::fs::write(agents.join(format!("{AGENT}.md")), AGENT_FILE)).map_err(to_text)?;
    let model = without_level(model);
    let mut args = vec!["--input-format", "stream-json", "--output-format", "stream-json", "--disable-slash-commands", "--sandbox", "--no-server", "--settings", SAFE_SETTINGS, "--agent", AGENT];
    if !model.is_empty() {
        args.extend(["--model", model, "--effort", req.effort.name()]);
    }
    let mut running = Running::start(command(program, folder).args(args), Work::Answer)?;
    let until = Instant::now() + ANSWER_TIME;
    let mut asked = false;
    while let Some(line) = running.next_line(until)? {
        let Ok(event) = serde_json::from_str::<Value>(&line) else { continue };
        if event["event"] == "init" && !asked {
            if event["init"]["permission_mode"] != SAFE_MODE {
                return Err("Antigravity CLI không nhận chế độ an toàn của app nên app không gửi câu hỏi. Bạn cập nhật Antigravity CLI rồi thử lại".into());
            }
            let content = format!("{}\n\n{}", req.system, req.prompt);
            running.send(&format!("{}\n", json!({ "event": "user", "message": { "content": content } })))?;
            asked = true;
        }
        if event["event"] == "result" {
            return read_antigravity(&event["result"], model);
        }
    }
    let err = running.finish(Duration::from_secs(2)).map(|d| d.err).unwrap_or_default();
    Err(format!("Antigravity không trả lời được: {}", short(&err)))
}

fn read_antigravity(result: &Value, model: &str) -> Result<AiReply, String> {
    let text = result["response"].as_str().unwrap_or("").trim();
    if result["status"] == "SUCCESS" && !text.is_empty() {
        return Ok(AiReply { text: text.into(), model: if model.is_empty() { "Antigravity".into() } else { model.into() }, tokens: None });
    }
    let why = result["error"].as_str().unwrap_or("không có câu trả lời");
    Err(format!("Antigravity không trả lời được: {}", short(why)))
}

/// Dòng đầu có chữ của một câu lỗi dài, tối đa 200 ký tự.
fn short(text: &str) -> String {
    let line = text.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("không rõ lý do");
    line.chars().take(200).collect()
}

/* ---------- Chạy chương trình ---------- */

/// Chương trình được chạy để làm gì.
#[derive(Clone, Copy, PartialEq)]
enum Work {
    /// Xem đã đăng nhập chưa, lấy danh sách model.
    Check,
    /// Trả lời một câu hỏi.
    Answer,
}

/// Mã các chương trình đang chạy, để đóng app thì tắt chúng theo.
static RUNNING: Mutex<Vec<(u32, Work)>> = Mutex::new(Vec::new());
/// Người dùng đã bấm thôi chờ mấy lần.
static STOPS: AtomicU32 = AtomicU32::new(0);

/// Tắt mọi chương trình. Gọi lúc đóng app, vì khi đó Rust không chạy phần dọn dẹp của Running.
pub fn stop_all() {
    stop_where(|_| true);
}

/// Người dùng thôi chờ câu trả lời. Chỉ tắt chương trình đang trả lời: có thể đang nối một AI khác cùng lúc, tắt nhầm là nối hỏng.
pub fn stop_answers() {
    STOPS.fetch_add(1, Ordering::SeqCst);
    stop_where(|work| work == Work::Answer);
}

/// Số này đổi trong lúc chờ là người dùng đã thôi chờ, đừng hỏi thêm lần nào nữa.
pub fn stops() -> u32 {
    STOPS.load(Ordering::SeqCst)
}

fn stop_where(chosen: impl Fn(Work) -> bool) {
    let running: Vec<u32> = RUNNING.lock().map(|list| list.iter().filter(|(_, work)| chosen(*work)).map(|(pid, _)| *pid).collect()).unwrap_or_default();
    running.into_iter().for_each(stop_tree);
}

/// Tắt một chương trình cùng các tiến trình con. Bản .cmd chạy thêm một tiến trình con, tắt mỗi tiến trình cha thì con vẫn sống.
fn stop_tree(pid: u32) {
    #[cfg(windows)]
    let mut command = {
        use std::os::windows::process::CommandExt;
        let mut command = Command::new("taskkill");
        command.args(["/T", "/F", "/PID", &pid.to_string()]).creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        command
    };
    #[cfg(not(windows))]
    let mut command = {
        let mut command = Command::new("kill");
        command.arg(pid.to_string());
        command
    };
    let _ = command.stdout(Stdio::null()).stderr(Stdio::null()).status();
}

/// Một chương trình đang chạy. Bỏ biến này đi là chương trình bị tắt theo, không để lại tiến trình nào.
struct Running {
    child: Child,
    lines: Receiver<String>,
    errors: Receiver<String>,
}

struct Finished {
    ok: bool,
    out: String,
    err: String,
}

impl Running {
    fn start(command: &mut Command, work: Work) -> Result<Self, String> {
        let mut child = command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e| format!("không chạy được chương trình: {e}"))?;
        if let Ok(mut list) = RUNNING.lock() {
            list.push((child.id(), work));
        }
        let (line_out, lines) = channel();
        let (error_out, errors) = channel();
        let stdout = child.stdout.take().ok_or("không đọc được chương trình")?;
        let mut stderr = child.stderr.take().ok_or("không đọc được chương trình")?;
        // Đọc cả hai đường ra ở luồng riêng, nếu không chương trình ghi đầy một đường là đứng im.
        std::thread::spawn(move || {
            let mut reader = BufReader::new(stdout);
            let mut bytes = Vec::new();
            while reader.read_until(b'\n', &mut bytes).is_ok_and(|n| n > 0) {
                if line_out.send(String::from_utf8_lossy(&bytes).into_owned()).is_err() {
                    break;
                }
                bytes.clear();
            }
        });
        std::thread::spawn(move || {
            let mut bytes = Vec::new();
            let _ = stderr.read_to_end(&mut bytes);
            let _ = error_out.send(String::from_utf8_lossy(&bytes).into_owned());
        });
        Ok(Self { child, lines, errors })
    }

    /// Gửi chữ vào rồi đóng đường vào, để chương trình biết là đã hết.
    fn send(&mut self, text: &str) -> Result<(), String> {
        let mut stdin = self.child.stdin.take().ok_or("đã gửi rồi")?;
        stdin.write_all(text.as_bytes()).map_err(|e| format!("không gửi được câu hỏi: {e}"))
    }

    /// Dòng tiếp theo, hoặc None khi chương trình đã nói hết. Quá giờ thì báo lỗi.
    fn next_line(&mut self, until: Instant) -> Result<Option<String>, String> {
        match self.lines.recv_timeout(until.saturating_duration_since(Instant::now())) {
            Ok(line) => Ok(Some(line)),
            Err(RecvTimeoutError::Disconnected) => Ok(None),
            Err(RecvTimeoutError::Timeout) => Err("AI trả lời lâu quá nên đã dừng".into()),
        }
    }

    /// Chờ chương trình chạy xong và lấy mọi thứ nó in ra.
    fn finish(mut self, time: Duration) -> Result<Finished, String> {
        drop(self.child.stdin.take());
        let until = Instant::now() + time;
        let mut out = String::new();
        while let Some(line) = self.next_line(until)? {
            out.push_str(&line);
        }
        let err = self.errors.recv_timeout(Duration::from_secs(2)).unwrap_or_default();
        while Instant::now() < until {
            if let Some(status) = self.child.try_wait().map_err(to_text)? {
                return Ok(Finished { ok: status.success(), out, err });
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        Err("chương trình chạy lâu quá nên đã dừng".into())
    }
}

impl Drop for Running {
    fn drop(&mut self) {
        if !matches!(self.child.try_wait(), Ok(Some(_))) {
            stop_tree(self.child.id());
            let _ = self.child.kill();
            let _ = self.child.wait();
        }
        if let Ok(mut list) = RUNNING.lock() {
            list.retain(|(pid, _)| *pid != self.child.id());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_claude_answer_and_error() {
        let good = r#"{"type":"result","is_error":false,"result":" ok ","modelUsage":{"claude-haiku-5-5":{}}}"#;
        let reply = read_claude(good, "", "haiku").unwrap();
        assert_eq!((reply.text.as_str(), reply.model.as_str()), ("ok", "claude-haiku-5-5"));
        assert_eq!(claude_account(&json!({ "subscriptionType": "max", "email": "a@vidu.com" })), "max · a@vidu.com");
        assert_eq!(claude_account(&json!({ "subscriptionType": "max" })), "max");
        assert_eq!(claude_account(&json!({})), "");
        let limit = r#"{"type":"result","is_error":true,"result":"You've hit your limit"}"#;
        assert_eq!(read_claude(limit, "", "haiku").unwrap_err(), "Claude Code không trả lời được: You've hit your limit");
        assert_eq!(read_claude("", "\nNot logged in\n", "haiku").unwrap_err(), "Claude Code không trả lời được: Not logged in");
    }

    #[test]
    fn reads_antigravity_answer_and_error() {
        assert_eq!(read_antigravity(&json!({ "status": "SUCCESS", "response": "ok\n" }), "g").unwrap().text, "ok");
        // Công cụ bị từ chối thì chương trình vẫn báo SUCCESS nhưng không có chữ nào.
        assert!(read_antigravity(&json!({ "status": "SUCCESS", "response": "" }), "g").is_err());
        assert_eq!(read_antigravity(&json!({ "status": "ERROR", "error": "hết lượt\nchi tiết" }), "").unwrap_err(), "Antigravity không trả lời được: hết lượt");
    }

    #[test]
    fn antigravity_runs_with_every_tool_denied() {
        let settings: Value = serde_json::from_str(SAFE_SETTINGS).unwrap();
        assert_eq!(settings["toolPermission"], SAFE_MODE);
        assert_eq!(settings["agentMode"], ""); // chế độ "auto" tự chạy lệnh nó cho là an toàn
        let denied = settings["permissions"]["deny"].as_array().unwrap();
        for tool in ["command(*)", "read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)", "mcp(*)"] {
            assert!(denied.iter().any(|d| d == tool), "thiếu {tool}");
        }
    }

    #[test]
    fn lists_each_gemini_once_and_picks_the_first() {
        let list = read_model_list("Fetching available models...\nclaude-opus-5-5-low\tClaude Opus 5.5 (Low)\ngemini-4-neon-high\tGemini Neon (High)\ngemini-4-neon-low\tGemini Neon (Low)\ngemini-pro-orchestrator\tOrchestrator\ngemini-4-carbon-low\tGemini Carbon (Low)\n");
        let found: Vec<_> = list.iter().map(|m| (m.id.as_str(), m.name.as_str())).collect();
        assert_eq!(found, [("gemini-4-neon", "Gemini Neon"), ("gemini-4-carbon", "Gemini Carbon")]);
        assert_eq!(light_model(&list), "gemini-4-neon");
        assert_eq!(light_model(&[]), "");
    }

    #[test]
    fn the_agent_for_gemini_brings_nothing_along() {
        assert!(AGENT_FILE.contains(&format!("\nname: {AGENT}\n")) && AGENT_FILE.contains("\nexcludeDefaultComponents: true\n"));
        for list in ["tools", "mcpServers", "skills", "plugins", "rules", "agents", "hooks"] {
            assert!(AGENT_FILE.contains(&format!("\n{list}: []\n")), "thiếu {list}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn runs_a_program_and_stops_a_stuck_one() {
        let mut echo = Running::start(Command::new("cmd").args(["/C", "findstr", "x"]), Work::Check).unwrap();
        echo.send("ax\nb\ncx\n").unwrap();
        let done = echo.finish(Duration::from_secs(20)).unwrap();
        assert_eq!((done.ok, done.out.replace('\r', "").as_str()), (true, "ax\ncx\n"));

        let wait = |work| Running::start(Command::new("cmd").args(["/C", "ping", "-n", "30", "127.0.0.1", ">nul"]), work).unwrap();
        let listed = |pid| RUNNING.lock().unwrap().iter().any(|(p, _)| *p == pid);
        let stuck = wait(Work::Check);
        let (began, pid) = (Instant::now(), stuck.child.id());
        assert!(listed(pid));
        assert!(stuck.finish(Duration::from_millis(300)).is_err());
        assert!(began.elapsed() < Duration::from_secs(15));
        assert!(!listed(pid));

        // Thôi chờ: chỉ chương trình đang trả lời bị tắt, chương trình đang kiểm tra vẫn chạy.
        let (answer, mut check, before) = (wait(Work::Answer), wait(Work::Check), stops());
        stop_answers();
        assert_eq!(stops(), before + 1);
        assert!(!answer.finish(Duration::from_secs(10)).unwrap().ok);
        assert!(check.child.try_wait().unwrap().is_none());
    }
}
