# Mức suy nghĩ của AI, bớt token, và xem chi tiết nhóm trên bản đồ

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

- Mỗi AI ở trang AI có ô chọn mức suy nghĩ Low, Medium, High. Chưa chọn thì là Medium.
- AI không nhận mức suy nghĩ thì câu hỏi vẫn được trả lời, không báo lỗi.
- Gói Claude hiện là "gói Max", không còn chữ "max" đứng một mình.
- Danh sách model Gemini mỗi model một dòng, không lặp theo mức suy nghĩ. Model đã chọn từ bản trước vẫn dùng được.
- Mỗi câu hỏi gửi ít token hơn bản trước, đo bằng Claude Code và Antigravity trên dữ liệu mẫu. Kết quả xếp chỗ vẫn đủ trường như cũ.
- Dấu của việc và nhóm trên bản đồ to và rõ hơn.
- Bấm vào một nhóm bất kỳ (kể cả "Paper", "Tin tức", "Chưa vào nhóm") thì máy quay tới gần nhóm đó, tên từng việc hiện cạnh dấu, và bảng bên cạnh liệt kê việc trong nhóm.
- Bấm vào một việc thì bảng đó hiện tóm tắt, thẻ, link, và cho đổi trạng thái hoặc đánh dấu đã đọc.
- Escape hoặc bấm ra chỗ trống thì quay về nhánh, thêm lần nữa thì về toàn cảnh.

## Target Files

- `src/core/types.ts`, `src/core/backend.ts`, `src/core/connections.ts`, `src/core/routing.ts`
- `src/core/store.tsx`, `src/core/ui/toast.css`
- `src/core/ui/Connections.tsx`, `src/core/ui/connections.css`, `src/core/ui/Effort.tsx`
- `src/modules/settings/SettingsView.tsx`, `src/modules/settings/settings.css`
- `src/modules/map/*`, `src/modules/map/scene/*`
- `src-tauri/src/modules/ai/*`, `src-tauri/src/lib.rs`
- `tests/connections.test.ts`, `tests/routing.test.ts`, `tests/map-graph.test.ts`
- `_ai/arch/*`, `_ai/DECISIONS.md`, `_ai/PHAT-HANH.md`, `_ai/skills/kiem-tra-va-build/SKILL.md`

## Out of Scope

- Chọn mức suy nghĩ riêng cho từng câu hỏi ngay ở ô ghi.
- Sửa tên, thêm hay xoá việc trong bảng của bản đồ. Việc đó ở trang Sửa và khung đọc.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
