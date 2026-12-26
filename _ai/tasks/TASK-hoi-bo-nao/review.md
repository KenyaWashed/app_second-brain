# Đánh giá: Thanh hỏi bộ não, thanh ghi chú nhận việc của ô ghi cũ

- Người đánh giá: một agent phụ của Claude, không biết phiên viết code. Vẫn chờ Gemini hoặc ChatGPT xem.
- Đã chạy: `npx tsc --noEmit` và 126 test của các phần liên quan, đều đạt. Đọc cả nhánh từ `c7642ca` tới `0f55e68`.
- Chưa kiểm tra được: hình thức trên màn hình, app thật, `cargo test`.

## Nhận xét

- [BLOCKER] `src/modules/map/notes.ts`: thêm một dòng dài hơn 300 chữ thì phần sau bị mất, vì dòng gốc bị xoá mà mục chỉ giữ phần đã cắt.
- [BLOCKER] `src/modules/map/NotesPanel.tsx`: bấm Hoàn tác sau khi thêm thì mục rời bộ não mà dòng không về lại ô ghi chú, chữ mất ở cả hai nơi.
- [WARN] `src/core/search.ts`: "Hôm nay có deadline nào?" không ra task hôm nay khi có task khác chứa chữ "deadline".
- [WARN] `src/modules/map/AskBar.tsx`: hỏi tiếp thì gửi nguồn cũ chưa cập nhật, và không kèm tóm tắt bộ não khi câu mới không khớp mục nào.
- [WARN] `src/core/search.ts`: tìm "AI" không ra gì vì trùng chữ "ai" để hỏi.
- [NIT] `src/core/search.ts`: "Mai" là tên người thì bị hiểu là ngày mai.
- [NIT] `src/modules/settings/AiSection.tsx`: câu nói app gửi gì cho AI chưa đúng với thanh hỏi mới.
- [NIT] `src/modules/map/scene/BrainScene.ts`: chú thích của `setGraph` nằm nhầm trên `setName`.

## Trả lời của người viết

- Đã sửa hết. Có test trong `tests/map-notes.test.ts` và `tests/brain-search.test.ts`. Hoàn tác đã bấm thử trong Chrome ẩn, cả khi đang ở trang khác.
