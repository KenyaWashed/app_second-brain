# Bản đồ code

App ghi chú dạng bản đồ não, chạy trên máy tính bằng Tauri 2. Tauri mở một cửa sổ hiện giao diện web, và một lõi Rust chạy phía sau giữ dữ liệu.
File này chỉ nói cái gì nằm ở đâu. Chi tiết từng phần ở `_ai/arch/`.

## Hai nửa của app

```
Giao diện (src/)                               Lõi Rust (src-tauri/src/)
React, TypeScript, three.js                    SQLite, gọi AI, đọc link, đồng bộ
        src/core/backend.ts  --- invoke --->   modules/<tên>/commands.rs
```

- `src/core/backend.ts` là chỗ duy nhất giao diện gọi xuống Rust.
- Mở bằng trình duyệt thường thì không có Rust: dữ liệu nằm trong localStorage, còn gọi AI, đọc link và đồng bộ báo là chưa có.

## Cây thư mục

```
index.html, src/main.tsx       điểm vào của giao diện
edition.json                   bản dùng riêng hay bản phát hành: máy chủ, cách nối AI được bật
src/App.tsx                    ghép các module, chuyển trang, đồng bộ tự động
src/core/
  types.ts                     kiểu dữ liệu, bảng hình của nhánh
  store.tsx                    kho dữ liệu dùng chung, hoàn tác
  backend.ts                   gọi xuống Rust hoặc localStorage
  connections.ts               các AI trả lời được và thứ tự hỏi
  routing.ts                   đoán chỗ cho một mục, bằng từ khoá hoặc AI
  search.ts, askBrain.ts       tìm trong bộ não, và hỏi AI trên các mục tìm được
  paper.ts                     đọc một paper đã lưu
  helpers.ts                   hàm nhỏ: phần trăm, hình, đường dẫn, link an toàn
  nav.ts                       danh sách trang
  i18n.ts, en.ts               hai ngôn ngữ của giao diện: hàm t() và bản tiếng Anh của core
  dates.ts, useToday.ts        phép tính ngày cho deadline và lịch, ngày hôm nay
  seed.ts                      bộ não mẫu cho người mới
  brainName.ts                 tên bộ não
  layout/                      top bar, ô tìm nhanh, ba nút của cửa sổ
  ui/                          biểu tượng, dấu hình, tên app, thông báo, ô tài khoản, danh sách nối AI, lịch tháng, ô deadline
  styles/                      màu, kiểu gốc, thành phần CSS dùng chung
src/modules/
  map/                         trang Dashboard: bản đồ 3D, thanh hỏi bộ não, thanh ghi chú, thanh tên nhánh
  assistant/                   trợ lý ở cột trái Dashboard: task đến hạn, nhắc đặt vé
  tree/                        trang Cây
  projects/                    tab Dự án: cột bên và trang Bảng
  progress/                    trang Tiến độ: lịch tháng và việc theo deadline
  news/                        trang News: bảng tin paper tự cập nhật, bài cần đọc
  editor/                      trang Sửa
  settings/                    trang Settings: ngôn ngữ, nền, AI, đồng bộ
  reader/                      ngăn đọc và ngăn mục lục bên phải
  welcome/                     trang giới thiệu lần đầu mở app
src-tauri/src/
  main.rs, lib.rs              khởi động, tạo cửa sổ, đăng ký lệnh
  platform/                    SQLite, cài đặt và key, đường dẫn, trạng thái chung
  modules/                     ai, items, links, papers, settings, sync
supabase/schema.sql            bảng đồng bộ trên Supabase
tests/                         test giao diện và luật kiến trúc
design/brain3d/                các bản vẽ thử, không nằm trong app
docs/superpowers/              thiết kế và kế hoạch
setup.bat, setup.ps1           cài công cụ và build trên Windows
```

## Đường đi của dữ liệu

- Trên giao diện, nhóm gọi là project và việc gọi là task. Code và dữ liệu giữ tên cũ: `Group`, loại `"Việc"`.
- Mọi thứ (nhánh, nhóm, việc, tin) là một `Item` trong `src/core/types.ts`, lưu thành một dòng trong bảng `items`.
- Lần đầu mở app trên máy: trang giới thiệu hiện trước, xem xong thì vào Bản đồ.
- Mở app: `StoreProvider` đọc hết item vào bộ nhớ. Máy mới, chưa có gì, thì nạp bộ não mẫu.
- Không đọc được dữ liệu thì app dừng ở màn hình "Không mở được dữ liệu", không nạp dữ liệu mẫu đè lên.
- Trang nào cần dữ liệu thì gọi `useStore()`. Sửa bằng `upsert`, `remove`, `replaceAll`; kèm nhãn thì hiện nút Hoàn tác.
- Các lần lưu chạy lần lượt theo hàng đợi, nên sửa nhanh liên tiếp không ghi đè lẫn nhau.
- Mỗi lần sửa, item được lưu xuống SQLite và đánh dấu chưa đẩy. Đã đăng nhập đồng bộ thì 20 giây sau đẩy lên Supabase.
- Key API và token đăng nhập nằm trong bảng `secrets`, chỉ Rust đọc được, không đồng bộ.
- Paper của trang News không phải `Item`. Chúng nằm ở bảng `papers`, do `src/modules/news/feed.ts` giữ, không đồng bộ. Bấm "Lưu để đọc" thì một paper mới thành một `NewsItem`.

## Ai mở cái gì

- `src/App.tsx` giữ: trang đang mở, item đang đọc, nhánh đang chọn, item đang sửa. Module nhận các thứ này qua props.
- Bấm một mục ở trang nào cũng gọi `onOpenItem(id)`, App mở ngăn đọc của `reader`.
- Trong ngăn đọc: nút sửa mở trang Sửa, nút "Mở bảng việc" mở trang Dự án.

## Ranh giới

- Module chỉ dùng chính nó và `src/core`, hoặc `platform` ở Rust. `tests/architecture.test.ts` kiểm tra.
- Cùng test đó chặn màu tím, kính mờ và góc bo của giao diện cũ.

## File chi tiết

| Đụng tới | Đọc |
|---|---|
| `src/core/`, `src/App.tsx` | `_ai/arch/core.md` |
| `src/modules/map/` | `_ai/arch/map.md` |
| `src/modules/assistant/` | `_ai/arch/assistant.md` |
| `src/modules/tree/` | `_ai/arch/tree.md` |
| `src/modules/projects/` | `_ai/arch/projects.md` |
| `src/modules/progress/` | `_ai/arch/progress.md` |
| `src/modules/news/` | `_ai/arch/news.md` |
| `src/modules/editor/` | `_ai/arch/editor.md` |
| `src/modules/settings/` | `_ai/arch/settings.md` |
| `src/modules/reader/` | `_ai/arch/reader.md` |
| `src/modules/welcome/` | `_ai/arch/welcome.md` |
| `src-tauri/`, `supabase/` | `_ai/arch/rust.md` |
| Đưa app cho người khác dùng | `_ai/PHAT-HANH.md` |
