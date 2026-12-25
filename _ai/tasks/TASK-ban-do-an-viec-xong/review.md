# Đánh giá: Bản đồ không hiện việc đã xong

- Người đánh giá lượt 1: agent phụ của Claude, chỉ đọc code, không phải phiên đã viết code. Vẫn chờ Gemini hoặc ChatGPT đánh giá theo đúng luật.
- Đã chạy (người viết chạy): `npx tsc --noEmit` không lỗi, `npm test` 337 test đạt.
- Agent đã lần theo `world.sync`, `setGraph`, `openOrder` và phần giữ chỗ đứng của bàn phím trong `MapView.tsx`: đổi một việc sang Xong không làm hỏng cảnh hay bảng, phần trăm của nhánh vẫn tính mọi việc.
- Số dòng là của bản trước khi sửa.

## Nhận xét, lượt 1

- [WARN] `src/modules/map/GroupPanel.tsx:102`: câu "việc này rời bản đồ" nằm sau tên việc, mà thông báo cắt chữ ở dòng thứ hai. Tên việc dài thì đúng phần giải thích bị cắt. Cách sửa: đưa ý đó lên trước tên.
- [WARN] `src/modules/map/scene/BrainScene.ts:58`: rê chuột vào nhóm mà mọi việc đã xong thì ô chữ ghi "Chưa có việc nào", trong khi bảng của nhóm ghi "N đã xong đang ẩn". Cách sửa: `groupNote` đọc thêm `group.done`.
- [NIT] `src/modules/map/map.css:1023`: chú thích còn ghi "năm lớp", nay chú thích trên bản đồ còn bốn nút.

## Trả lời của người viết, lượt 1

- Đã sửa cả ba. `BrainScene.ts` và `map.css` đã được thêm vào Target Files của task.
- Thông báo nay là: Đã xong, rời bản đồ: "tên việc".
- Đã xem bằng bấm chuột thật trong Chrome ẩn và trên app thật: chú thích còn bốn nút, bảng nhóm ghi số việc đang ẩn, đổi sang Xong thì dòng rời bảng, bấm Hoàn tác thì hiện lại, trang Cây và Dự án vẫn có việc đã xong.

## Nhận xét, lượt 2

Một agent phụ khác của Claude đọc lại code sau khi sửa. Ba mục của lượt 1 đã sửa hẳn. Thấy thêm:

- [NIT] `src/modules/map/scene/BrainScene.ts:58`: nhóm mà mọi việc bị ẩn do người dùng tắt lớp ở chú thích (ví dụ tắt "Ý tưởng") vẫn ghi "Chưa có việc nào" khi rê chuột, cùng kiểu sai với mục của lượt 1.

## Trả lời của người viết, lượt 2

- Đã sửa: dùng cùng câu với bảng của nhóm, "Chưa có việc nào đang hiện".
