# Project và Task, lưu trữ project xong, trang Cài đặt, tiếng Anh

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

- Mọi chữ "nhóm" trên giao diện thành "project", mọi chữ "việc" (chỉ một nút loại Việc) thành "task". Dữ liệu đã lưu không đổi: loại vẫn là `"Việc"`, `kind` vẫn là `"group"`.
- Project có ít nhất một nút và mọi nút đều đã xong thì tự đóng: rời bảng ba cột của trang Dự án và rời bản đồ.
- Trang Dự án có thêm tab "Lưu trữ" ở cuối hàng tên nhánh, kèm số project đã đóng. Trong tab là các project đã đóng của mọi nhánh, mỗi project kèm các task của nó, bấm task thì mở ngăn đọc.
- Đổi một task của project đã đóng về "Chưa làm" hay "Đang làm", hoặc thêm task mới vào nó, thì project tự mở lại.
- Trang "AI" trên top bar đổi tên thành "Cài đặt". Đầu trang có thêm hai mục: "Ngôn ngữ" (Tiếng Việt, English) và "Nền" (Tối, Sáng).
- Chọn English thì chữ trên mọi trang đổi sang tiếng Anh ngay, không cần mở lại app. Mở lại app vẫn giữ ngôn ngữ đã chọn.
- Chưa chọn gì thì app là tiếng Việt như cũ.

## Cách làm đã chốt

- Lưu trữ là trạng thái tính ra từ các nút (`archivedGroupIds` trong `src/core/helpers.ts`), không thêm trường hay cột nào.
- Ngôn ngữ: `Settings.lang` (thiếu là `"vi"`). `t("chữ tiếng Việt")` trong `src/core/i18n.ts`, bản dịch ở `src/core/en.ts` và `src/modules/<tên>/en.ts`.
- `tests/i18n.test.ts` quét mã nguồn: chữ nào nằm trong `t("...")` mà chưa có bản tiếng Anh thì test đỏ.

## Target Files

- `src/App.tsx`
- `src/core/**`
- `src/modules/**`
- `tests/**`
- `_ai/skills/chup-man-hinh/chup.mjs`: tìm nút trang theo thứ tự, vì chữ trên nút nay đổi theo ngôn ngữ
- `_ai/arch/*.md`, `_ai/ARCHITECTURE.md`, `_ai/DECISIONS.md`

Chín task đang chờ đánh giá cũng nằm trong các thư mục này, đều do Claude viết và không ai đang sửa, nên task này chạy sau chúng.

## Out of Scope

- Nội dung do người dùng ghi và dữ liệu mẫu: không dịch.
- Câu AI trả lời và tóm tắt paper: vẫn tiếng Việt, lời dặn AI không đổi.
- Trang Cây, Tiến độ và Sửa vẫn hiện project đã đóng, để còn chỗ sửa và mở lại.
- Lõi Rust: không đổi. Thông báo lỗi từ Rust vẫn tiếng Việt.
- Nút "Mở lại" riêng cho project đã đóng.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
