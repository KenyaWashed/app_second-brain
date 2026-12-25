# Bản đồ không hiện việc đã xong

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app muốn: thứ nào đã đánh dấu xong thì không hiện lên bản đồ nữa.

- Việc có trạng thái Xong không có dấu và không có tên trên bản đồ, ở cả ba mức xem: toàn cảnh, một khung, một nhóm.
- Hình nền của trang giới thiệu cũng không có việc đã xong.
- Chú thích trên bản đồ không còn nút "Đã xong".
- Bảng của nhóm đang mở không liệt kê việc đã xong. Dòng tóm tắt ghi có bao nhiêu việc đã xong đang ẩn.
- Đổi một việc sang Xong ngay trong bảng nhóm thì nó rời bản đồ và rời bảng, thông báo nói rõ điều đó, bấm "Hoàn tác" thì việc hiện lại.
- Phần trăm đã xong của nhánh vẫn tính cả việc đã xong.
- Việc đã xong vẫn hiện ở trang Cây, Dự án, Tiến độ, Sửa, mục lục và ô tìm.
- Nhóm mà mọi việc đều đã xong vẫn đứng trên bản đồ, để thêm việc mới vào được.

## Target Files

- `src/modules/map/scene/graph.ts`, `src/modules/map/scene/BrainScene.ts` (dòng chữ khi rê chuột vào nhóm), `src/modules/map/map.css` (một chú thích)
- `src/modules/map/useGraph.ts`, `src/modules/map/MapView.tsx`, `src/modules/map/MapBackdrop.tsx`, `src/modules/map/GroupPanel.tsx`
- `tests/map-graph.test.ts`
- `_ai/arch/map.md`, `_ai/DECISIONS.md`

## Out of Scope

- Nút bật lại việc đã xong trên bản đồ.
- Ẩn việc đã xong ở các trang khác.
- Ẩn nhóm hoặc nhánh đã xong hết.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
