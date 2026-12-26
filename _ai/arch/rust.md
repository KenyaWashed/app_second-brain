# rust: lõi của app

Thư mục `src-tauri/`. Giữ dữ liệu, giữ key, gọi AI, đọc link và đồng bộ.

## File

- `src/lib.rs`: mở SQLite, tạo cửa sổ, đăng ký lệnh. Chỉ ghép, không chứa logic. `src/main.rs` chỉ gọi `lib.rs`.
- `src/platform/`: `db.rs` (mở SQLite, tạo bảng), `config.rs` (đọc ghi cài đặt và key), `paths.rs` (chọn thư mục dữ liệu), `state.rs` (trạng thái chung, `to_text` đổi lỗi thành chữ), `edition.rs` (đọc `edition.json` lúc build).
- `src/modules/<tên>/`: `commands.rs` là lệnh giao diện gọi được, `service.rs` là phần xử lý và có test ngay trong file, `mod.rs` chỉ mở `commands` ra ngoài.
- `src/modules/ai/`: `service.rs` chọn nơi trả lời, `connect.rs` nối, ngắt và hỏi tình trạng, `oauth.rs` phần chung của đăng nhập qua trình duyệt, `chatgpt.rs`, `openrouter.rs`, `cli.rs` (chạy Claude Code và Antigravity CLI), `effort.rs` (mức suy nghĩ, trần token, các cách gửi `Way` và nơi nào nhận cách nào). `fake_server.rs` và `chatgpt_tests.rs` chỉ dùng khi test.
- `src/modules/papers/`: bảng tin paper của trang News. `service.rs` hỏi Hugging Face Daily Papers và arXiv, đọc câu trả lời (JSON và Atom), và giữ bảng `papers`.
- `Cargo.toml` (thư viện), `tauri.conf.json` (tên app, nơi được phép tải nội dung), `capabilities/default.json` (quyền của cửa sổ).
- `../supabase/schema.sql`: bảng `brain_items` trên Supabase, mỗi người chỉ đọc được dòng của mình.

## Lệnh giao diện gọi được

| Module | Lệnh |
|---|---|
| items | `items_list`, `items_save`, `items_delete`, `items_replace_all` |
| settings | `settings_get`, `settings_save`, `secret_set`, `secret_status`, `data_dir` |
| ai | `ai_chat`, `ai_stop`, `ai_status`, `ai_connect`, `ai_connect_cancel`, `ai_cli_login`, `ai_disconnect`, `ai_models` |
| links | `link_read`, `open_url` |
| papers | `papers_list`, `papers_fetch`, `papers_save` |
| sync | `sync_sign_in`, `sync_sign_up`, `sync_sign_out`, `sync_now` |

Phía giao diện, các lệnh này chỉ được gọi trong `src/core/backend.ts`. Không đổi tên lệnh khi chưa có mục trong `_ai/DECISIONS.md`.

## Bảng SQLite

- `items`: `id`, `kind`, `data` (JSON), `updated_at` (mili giây), `deleted`, `dirty`. Xoá là đặt `deleted = 1` chứ không bỏ dòng, để máy khác biết mà xoá theo. `dirty = 1` là chưa đẩy lên Supabase.
- `settings`: khoá `app` là cài đặt của giao diện, `sync_user` và `sync_since` là của đồng bộ, `chatgpt_host` và `chatgpt_account` là của đăng nhập ChatGPT, `papers_at` là lúc cập nhật paper xong gần nhất.
- `papers`: `id` (mã arXiv), `day` (ngày để xếp), `data` (JSON của paper, do giao diện ghi), `updated_at`. Chỉ là bản chép của thứ có trên mạng: không đồng bộ, không có `deleted` hay `dirty`, paper cũ bị xoá hẳn.
- `secrets`: key API, token đồng bộ, token ChatGPT, và dấu "đã nối" của Claude Code, Antigravity. Không đồng bộ, không trả lên giao diện.

## Cần nhớ

- Câu hỏi có thể kèm chữ lấy từ trang web, nên chương trình trên máy không được có công cụ: Claude Code chạy với `--tools ""` và `--safe-mode`, Antigravity chạy với `SAFE_SETTINGS` (chế độ `strict`, cấm lệnh, file, web, MCP) và chỉ nhận câu hỏi khi nó báo đúng `strict`. Đừng đổi về `request-review`: luật `allow` người dùng lưu sẵn vẫn cho nó chạy lệnh, đã thử thật ngày 2026-12-24. Câu hỏi đi qua stdin, không nằm trên dòng lệnh. Cả hai chạy trong thư mục trống `ai-trong`.
- Mức suy nghĩ do lõi Rust tự đọc từ cài đặt (`efforts`), giao diện không gửi kèm câu hỏi. Mỗi hãng nhận ở một chỗ khác nhau: `output_config.effort` (Claude), `reasoning.effort` (ChatGPT, OpenRouter), `reasoning_effort` (model tự gắn), `--effort` (hai chương trình trên máy).
- Nơi trả lời từ chối (400, 422) thì gửi lại theo thứ tự trong `Way`: đủ, bỏ mức suy nghĩ, rồi bỏ luôn phần chừa chỗ. Cách chạy được thì nhớ theo địa chỉ, model và mức suy nghĩ, tới khi tắt app. Riêng bước cuối chỉ nhớ cho câu hỏi dài từ chừng đó trở lên, vì câu ngắn hơn vẫn gửi đủ được. Lỗi 402 (không đủ tiền) thì thử một lần với trần thấp và không nhớ, vì nạp tiền là hết.
- `cli.rs` bỏ biến `CLAUDE_CODE_EFFORT_LEVEL` khi chạy Claude Code, nếu không biến đó thắng mức người dùng chọn trong app.
- `ai_stop` chỉ tắt chương trình đang trả lời (`Work::Answer`), không đụng tới chương trình đang kiểm tra đăng nhập hay lấy danh sách model. Giao diện gọi khi người dùng bấm "Thôi chờ". Đóng app thì `stop_programs` tắt tất cả.
- Mã 200 chưa chắc là trả lời được: OpenRouter để lỗi trong nội dung khi model phía sau hỏng giữa chừng. `post` trong `service.rs` xét cả hai.
- Phần suy nghĩ và câu trả lời dùng chung một trần token, nên `Effort::ceiling` cộng thêm chỗ. Bỏ đi là model nghĩ hết phần rồi trả lời trống.
- Agent của Gemini (`AGENT_FILE` trong `cli.rs`) phải ghi rõ từng danh sách trống. Danh sách nào thiếu thì `agy` tự điền đồ của người dùng vào, tốn hơn 31 nghìn token mỗi câu.
- App không đọc file đăng nhập của Claude Code hay Antigravity, chỉ gọi chương trình và nghe trả lời.
- `papers_fetch` không nhận địa chỉ từ giao diện. Nó nhận một trong bốn kiểu câu hỏi (`Source`: ngày của Daily Papers, danh sách hot, chủ đề `slm` hoặc `merge`, ghi chú theo mã arXiv), kiểm tra từng giá trị rồi tự ghép địa chỉ tới đúng hai máy chủ: `huggingface.co` và `export.arxiv.org`. Thêm nguồn mới thì thêm một kiểu câu hỏi, đừng mở đường cho địa chỉ tuỳ ý.
- Mỗi lần `papers_fetch` là một câu hỏi tới một nguồn, tối đa 4 MB và 40 giây. Khoảng nghỉ 3 giây giữa hai câu hỏi arXiv do giao diện giữ (`askArxiv` trong `src/modules/news/feed.ts`), Rust không tự chờ.
- Chữ lấy từ nguồn là dữ liệu từ ngoài: cắt độ dài, chỉ nhận mã arXiv kiểu mới (`2612.39604`), link code phải bắt đầu bằng `https://github.com/`.
- `papers_save` kiểm tra hết các paper rồi mới ghi, tất cả trong một giao dịch. `data` là JSON giao diện gửi xuống, Rust chỉ đòi `id` và `day` đúng dạng, để giao diện thêm trường mới mà không phải sửa Rust.
- Đăng nhập qua trình duyệt nghe ở `127.0.0.1`, kiểm `state` và PKCE. Token ChatGPT được kiểm chữ ký trước khi lưu.
- Lần đồng bộ đầu sau khi đăng nhập, `drop_untouched_samples` bỏ các dòng còn dấu `sample` nếu tài khoản đã có dữ liệu. Id của mẫu là ngẫu nhiên nên không tự bị dữ liệu thật đè lên.
- Dữ liệu mẫu có `updated_at` là 1, để mọi bản đồng bộ đều mới hơn nó. Bỏ điều này thì đăng nhập trên máy mới sẽ ghi đè dữ liệu thật bằng dữ liệu mẫu.
- Thư mục dữ liệu: `KENYA_DATA_DIR` nếu có, không thì thư mục `data` cạnh file `.exe` đang chạy. Hai file `.exe` ở hai chỗ là hai bộ dữ liệu khác nhau.
- Không giữ khoá SQLite trong lúc chờ mạng: đọc xong, nhả khoá, rồi mới gọi mạng.
- Đồng bộ kéo về trước, đẩy lên sau. Cùng một mục thì bản sửa sau thắng.
- Module `sync` tự viết câu SQL cho bảng `items`, không gọi module `items`. Đổi cột của `items` thì phải sửa cả hai nơi.
- `items_replace_all` chạy trong một giao dịch: hỏng giữa chừng thì dữ liệu cũ còn nguyên. Dòng không đổi thì giữ `updated_at` và không đánh dấu `dirty`.
- `open_url` chỉ mở link http và https đọc được, còn lại trả về "link không hợp lệ".
- Lỗi trả về là câu tiếng Việt, giao diện hiện thẳng cho người dùng. Không để key lọt vào câu lỗi.

## Test

`cargo test --manifest-path src-tauri/Cargo.toml`, sau khi đặt biến môi trường trong `_ai/RULES.md`. Test dùng SQLite trong bộ nhớ (`open_in_memory`), không đụng dữ liệu thật.
