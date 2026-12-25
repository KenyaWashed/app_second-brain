# Hộp hỏi lại theo kiểu của app

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app gửi ảnh hộp "Xoá model Vaaya?" màu trắng của hệ thống và muốn làm lại cho đẹp, đồng bộ với thiết kế của app.

- Mọi chỗ app hỏi lại trước khi làm (xoá model, xoá key Claude, xoá nhánh, nhập JSON, về dữ liệu mẫu, đăng xuất) dùng một hộp của app: nền đen, nét trắng mảnh, góc vuông, đọc được ở nền sáng.
- Hộp có câu hỏi, một dòng nói hệ quả, nút "Thôi" và nút mang tên chính việc đó ("Xoá model", "Đăng xuất").
- Mở hộp thì con trỏ đứng ở "Thôi", nên lỡ bấm Enter không xoá gì. Escape hoặc bấm ra ngoài là thôi. Bàn phím không ra khỏi hộp khi hộp đang mở.
- Không còn chỗ nào gọi `confirm()` của trình duyệt.

## Target Files

- `src/core/ui/Confirm.tsx` (mới), `src/core/ui/confirm.css` (mới), `src/App.tsx`
- `src/core/ui/Account.tsx`, `src/modules/editor/EditView.tsx`, `src/modules/settings/SettingsView.tsx`
- `_ai/arch/core.md`

## Out of Scope

- Đổi chữ hay chỗ đứng của thông báo hoàn tác.
- Hỏi lại ở những việc đã hoàn tác được ngay.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
