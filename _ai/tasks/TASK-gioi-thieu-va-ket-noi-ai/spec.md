# Thanh tiêu đề, trang giới thiệu, kết nối AI

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT
- Chủ app duyệt ngày 2026-12-24: làm cho một mình chủ app dùng trước, chuẩn bị sẵn để sau này phát hành.

## Yêu cầu

- Cửa sổ trên Windows không còn thanh tiêu đề trắng. Kéo top bar thì cửa sổ di chuyển, bấm đúp thì phóng to, góc phải có ba nút thu nhỏ, phóng to, đóng.
- Ba nút đó luôn bấm được, kể cả khi đang mở ngăn đọc, mục lục, trang giới thiệu hay màn hình báo lỗi.
- Logo Kenyawashed đứng trước chữ KENYAWASHED ở mọi cỡ cửa sổ.
- Lần đầu mở app thấy trang giới thiệu: đăng nhập, tạo tài khoản, hoặc dùng không cần tài khoản. Bước sau là nối AI. Xong thì không tự hiện nữa, mở lại được từ mục lục.
- Trang AI có bốn cách nối bằng tài khoản: ChatGPT, Claude, Gemini, OpenRouter. Ô nhập key vẫn còn, nằm trong phần "Nâng cao".
- Chọn được AI nào trả lời trước. AI đó lỗi thì app thử cái tiếp theo, cuối cùng là đoán bằng từ khoá.
- Cài đặt, key và dữ liệu cũ của chủ app vẫn chạy như trước.
- Lúc phát hành chỉ cần sửa `edition.json`, không phải sửa code. Danh sách việc phải làm trước khi phát hành nằm ở `_ai/PHAT-HANH.md`.

## Cách nối từng AI

- ChatGPT: "Sign in with ChatGPT" của OpenAI, dùng gói ChatGPT của chủ app. OpenAI cho app mã nguồn mở và app chạy tại máy.
- Claude: chạy `claude -p` của Claude Code đã cài trên máy. Anthropic không cho app khác tự làm nút đăng nhập Claude, nên cách này chỉ bật ở bản dùng riêng.
- Gemini: chạy `agy` của Antigravity CLI đã cài trên máy.
- OpenRouter: đăng nhập trên trình duyệt, OpenRouter cấp key cho app.

Câu hỏi có thể kèm chữ lấy từ trang web, nên hai chương trình chạy trên máy phải không đọc được file và không chạy được lệnh: Claude Code tắt hết công cụ, Antigravity chạy ở chế độ `strict` với luật cấm lệnh, file, web, và chỉ được gửi câu hỏi khi nó báo đúng chế độ đó.

## Target Files

- `edition.json`, `src/App.tsx`, `src/main.tsx`
- `src/core/types.ts`, `src/core/backend.ts`, `src/core/routing.ts`, `src/core/store.tsx`, `src/core/connections.ts`
- `src/core/layout/Topbar.tsx`, `src/core/layout/topbar.css`, `src/core/layout/WindowButtons.tsx`, `src/core/layout/window.css`
- `src/core/ui/Brand.tsx`, `src/core/ui/Icon.tsx`, `src/core/ui/Connections.tsx`, `src/core/ui/connections.css`, `src/core/ui/Account.tsx`, `src/core/ui/Form.tsx`, `src/core/ui/form.css`
- `src/core/styles/base.css`
- `src/modules/welcome/`, `src/modules/settings/`, `src/modules/reader/`
- `src/modules/map/Composer.tsx`, `src/modules/map/MapView.tsx`, `src/modules/map/MapBackdrop.tsx`, `src/modules/map/map.css`
- `src-tauri/src/lib.rs`, `src-tauri/src/platform/`, `src-tauri/src/modules/ai/`, `src-tauri/src/modules/sync/`, `src-tauri/src/modules/items/`
- `src-tauri/Cargo.toml`, `src-tauri/Cargo.lock`, `src-tauri/capabilities/default.json`
- `tests/connections.test.ts`, `tests/routing.test.ts`, `tests/store.test.ts`
- `_ai/`

Một số file trùng với TASK-giao-dien-e6. Task đó đã viết xong, cùng người viết, chỉ còn chờ đánh giá, nên người đánh giá xem cả hai trên bản mới nhất.

## Out of Scope

- OpenCode.
- Cất key vào kho bí mật của Windows, ký file cài, chính sách riêng tư. Ghi trong `_ai/PHAT-HANH.md`.
- Sửa lỗi đổi tài khoản Supabase không đẩy lại mục cũ.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
- `them-module`
