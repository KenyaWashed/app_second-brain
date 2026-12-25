# Kenyawashed second brain

App ghi chú dạng bản đồ não, chạy trên máy tính. Bạn gõ việc, ý tưởng hoặc dán link, AI xếp vào đúng nhánh rồi hiện lên bản đồ 3D.

![Trang Bản đồ: các nhánh trên bản đồ 3D, thanh ghi chú bên phải, ô ghi ở dưới](docs/images/ban-do.png)

Ảnh chụp trên dữ liệu mẫu có sẵn trong app.

## Dùng để làm gì

- Gom việc, ý tưởng, link và bài cần đọc vào một chỗ, chia theo nhánh (Job, Learn, Research, Personal...).
- Nhìn cả bộ não trên một bản đồ: nhánh nào đang làm, xong bao nhiêu phần trăm.
- Ghi nhanh rồi để AI lo việc xếp chỗ và gợi ý deadline. Không nối AI thì app xếp bằng từ khoá.
- Theo dõi việc theo deadline và đọc paper mới mỗi ngày, có tóm tắt tiếng Việt.

## Các trang

| Trang | Làm gì |
|---|---|
| Bản đồ | Bản đồ 3D của các nhánh. Ô ghi ở dưới, thanh ghi chú bên phải, ô đếm token AI đã dùng. |
| Cây | Toàn bộ nhánh, nhóm và việc dạng cây. |
| Dự án | Bảng việc của từng nhánh. |
| Tiến độ | Lịch tháng và việc xếp theo deadline. |
| News | Paper mới mỗi ngày kèm tóm tắt ngắn, và bài đã lưu để đọc. |
| Sửa | Thêm, sửa, xoá nhánh, nhóm và việc. |
| AI | Nối AI, chọn thứ tự hỏi, bật đồng bộ. |

Phím `/` để tìm nhanh. Phím `Esc` ở trang khác thì về Bản đồ. Nút mặt trời đổi nền sáng, tối.

![Trang Tiến độ: lịch tháng và danh sách việc theo deadline](docs/images/tien-do.png)

## Cách chạy

### Windows, cách nhanh

1. Đặt mã nguồn vào `D:\kenyawashed\app_secondbrain`.
2. Bấm đúp `setup.bat`. Script kiểm tra máy, in kế hoạch, chờ bạn gõ `Y`, rồi cài cái còn thiếu (Rust, Node.js, Visual C++ Build Tools, WebView2) và build app.
3. Mở `KenyaWashed\KenyaWashed.exe`. Dữ liệu nằm trong `KenyaWashed\data`.

Lần đầu build mất khoảng 10 đến 20 phút. Muốn xem trước máy thiếu gì: `setup.bat -CheckOnly`.

### Chạy khi đang viết code

Cần Node.js và Rust đã cài.

```
npm ci
npm run tauri dev
```

Chỉ xem giao diện trong trình duyệt: `npm run dev`. Bản này lưu dữ liệu trong trình duyệt và không có gọi AI, đọc link, đồng bộ, vì các phần đó cần lõi Rust.

### Build và kiểm tra

```
npm run tauri build
npx tsc --noEmit
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

Linux cần cài trước `libwebkit2gtk-4.1-dev libgtk-3-dev libsoup-3.0-dev librsvg2-dev`.

## Nối AI

Vào trang **AI** và chọn một trong các cách:

- **ChatGPT**: đăng nhập trên trình duyệt, dùng gói ChatGPT Plus hoặc Pro.
- **Claude**: qua Claude Code đã cài và đã đăng nhập trên máy.
- **Gemini**: qua Antigravity CLI đã cài và đã đăng nhập trên máy.
- **OpenRouter**: đăng nhập trên trình duyệt, trả tiền theo lượt dùng.
- **Nâng cao**: dán key API của Claude, hoặc thêm model có API kiểu OpenAI (DeepSeek, Groq, Ollama...).

AI đứng đầu "Thứ tự hỏi" trả lời trước. Nó lỗi thì app thử cái tiếp theo.

## Đồng bộ giữa các máy

Tuỳ chọn, dùng Supabase của chính bạn.

1. Tạo project trên supabase.com, mở SQL Editor, chạy file `supabase/schema.sql`.
2. Trong app, trang AI mục Đồng bộ: điền Project URL và anon key, rồi tạo tài khoản và đăng nhập.

App đồng bộ lúc mở, mỗi 5 phút và 20 giây sau mỗi lần sửa.

## Cấu trúc thư mục

```
src/                      giao diện: React, TypeScript, three.js
  App.tsx                 ghép các trang, chuyển trang, đồng bộ tự động
  core/                   phần dùng chung: dữ liệu, gọi xuống Rust, top bar, màu, biểu tượng
  modules/                mỗi trang một thư mục
    map/                  trang Bản đồ, ô ghi, thanh ghi chú
    tree/                 trang Cây
    projects/             trang Dự án
    progress/             trang Tiến độ
    news/                 trang News
    editor/               trang Sửa
    settings/             trang AI
    reader/               ngăn đọc và ngăn mục lục
    welcome/              trang giới thiệu lần đầu
src-tauri/src/            lõi Rust
  platform/               SQLite, cài đặt và key, đường dẫn
  modules/                ai, items, links, papers, settings, sync
tests/                    test giao diện và luật chia module
supabase/schema.sql       bảng đồng bộ và quyền
docs/images/              ảnh trong file này
_ai/                      luật và ghi chú cho các AI cùng viết code
setup.bat, setup.ps1      cài công cụ và build trên Windows
edition.json              bản dùng riêng hay bản phát hành
```

Chi tiết từng phần: [_ai/ARCHITECTURE.md](_ai/ARCHITECTURE.md).

## Dữ liệu và key

- Dữ liệu nằm trên máy bạn, trong SQLite ở thư mục `data`. Đổi chỗ lưu bằng biến môi trường `KENYA_DATA_DIR`.
- Key API và token đăng nhập nằm dạng chữ thường trong `data\brain.sqlite`. Chúng không đồng bộ đi đâu, nhưng đừng gửi thư mục `data` cho người khác.
- `.gitignore` đã chặn `data/`, `KenyaWashed/`, file `.exe`, `.sqlite` và `.env`.

## Viết code cùng nhiều AI

Claude đọc `CLAUDE.md`, Gemini đọc `GEMINI.md`, ChatGPT (Codex) đọc `AGENTS.md`. Cả ba theo chung `_ai/RULES.md`.
