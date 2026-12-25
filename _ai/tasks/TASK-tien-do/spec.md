# Trang Tiến độ và deadline

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app muốn: thêm tab Tiến độ, việc xếp theo deadline, thêm và sửa được deadline, theo dõi deadline trên lịch thật.

- Top bar và mục lục có thêm trang "Tiến độ", nằm sau "Dự án".
- Trang có danh sách việc xếp theo deadline, gần nhất ở trên, chia mục: Quá hạn, Hôm nay, Trong 7 ngày tới, Sau đó, Chưa có deadline, Đã xong.
- Trang có lịch tháng đúng theo lịch thật, tuần bắt đầu từ thứ Hai. Việc nằm trên đúng ngày của deadline. Hôm nay có dấu riêng. Đi được sang tháng trước, tháng sau, và về hôm nay.
- Bấm một ngày thì thấy các việc của ngày đó và thêm được việc mới có sẵn deadline là ngày đó. Bấm lại ngày đó thì về danh sách đầy đủ.
- Đặt, đổi, bỏ deadline được ở: trang Tiến độ, trang Sửa, ngăn đọc, bảng nhóm trên bản đồ, thẻ nháp khi thêm việc. Mọi lần đổi đều hoàn tác được.
- Trang Dự án hiện deadline của việc.
- Quá hạn nhận ra bằng hình và chữ, không bằng màu. Việc đã xong thì không tính là quá hạn.
- Hỏi AI về bộ não thì AI biết deadline và biết hôm nay là ngày nào.
- Dữ liệu cũ không có deadline vẫn mở được. Deadline hỏng trong dữ liệu nhập vào thì coi như chưa có.
- Để app mở qua nửa đêm thì "hôm nay" tự đổi.
- Dùng được hết bằng bàn phím. Đọc được ở nền tối, nền sáng, từ 390px trở lên.

## Target Files

- `src/core/dates.ts`, `src/core/useToday.ts` (mới)
- `src/core/ui/Month.tsx`, `src/core/ui/month.css`, `src/core/ui/Due.tsx`, `src/core/ui/due.css` (mới)
- `src/core/types.ts`, `src/core/helpers.ts`, `src/core/nav.ts`, `src/core/routing.ts`, `src/core/ui/Icon.tsx`
- `src/core/layout/topbar.css`
- `src/modules/progress/ProgressView.tsx`, `src/modules/progress/progress.css` (mới)
- `src/modules/editor/EditView.tsx`, `src/modules/editor/editor.css`
- `src/modules/reader/Reader.tsx`, `src/modules/reader/reader.css`
- `src/modules/map/Composer.tsx`, `src/modules/map/GroupPanel.tsx`, `src/modules/map/map.css`
- `src/modules/projects/ProjectsView.tsx`, `src/modules/projects/projects.css`
- `src/App.tsx`
- `tests/dates.test.ts` (mới), `tests/helpers.test.ts`, `tests/routing.test.ts`
- `_ai/skills/chup-man-hinh/`, `_ai/skills/them-module/SKILL.md`, `_ai/arch/`, `_ai/ARCHITECTURE.md`, `_ai/DECISIONS.md`

## Out of Scope

- Giờ trong ngày, việc lặp lại, thông báo nhắc trên Windows.
- Đồng bộ với Google Calendar.
- Deadline cho nhóm, nhánh và tin.
- AI tự đọc deadline từ câu đang gõ.
- Kéo thả việc giữa các ngày.

## Required Skills

- `them-module`
- `kiem-tra-va-build`
- `chup-man-hinh`
