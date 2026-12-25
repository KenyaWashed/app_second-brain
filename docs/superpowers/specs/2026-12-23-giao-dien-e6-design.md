# Thiết kế: giao diện E6, top bar và cấu trúc code theo module

Ngày: 2026-12-23. Trạng thái: đã duyệt (duyệt trong lúc trao đổi, kèm một yêu cầu sửa: không đánh số).

## Vì sao

Bản đồ 3D cũ không đẹp. Sau nhiều bản vẽ thử, bản E6 (`design/brain3d/shots/e6.mp4`) được chọn. Cả app phải theo phong cách đó, dùng top bar thay thanh bên, và code phải chia theo module để ba AI (Claude, Gemini, ChatGPT/Codex) làm song song mà không đụng file của nhau.

## Các hướng đã cân nhắc

- **Một repo, chia `core` và `modules` (đã chọn).** App nhỏ, một người dùng, cài thành một file .exe. Ranh giới module do test giữ.
- Ba repo frontend, backend, infra như ảnh mẫu Trello: app này không có máy chủ riêng nên tách repo chỉ thêm việc.
- Chỉ đổi giao diện, giữ nguyên code: các AI vẫn phải sửa chung `styles.css` và `lib.rs`.

## Phong cách

- Nền đen `#09090a`, nét trắng mảnh, góc vuông. Vàng `#ffc65c` chỉ dùng cho **thứ đang chọn** và **việc đang làm**. Không dùng tím, không bo góc, không đổ bóng mờ, không kính mờ.
- Không đánh số ở bất cứ đâu: khung nhánh, thanh dưới bản đồ, top bar chỉ có tên. Phần trăm và số lượng việc vẫn được hiện vì đó là dữ liệu.
- Nhánh phân biệt bằng **hình** (`BRANCH_SHAPES`), không bằng màu. Cột `color` trong dữ liệu giữ nguyên, nay là chỉ số của hình.
- Dấu trạng thái giống nhau trên bản đồ và trong danh sách: chấm vàng có vòng là đang làm, vòng tròn có chấm là chưa làm, tam giác đặc là đã xong, hình thoi rỗng là ý tưởng.
- Tiêu đề trang lớn, chữ mảnh (300). Không có dòng chữ nhỏ phía trên tiêu đề.
- Nền sáng vẫn dùng được cho mọi trang trừ Bản đồ; Bản đồ luôn tối.

## Top bar

`KENYAWASHED [SECOND BRAIN]   Bản đồ  Cây  Dự án  News  Sửa  AI   tìm /  đổi nền  mục lục`

- Trang đang mở có vạch vàng ở dưới. News có bài chưa đọc thì có một chấm nhỏ; số bài nằm trong tên đọc được của nút.
- Trên Bản đồ, top bar trong suốt và nằm đè lên khung 3D. Trang khác thì dính ở đầu trang.
- Hẹp hơn 1000px: các trang chuyển vào ngăn mục lục bên phải.

## Bản đồ 3D

Lấy từ `design/brain3d/styles/e6.js`, thay dữ liệu mẫu bằng dữ liệu thật.

- Giữa là khối "Bộ não" nhiều sợi vàng. Quanh nó là một khung kính cho mỗi nhánh, thêm khung **News** (nhóm theo chủ đề, chỉ bài chưa đọc) và khung **Trạm AI** (tên các model). Thêm hay xoá nhánh thì số khung đổi theo.
- Mỗi khung có: hình riêng, tên, phần trăm và vạch vàng dài theo phần trăm đã xong, các nhóm và việc nối thành cây ngang.
- Việc không thuộc nhóm nào vào nhóm giả "Chưa vào nhóm" (trước đây những việc này không hiện trên bản đồ).
- Bấm một khung: máy quay bay tới. Bấm lại khung đang chọn: mở ngăn đọc của nhánh. Bấm nhóm hoặc việc: mở ngăn đọc của nó. Bấm chỗ trống hoặc Escape: về toàn cảnh. Phím trái, phải: đổi nhánh.
- Thanh dưới cùng ghi tên các nhánh, bấm để bay tới. Không đủ chỗ thì còn một tên với nút trái, phải.
- Chú thích dấu trạng thái ở góc dưới trái cũng là công tắc bật tắt từng loại. Có thêm công tắc News.
- Đoạn mở đầu chỉ chạy một lần mỗi lần mở app. Bấm, gõ phím hoặc cuộn thì bỏ qua. Máy đặt giảm chuyển động thì không có đoạn mở đầu, không bay, không tự xoay.
- Ghi thêm việc: việc mới hiện dần vào đúng chỗ, cảnh không chạy lại từ đầu.
- Máy yếu: tự hạ độ phân giải khi mỗi khung hình mất hơn 22 ms.
- Máy không có WebGL: vẫn báo rõ và vẫn dùng được ô ghi và các trang khác.

## Ô ghi

Một dòng mảnh nằm giữa, ngay trên thanh tên nhánh, mở rộng khi bấm vào hoặc khi có chữ. Giữ đủ chức năng cũ: ghi và tự xếp chỗ, hỏi trong bộ não, chat, bản nháp để duyệt trước khi lưu, báo lỗi.

## Cấu trúc code

```
CLAUDE.md GEMINI.md AGENTS.md      vai của từng AI, đều trỏ tới _ai/RULES.md
_ai/                               luật chung, bàn giao, quyết định, việc, bản đồ code
src/core/                          kho dữ liệu, kiểu, khung app, thành phần dùng chung
src/modules/{map,tree,projects,news,editor,settings,reader}/
src-tauri/src/platform/            cơ sở dữ liệu, cấu hình, đường dẫn
src-tauri/src/modules/{items,settings,ai,links,sync}/
tests/                             test và luật kiến trúc
docs/                              tài liệu
```

- Module không import module khác. Cần dùng chung thì đưa vào `core` (TypeScript) hoặc `platform` (Rust). Chỉ `App.tsx` và `lib.rs` ghép các module lại.
- Mỗi module tự giữ CSS của mình.
- Trong Rust: `service.rs` là phần module khác được gọi qua `lib.rs`, `commands.rs` là lệnh Tauri, phần còn lại để riêng tư.
- Tên lệnh Tauri, dữ liệu SQLite và bảng Supabase giữ nguyên, nên dữ liệu đang có dùng tiếp được.

## Không làm

- Không tách nhiều repo, không thêm thư mục `Source_ThamKhao/`.
- Không đổi cách lưu dữ liệu, cách đồng bộ hay cách gọi AI.
