# Đánh giá: Tên bộ não và bộ não mẫu cho người mới

- Người đánh giá: một agent phụ của Claude, không biết phiên viết code. Vẫn chờ Gemini hoặc ChatGPT xem.
- Đã chạy: `npx tsc --noEmit` và 126 test của các phần liên quan, đều đạt. Đọc cả nhánh từ `c7642ca` tới `0f55e68`.
- Chưa kiểm tra được: hình thức trên màn hình, app thật, `cargo test`.

## Nhận xét

- [BLOCKER] `src/modules/map/SampleNotice.tsx`: xoá mẫu bằng danh sách lấy trước lúc hỏi lại. Đồng bộ kéo mục mới về trong lúc đó thì các mục ấy bị xoá, ở cả máy kia.

## Trả lời của người viết

- Đã sửa: `rewrite` trong `src/core/store.tsx` lấy danh sách lúc tới lượt và chỉ ghi phần khác nhau. Có test trong `tests/seed.test.ts`. Chưa thử với Supabase thật.
