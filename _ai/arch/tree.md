# tree: trang Cây

Thư mục `src/modules/tree/`. Class CSS có tiền tố `tree-`.

## File

- `layout.ts`: phần tính. Dựng cây (`buildTree`), chia hai bên (`splitSides`), xếp chỗ (`layout`), cộng phần kéo tay (`applyOffsets`), vẽ đường nối (`linkPath`), cắt chữ dài (`clip`).
- `TreeView.tsx`: vẽ bằng SVG, và xử lý kéo, phóng to, gập, bàn phím.
- `en.ts`: bản tiếng Anh cho chữ của trang.
- `tree.css`: toàn bộ CSS của trang.

## Hai bố cục

- Khung rộng từ 1160px (`NARROW_BELOW` trong `TreeView.tsx`): Kenyawashed ở giữa, nhánh toả hai bên. Kéo nền để dời, cuộn chuột để phóng.
- Hẹp hơn: một cột thụt vào dần, cuộn theo trang. Ngón tay chỉ cuộn, không dời nút.

## Cần nhớ

- Chỗ kéo tay lưu ở localStorage, khoá `kw-tree-offsets`. Tên nút có `wide:` hoặc `narrow:` đứng trước, để hai bố cục không dùng lẫn chỗ của nhau. Tên không có tiền tố là từ bản cũ, bị bỏ qua.
- Chữ được đo bằng canvas với cỡ ghi trong `FONTS` của `TreeView.tsx`. Đổi cỡ chữ trong `tree.css` thì phải đổi `FONTS` theo.
- Sự kiện cuộn chuột phải gắn bằng `addEventListener` với `passive: false`, vì gắn qua React thì trang vẫn cuộn theo.
- News và chủ đề tin không có gì để đọc, nên bấm vào tên là gập hoặc mở.
- Việc trỏ tới nhóm đã xoá, hoặc nhóm nằm ở nhánh khác, thì nối thẳng vào nhánh của nó.
- `buildTree` dịch tên chủ đề tin và ghi chú deploy ngay lúc dựng cây, vì bề rộng chữ được đo khi xếp chỗ. `TreeView.tsx` dựng lại cây khi ngôn ngữ đổi.
- Phím: mũi tên để đi, Enter để đọc, phím cách để gập, `+` `-` `0` để phóng, Home và End.

## Test

`tests/tree-layout.test.ts` cho `layout.ts`.
