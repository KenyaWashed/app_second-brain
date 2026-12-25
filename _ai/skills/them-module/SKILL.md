# Thêm module

Module giữ trọn một tính năng. Chỉ thêm khi tính năng có trang riêng hoặc nhóm lệnh riêng. Thêm một nút vào trang đang có thì sửa module cũ.

## Trang mới

- Tạo `src/modules/<tên>/<Tên>View.tsx` và `src/modules/<tên>/<tên>.css`. File TSX tự `import "./<tên>.css"`.
- Chọn tiền tố class chưa ai dùng. Đang dùng: `map-`, `tree-`, `pj-`, `pg-`, `nw-`, `ed-`, `set-`, `rd-`, `wl-` cho module, và ở core: `tb-` (top bar), `fm-` (ô có nhãn), `cx-` (nối AI), `mo-` (lịch tháng), `du-` (ô deadline).
- Thêm trang vào `ViewName` và `NAV` trong `src/core/nav.ts`. Top bar và mục lục tự có trang mới.
- Ghép trang trong `src/App.tsx`. Mở item, đổi trang, chọn nhánh thì nhận qua props từ App.
- Dữ liệu lấy từ `useStore()`. Khung trang dùng class `.page` và `.top` có sẵn trong `src/core/styles/components.css`.

## Lệnh Rust mới

- Tạo `src-tauri/src/modules/<tên>/` gồm `commands.rs` (lệnh), `service.rs` (xử lý và test), `mod.rs`. Thêm dòng vào `src-tauri/src/modules/mod.rs`.
- Đăng ký lệnh trong `src-tauri/src/lib.rs`.
- Gọi lệnh ở `src/core/backend.ts`, kèm cách xử lý khi mở bằng trình duyệt (`isTauri()` trả về sai).

## Dùng chung

- Cần thứ của module khác thì chuyển thứ đó vào `src/core/` hoặc `src-tauri/src/platform/`. Không import chéo.
- `npm test` chạy `tests/architecture.test.ts` để kiểm tra điều này.

## Tài liệu

- Tạo `_ai/arch/<tên>.md` theo mẫu các file đang có: file nào làm gì, cần nhớ gì, test nằm ở đâu.
- Thêm một dòng vào hai bảng trong `_ai/ARCHITECTURE.md`.
