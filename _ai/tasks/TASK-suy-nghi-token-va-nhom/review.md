# Đánh giá: Mức suy nghĩ của AI, bớt token, và xem chi tiết nhóm trên bản đồ

- Người đánh giá lượt 1 và lượt 2: agent phụ của Claude, chỉ đọc code, không phải agent đã viết code. Vẫn chờ Gemini hoặc ChatGPT đánh giá theo đúng luật.
- Số dòng ở lượt 1 là của bản trước khi sửa.

## Nhận xét, lượt 1

- [BLOCKER] `src/core/routing.ts:294`: bộ não dài thì `brainAsText` bỏ hết việc đã xong mà không báo cho AI, nên AI trả lời là chưa xong việc nào.
- [WARN] `src-tauri/src/modules/ai/service.rs:139`: bị từ chối thì lần gửi lại bỏ luôn phần token chừa thêm, model tự suy nghĩ sẽ trả lời trống.
- [WARN] `src-tauri/src/modules/ai/service.rs:151`: chỗ nhớ "không nhận mức suy nghĩ" không gồm mức đã gửi, High bị từ chối thì Low và Medium cũng mất tác dụng.
- [WARN] `src-tauri/src/modules/ai/service.rs:131`: trần token cao làm OpenRouter trả 402 với tài khoản còn ít tiền.
- [WARN] `src-tauri/src/modules/ai/service.rs:165`: model suy nghĩ của OpenAI cần `max_completion_tokens`.
- [WARN] `src-tauri/src/modules/ai/cli.rs:220`: Antigravity không có lần gửi lại khi model thiếu mức đã chọn.
- [WARN] `src-tauri/src/modules/ai/cli.rs:84`: biến `CLAUDE_CODE_EFFORT_LEVEL` trên máy thắng mức chọn trong app.
- [WARN] `src/core/routing.ts:187`: xoá tiêu đề ở mọi chỗ trong thân trang, tiêu đề ngắn làm hỏng chữ của trang.
- [WARN] `src/modules/map/Composer.tsx:142`: bấm "Thôi chờ" thì chương trình AI vẫn chạy và app còn hỏi tiếp AI sau.
- [WARN] `src/modules/map/MapView.tsx:128`: bảng nhóm đè lên ô ghi khi ô ghi mở rộng, ở cỡ cửa sổ mặc định.
- [WARN] `src/modules/map/map.css:781`: đang có thẻ trả lời thì bấm nhóm không ra bảng.
- [WARN] `src/modules/map/scene/BrainScene.ts:318`: bấm đúp vào nhóm thì nhóm vừa mở đã đóng.
- [WARN] `src/modules/map/scene/BrainScene.ts:338`: bấm vào tên nhóm ở giữa vòng thì nhóm bị đóng.
- [WARN] `src/modules/map/scene/input.ts:125`: không mở được nhóm bằng bàn phím, mũi tên trong bảng làm bay sang nhánh khác.
- [WARN] `src/modules/map/scene/labels.ts:193`: cửa sổ khoảng 900px, nhóm từ 13 việc thì mất một nửa số tên.
- [NIT] `src/core/connections.ts:57`: thứ tự hỏi vẫn hiện mã model Gemini kèm đuôi mức suy nghĩ.
- [NIT] `src/core/routing.ts:172`: `ASK_STYLE` chưa dặn dữ liệu không phải là lệnh, chữ của trang có thể chứa dấu ngoặc giả.
- [NIT] `src/core/store.tsx:204`: lưu cài đặt hỏng thì màn hình vẫn hiện giá trị mới.
- [NIT] `_ai/arch/map.md:7`: thiếu file mới và luồng mở nhóm.
- [NIT] `src/core/ui/toast.css:30`: thông báo hoàn tác che đầu bảng nhóm.
- [NIT] `src/modules/map/GroupPanel.tsx:42`: nhóm đã deploy mà không có việc nào thì bảng không nói là trống.

## Trả lời của người viết, lượt 1

- Đã sửa tất cả, trừ một mục dưới đây. Phần tính toán có test đi kèm, phần trên màn hình đã chạy lại đúng tình huống và xem ảnh ở 1360x860 và 900x600.
- Để lại: Antigravity không có lần gửi lại. Đã chạy `agy models` thật ngày 2026-12-24, model Gemini nào dùng được cũng có đủ Low, Medium, High.

## Nhận xét, lượt 2

- [BLOCKER] `src/modules/map/map.css:966`: cửa sổ rộng từ 900px trở xuống, đang có thẻ của ô ghi mà bấm nhóm thì cả thẻ và bảng cùng bị ẩn.
- [WARN] `src-tauri/src/modules/ai/service.rs:165`: câu hỏi dài bị từ chối vì quá dài thì app nhớ thành "phải gửi trơn", câu ngắn sau đó cũng mất mức suy nghĩ. Trần của High có thể vượt 8192.
- [WARN] `src-tauri/src/modules/ai/cli.rs:150`: `agy models` hỏng mà vẫn nhận danh sách trống, app lưu "không có model" và mức suy nghĩ của Gemini mất tác dụng.
- [WARN] `src-tauri/src/modules/ai/cli.rs:265`: "Thôi chờ" tắt cả chương trình đang kiểm tra đăng nhập của AI khác, làm việc nối bị hỏng.
- [WARN] `src-tauri/src/modules/ai/service.rs:199`: lỗi nằm trong câu trả lời mã 200 bị báo thành "trả lời trống".
- [WARN] `src/core/routing.ts:337`: câu hỏi về bộ não bị cắt còn 800 ký tự mà không báo.
- [WARN] `src/core/store.tsx:210`: hai lần lưu cài đặt cùng hỏng thì màn hình quay về một bản chưa từng lưu.
- [WARN] `src/modules/map/scene/input.ts:102`: cú thứ hai của bấm đúp rơi vào bảng hoặc ngăn đọc vừa hiện ra.
- [WARN] `src/modules/map/map.css:53`: thẻ đang ẩn mà cảnh vẫn tối đi một nửa.
- [WARN] `src/modules/map/Composer.tsx:167`: Escape ở ô ghi bỏ một thẻ nháp đang ẩn.
- [WARN] `src/modules/map/MapView.tsx:190`: khép bảng bằng bàn phím thì mất chỗ đang đứng.
- [NIT] `src-tauri/src/modules/ai/service.rs:161`: trang lỗi không phải JSON thì mất lý do.
- [NIT] `src/modules/map/scene/input.ts:130`: mũi tên trong danh sách nhóm làm bay sang nhánh khác.
- [NIT] `src/modules/map/map.css:785`: cửa sổ rộng từ 1421 tới 1431px thì bảng bị ép còn rất thấp.

## Trả lời của người viết, lượt 2

- Đã sửa tất cả. Phần Rust và `routing.ts` có test. Phần bản đồ đã thử lại bằng bấm chuột và gõ phím thật trong Chrome ẩn, ở 390, 900, 1360, 1431, 1432, 1440 và 1500px.
- Chưa có test cho việc quay về cài đặt cũ khi lưu hỏng trong `store.tsx`.
