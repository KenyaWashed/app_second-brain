# Bản đồ: ô ghi chú có AI gợi ý

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app gửi ảnh trang Bản đồ và muốn: bộ não xích sang một bên, bên phải có một ô ghi chú nhỏ viết bằng chữ, AI tự đọc và đề xuất nên bỏ vào bộ não thế nào.

- Trang Bản đồ có ô "Ghi chú" ở bên phải, dưới top bar. Bản đồ xích sang trái để không bị ô này che, ở cả toàn cảnh lẫn khi đứng ở một khung.
- Ghi chữ tự do, mỗi dòng một ý. Chữ đang ghi còn nguyên khi sang trang khác, khi đóng mở lại app.
- Ngừng gõ khoảng 4 giây thì app tự đọc các dòng đã viết xong, chưa có gợi ý. Dòng cuối chưa xuống dòng thì đọc khi ngừng gõ 12 giây hoặc khi rời ô chữ. Có AI đang nối thì AI đọc, chưa nối thì đoán bằng từ khoá. Có nút "Gợi ý ngay" và nút "Dừng".
- Mỗi dòng có một gợi ý: tên mục, nhánh và nhóm sẽ vào, là việc, ý tưởng hay bài đọc, ai gợi ý.
- Bấm "Thêm" thì ý đó thành một mục của bộ não (hoàn tác được như mọi lần thêm), dòng đó rời ô ghi chú. Bấm "Bỏ" thì gợi ý mất và dòng đó không được gợi ý lại. Có nút thêm cả loạt.
- Mỗi lần hỏi tối đa 6 dòng rồi mới tới các dòng kế. Dòng đã đọc hoặc đã bị bỏ không bị hỏi AI lại, kể cả sau khi mở lại app, trừ khi bấm "Gợi ý ngay".
- Dòng dài hơn tên mục thì cả dòng nằm trong phần tóm tắt của mục, không mất chữ nào.
- Ghi chú là một thanh bên dính mép phải. Có tay nắm đứng cùng bên: bấm để kéo thanh ra hay đẩy vào, lần sau mở app vẫn nhớ. (Chủ app dặn thêm ngày 2026-12-25.) Mở một nhóm thì thanh ghi chú nhường chỗ cho bảng của nhóm.
- Cửa sổ hẹp hơn 1100px thì ẩn ô ghi chú, ô ghi phía dưới vẫn dùng như cũ.

Chủ app dặn thêm ngày 2026-12-25:

- Mỗi gợi ý cho một việc có thêm deadline gợi ý, dựa trên ghi chú và các deadline đang có trong bộ não. Dòng tự nói ngày ("mai", "28/12") thì lấy ngày đó. Nhãn ghi "DL gợi ý", bấm vào ngày là mở lịch để đổi ngày hoặc bỏ. Việc chưa có DL thì có nút đặt. Ý tưởng và bài đọc không có DL. (Chủ app dặn đổi chữ và cho sửa, ngày 2026-12-25.)
- Không đốt token đọc lại mọi thứ: cả loạt dòng mới đi trong một câu hỏi, AI chỉ nhận tên nhánh, nhóm và số việc tới hạn mỗi ngày. Gợi ý đã có được lưu, mở lại app không hỏi lại.
- Dòng chỉ là tiêu đề ("Task hôm nay") thì AI bỏ qua, không thành gợi ý.
- Có một ô nhỏ riêng ở góc dưới phải, dưới thanh ghi chú: số token các AI đã dùng trong app, tính theo M, từng AI một dòng. Số ước chừng có dấu `~`. Có nút đếm lại.
- Nút "Thêm cả N gợi ý" không đè lên danh sách gợi ý.
- Giữa ô chữ và danh sách gợi ý có thanh ngăn kéo lên xuống được (bàn phím: mũi tên lên, xuống). Chiều cao đã kéo được nhớ.

## Target Files

- `src/modules/map/notes.ts` (mới), `src/modules/map/NotesPanel.tsx` (mới), `src/modules/map/MapView.tsx`, `src/modules/map/Composer.tsx` (chỉ cho `settleRoute` dùng chung), `src/modules/map/map.css`
- `src/modules/map/scene/camera.ts`, `src/modules/map/scene/input.ts` (phím mũi tên trong ô ghi chú không dời bản đồ)
- `tests/map-notes.test.ts` (mới), `tests/usage.test.ts` (mới)
- `src/modules/map/notesAi.ts` (mới), `src/modules/map/UsageBox.tsx` (mới), `src/core/usage.ts` (mới), `src/core/backend.ts`, `src/core/routing.ts` (chỉ cho `describeTree` dùng chung)
- `src-tauri/src/modules/ai/service.rs`, `cli.rs`, `chatgpt.rs` (trả thêm số token)
- `_ai/arch/map.md`, `_ai/DECISIONS.md`

## Out of Scope

- Đồng bộ ghi chú giữa các máy.
- AI tự thêm vào bộ não mà không chờ người dùng bấm.
- Sửa gợi ý ngay trong ô ghi chú (muốn sửa thì thêm rồi sửa ở ngăn đọc, hoặc dùng ô ghi phía dưới).
- Ô ghi chú trên màn hình hẹp.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
